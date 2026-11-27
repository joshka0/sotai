import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./ni-lib.bend as NL
import ./ni-lib3.bend as NL3
import ./ep-add.bend as EA

def fr_b(b: Bool, +N0: List<&2, T.Fact>, +R: T.Relation, +n: Nat, eb: {F.exists(F.field(N0, R, n)) == b : Bool}, +inr: {Sub.nat_member(NL.NC(), F.relation_code(R)) == True{} : Bool}, +a: {NL.allr(n, N0) == True{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.clash({True{} == False{} : Bool}, Nat.is_ge(n, 1n+n), NL3.field_ge(N0, R, n, n, eb, inr, a), NL3.ge_succ(n))
    case False{}:
      {==}

# A fresh id has no node field yet.
def fr_f(+N0: List<&2, T.Fact>, +R: T.Relation, +n: Nat, +inr: {Sub.nat_member(NL.NC(), F.relation_code(R)) == True{} : Bool}, +a: {NL.allr(n, N0) == True{} : Bool}) -> {F.exists(F.field(N0, R, n)) == False{} : Bool}:
  fr_b(F.exists(F.field(N0, R, n)), N0, R, n, {==}, inr, a)

def kt(k0: Bool, -c: Bool, e: {k0 && c == True{} : Bool}) -> {(k0 && True{}) && c == True{} : Bool}:
  match k0:
    case True{}:
      e
    case False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)

def apk(+q: Nat, +L0: List<&2, T.Fact>, +x: Nat, k: Nat, ek: {Tree.node_kind(L0, x) == k : Nat}, et: {F.has(L0, T.Fact{T.Tombstone{}, x, 0n, 0n}) == False{} : Bool}, ez: {Nat.is_eq(x, 0n) == False{} : Bool}, nx: {Nat.is_gt(k, 0n) && Bool.pick(Unit -> Bool, Nat.is_eq(k, 2n), u => True{}, u => Tree.alive_path(q, L0, Tree.parent(L0, x)))(Unit{}) == True{} : Bool}) -> {Tree.alive_path(1n+q, L0, x) == True{} : Bool}:
  %Equal.sym(Nat, Tree.node_kind(L0, x), k, ek) : {(Nat.is_gt(_, 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, x, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(q, L0, Tree.parent(L0, x)))(Unit{}) == True{} : Bool}
  %Equal.sym(Bool, F.has(L0, T.Fact{T.Tombstone{}, x, 0n, 0n}), False{}, et) : {(Nat.is_gt(k, 0n) && Bool.not(_)) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(k, 2n), u => True{}, u => Tree.alive_path(q, L0, Tree.parent(L0, x)))(Unit{}) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(x, 0n), False{}, ez) : {(Nat.is_gt(k, 0n) && True{}) && Bool.pick(Unit -> Bool, _ || Nat.is_eq(k, 2n), u => True{}, u => Tree.alive_path(q, L0, Tree.parent(L0, x)))(Unit{}) == True{} : Bool}
  kt(Nat.is_gt(k, 0n), Bool.pick(Unit -> Bool, Nat.is_eq(k, 2n), u => True{}, u => Tree.alive_path(q, L0, Tree.parent(L0, x)))(Unit{}), nx)

def kd_sp(+N0: List<&2, T.Fact>, +n: Nat, +p: Nat, n0: {Nat.is_eq(n, 0n) == False{} : Bool}) -> {Tree.node_kind(T.Fact{T.Space{}, n, p, 0n} <> N0, n) == 2n : Nat}:
  %Equal.sym(Bool, Nat.is_eq(n, n), True{}, N.is_eq_refl(n)) : {Bool.pick(Nat, Nat.is_eq(n, 0n), 1n, Bool.pick(Nat, F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, True{} && _, z => Some{p}, z => F.field(N0, T.Space{}, n))(Unit{})), 2n, Bool.pick(Nat, F.exists(F.field(N0, T.Folder{}, n)), 3n, Bool.pick(Nat, F.exists(F.field(N0, T.Page{}, n)), 4n, 0n)))) == 2n : Nat}
  %Equal.sym(Bool, Nat.is_eq(n, 0n), False{}, n0) : {Bool.pick(Nat, _, 1n, 2n) == 2n : Nat}
  {==}

