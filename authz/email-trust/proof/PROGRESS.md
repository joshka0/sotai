# Email-trust proof progress

Status: all 33 laws of the frozen spec `email-trust/spec-frozen-1`
(`a7b8b199`) are proven. There are 0 TODOs. Frozen files are unchanged.

## Layout

- `PROOF.bend` proves each `law X` of `LAWS.bend` with `def Laws.X`. It
  also holds the Graph-match helpers (`pick3`, `ms_*`, `prog_*`,
  `sound_core`, `prog_core`), which name kernel types.
- `proof/lib.bend` imports only Base. It holds the Boolean lemmas, the
  Cmp/Word/U32 lemmas, and string equality: `str_eq_refl`,
  `str_eq_sound` (`String.eq(a, b) == True` implies `a == b`) and
  `str_eq_sym`.

## Notes

- `&&` and `||` associate to the left. Each conjunction lemma states its
  chain unparenthesized, as the kernel and laws write them.
- The proofs of `graph_accepts_exactly_24_hours`,
  `graph_rejects_24_hours_plus_one_ms` and `graph_rejects_future_proof`
  are `{==}`. Most of the time of a check (about 85 s on Linux aarch64,
  Bend 2.0.39) goes to unary comparisons of `86400000n`. An inductive
  lemma variant also checked, but took 4 min 40 s, so it was dropped.
- Graph soundness and progress pass the law's hypothesis once to a helper
  whose parameter is `+`, so that the hypothesis can be used more than once.
