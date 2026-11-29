#!/usr/bin/env python3
"""Fail closed until a source review supplies every exact binding."""
import ast
import json
from pathlib import Path
import re
import subprocess
import sys


def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args], text=True).strip()


def source_files(repo):
    for folder in ("server", "shared", "db"):
        for path in (repo / folder).rglob("*"):
            if path.is_file() and path.suffix in {".ts", ".js", ".mjs", ".sql"}:
                if not re.search(r"(?:test|spec)\.[^.]+$", path.name):
                    yield path


def check_publication_order(repo):
    mode = (repo / "server/content/assetFiles.ts").read_text()
    queued_update = "authorization.transaction(() => query<{ slug: string }>('UPDATE spaces SET asset_mode = $2 WHERE slug = $1 RETURNING slug', [space, assetMode]))"
    if mode.count(queued_update) != 1:
        raise ValueError("asset mode changes must share publication's authorization transaction")
    complete = (repo / "server/assetTransfer/complete.ts").read_text()
    start = "return inQueue(caller, identity, uploadId, async (row):"
    if complete.count(start) != 1:
        raise ValueError("missing unique final publication admission callback")
    body = complete.split(start, 1)[1].split("const done =", 1)[0]
    body = re.sub(r"/\*.*?\*/|//[^\n]*", "", body, flags=re.S)
    ordered = (
        "permit.signal.throwIfAborted();", "await enforceExpiry(row)",
        "if (current.state !== 'ready')", "if (current.asset_mode !==",
        "permit.signal.throwIfAborted();", "if (held.snapshot?.sha256 !== current.sha256)",
        "const metadata = assetMetadata(held.snapshot);",
        "await storeAsset(held.snapshot, permit.signal);", "held.snapshot = null;",
        "permit.signal.throwIfAborted();", "await publishAssetMetadata({",
        "asset: metadata", "mode: current.asset_mode", "createdBy: current.user_id",
    )
    cursor = 0
    positions = []
    for expression in ordered:
        position = body.find(expression, cursor)
        if position < 0:
            raise ValueError(f"completion order changed: {expression}")
        positions.append(position)
        cursor = position + len(expression)
    if body.find("held.snapshot") < positions[4] or "await" in body[positions[4]:positions[5]]:
        raise ValueError("completion must read the snapshot synchronously after the second abort check")
    if "await" in body[positions[7] + len(ordered[7]):positions[8]]:
        raise ValueError("the completed store must drop the snapshot before another await")
    if "held.snapshot" in body[positions[8] + len(ordered[8]):]:
        raise ValueError("metadata publication must not retain or reread the snapshot")
    publication = (repo / "server/assetPublish.ts").read_text()
    metadata = "return { sha256: asset.sha256, size: asset.bytes.length, sniff: asset.sniff, filename: asset.filename };"
    if publication.count(metadata) != 1:
        raise ValueError("assetMetadata must carry metadata fields without file bytes")
    store = "await storeBlob(asset.sha256, asset.bytes, servePolicy(asset.filename, asset.sniff), cancel);"
    if publication.count(store) != 1:
        raise ValueError("storeAsset must await the bounded cancellable object write")
    wrapper = publication.split("export async function publishAsset(input: PublishInput)", 1)
    if len(wrapper) != 2:
        raise ValueError("missing unique shared publication wrapper")
    wrapper = wrapper[1].split("export async function publishAssetMetadata(", 1)[0]
    first = wrapper.find("await storeAsset(input.asset, input.cancel);")
    second = wrapper.find("return publishAssetMetadata({")
    if not 0 <= first < second:
        raise ValueError("shared publication must await storage before metadata")
    helper = publication.split("export async function publishAssetMetadata(", 1)
    if len(helper) != 2 or helper[1].count("if (!transactionClient())") != 1:
        raise ValueError("metadata publication must require the existing authorization transaction")
    commit = (repo / "server/markdownImport/commit.ts").read_text()
    helper_start = "async function withinDeadline<A>("
    helper_end = "export async function createImportRoot("
    if commit.count(helper_start) != 1 or commit.count(helper_end) != 1:
        raise ValueError("missing unique import deadline transaction helper")
    helper = commit.split(helper_start, 1)[1].split(helper_end, 1)[0]
    transaction = helper.find("return store.transaction(async () => {")
    work = helper.find("return await work();")
    if not 0 <= transaction < work or helper.count("work()") != 1 or "storeAsset(" in helper:
        raise ValueError("import deadline work must run inside the authorization transaction without object IO")
    start = "export async function commitPage("
    if commit.count(start) != 1:
        raise ValueError("missing unique import page publication")
    commit = commit.split(start, 1)[1]
    store = commit.find("await storeAsset(asset, deadline.signal);")
    queue = commit.find("return withinDeadline(deadline, async () => {")
    metadata = commit.find("await publishAssetMetadata({")
    if not 0 <= store < queue < metadata or "storeAsset(" in commit[queue:]:
        raise ValueError("import attachment objects must finish before authorization admission and metadata")
    print("bound completion store, snapshot release, metadata order and queued mode changes")
    print("bound shared publication order and import stores before authorization admission")


