import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/allocation.bend as A
import ../kernel/mutations.bend as M
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj-grants.bend as PG
import ./ni-lib.bend as NL
import ./ni-lib2.bend as NL2
import ./ts-frame.bend as TF
import ./cu-lib.bend as CL
import ./cu-lib2.bend as CL2
import ./cu-gone.bend as CG
import ./cu-frame.bend as CF

def ne0(n: Nat, e: {Nat.is_ge(n, 1n) == True{} : Bool}) -> {Nat.is_eq(n, 0n) == False{} : Bool}:
  match n:
    case 0n:
      L.absurd_ft({Nat.is_eq(0n, 0n) == False{} : Bool}, e)
    case 1n+p:
      {==}

def nl2(+xs: List<&2, T.Fact>, +g1: T.Fact, +g2: T.Fact, +x: Nat, e: {V.listed(V.candidates(xs), x) == False{} : Bool}) -> {V.listed(V.candidates(F.remove(F.remove(xs, g1), g2)), x) == False{} : Bool}:
  CL.nl_rm(F.remove(xs, g1), g2, x, CL.nl_rm(xs, g1, x, e))

# A fresh nonzero id heads the candidates of what is left.
def cu_new(+xs: List<&2, T.Fact>, +n: Nat, +g1: T.Fact, +g2: T.Fact, n0: {Nat.is_eq(n, 0n) == False{} : Bool}, fresh: {V.listed(V.candidates(xs), n) == False{} : Bool}, e: {CL.CU(xs) == True{} : Bool}) -> {S.unique_ids(0n <> n <> V.candidates(F.remove(F.remove(xs, g1), g2))) == True{} : Bool}:
  +e2 = e
  Ox.and_true(Bool.not(Nat.is_eq(n, 0n) || V.listed(V.candidates(F.remove(F.remove(xs, g1), g2)), 0n)), Bool.not(V.listed(V.candidates(F.remove(F.remove(xs, g1), g2)), n)) && S.unique_ids(V.candidates(F.remove(F.remove(xs, g1), g2))), L.not_false(Nat.is_eq(n, 0n) || V.listed(V.candidates(F.remove(F.remove(xs, g1), g2)), 0n), Ox.or_false(Nat.is_eq(n, 0n), V.listed(V.candidates(F.remove(F.remove(xs, g1), g2)), 0n), n0, nl2(xs, g1, g2, 0n, L.not_true(V.listed(V.candidates(xs), 0n), L.and_l(Bool.not(V.listed(V.candidates(xs), 0n)), S.unique_ids(V.candidates(xs)), e2))))), Ox.and_true(Bool.not(V.listed(V.candidates(F.remove(F.remove(xs, g1), g2)), n)), S.unique_ids(V.candidates(F.remove(F.remove(xs, g1), g2))), L.not_false(V.listed(V.candidates(F.remove(F.remove(xs, g1), g2)), n), nl2(xs, g1, g2, n, fresh)), CL.un_rm(F.remove(xs, g1), g2, CL.un_rm(xs, g1, L.and_r(Bool.not(V.listed(V.candidates(xs), 0n)), S.unique_ids(V.candidates(xs)), e2)))))

def cu_folder(+xs: List<&2, T.Fact>, +p: Nat, ni: {NL.NI(xs) == True{} : Bool}, e: {CL.CU(xs) == True{} : Bool}) -> {CL.CU(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Folder{}, A.next_id(xs), p, 0n})) == True{} : Bool}:
  cu_new(xs, A.next_id(xs), T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, ne0(A.next_id(xs), NL2.nid_ge1(xs)), CL2.nl_bound(A.next_id(xs), xs, ni), e)

def cu_page(+xs: List<&2, T.Fact>, +p: Nat, ni: {NL.NI(xs) == True{} : Bool}, e: {CL.CU(xs) == True{} : Bool}) -> {CL.CU(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Page{}, A.next_id(xs), p, 0n})) == True{} : Bool}:
  cu_new(xs, A.next_id(xs), T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, T.Fact{T.Page{}, A.next_id(xs), p, 0n}, ne0(A.next_id(xs), NL2.nid_ge1(xs)), CL2.nl_bound(A.next_id(xs), xs, ni), e)

