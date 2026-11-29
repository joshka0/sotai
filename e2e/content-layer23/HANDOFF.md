# Content layers 2 and 3 gate handoff

The gate is on `feat/content-gates`. This follow-up merges and tests product
`6c440d700aaba6f3035d4441ac2e29da3174f67d` at merge `069beb0`. The earlier
`5ab6421` checkpoint was tested before that branch advanced. The gate author
made no direct product edits. No commit was pushed.

Read [GATE-REPORT.md](GATE-REPORT.md) for the focused commands, first failures,
setup refusals and evidence limits. [README.md](README.md) lists all 11 removed
baseline routes, the amended checks and the layer 1 carry-over table.

Amendment `3bbc444` removes the canvas creation, missing vault inventory,
folder-API and startup-work parked scenarios. N3 checks canvas handling too.
N4 tests the route inventory at `486e15c`. B9 uses a parent page with a PDF
child and a relative image; only single files are duplicated/copied. T3
keeps migration admission. Content has a 20-minute cap; regressions have
60 minutes. The content catalogue has 81 scenarios and regressions have 10.

Only focused invocations run in this follow-up. The original full runs at
`486e15c` remain historical evidence. N1/N3/N4 are RED because the removed
storage behavior and routes still exist. File B9 operations retain bytes,
then fail the S3 blob check. Parent B9 loses its tree image at the new path
after move; later stages do not run. T3 passes. No product fix is made here.

Offline-ids case 16 is the only edited existing-gate case. It creates a
board offline after loading the editor online, then checks the server id in
its payload, tree navigation, URL and reopened board. The first run and a
later port refusal stay in the report. The first interrupted native run
left an owned server and data; both were removed after ownership checks.
Another agent's port owners were left alone.

The corrected board-id case 16 passes on `6c440d7`. The full offline-id
run is RED on unchanged case 03: 16 pass, one fail. Its native receipt is
complete and records successful cleanup. Keep that failure; do not weaken it.

R2 retains the runtime reporter path fixed in `dfba1d7`. It requires both
JSON receipts before it judges zero allowed failures. R2 completes on
`6c440d7`: 5,402 tests pass, three assertions fail, five are skipped, and the runtime receipt has no errors. The reporter-path fix
is verified. Read GATE-REPORT.md for the exact failures and final cleanup.

The mirror-free model's earlier six instances and 18 caught mutants are in
[MODEL-REPORT.md](MODEL-REPORT.md). The merged implementer has rebound the
verify skill to `cb8c36a`; this follow-up does not rerun R4 or edit bindings.
R3 still needs the contract's independent reviewer. N3's computed imports
and extra production entry points also need review.

All final focused invocations have zero harness errors. Type checks pass
with tsrs. Services, synthetic data, the client build and the temporary
dependency link are removed. Required ignored receipts remain; read the
final `wt done` output in `artifacts/amendment-wt-done.txt`.
