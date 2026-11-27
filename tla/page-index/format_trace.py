#!/usr/bin/env python3
"""Print a TLC result of the page index model as a short list of steps.

Usage: format_trace.py <tlc.log>. Exit 0 when TLC found no error, else 1.
"""

import re
import sys

STEPS = {
    "WStart": "content tx: connect",
    "WLockC": "content tx: SELECT page_content FOR UPDATE",
    "WPoolRead": "content tx: query() takes a second pool connection",
    "WCommit": "content tx: body, rev COMMIT",
    "MRead": "index: read the committed body",
    "MReadFm": "index: read the committed front matter",
    "MStamp": "index: UPDATE pages_index title, search text",
    "MP1Begin": "index phase 1: BEGIN",
    "MP1LockI": "index phase 1: pages_index FOR NO KEY UPDATE",
    "MP1LockL": "index phase 1: DELETE own link rows",
    "MP1Commit": "index phase 1: rows, front matter COMMIT",
    "MResRead": "resolve: statement snapshot of targets and headings",
    "MResLock": "resolve: locks link rows",
    "MResWrite": "resolve: link kinds and fragments written",
    "DStampDirect": "save stamps its own title after commit",
    "DRead": "index writer: read body and rev",
    "DBegin": "index writer: BEGIN",
    "DLockC": "index writer: page_content row lock",
    "DLockI": "index writer: pages_index row lock",
    "DCheck": "index writer: compare rev and indexed_rev",
    "DGen": "index writer: read space generation",
    "DTargets": "index writer: read link targets",
    "DKeyShare": "index writer: targets FOR KEY SHARE NOWAIT (or roll back)",
    "DLockL": "index writer: DELETE own link rows",
    "DFk": "index writer: INSERT links, foreign key waits for KEY SHARE",
    "DCommit": "index writer: rows, indexed_rev COMMIT",
    "DlStart": "delete: authz tx BEGIN",
    "DlLockC": "delete: content row lock",
    "DlLockI": "delete: DELETE FROM pages_index (FOR UPDATE)",
    "DlSetNull": "delete: ON DELETE SET NULL locks a source's link rows",
    "DlCommit": "delete: COMMIT",
    "ROne": "reader: metadata in one snapshot",
    "RTitle": "reader: title statement",
    "RMeta": "reader: headings statement",
    "RFm": "reader: front matter statement",
    "SPick": "sweeper: picks a dirty page",
    "MvStart": "rename: authz tx BEGIN",
    "MvLockCa": "rename: moved page content lock",
    "MvLockIa": "rename: moved page pages_index lock",
    "MvLockCs": "rename: link source content lock",
    "MvLockIs": "rename: link source pages_index lock (in-tx index)",
    "MvLockLs": "rename: link source link rows (in-tx index)",
    "MvResLock": "rename: resolveSpaceLinks locks link rows",
    "MvCommit": "rename: COMMIT",
    "PgAbort": "Postgres aborts a deadlocked transaction",
    "Fail": "index step fails (logged)",
    "Finished": "all work done",
}

SHOWN = ("pc", "rev", "ixRev", "ixText", "ixMeta", "ixFm", "lnk", "lnkGen", "frg",
         "pathVer", "gen", "lockC", "lockI", "lockL", "conns", "fails", "aborts", "ext")


def values(block: str) -> dict:
    """The shown variables of one TLC state, by name."""
    out = {}
    for name in SHOWN:
        v = re.search(rf"^/\\ {name} = (.*)$", block, re.M)
        if v:
            out[name] = v.group(1).strip()
    return out


def main() -> int:
    log = open(sys.argv[1], encoding="utf-8").read()
    if "Model checking completed. No error has been found." in log:
        states = re.findall(r"([\d,]+) distinct states found", log)
        print(f"PASS: no violation ({states[-1] if states else '?'} distinct states)")
        return 0
    head = re.search(r"Error: (.*)", log)
    print("FAIL: " + (head.group(1) if head else "TLC did not finish; see the log"))
    prev: dict = {}
    for block in re.split(r"\n(?=State \d+:|Back to state)", log):
        m = re.match(r"State (\d+): <(\w+)", block)
        if m:
            now = values(block)
            label = "initial state" if m.group(2) == "Initial" else STEPS.get(m.group(2), m.group(2))
            print(f"{m.group(1):>3}. {label}")
            for name, value in now.items():
                if prev.get(name) != value:
                    print(f"       {name} = {value}")
            prev = now
        elif block.startswith("Back to state"):
            print("     " + block.splitlines()[0] + " (the behavior repeats from there)")
        elif "Stuttering" in block:
            print("     stuttering: nothing else happens")
    return 1


if __name__ == "__main__":
    sys.exit(main())