def read_bindings(repo, coverage):
    check_publication_order(repo)
    bindings = json.loads((Path(__file__).with_name("bindings.json")).read_text())
    values = {}
    for name, binding in bindings.items():
        captures = []
        sources = binding.get("sources", [binding])
        if not sources:
            raise ValueError(f"{name}: missing binding sources")
        for item in sources:
            source, capture = item["source"], item["capture"]
            if not source or not capture:
                print(f"STALE: missing source binding for {name}")
                return None
            if not any(source == p or source.startswith(p.rstrip("/") + "/") for p in coverage):
                raise ValueError(f"uncovered binding: {source}")
            if Path(source).is_absolute() or ".." in Path(source).parts:
                raise ValueError("binding escapes repository")
            if not git(repo, "ls-files", "--", source):
                raise ValueError(f"untracked binding: {source}")
            product = (repo / source).read_text()
            matches = re.findall(capture, product, re.M)
            if len(matches) != 1 or not isinstance(matches[0], str):
                raise ValueError(f"{name}: capture must match exactly once in {source}")
            captures.append(matches[0])
        if len(captures) != 1 and binding.get("derive") != "namespaceList":
            raise ValueError(f"{name}: multiple sources require namespaceList")
        derive = binding.get("derive")
        if derive == "exclusiveUploadLock":
            if matches[0] != "pg_try_advisory_lock":
                raise ValueError("upload permit must use an exclusive nonblocking lock")
            order = re.search(
                r"if \(!\(await acquire\(TRANSFER_UPLOAD_PERMIT_NAMESPACE, uploadId, true\)\)\) return 'busy';"
                r".*?for \(let n = 1; n <= TRANSFER_ASSEMBLY_SLOTS && slot === 0; n\+\+\) "
                r"if \(await acquire\(TRANSFER_SLOT_PERMIT_NAMESPACE, n, false\)\) slot = n;"
                r".*?if \(slot === 0\) return 'busy';.*?return await work\(permit\);", product, re.S)
            if not order or len(re.findall(r"acquire\(TRANSFER_UPLOAD_PERMIT_NAMESPACE,", product)) != 1:
                raise ValueError("upload exclusion must precede global slot admission and work")
            value = 1
        else:
            value = ast.literal_eval(captures[0])
            if derive == "namespaceList":
                value = [ast.literal_eval(capture) for capture in captures]
            elif derive is not None:
                raise ValueError(f"unknown binding derivation: {derive}")
        expected = binding["expected"]
        if expected is not None and (type(value) is not type(expected) or value != expected):
            raise ValueError(f"{name}: product value {value!r} differs from frozen value {expected!r}")
        values[name] = value
    # A newly added advisory user needs another key-domain review. Bigint keys
    # live in a PostgreSQL domain separate from all two-int namespaces.
    advisory = re.compile(r"\bpg_(?:try_)?advisory_(?:xact_)?lock(?:_shared)?\s*\(")
    inventory = {str(p.relative_to(repo)): len(advisory.findall(p.read_text()))
                 for p in source_files(repo) if advisory.search(p.read_text())}
    reviewed = {"server/assetTransfer/permits.ts": 1, "server/authorization/store.ts": 1,
                "server/savedSearches.ts": 1, "server/assistant/analytics.ts": 1,
                "server/entraSync/runStore.ts": 1, "server/taskReminders/scanner.ts": 1,
                "server/sotaiDataMigration.ts": 1}
    if inventory != reviewed:
        raise ValueError(f"advisory call inventory changed: {inventory!r}")
    for source in (*reviewed, "db/migrations/061_content_ingest.sql"):
        if not any(source == p or source.startswith(p.rstrip("/") + "/") for p in coverage):
            raise ValueError(f"uncovered implementation dependency: {source}")
    for source, expression in (
        ("server/savedSearches.ts", "pg_advisory_xact_lock(hashtextextended($1, 44))"),
        ("server/assistant/analytics.ts", "pg_advisory_xact_lock(hashtextextended($1::text, 0))"),
        ("server/authorization/store.ts", "pg_advisory_xact_lock($1, 0)', [AUTHORIZATION_QUEUE_NAMESPACE]"),
        ("server/entraSync/runStore.ts", "pg_try_advisory_lock($1, hashtext(current_schema())) AS locked', [SYNC_LOCK_NAMESPACE]"),
        ("server/entraSync/runStore.ts", "pg_advisory_unlock($1, hashtext(current_schema()))', [SYNC_LOCK_NAMESPACE]"),
        ("server/taskReminders/scanner.ts", "pg_try_advisory_xact_lock($1, hashtext(current_schema())) AS locked', [SCAN_LOCK_NAMESPACE]"),
        ("server/sotaiDataMigration.ts", "pg_advisory_xact_lock($1)', [LOCK_KEY]"),
    ):
        if (repo / source).read_text().count(expression) != 1:
            raise ValueError(f"advisory key encoding changed: {source}")
    upload, slots, others = (values[k] for k in (
        "uploadAdvisoryNamespace", "slotAdvisoryNamespace", "otherAdvisoryNamespaces"))
    if type(upload) is not int or type(slots) is not int or not isinstance(others, list):
        raise ValueError("advisory bindings require two integer namespaces and a source-derived list")
    if upload == slots or upload in others or slots in others:
        raise ValueError("advisory namespace collision")
    if not all(type(n) is int and -(2**31) <= n < 2**31 for n in [upload, slots, *others]):
        raise ValueError("advisory namespace must fit signed int32")
    idle, interval, count = (values[k] for k in (
        "permitProbeIdleMs", "permitProbeIntervalMs", "permitProbeCount"))
    if not all(type(n) is int and n > 0 for n in (idle, interval, count)):
        raise ValueError("permit detection values must be positive integers")
    if idle % interval or interval > idle or idle % 1000 or interval % 1000:
        raise ValueError("permit probe values must fit the model tick and TCP seconds")
    window = idle + interval * count
    loss_configs = [p for p in Path(__file__).parent.rglob("*.cfg") if ".run" not in str(p)
                    and re.search(r"^\\\* Module: PermitLoss$", p.read_text(), re.M)]
    if not loss_configs:
        raise ValueError("missing permit-loss instances")
    for cfg in loss_configs:
        ticks = re.findall(r"^\s*DetectionTicks = (\d+)\s*$", cfg.read_text(), re.M)
        if len(ticks) != 1 or int(ticks[0]) * interval != window:
            raise ValueError(f"{cfg.name}: detection ticks differ from product probe window")
    permit_source = (repo / "server/assetTransfer/permits.ts").read_text()
    for expression in (
        "tcp_keepalives_idle = ${TRANSFER_PERMIT_PROBE_IDLE_MS / 1000}",
        "tcp_keepalives_interval = ${TRANSFER_PERMIT_PROBE_INTERVAL_MS / 1000}",
        "tcp_keepalives_count = ${TRANSFER_PERMIT_PROBE_COUNT}",
        "client_connection_check_interval = ${TRANSFER_PERMIT_PROBE_INTERVAL_MS}",
        "query_timeout: TRANSFER_PERMIT_PROBE_INTERVAL_MS",
        "await sleep(TRANSFER_PERMIT_PROBE_IDLE_MS, done)",
        "missed >= TRANSFER_PERMIT_PROBE_COUNT",
        "started + TRANSFER_PERMIT_PROBE_INTERVAL_MS - Date.now()",
    ):
        if permit_source.count(expression) != 1:
            raise ValueError(f"permit probe source binding changed: {expression}")
    print(f"permit detection window: {window} ms = {window // interval} model ticks of {interval} ms")
    return values


