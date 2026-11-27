import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./ni-lib.bend as NL
import ./ni-lib3.bend as NL3
import ./af-frame.bend as AFr

def fd_add(+N0: List<&2, T.Fact>, +rel: T.Relation, +n: Nat, +p: Nat, +R2: T.Relation, +x: Nat, ne: {Nat.is_eq(n, x) == False{} : Bool}) -> {F.field(T.Fact{rel, n, p, 0n} <> N0, R2, x) == F.field(N0, R2, x) : Maybe<&2, Nat>}:
  %Equal.sym(Bool, Nat.is_eq(n, x), False{}, ne) : {Bool.pick(Unit -> Maybe<&2, Nat>, Nat.is_eq(F.relation_code(rel), F.relation_code(R2)) && _, z => Some{p}, z => F.field(N0, R2, x))(Unit{}) == F.field(N0, R2, x) : Maybe<&2, Nat>}
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(rel), F.relation_code(R2)) && False{}, False{}, L.and_false_r(Nat.is_eq(F.relation_code(rel), F.relation_code(R2)), False{}, {==})) : {Bool.pick(Unit -> Maybe<&2, Nat>, _, z => Some{p}, z => F.field(N0, R2, x))(Unit{}) == F.field(N0, R2, x) : Maybe<&2, Nat>}
  {==}

def kd_add(+N0: List<&2, T.Fact>, +rel: T.Relation, +n: Nat, +p: Nat, +x: Nat, +ne: {Nat.is_eq(n, x) == False{} : Bool}) -> {Tree.node_kind(T.Fact{rel, n, p, 0n} <> N0, x) == Tree.node_kind(N0, x) : Nat}:
  %Equal.sym(Maybe<&2, Nat>, F.field(T.Fact{rel, n, p, 0n} <> N0, T.Space{}, x), F.field(N0, T.Space{}, x), fd_add(N0, rel, n, p, T.Space{}, x, ne)) : {Bool.pick(Nat, Nat.is_eq(x, 0n), 1n, Bool.pick(Nat, F.exists(_), 2n, Bool.pick(Nat, F.exists(F.field(T.Fact{rel, n, p, 0n} <> N0, T.Folder{}, x)), 3n, Bool.pick(Nat, F.exists(F.field(T.Fact{rel, n, p, 0n} <> N0, T.Page{}, x)), 4n, 0n)))) == Tree.node_kind(N0, x) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(T.Fact{rel, n, p, 0n} <> N0, T.Folder{}, x), F.field(N0, T.Folder{}, x), fd_add(N0, rel, n, p, T.Folder{}, x, ne)) : {Bool.pick(Nat, Nat.is_eq(x, 0n), 1n, Bool.pick(Nat, F.exists(F.field(N0, T.Space{}, x)), 2n, Bool.pick(Nat, F.exists(_), 3n, Bool.pick(Nat, F.exists(F.field(T.Fact{rel, n, p, 0n} <> N0, T.Page{}, x)), 4n, 0n)))) == Tree.node_kind(N0, x) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(T.Fact{rel, n, p, 0n} <> N0, T.Page{}, x), F.field(N0, T.Page{}, x), fd_add(N0, rel, n, p, T.Page{}, x, ne)) : {Bool.pick(Nat, Nat.is_eq(x, 0n), 1n, Bool.pick(Nat, F.exists(F.field(N0, T.Space{}, x)), 2n, Bool.pick(Nat, F.exists(F.field(N0, T.Folder{}, x)), 3n, Bool.pick(Nat, F.exists(_), 4n, 0n)))) == Tree.node_kind(N0, x) : Nat}
  {==}

def pa_add(+N0: List<&2, T.Fact>, +rel: T.Relation, +n: Nat, +p: Nat, +x: Nat, +ne: {Nat.is_eq(n, x) == False{} : Bool}) -> {Tree.parent(T.Fact{rel, n, p, 0n} <> N0, x) == Tree.parent(N0, x) : Nat}:
  %Equal.sym(Maybe<&2, Nat>, F.field(T.Fact{rel, n, p, 0n} <> N0, T.Folder{}, x), F.field(N0, T.Folder{}, x), fd_add(N0, rel, n, p, T.Folder{}, x, ne)) : {F.number(Bool.pick(Maybe<&2, Nat>, F.exists(_), _, F.field(T.Fact{rel, n, p, 0n} <> N0, T.Page{}, x))) == Tree.parent(N0, x) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(T.Fact{rel, n, p, 0n} <> N0, T.Page{}, x), F.field(N0, T.Page{}, x), fd_add(N0, rel, n, p, T.Page{}, x, ne)) : {F.number(Bool.pick(Maybe<&2, Nat>, F.exists(F.field(N0, T.Folder{}, x)), F.field(N0, T.Folder{}, x), _)) == Tree.parent(N0, x) : Nat}
  {==}

