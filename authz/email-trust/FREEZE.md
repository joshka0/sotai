# Email-trust freeze receipt

This receipt describes the freeze-time hand-off. Subsequently, pipit proved
all 33 laws at `051860e9` (`email-trust/kernel-proven-1` after local audit), and `e2e/email-trust/VERIFICATION.md` records the
native binding and build receipts. Both verified-email native heads now
reject the empty-domain counterexample recorded below. Frozen files remain
unchanged.

Operator approval was relayed by parent ibis on 2026-11-10, after the
parent-arranged Claude cross-family re-review of `a7b8b199` returned CLEAN.
The original candidate `3c1aa219` required changes; `a7b8b199` is the approved
revision. The parent owns the external review receipt.

The annotated local tag `email-trust/spec-frozen-1` pins
`a7b8b199ba442afa676f3fed3382c8c51fb8543a`. This tag scopes the Bend skill's
`spec-frozen-<n>` convention to the independent email-trust kernel. It does
not replace or amend the existing authorization kernel's freeze/proof tags.
Nothing was pushed.

The following Git blobs are frozen together:

| File under `authz/email-trust/` | Git blob |
| --- | --- |
| `Kernel.bend` | `49e0077c77944dbe0caad1ad209e3aa5532327d6` |
| `LAWS.bend` | `48decd83769eb2a8d45ab02813142f8837466d98` |
| `LAWS-READING.md` | `bad681cba670447d852f720a20a04150202dbf00` |

The reading retains its historical candidate status at the approved commit;
this receipt records the subsequent operator approval without modifying the
approved packet. The 33 laws are open. No proof or mathematical validity is
claimed by freezing them.

## Prover hand-off

The parent must start a prover from another model family. Starting one here
would require delegation, which the parent directed this worker to report
as blocked. No prover was launched and no proof file was written.

The prover may add `PROOF.bend` and `proof/` helpers, and must not edit frozen
files. Use one Bend process at a time, with no parallel proof workers or
built evaluator processes. Compare frozen blobs against the tag. Prove each
of the 33 laws with its matching `def Laws.*`, leaving no open claims,
unsafe definitions, holes or trust. Run the skill's full proof audit and
`bend authz/email-trust/PROOF.bend`; attempt `--verdict` as directed by the
skill, recording any Bend defect separately. Never commit a partial proof.
The operator approves the later scoped `kernel-proven-<n>` tag.

The closed evaluator remains in `scripts/check-closed.bend` with its runner
`scripts/check-closed.mjs`. The freeze checks ran serially on this Linux
aarch64 Workspace with Bend 2.0.39:

- Definitions check: exit 0. This checks definitions, not the open laws.
- `node authz/email-trust/scripts/check-closed.mjs`: exit 0,
  `49 CLOSED CASES PASS`.
- Laws check: exit 1, exactly `33 TODOs found`, as expected before proving.

## Remaining A71 work

The native differential binding and planted-bug check wait for a valid proof
gate. Fold email/value/domain case-insensitively; lowercase only the Graph
user id; assert non-negative integer milliseconds. In particular, native
`graphEmailMatch` preserves the raw matched mail/UPN value, so case-fold that
output before comparing it to the model's canonical email value.

The previously recorded counterexample remains unresolved: matching Graph
proof for `alex@` with an empty domain is accepted by the native unit and
rejected by the frozen model. Do not change the oracle to accommodate this,
and do not silently exclude it from generated inputs. Report it to the
parent before claiming a passing differential gate. Native code is unchanged.

A71 remains TODO. The Quint/TLC refresh protocol, replay and independent
stale-completion mutant also remain outstanding; this receipt claims none
of those obligations.
