#!/usr/bin/env python3
"""Reject pending bindings, then compare covered product source with its sync commit."""
from fnmatch import fnmatchcase
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys


TEST_SUPPORT_FILES = {
    "web/src/app/fk/network.steps.ts",
    "web/src/app/fk/root/scene.steps.ts",
    "web/src/app/fk/root/testRoute.tsx",
    "web/src/app/fk/shell/retarget.steps.tsx",
    "web/src/app/fk/shell/native-runtime.steps.ts",
    "web/src/app/public/PublicSiteView.testSupport.tsx",
}


def excluded_test_path(path):
    parts = PurePosixPath(path).parts
    return (
        path in TEST_SUPPORT_FILES
        or any(fnmatchcase(parts[-1], pattern) for pattern in
            ("*.test.*", "*.spec.*", "acceptance.steps.*"))
        or any(part.startswith("testSupport") for part in parts)
        or "e2e" in parts[:-1]
    )


def main():
    repo = Path(sys.argv[1]).resolve()
    skill = Path(sys.argv[2]).read_text()
    bindings = json.loads(Path(sys.argv[3]).read_text())
    expected = {
        "GENERATION_CAPTURE_SITE", "SESSION_TRANSITION_SITE",
        "ISLAND_WITHDRAW_AND_RELEASE_SITE", "SUBSCRIPTION_RELEASE_SITE",
        "QUERY_CLIENT_DISPOSAL_SITE", "CALLBACK_GENERATION_GUARD_SITE",
        "SIGNOUT_AND_AUTH_READ_SITE", "EVENTS_OWNER_SITE",
        "PAGE_AGENT_RESPONSE_GUARD_SITE",
        "OFFLINE_STOP_AND_JOIN_SITE", "OFFLINE_START_GUARD_SITE",
        "DURABLE_PENDING_EDIT_SITE", "SOURCE_REVIEW",
        'RETIREMENT_OBSERVER_SITE',
        'RETIREMENT_FAILURE_AND_RETRY_SITE',
        'RETIREMENT_FAILURE_VIEW_SITE',
        'EDITOR_READINESS_SITE',
        'PERSISTENCE_LOAD_BEFORE_CLOSE_SITE',
        'PERSISTENCE_RECOVERY_SITE',
        'PERSISTENCE_JOIN_SITE',
        'HEADLESS_DOC_FINALIZER_SITE',
        'WIDGET_DEFERRED_RELEASE_SITE',
        'WIDGET_JOIN_SITE',
        'WIDGET_RELOAD_RETENTION_SITE',
        'MODULE_CACHE_REGISTRY_SITE',
        'MODULE_EMBED_SITE',
        'MODULE_WIKILINKS_SITE',
        'MODULE_SOTAI_LINK_INDEX_SITE',
        'MODULE_MENTION_INDEX_SITE',
        'MODULE_PAGE_INDEX_SITE',
        'MODULE_LIVE_DOC_SITE',
        'MODULE_LIVE_DOC_PUBLISHER_SITE',
        'OFFLINE_UI_JOIN_SITE',
        'OFFLINE_CREATE_SITE',
        'OFFLINE_DISCARD_SITE',
        'OFFLINE_MANUAL_RETRY_SITE',
        'ROOT_LOGOUT_LATCH_SITE',
        'ROOT_REMOUNT_BARRIER_SITE',
        'ROOT_REMOUNT_AUTH_WAIT_SITE',
        'INVITE_MATCH_SITE',
        'INVITE_EFFECT_GUARD_SITE',
        'REQUEST_TRANSPORT_SITE',
        'MARKDOWN_IMPORT_WORK_SITE',
        'EDITOR_UPLOAD_WORK_SITE',
        'ATTACHMENT_UPLOAD_ORIGIN_SITE',
        'ATTACHMENT_COMPLETION_GUARD_SITE',
        'RICH_PASTE_GUARD_SITE',
        'NATIVE_SHELL_FRAME_SITE',
        'NATIVE_SHELL_LEASE_SITE',
        'RETIREMENT_TITLE_SITE',
        'NATIVE_TITLE_GUARD_SITE',
        'LAZY_PRIVATE_PROVIDER_SITE',
        'LAZY_ROUTE_ISLAND_SITE',
        'BOARD_ROOM_LIFETIME_SITE',
        'BOARD_ROOM_REACT_OWNER_SITE',
        'OFFLINE_REACT_SUBSCRIPTION_SITE',
        'NATIVE_IMPORT_CAPTURE_SITE',
        'NATIVE_IMPORT_SEND_SITE',
        'NATIVE_IMPORT_BODY_SITE',
        'NATIVE_IMPORT_DELIVERY_GUARD_SITE',
        'NATIVE_BOARD_TRANSFER_SITE',
        'BOARD_RETAINED_WORK_SITE',
        'BOARD_FONT_AWAIT_SITE',
        'BOARD_ACCEPTED_COMMIT_SITE',
        'BOARD_RETAINED_CLOSE_SITE',
        'BOARD_PREPARE_CONFLICT_SITE',
        'BOARD_COMMIT_CONFLICT_SITE',
        'RECOVERY_DISCARD_BUSY_SITE',
        'BOARD_CLOSURE_RETRY_SITE',
        'BOARD_SNAPSHOT_SOURCE_SITE',
        'RETIRING_WORK_DISCARD_SITE',
        'RECOVERY_DISCARD_JOINS_SITE',
        'RECOVERY_COMPLETION_GUARD_SITE',
        'RECOVERY_KIND_GUARD_SITE',
        'RECOVERY_EVENT_GUARD_SITE',
        'STORED_PAGE_SELECTION_SITE',
        'STORED_PAGE_SYNC_SITE',
        'RETENTION_SECOND_PASS_SITE',
        'RETENTION_VOLATILE_SITE',
        'RETENTION_UNCERTAINTY_SITE',
        'STORED_ONLY_DISCARD_SITE',
        'DIRTY_WRITE_JOIN_SITE',
        'RETENTION_STORAGE_RESULT_SITE',
        'RETENTION_PERSISTENCE_RESULT_SITE',
        'RETENTION_SECOND_PERSISTENCE_SITE',
        'RETENTION_ERROR_CLASSIFICATION_SITE',
        'RETENTION_UNCERTAINTY_CLEAR_SITE',
        'RELEASE_ERROR_OBSERVATION_SITE',
        'RELEASE_ERROR_KIND_SITE',
    }
    if set(bindings) != expected:
        raise ValueError("source-bindings.json must retain every required binding")
    match = re.search(r"^Sync commit: `([^`]+)`", skill, re.M)
    if not match:
        raise ValueError("verify skill has no Sync commit")
    sync = match[1]
    pending = [value for value in [sync, *bindings.values()]
               if isinstance(value, str) and value.startswith("TODO_")]
    if pending:
        print("PENDING: source binding is incomplete (exit 2).")
        for value in pending:
            print("  " + value)
        return 2
    if not re.fullmatch(r"[0-9a-f]{40}", sync):
        raise ValueError("Sync commit must be a full reviewed commit SHA")
    section = re.search(r"<!-- coverage:start -->(.*?)<!-- coverage:end -->", skill, re.S)
    coverage = re.findall(r"^- `([^`]+)`", section[1], re.M) if section else []
    if not coverage:
        raise ValueError("verify skill has no coverage paths")
    for key, value in bindings.items():
        if not isinstance(value, str):
            raise ValueError(f"{key} must be a source site or review path")
        if key == "SOURCE_REVIEW":
            path = value
        else:
            site = re.fullmatch(r"(.+):([1-9][0-9]*)", value)
            if not site:
                raise ValueError(f"{key} must name path:line")
            path = site[1]
            if excluded_test_path(path):
                raise ValueError(f"{key} must bind product source, not an excluded test path")
            if not any(path == item or path.startswith(item.rstrip('/') + '/') for item in coverage):
                raise ValueError(f"{key} is outside the coverage list")
        full = (repo / path).resolve()
        if not full.is_relative_to(repo) or not full.is_file():
            raise ValueError(f"missing or external binding path: {key}")
        if key != "SOURCE_REVIEW" and int(site[2]) > len(full.read_text().splitlines()):
            raise ValueError(f"source line is outside {path}")
    subprocess.run(["git", "cat-file", "-e", sync + "^{commit}"], cwd=repo, check=True)
    changed = subprocess.check_output(
        ["git", "diff", "--no-renames", "--name-only", "-z", sync, "--", *coverage], cwd=repo, text=True)
    staged = subprocess.check_output(
        ["git", "diff", "--cached", "--no-renames", "--name-only", "-z", sync, "--", *coverage], cwd=repo, text=True)
    untracked = subprocess.check_output(
        ["git", "ls-files", "--others", "--exclude-standard", "-z", "--", *coverage], cwd=repo, text=True)
    candidates = sorted(set((changed + staged + untracked).split("\0")) - {""})
    excluded = [path for path in candidates if excluded_test_path(path)]
    paths = [path for path in candidates if not excluded_test_path(path)]
    if excluded:
        print(f"Excluded {len(excluded)} test or test-support paths from source comparison.")
        for path in excluded:
            print("  " + path)
    if paths:
        print(f"STALE: covered source differs from {sync} (exit 2).")
        for path in paths:
            print("  " + path)
        return 2
    print(f"in sync with {sync}; reviewed source sites and coverage are present")
    return 0


try:
    sys.exit(main())
except (ValueError, OSError, subprocess.CalledProcessError) as error:
    print(f"ERROR: source sync check: {error}", file=sys.stderr)
    sys.exit(1)