def tb_add(+N0: List<&2, T.Fact>, +rel: T.Relation, +n: Nat, +p: Nat, +x: Nat, n13: {Nat.is_eq(F.relation_code(rel), 13n) == False{} : Bool}) -> {F.has(T.Fact{rel, n, p, 0n} <> N0, T.Fact{T.Tombstone{}, x, 0n, 0n}) == F.has(N0, T.Fact{T.Tombstone{}, x, 0n, 0n}) : Bool}:
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(rel), 13n), False{}, n13) : {(((_ && Nat.is_eq(n, x)) && Nat.is_eq(p, 0n)) && Nat.is_eq(0n, 0n)) || F.has(N0, T.Fact{T.Tombstone{}, x, 0n, 0n}) == F.has(N0, T.Fact{T.Tombstone{}, x, 0n, 0n}) : Bool}
  {==}

def nfx(+n: Nat, +x: Nat, e: {Nat.is_ge(n, 1n+x) == True{} : Bool}) -> {Nat.is_eq(n, x) == False{} : Bool}:
  AFr.sy(n, x, N.ne_of_ge_succ(x, n, e))

def n0x(n: Nat, n1: {Nat.is_ge(n, 1n) == True{} : Bool}) -> {Nat.is_eq(n, 0n) == False{} : Bool}:
  match n:
    case 0n:
      L.absurd_ft({True{} == False{} : Bool}, n1)
    case 1n+q:
      {==}

def nxb(b1: Bool, b2: Bool, b3: Bool, b4: Bool, +N0: List<&2, T.Fact>, +n: Nat, +x: Nat, eb1: {Nat.is_eq(x, 0n) == b1 : Bool}, eb2: {F.exists(F.field(N0, T.Space{}, x)) == b2 : Bool}, eb3: {F.exists(F.field(N0, T.Folder{}, x)) == b3 : Bool}, eb4: {F.exists(F.field(N0, T.Page{}, x)) == b4 : Bool}, +a: {NL.allr(n, N0) == True{} : Bool}, +n1: {Nat.is_ge(n, 1n) == True{} : Bool}, k: {Nat.is_gt(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 0n) == True{} : Bool}) -> {Nat.is_eq(n, x) == False{} : Bool}:
  match b1 b2 b3 b4:
    case True{} _ _ _:
      %Equal.sym(Nat, x, 0n, N.eq_of_is_eq(x, 0n, eb1)) : {Nat.is_eq(n, _) == False{} : Bool}
      n0x(n, n1)
    case False{} True{} _ _:
      nfx(n, x, NL3.field_ge(N0, T.Space{}, x, n, eb2, {==}, a))
    case False{} False{} True{} _:
      nfx(n, x, NL3.field_ge(N0, T.Folder{}, x, n, eb3, {==}, a))
    case False{} False{} False{} True{}:
      nfx(n, x, NL3.field_ge(N0, T.Page{}, x, n, eb4, {==}, a))
    case False{} False{} False{} False{}:
      L.absurd_ft({Nat.is_eq(n, x) == False{} : Bool}, k)

# Every existing node lies below the next free id.
def nx(+N0: List<&2, T.Fact>, +n: Nat, +x: Nat, +a: {NL.allr(n, N0) == True{} : Bool}, +n1: {Nat.is_ge(n, 1n) == True{} : Bool}, k: {Nat.is_gt(Tree.node_kind(N0, x), 0n) == True{} : Bool}) -> {Nat.is_eq(n, x) == False{} : Bool}:
  nxb(Nat.is_eq(x, 0n), F.exists(F.field(N0, T.Space{}, x)), F.exists(F.field(N0, T.Folder{}, x)), F.exists(F.field(N0, T.Page{}, x)), N0, n, x, {==}, {==}, {==}, {==}, a, n1, k)