def cu_space(+xs: List<&2, T.Fact>, +owner: Maybe<&2, Nat>, ni: {NL.NI(xs) == True{} : Bool}, e: {CL.CU(xs) == True{} : Bool}) -> {CL.CU(M.manager_grant(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), owner, A.next_id(xs), False{})) == True{} : Bool}:
  CF.cu_frame(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), M.manager_grant(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), owner, A.next_id(xs), False{}), PG.proj_manager_grant(TF.TC(), F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), owner, A.next_id(xs), False{}, {==}, {==}, {==}, {==}), cu_new(xs, A.next_id(xs), T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, ne0(A.next_id(xs), NL2.nid_ge1(xs)), CL2.nl_bound(A.next_id(xs), xs, ni), e))

def core_mv(+xs: List<&2, T.Fact>, +rel: T.Relation, +r: Nat, inr: {CL.rg(rel) == True{} : Bool}, n0: {Nat.is_eq(r, 0n) == False{} : Bool}, ex: {F.exists(F.field(xs, rel, r)) == True{} : Bool}, e: {CL.CU(xs) == True{} : Bool}) -> {S.unique_ids(0n <> r <> V.candidates(F.drop_field(xs, rel, r))) == True{} : Bool}:
  +e2 = e
  +uq = L.and_r(Bool.not(V.listed(V.candidates(xs), 0n)), S.unique_ids(V.candidates(xs)), e2)
  Ox.and_true(Bool.not(Nat.is_eq(r, 0n) || V.listed(V.candidates(F.drop_field(xs, rel, r)), 0n)), Bool.not(V.listed(V.candidates(F.drop_field(xs, rel, r)), r)) && S.unique_ids(V.candidates(F.drop_field(xs, rel, r))), L.not_false(Nat.is_eq(r, 0n) || V.listed(V.candidates(F.drop_field(xs, rel, r)), 0n), Ox.or_false(Nat.is_eq(r, 0n), V.listed(V.candidates(F.drop_field(xs, rel, r)), 0n), n0, CL.nl_df(xs, rel, r, 0n, L.not_true(V.listed(V.candidates(xs), 0n), L.and_l(Bool.not(V.listed(V.candidates(xs), 0n)), S.unique_ids(V.candidates(xs)), e2))))), Ox.and_true(Bool.not(V.listed(V.candidates(F.drop_field(xs, rel, r)), r)), S.unique_ids(V.candidates(F.drop_field(xs, rel, r))), L.not_false(V.listed(V.candidates(F.drop_field(xs, rel, r)), r), CG.gone(xs, rel, r, uq, ex, inr)), CL.un_df(xs, rel, r, uq)))

def mvk(b1: Bool, b2: Bool, b3: Bool, b4: Bool, +xs: List<&2, T.Fact>, +r: Nat, +d: Nat, eb1: {Nat.is_eq(r, 0n) == b1 : Bool}, eb3: {F.exists(F.field(xs, T.Folder{}, r)) == b3 : Bool}, eb4: {F.exists(F.field(xs, T.Page{}, r)) == b4 : Bool}, k: {Nat.is_ge(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == True{} : Bool}, e: {CL.CU(xs) == True{} : Bool}) -> {CL.CU(F.set_field(xs, Bool.pick(T.Relation, Nat.is_eq(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n), T.Folder{}, T.Page{}), r, d, 0n)) == True{} : Bool}:
  match b1 b2 b3 b4:
    case True{} _ _ _:
      L.absurd_ft({CL.CU(F.set_field(xs, T.Page{}, r, d, 0n)) == True{} : Bool}, k)
    case False{} True{} _ _:
      L.absurd_ft({CL.CU(F.set_field(xs, T.Page{}, r, d, 0n)) == True{} : Bool}, k)
    case False{} False{} True{} _:
      core_mv(xs, T.Folder{}, r, {==}, eb1, eb3, e)
    case False{} False{} False{} True{}:
      core_mv(xs, T.Page{}, r, {==}, eb1, eb4, e)
    case False{} False{} False{} False{}:
      L.absurd_ft({CL.CU(F.set_field(xs, T.Page{}, r, d, 0n)) == True{} : Bool}, k)
