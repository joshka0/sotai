# Run the artifact lifecycle checks


Use Node 24 or later, Java 21 or later, Docker, and the repository's installed dependencies.
Install the existing isolated tools through Socket Firewall:

```sh
sfw npm ci --prefix quint/state-machines --ignore-scripts --no-audit --no-fund
python3 quint/artifact-gc/run-local.py
```

To reuse your own disposable PostgreSQL instance:

```sh
export DATABASE_URL='<your disposable PostgreSQL URL>'
sh quint/artifact-gc/run.sh
```

Run only one trace:

```sh
sh quint/artifact-gc/build.sh
node quint/artifact-gc/replay.mjs ConcurrentReplay
```

`build.sh` emits the server with `tsrs`, copies migrations and static runtime assets, and copies the index worker entrypoint.
Production loads that worker as TypeScript through its existing `tsx` shell. Lifecycle functions and source plants run emitted JavaScript.
No product source is replaced by a test implementation. Indexing, HTTP authorization, browser behavior, and container deployment are not proof claims.

TLC runs sequentially with two workers and a 2 GiB heap. `JAVA_TOOL_OPTIONS` also caps Java's active processor count at two.
`ARTIFACT_OUT` chooses the log directory; its default is `artifact-quint-evidence` under the system temporary directory.
The replay prints its fresh ITF trace directory. `evidence/` holds portable receipts and retained counterexample traces.

Do not run a plant while another build or replay uses this snapshot.
When you use a remote snapshot, copy `server`, `shared`, `db`, `themes`, `web`, the package files, and TypeScript configuration files.
Install that snapshot's locked dependencies through `sfw` before you build.

The disposable runner probes SQL over TCP until a 60-second deadline. The image init socket does not count as ready.

When you save replay stdout beside model logs, prefix its filename with `native-`.
Model logs use scenario names; the prefix prevents a TLC run from replacing native evidence.
