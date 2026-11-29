#!/usr/bin/env python3
"""Run advisory source faults against the real binding, in a private copy."""
from contextlib import redirect_stdout
import io
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

from bindings import read_bindings, source_files


def check(repo, coverage):
    with redirect_stdout(io.StringIO()):
        return read_bindings(repo, coverage)


def main():
    repo, skill = map(Path, sys.argv[1:])
    coverage = re.findall(r"^- `([^`]+)`", skill.read_text().split("<!-- coverage:start -->", 1)[1].split("<!-- coverage:end -->", 1)[0], re.M)
    values = check(repo, coverage)
    if values is None:
        raise ValueError("source binding control is stale")
    with TemporaryDirectory(prefix="mcp-advisory-mutants-") as scratch:
        root = Path(scratch)
        for source in source_files(repo):
            target = root / source.relative_to(repo)
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(source.read_bytes())
        subprocess.run(["git", "init", "-q", str(root)], check=True)
        subprocess.run(["git", "-C", str(root), "add", "--", "server", "shared", "db"], check=True)
        if check(root, coverage) != values:
            raise ValueError("copied source binding control differs")
        caught = 0
        for source, constant in (
            ("server/taskReminders/scanner.ts", "SCAN_LOCK_NAMESPACE"),
            ("server/entraSync/runStore.ts", "SYNC_LOCK_NAMESPACE"),
        ):
            path = root / source
            original = path.read_text()
            for target in ("uploadAdvisoryNamespace", "slotAdvisoryNamespace"):
                changed, count = re.subn(rf"^const {constant} = \d+;$", f"const {constant} = {values[target]};", original, flags=re.M)
                if count != 1:
                    raise ValueError(f"missing unique mutant site: {source}")
                path.write_text(changed)
                try:
                    check(root, coverage)
                except ValueError as error:
                    if str(error) != "advisory namespace collision":
                        raise
                    caught += 1
                    print(f"caught   source-{constant.lower()}-{target} ({error})")
                else:
                    raise ValueError(f"MISSED source-{constant}-{target}")
                finally:
                    path.write_text(original)
        if check(root, coverage) != values:
            raise ValueError("restored source binding control differs")
        print(f"caught {caught}/4 advisory source mutants; original and restored controls pass")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        print(f"binding mutant error: {error}", file=sys.stderr)
        sys.exit(1)
