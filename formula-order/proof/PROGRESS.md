# Formula order proof progress

Frozen spec: tag `formula-order-spec-frozen-1`. Gate: `bend formula-order/PROOF.bend` on the dev box.
Check one file: `rsync -a formula-order/ dev:repos/effect-folio-formula-proof/formula-order/ && ssh dev 'cd ~/repos/effect-folio-formula-proof && BEND_NO_TELEMETRY=1 ~/.bend/bin/bend formula-order/proof/<file>.bend'`.

## Laws

Proved: 22 of 22. Open: 0. No law found false.
Gate: `bend formula-order/PROOF.bend` exits 0 and prints `ALL PROOFS CHECK` and `Use --verdict for mathematical validity.` Bend 2.0.39 on the dev box. `--verdict` could not run: the dev box has no `lean`.
The nine closed laws are in `PROOF.bend`. The thirteen universal laws are filled as `def Laws.<name>` in `proof/reachc.bend`, `proof/reachb.bend`, `proof/law-once.bend`, `proof/lawsA.bend` to `proof/lawsF.bend` and `proof/lawsI.bend`. `PROOF.bend` imports each of these files.

## Style rules learned (Bend 2.0.39)

- Mark every Nat, List, Bool and equation parameter and pattern variable `+` (reusable). Use `1n+(+p)` in Nat patterns.
- Function-typed hypotheses are affine. Never use one twice. Do not capture one in two lambdas.
- `L.subst(A, a, b, P, e, p)` moves `p : P(a)` to `P(b)` along `e : {a == b : A}`. Use it instead of `%e : P`.
- `Sigma<&2, &2, A, x => B>` is a Data-kinded dependent pair. Plain `&x: A -> B` is only Type.
- A def must come before its use. No mutual recursion.
- `N.eq_dec` and `D.bool_dec` give case splits on computed Bools. `D.disc_dec` case-splits `K.discover` on its head.

## Helper files (all check)

- `logic.bend`, `nat.bend`, `lists.bend` (has), `sets.bend` (subset, del), `card.bend` (unique, `card_le`).
- `disc.bend`: lemmas on `K.discover` (mono, cover, origin, newor, unique, sub, nnew, nsub).
- `expand.bend`: the same for `K.expand`.

## Layout

- Basics: `logic`, `nat`, `lists`, `lists2`, `sets`, `card`, `revs`, `revs2`, `ff`, `graph`.
- Reachability: `disc`, `expand`, `clo`, `walkc` and `reachc` (completeness); `paths`, `walkb` and `reachb` (soundness with the edge bound); `reachtab` (reach table, transitivity, loop facts).
- Plan: `sched1` to `sched7` (`plan_bundle` is the entry point).
- Run: `run1` to `run3`, `runat1` to `runat5`, `dep`, `dep2`, `lawsG`, `lawsH`.
- Laws: `law-once`, `lawsA` to `lawsF`, `lawsI`.
