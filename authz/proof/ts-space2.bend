import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/allocation.bend as A
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./ni-lib.bend as NL
import ./ni-lib2.bend as NL2
import ./ts-lib.bend as TS
import ./ts-frame.bend as TF
import ./ts-space.bend as TSp

def tz(b11: Bool, b12: Bool, +xs: List<&2, T.Fact>, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, eb11: {Nat.is_eq(F.relation_code(r), 11n) == b11 : Bool}, eb12: {Nat.is_eq(F.relation_code(r), 12n) == b12 : Bool}, okh: {NL.ok(A.next_id(xs), T.Fact{r, o, s, v}) == True{} : Bool}, tsh: {TS.tsok(xs, T.Fact{r, o, s, v}) == True{} : Bool}) -> {TS.tsok(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Fact{r, o, s, v}) == True{} : Bool}:
  match b11 b12:
    case True{} _:
      +e11 = eb11
      TSp.tz_hit(xs, r, o, s, v, NL2.nm_t(NL.NC(), F.relation_code(r), 11n, N.eq_of_is_eq(F.relation_code(r), 11n, e11), {==}), L.or_true_l(Nat.is_eq(F.relation_code(r), 11n), Nat.is_eq(F.relation_code(r), 12n), e11), okh, tsh)
    case False{} True{}:
      +e12 = eb12
      TSp.tz_hit(xs, r, o, s, v, NL2.nm_t(NL.NC(), F.relation_code(r), 12n, N.eq_of_is_eq(F.relation_code(r), 12n, e12), {==}), L.or_true_r2(Nat.is_eq(F.relation_code(r), 11n), Nat.is_eq(F.relation_code(r), 12n), e12), okh, tsh)
    case False{} False{}:
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 11n), False{}, eb11) : {Bool.not(_ || Nat.is_eq(F.relation_code(r), 12n)) || Bool.not(F.exists(F.field(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Space{}, o))) == True{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 12n), False{}, eb12) : {Bool.not(False{} || _) || Bool.not(F.exists(F.field(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Space{}, o))) == True{} : Bool}
      {==}

def ts_xz(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, a: {NL.allr(A.next_id(xs), scan) == True{} : Bool}, e: {TS.ts(scan, xs) == True{} : Bool}) -> {TS.ts(scan, F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n})) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +a2 = a
      +e2 = e
      Ox.and_true(TS.tsok(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Fact{r, o, s, v}), TS.ts(t, F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n})), tz(Nat.is_eq(F.relation_code(r), 11n), Nat.is_eq(F.relation_code(r), 12n), xs, r, o, s, v, {==}, {==}, L.and_l(NL.ok(A.next_id(xs), T.Fact{r, o, s, v}), NL.allr(A.next_id(xs), t), a2), L.and_l(TS.tsok(xs, T.Fact{r, o, s, v}), TS.ts(t, xs), e2)), ts_xz(t, xs, L.and_r(NL.ok(A.next_id(xs), T.Fact{r, o, s, v}), NL.allr(A.next_id(xs), t), a2), L.and_r(TS.tsok(xs, T.Fact{r, o, s, v}), TS.ts(t, xs), e2)))

# A new space id is not yet a folder or page.
def ts_space(+xs: List<&2, T.Fact>, +owner: Maybe<&2, Nat>, a: {NL.NI(xs) == True{} : Bool}, +e: {TS.ts(xs, xs) == True{} : Bool}) -> {TS.ts(M.manager_grant(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), owner, A.next_id(xs), False{}), M.manager_grant(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), owner, A.next_id(xs), False{})) == True{} : Bool}:
  TF.ts_frame(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), M.manager_grant(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), owner, A.next_id(xs), False{}), PG.proj_manager_grant(TF.TC(), F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), owner, A.next_id(xs), False{}, {==}, {==}, {==}, {==}), TS.ts_put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), {==}, TS.ts_put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), {==}, ts_xz(xs, xs, a, e))))
