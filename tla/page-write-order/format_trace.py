#!/usr/bin/env python3
"""Print a TLC result from tlc.log as a short sequence of protocol steps."""

import re
import sys

STEPS = {
    "Initial": "init",
    "RoomEdit": "room: a user types",
    "FlushStart": "room: debounced flush (or retry) starts",
    "RetryDropped": "room: closed, retry dropped",
    "FlushLock": "room: SELECT ... FOR UPDATE",
    "FlushCommit": "room: merge, body + snapshot COMMIT (or refused: page deleted)",
    "FlushSnap": "room: snapshot stored after the body",
    "FlushFail": "room: flush transaction fails (ROLLBACK)",
    "BodyStart": "request starts (put / mcp / restore)",
    "BodyLock": "SELECT ... FOR UPDATE",
    "BodyCommit": "body, snapshot, version COMMIT (or 404: deleted)",
    "TakeFirst": "takes its first lock (starts)",
    "TakeSecond": "takes its second lock",
    "StructCommit": "delete or restore from trash COMMIT",
    "MoveAbort": "move: page deleted, 404",
    "MoveCommit": "move: node path, rev, version COMMIT",
    "TimerFires": "90 s timer: version of the committed body",
    "Tick": "time passes",
    "RoomIdleClose": "room: last tab leaves, the idle room closes",
    "RoomOpenLoad": "room: a tab opens the page, the room loads",
    "LookupFail": "room: page lookup fails; snapshot-only store, ydoc_ahead",
    "ShutdownStore": "shutdown: budget out; snapshot-only store, ydoc_ahead; process ends",
    "RoomApply": "room: applies the committed replace",
    "LateAuthzEvent": "authorization event commits in a second transaction",
    "PutLock": "child PUT: SELECT ... FOR UPDATE",
    "PutCommit": "child PUT: body, rev COMMIT",
    "Start": "move / delete of the parent joins the authz tail",
    "LockRow": "move / delete: locks a row of the subtree",
    "SubtreeCommit": "move / delete: subtree COMMIT",
    "LateVersion": "explicit version inserted after the commit",
    "Finished": "all writers idle",
}

log = open(sys.argv[1], encoding="utf-8").read()

if "Model checking completed. No error has been found." in log:
    states = re.findall(r"([\d,]+) distinct states found", log)
    print(f"PASS: no violation ({states[-1] if states else '?'} distinct states)")
    sys.exit(0)

head = re.search(r"Error: (.*)", log)
print("FAIL: " + (head.group(1) if head else "TLC did not finish; see the log"))
ACTOR_STEPS = {"BodyLock", "BodyCommit", "TakeFirst", "TakeSecond", "StructCommit"}


def pcs(block):
    m = re.search(r"/\\ pc = \[(.*?)\]", block, re.S)
    return dict(re.findall(r'(\w+) \|-> "(\w+)"', m.group(1))) if m else {}


last = None
prev = {}
for block in re.split(r"\n(?=State \d+:|Back to state)", log):
    m = re.match(r"State (\d+): <(\w+)", block)
    if m:
        now = pcs(block)
        who = [a for a in now if prev.get(a) != now[a]] if m.group(2) in ACTOR_STEPS else []
        label = (who[0] + ": " if who else "") + STEPS.get(m.group(2), m.group(2))
        print(f"  {m.group(1):>2}. {label}")
        prev = now
        last = block
    elif block.startswith("Back to state"):
        print("  -> " + block.splitlines()[0].strip() + " (loops forever)")
if last:
    for var in ("pgBody", "pgRev", "pgDel", "pgLoc", "versions", "pc"):
        v = re.search(rf"/\\ {var} = (.*)", last)
        if v:
            print(f"  final {var} = {v.group(1).strip()}")
sys.exit(1)