def main():
    repo, skill = map(Path, sys.argv[1:])
    text = skill.read_text()
    match = re.search(r"^Sync commit: `([a-z0-9]+)`$", text, re.M)
    if not match:
        raise ValueError("missing Sync commit")
    sync = match[1]
    if sync == "pending":
        marker = re.compile(r"(?:begin|write|complete|cancel|get)_asset_upload|"
                            r"(?:mcp|asset)[_-]?upload|(?:mcp|asset)[_-]?transfer|"
                            r"upload[_ -]?(?:session|chunk|reservation)", re.I)
        landed = [str(p.relative_to(repo)) for p in source_files(repo)
                  if marker.search(str(p.relative_to(repo))) or marker.search(p.read_text())]
        if landed:
            print("STALE: transfer code exists while sync commit is pending:")
            print("\n".join(landed))
        else:
            print("design mode: no transfer code yet (sync commit pending)")
            return 0
    elif not re.fullmatch(r"[0-9a-f]{7,40}", sync):
        raise ValueError("invalid sync commit")
    else:
        git(repo, "rev-parse", "--verify", sync + "^{commit}")
    coverage_match = re.search(r"<!-- coverage:start -->(.*?)<!-- coverage:end -->", text, re.S)
    if not coverage_match:
        raise ValueError("missing coverage list")
    coverage = re.findall(r"^- `([^`]+)`", coverage_match[1], re.M)
    if not coverage or any(Path(p).is_absolute() or ".." in Path(p).parts for p in coverage):
        raise ValueError("invalid coverage")
    if sync != "pending":
        changed = git(repo, "diff", "--name-only", sync, "--", *coverage)
        untracked = git(repo, "ls-files", "--others", "--exclude-standard", "--", *coverage)
        if changed or untracked:
            print(f"STALE: covered source changed since {sync}:\n{changed}\n{untracked}")
            return 2
    values = read_bindings(repo, coverage)
    if values is None:
        return 2
    print(f"read {len(values)} product bindings")
    if sync == "pending":
        return 2
    print(f"in sync with {sync}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, OSError, subprocess.CalledProcessError, SyntaxError, TypeError, KeyError) as error:
        print(f"binding error: {error}", file=sys.stderr)
        sys.exit(1)
