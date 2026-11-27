## A71 pure-model binding

The local email-trust model is frozen at `a7b8b199` under
`email-trust/spec-frozen-1`; Claude prover pipit supplied all 33 proofs at
`051860e9` (local audited tag `email-trust/kernel-proven-1`). The binding is `e2e/email-trust`, invoked by the real A71 case
and `npm run gate:email-trust`. The exact frozen/proven hashes are pinned
in `proven.json`, and each gate run rechecks the proof before compiling the
model. Original authorization definitions/laws and proof pins are unchanged.

The tested native bases are main `4b38f917` and React `0cb561f5`. Both contain
the parent's empty-domain refusal fix, resolving the recorded frozen-model
counterexample. Native source is identical on both builds (SHA-256
`ca92e3ae0c656dbc331e2f6eacc72725d9674ea077272bc686fb21500e6b077a`).
This binding changes no native decision logic.

| Build / native base | Differential + proof gate | Scratch mutant / restored native | Real A71 suite case |
| --- | --- | --- | --- |
| Main / `4b38f917` | PASS, 4,063 comparisons, exit 0 | Caught at exactly 24 hours / PASS | PASS, exit 0 |
| React / `0cb561f5` | PASS, 4,063 comparisons, exit 0 | Caught at exactly 24 hours / PASS | PASS, exit 0 |

`verification-main.json` and `verification-react.json` retain the native and
harness hashes, seed, per-export counts, proof verdict and the A71 result.
The selected suite run skips the other eight cases in that file; no full
sharing regression run is claimed by these focused receipts.

The React worktree reused the Workspace dependencies through a temporary
`node_modules` symlink; no dependency or lockfile change was made.

Commands, serially on Linux aarch64, Bend 2.0.39:

```sh
npm run gate:email-trust -- --plant-bug
npm run gate:share-node -- verified-masking -t A71
node_modules/.bin/tsrs -p e2e/email-trust/tsconfig.json --noEmit
node_modules/.bin/tsrs -p tsconfig.sharing-pure.json --noEmit
```

The new gate typecheck and existing sharing-pure typecheck pass on both
builds. The broader sharing-suite typecheck was attempted on main and fails
on the existing missing `jsdom` declaration and consequent unknown DOM types
in `server/theme/assets.ts`; no dependency or unrelated source was changed.
No application build or browser run is claimed for this test-only change.

Each differential run compares 4,063 cases: 1,036 trust, 1,013 Graph match,
1,004 publication fence, 1,010 backfill. There are 200 generated valid inputs
per export as well as independent boundaries and negative combinations.
The case generator and adapter use no native policy helpers. Native raw
Graph matched values are case-folded for comparison to the canonical model;
only Graph user ids are lowercased among identity ids. Time inputs are
asserted non-negative safe integer milliseconds.

The strict-age scratch edit changes `age <= 86_400_000` to
`age < 86_400_000`. The unchanged native implementation passes; that edit
raises `DifferentialMismatch` on `24 hours exactly` (model true, native
false); the temporary edit is deleted and the original passes the same
corpus again. Each receipt records `plantedBug: caught` and `restored: passed`.
No native working-tree edit remains.

The plain proof check exits 0 and prints exactly:

```text
ALL PROOFS CHECK
Use --verdict for mathematical validity.
```

The stronger `--verdict` attempt exits 1 before mathematical checking:
`BendTT infrastructure: the kernel did not build` because Lean v4.34.0 is
not installed (`lean: Executable not found in $PATH: "lean"`). This is an
infrastructure limitation, not a proof rejection. No tool was installed or
upgraded. The frozen files remain byte-identical; all 33 law names have
exactly one `def Laws.*`; proof files have no open holes, unsafe definitions,
trust escapes or new law declarations. The closed evaluator retains its
49 passing controls.

The A71 executable case covers the pure Bend/native obligation only. Its
separate concurrent refresh Quint/TLC model, replay and stale-completion
mutant are not discharged by these results. The strict-age mutant checks
this binding, not the concurrent protocol.