def an2(k0: Bool, t: Bool, c: Bool, -A: Bool, -B: Bool, e: {(k0 && Bool.not(t)) && Bool.pick(Unit -> Bool, c, u => True{}, u => A)(Unit{}) == True{} : Bool}, f: {A == True{} : Bool} -> {B == True{} : Bool}) -> {(k0 && Bool.not(t)) && Bool.pick(Unit -> Bool, c, u => True{}, u => B)(Unit{}) == True{} : Bool}:
  match k0 t c:
    case True{} False{} True{}:
      {==}
    case True{} False{} False{}:
      f(e)
    case True{} True{} _:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case False{} _ _:
      L.absurd_ft({False{} == True{} : Bool}, e)

# Adding a fact about a fresh node leaves every chain intact.
def ap_add(f: Nat, +N0: List<&2, T.Fact>, +rel: T.Relation, +n: Nat, +p: Nat, +n13: {Nat.is_eq(F.relation_code(rel), 13n) == False{} : Bool}, +a: {NL.allr(n, N0) == True{} : Bool}, +n1: {Nat.is_ge(n, 1n) == True{} : Bool}, +x: Nat, +e: {Tree.alive_path(f, N0, x) == True{} : Bool}) -> {Tree.alive_path(f, T.Fact{rel, n, p, 0n} <> N0, x) == True{} : Bool}:
  match f:
    case 0n:
      e
    case 1n+(+q):
      +ne = nx(N0, n, x, a, n1, L.and_l(Nat.is_gt(Tree.node_kind(N0, x), 0n), Bool.not(F.has(N0, T.Fact{T.Tombstone{}, x, 0n, 0n})), L.and_l(Nat.is_gt(Tree.node_kind(N0, x), 0n) && Bool.not(F.has(N0, T.Fact{T.Tombstone{}, x, 0n, 0n})), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(N0, x), 2n), u => True{}, u => Tree.alive_path(q, N0, Tree.parent(N0, x)))(Unit{}), e)))
      %Equal.sym(Nat, Tree.node_kind(T.Fact{rel, n, p, 0n} <> N0, x), Tree.node_kind(N0, x), kd_add(N0, rel, n, p, x, ne)) : {(Nat.is_gt(_, 0n) && Bool.not(F.has(T.Fact{rel, n, p, 0n} <> N0, T.Fact{T.Tombstone{}, x, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(q, T.Fact{rel, n, p, 0n} <> N0, Tree.parent(T.Fact{rel, n, p, 0n} <> N0, x)))(Unit{}) == True{} : Bool}
      %Equal.sym(Bool, F.has(T.Fact{rel, n, p, 0n} <> N0, T.Fact{T.Tombstone{}, x, 0n, 0n}), F.has(N0, T.Fact{T.Tombstone{}, x, 0n, 0n}), tb_add(N0, rel, n, p, x, n13)) : {(Nat.is_gt(Tree.node_kind(N0, x), 0n) && Bool.not(_)) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(N0, x), 2n), u => True{}, u => Tree.alive_path(q, T.Fact{rel, n, p, 0n} <> N0, Tree.parent(T.Fact{rel, n, p, 0n} <> N0, x)))(Unit{}) == True{} : Bool}
      %Equal.sym(Nat, Tree.parent(T.Fact{rel, n, p, 0n} <> N0, x), Tree.parent(N0, x), pa_add(N0, rel, n, p, x, ne)) : {(Nat.is_gt(Tree.node_kind(N0, x), 0n) && Bool.not(F.has(N0, T.Fact{T.Tombstone{}, x, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(N0, x), 2n), u => True{}, u => Tree.alive_path(q, T.Fact{rel, n, p, 0n} <> N0, _))(Unit{}) == True{} : Bool}
      an2(Nat.is_gt(Tree.node_kind(N0, x), 0n), F.has(N0, T.Fact{T.Tombstone{}, x, 0n, 0n}), Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(N0, x), 2n), Tree.alive_path(q, N0, Tree.parent(N0, x)), Tree.alive_path(q, T.Fact{rel, n, p, 0n} <> N0, Tree.parent(N0, x)), e, y => ap_add(q, N0, rel, n, p, n13, a, n1, Tree.parent(N0, x), y))
