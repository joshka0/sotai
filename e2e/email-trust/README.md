# A71 email-trust differential gate

This gate binds all four exports of
`server/authorization/emailTrustDecision.pure.ts` to the reviewed, frozen
Bend model in `authz/email-trust/Kernel.bend`, with pipit's cross-family
proofs from `051860e9`. It runs without PostgreSQL, Redis or a server.

```sh
npm run gate:email-trust
npm run gate:email-trust -- --plant-bug
node_modules/.bin/tsrs -p e2e/email-trust/tsconfig.json --noEmit
```

To bind another checkout's native implementation, pass
`--native /absolute/checkout/server/authorization/emailTrustDecision.pure.ts`,
or set `SHARE_NODE_ROOT` to that checkout. The ordinary A71 case in
`verified-masking.case.ts` runs this same differential function using the
sharing suite's selected checkout. Its normal suite command is:

```sh
npm run gate:share-node -- verified-masking -t A71
```

The gate verifies the frozen/proven file hashes in `proven.json`, requires
Bend 2.0.39, checks that every law has exactly one matching proof and that
proof code contains no escape, then executes `bend PROOF.bend` and requires
its successful verdict. Only after that check completes does it compile the
kernel to a temporary JavaScript ES module. It runs exactly one Bend process
at a time; the scratch-mutant and restored-native comparisons reuse that
same proven oracle and case corpus. A changed frozen or proof file fails
before comparison. The main authorization kernel and its pins are unchanged.

`cases.ts` contains independent boundary controls and 1,000 deterministic
generated inputs per public export (seed 20261110), including 200 varied
valid inputs per export rather than relying only on fixed positive controls. Cases cover the inclusive
24-hour boundary, the next millisecond, future proofs, both sources, absent
fields, all identity bindings, tenants, full domains, Unicode/case, provider
conversion, Graph mail/UPN/tie selection, each backfill refusal, and both
publication fences. Positive controls forbid deny-all implementations.
Native input mutation and unequal outputs fail with the seed, function,
case and complete neutral input.

The adapter folds email, Graph attribute values and domains. It lowercases
only the Graph user's object id; binding/proof object ids and other identity
strings stay exact. Every timestamp must be a non-negative safe integer.
Graph match comparisons case-fold the returned `value`, since native code
returns the original Graph string and the model returns the canonical email.
No native policy helper is used to construct the oracle input.

`--plant-bug` copies only the native pure module to a temporary directory,
changes `age <= 86_400_000` to `age < 86_400_000`, requires a differential
failure on `24 hours exactly`, deletes the scratch edit and reruns the
unchanged native implementation. A surviving mutant fails the command.
`artifacts/report.json` records comparisons, positive counts, native hash,
proof/spec pins, proof output and the mutant/restored result. It is ignored;
reviewed receipts belong in `VERIFICATION.md`.

The optional stronger `--verdict` check was attempted in this Workspace but
could not build BendTT because Lean v4.34.0 was absent. The plain gate passes;
this is an infrastructure limitation, not a passing mathematical-kernel
receipt. No tool was installed or upgraded.

A71's pure-model obligation is executable here. The concurrent refresh
Quint/TLC model, trace replay and stale-completion mutant are separate
obligations; passing this test does not claim they have been discharged.