def kd_fo(+N0: List<&2, T.Fact>, +n: Nat, +p: Nat, n0: {Nat.is_eq(n, 0n) == False{} : Bool}, ns: {F.exists(F.field(N0, T.Space{}, n)) == False{} : Bool}) -> {Tree.node_kind(T.Fact{T.Folder{}, n, p, 0n} <> N0, n) == 3n : Nat}:
  %Equal.sym(Bool, Nat.is_eq(n, 0n), False{}, n0) : {Bool.pick(Nat, _, 1n, Bool.pick(Nat, F.exists(F.field(N0, T.Space{}, n)), 2n, Bool.pick(Nat, F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, True{} && Nat.is_eq(n, n), z => Some{p}, z => F.field(N0, T.Folder{}, n))(Unit{})), 3n, Bool.pick(Nat, F.exists(F.field(T.Fact{T.Folder{}, n, p, 0n} <> N0, T.Page{}, n)), 4n, 0n)))) == 3n : Nat}
  %Equal.sym(Bool, F.exists(F.field(N0, T.Space{}, n)), False{}, ns) : {Bool.pick(Nat, _, 2n, Bool.pick(Nat, F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, True{} && Nat.is_eq(n, n), z => Some{p}, z => F.field(N0, T.Folder{}, n))(Unit{})), 3n, Bool.pick(Nat, F.exists(F.field(T.Fact{T.Folder{}, n, p, 0n} <> N0, T.Page{}, n)), 4n, 0n))) == 3n : Nat}
  %Equal.sym(Bool, Nat.is_eq(n, n), True{}, N.is_eq_refl(n)) : {Bool.pick(Nat, F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, True{} && _, z => Some{p}, z => F.field(N0, T.Folder{}, n))(Unit{})), 3n, Bool.pick(Nat, F.exists(F.field(T.Fact{T.Folder{}, n, p, 0n} <> N0, T.Page{}, n)), 4n, 0n)) == 3n : Nat}
  {==}

def kd_pg(+N0: List<&2, T.Fact>, +n: Nat, +p: Nat, n0: {Nat.is_eq(n, 0n) == False{} : Bool}, ns: {F.exists(F.field(N0, T.Space{}, n)) == False{} : Bool}, nf: {F.exists(F.field(N0, T.Folder{}, n)) == False{} : Bool}) -> {Tree.node_kind(T.Fact{T.Page{}, n, p, 0n} <> N0, n) == 4n : Nat}:
  %Equal.sym(Bool, Nat.is_eq(n, 0n), False{}, n0) : {Bool.pick(Nat, _, 1n, Bool.pick(Nat, F.exists(F.field(N0, T.Space{}, n)), 2n, Bool.pick(Nat, F.exists(F.field(N0, T.Folder{}, n)), 3n, Bool.pick(Nat, F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, True{} && Nat.is_eq(n, n), z => Some{p}, z => F.field(N0, T.Page{}, n))(Unit{})), 4n, 0n)))) == 4n : Nat}
  %Equal.sym(Bool, F.exists(F.field(N0, T.Space{}, n)), False{}, ns) : {Bool.pick(Nat, _, 2n, Bool.pick(Nat, F.exists(F.field(N0, T.Folder{}, n)), 3n, Bool.pick(Nat, F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, True{} && Nat.is_eq(n, n), z => Some{p}, z => F.field(N0, T.Page{}, n))(Unit{})), 4n, 0n))) == 4n : Nat}
  %Equal.sym(Bool, F.exists(F.field(N0, T.Folder{}, n)), False{}, nf) : {Bool.pick(Nat, _, 3n, Bool.pick(Nat, F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, True{} && Nat.is_eq(n, n), z => Some{p}, z => F.field(N0, T.Page{}, n))(Unit{})), 4n, 0n)) == 4n : Nat}
  %Equal.sym(Bool, Nat.is_eq(n, n), True{}, N.is_eq_refl(n)) : {Bool.pick(Nat, F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, True{} && _, z => Some{p}, z => F.field(N0, T.Page{}, n))(Unit{})), 4n, 0n) == 4n : Nat}
  {==}

def pa_fo(+N0: List<&2, T.Fact>, +n: Nat, +p: Nat) -> {Tree.parent(T.Fact{T.Folder{}, n, p, 0n} <> N0, n) == p : Nat}:
  %Equal.sym(Bool, Nat.is_eq(n, n), True{}, N.is_eq_refl(n)) : {F.number(Bool.pick(Maybe<&2, Nat>, F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, True{} && _, z => Some{p}, z => F.field(N0, T.Folder{}, n))(Unit{})), Bool.pick(Unit -> Maybe<&2, Nat>, True{} && _, z => Some{p}, z => F.field(N0, T.Folder{}, n))(Unit{}), F.field(T.Fact{T.Folder{}, n, p, 0n} <> N0, T.Page{}, n))) == p : Nat}
  {==}

def pa_pg(+N0: List<&2, T.Fact>, +n: Nat, +p: Nat, nf: {F.exists(F.field(N0, T.Folder{}, n)) == False{} : Bool}) -> {Tree.parent(T.Fact{T.Page{}, n, p, 0n} <> N0, n) == p : Nat}:
  %Equal.sym(Bool, F.exists(F.field(N0, T.Folder{}, n)), False{}, nf) : {F.number(Bool.pick(Maybe<&2, Nat>, _, F.field(N0, T.Folder{}, n), F.field(T.Fact{T.Page{}, n, p, 0n} <> N0, T.Page{}, n))) == p : Nat}
  %Equal.sym(Bool, Nat.is_eq(n, n), True{}, N.is_eq_refl(n)) : {F.number(Bool.pick(Unit -> Maybe<&2, Nat>, True{} && _, z => Some{p}, z => F.field(N0, T.Page{}, n))(Unit{})) == p : Nat}
  {==}
