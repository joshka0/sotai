# Run the Bedrock layers 1 and 2 gate

Use Node 24.13.0 or newer, Docker Compose, and a clean task worktree.
The runner refuses an existing `.env`, `data/`, or occupied fixture port.
It uses ports 5320, 5820, 6720, 8320 and 8321 on loopback only.

```sh
sfw npm ci --ignore-scripts --no-audit --no-fund
node_modules/.bin/tsrs -p e2e/assistant-bedrock/tsconfig.json --noEmit
npm run gate:assistant-bedrock
```

For one design row or a comma-separated set, use `--only`:

```sh
npm run gate:assistant-bedrock -- --only P01,L03,A07
npm run gate:assistant-bedrock -- --only L03.malformed
```

Read [CONTRACT.md](CONTRACT.md) before implementation.
Use [FAILURE-LIST.md](FAILURE-LIST.md) to see the covered and deferred boundaries.
The product implementer must not edit these checks.

Each invocation writes `artifacts/<run>/results.json`.
Read `totals`, `results`, `cleanupDone` and `dataAbsent` from that file.
Exit 0 means every selected case passed. Any other result exits 1.
`PREREQUISITE-RED` means the named product capability is absent.
`HARNESS_ERROR` means the run cannot judge the product.

The simulator self-check uses the exact test SDK pin `3.1115.0`, released on
2026-08-20. All pre-existing lockfile entries stay unchanged.
The self-check sends two neutral local SDK requests and checks both CRCs with
the independent Smithy decoder. It also checks the external-connection,
Cursor-import and child-process guards. Product cases then use the real app.

No AWS profile, vault credential or live model is needed. The runner passes an
explicit environment to its child and never inherits the operator's AWS keys.
The HTTP/2 Bedrock simulator and HTTP/1 credential fixture are loopback services.
Production endpoint overrides must fail before a prompt is sent.

The runner keeps its private stack until all selected cases finish. It then
stops its recorded server PID, removes its Compose project and disposable data,
and verifies resource absence. It preserves the receipts. Remove the dependency
tree installed for authoring after the final checks. Do not remove this supplied
worktree or its evidence while the coordinator still needs it.


## Layer 3

The gate also checks observed Cursor/Bedrock discovery, remaining reads, skills,
reports, Agent writes and public Ask. `--only A20,A21,A25,A26,A23,U10,U11,U12`
selects the main layer 3 groups. Read the layer 3 choices in CONTRACT.md.

For concurrent product work, run a committed `git archive` copy. Give it a
`bedrock-gate-archive.json` manifest with `source`, `main` and `productDiff` from
that revision. Symlink the existing `node_modules` directory. Set
`BEDROCK_GATE_PORT_OFFSET=10000` for an independent port set. Save the archive
command and source identity with the receipt. Copy receipts back before you
remove your scratch copy. Never copy uncommitted product files into a run.

## Resume an environment-limited invocation

Keep the 600-second startup and 60-minute invocation budgets unchanged. If the
invocation budget expires, retain its raw receipt and uptime. Rerun only its
unexecuted case IDs on the same committed archive. The raw runner labels those
rows `HARNESS_ERROR`, with `attempts:0` and the exact invocation-budget error.
They do not establish a product failure.

Create an index after each resumed run:

```sh
node e2e/assistant-bedrock/merge-receipts.mjs merged.json first/results.json next/results.json
```

The index preserves each raw receipt hash and its original totals. It classifies
only the exact zero-attempt budget rows as `ENVIRONMENT-LIMITED`. It uses the
later executed result for each such case. It refuses different source revisions,
gate hashes, dependency hashes or duplicate executed cases. Other setup, cleanup
and case errors stay `HARNESS_ERROR`. `checksComplete:true` requires a judged
result for every selected case and zero remaining harness errors.

The committed `results.json` is a historical baseline index. Its `caseFiles`
array links case records grouped by gate area, with counts and SHA256 hashes.
Each case row identifies its raw source receipt. Raw invocation receipts keep
their original flat `results` array; the merge tool reads those raw receipts.
