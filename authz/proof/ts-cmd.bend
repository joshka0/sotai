import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/allocation.bend as A
import ../kernel/mutations.bend as M
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ni-lib.bend as NL
import ./ni-lib3.bend as NL3
import ./ts-lib.bend as TS
import ./ts-frame.bend as TF

def nsp_b(b: Bool, +xs: List<&2, T.Fact>, eb: {F.exists(F.field(xs, T.Space{}, A.next_id(xs))) == b : Bool}, a: {NL.NI(xs) == True{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.clash({True{} == False{} : Bool}, Nat.is_ge(A.next_id(xs), 1n+A.next_id(xs)), NL3.field_ge(xs, T.Space{}, A.next_id(xs), A.next_id(xs), eb, {==}, a), NL3.ge_succ(A.next_id(xs)))
    case False{}:
      {==}

# The next free id is not yet a space.
def nsp(+xs: List<&2, T.Fact>, a: {NL.NI(xs) == True{} : Bool}) -> {F.exists(F.field(xs, T.Space{}, A.next_id(xs))) == False{} : Bool}:
  nsp_b(F.exists(F.field(xs, T.Space{}, A.next_id(xs))), xs, {==}, a)

def ts_node(+xs: List<&2, T.Fact>, +f: T.Fact, fr: {P.proj([10n], F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), f)) == P.proj([10n], xs) : List<&2, T.Fact>}, okf: {TS.tsok(xs, f) == True{} : Bool}, +e: {TS.ts(xs, xs) == True{} : Bool}) -> {TS.ts(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), f), F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), f)) == True{} : Bool}:
  TF.ts_L([10n], F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), f), F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), f), xs, {==}, fr, TS.ts_put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), f, xs, okf, TS.ts_put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, xs, {==}, e)))

def ok_new(+xs: List<&2, T.Fact>, -rel: T.Relation, -p: Nat, a: {NL.NI(xs) == True{} : Bool}) -> {Bool.not(F.exists(F.field(xs, T.Space{}, A.next_id(xs)))) == True{} : Bool}:
  L.not_false(F.exists(F.field(xs, T.Space{}, A.next_id(xs))), nsp(xs, a))

def k3s(b1: Bool, b2: Bool, -b3: Bool, -b4: Bool, e: {Nat.is_ge(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == True{} : Bool}) -> {b2 == False{} : Bool}:
  match b1 b2:
    case True{} _:
      L.absurd_ft({b2 == False{} : Bool}, e)
    case False{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case False{} False{}:
      {==}

def mv_ok(b: Bool, +xs: List<&2, T.Fact>, +r: Nat, +d: Nat, ns: {F.exists(F.field(xs, T.Space{}, r)) == False{} : Bool}, +e: {TS.ts(xs, xs) == True{} : Bool}) -> {TS.ts(F.set_field(xs, Bool.pick(T.Relation, b, T.Folder{}, T.Page{}), r, d, 0n), xs) == True{} : Bool}:
  match b:
    case True{}:
      Ox.and_true(TS.tsok(xs, T.Fact{T.Folder{}, r, d, 0n}), TS.ts(F.drop_field(xs, T.Folder{}, r), xs), L.not_false(F.exists(F.field(xs, T.Space{}, r)), ns), TS.ts_df(xs, T.Folder{}, r, xs, e))
    case False{}:
      Ox.and_true(TS.tsok(xs, T.Fact{T.Page{}, r, d, 0n}), TS.ts(F.drop_field(xs, T.Page{}, r), xs), L.not_false(F.exists(F.field(xs, T.Space{}, r)), ns), TS.ts_df(xs, T.Page{}, r, xs, e))

# A moved node is never a space.
def ts_move(+xs: List<&2, T.Fact>, +r: Nat, +d: Nat, k: {Nat.is_ge(Tree.node_kind(xs, r), 3n) == True{} : Bool}, fr: {P.proj([10n], M.move(xs, r, d)) == P.proj([10n], xs) : List<&2, T.Fact>}, +e: {TS.ts(xs, xs) == True{} : Bool}) -> {TS.ts(M.move(xs, r, d), M.move(xs, r, d)) == True{} : Bool}:
  TF.ts_L([10n], M.move(xs, r, d), M.move(xs, r, d), xs, {==}, fr, mv_ok(Nat.is_eq(Tree.node_kind(xs, r), 3n), xs, r, d, k3s(Nat.is_eq(r, 0n), F.exists(F.field(xs, T.Space{}, r)), F.exists(F.field(xs, T.Folder{}, r)), F.exists(F.field(xs, T.Page{}, r)), k), e))
