import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ph-main2.bend as PM
import ./ep-lib.bend as EL
import ./ep-mv2.bend as MV2
import ./sa-pz.bend as SZ

def mt(+cq: Nat, +cr: Nat, eq: {cq == cr : Nat}, inr: {Sub.nat_member(TF.TC(), cr) == True{} : Bool}) -> {Sub.nat_member(TF.TC(), cq) == True{} : Bool}:
  %Equal.sym(Nat, cq, cr, eq) : {Sub.nat_member(TF.TC(), _) == True{} : Bool}
  inr

def oz(m: Bool, -A: Bool, em: {m == True{} : Bool}, e: {Bool.not(m) || A == True{} : Bool}) -> {A == True{} : Bool}:
  match m:
    case True{}:
      e
    case False{}:
      L.absurd_ft({A == True{} : Bool}, em)

def epc(c: Bool, +q: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +N0: List<&2, T.Fact>, +rel: T.Relation, +y: Nat, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, y) == c : Bool}, ex: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, rel, y))(Unit{})) == True{} : Bool}, ek: {EL.epok(N0, T.Fact{q, o, s, v}) == True{} : Bool}, +inr: {Sub.nat_member(TF.TC(), F.relation_code(rel)) == True{} : Bool}, ih: {F.exists(F.field(t, rel, y)) == True{} : Bool} -> {Tree.alive_path(1n+List.length(&2, T.Fact, N0), N0, y) == True{} : Bool}) -> {Tree.alive_path(1n+List.length(&2, T.Fact, N0), N0, y) == True{} : Bool}:
  match c:
    case True{}:
      +ec2 = ec
      MV2.cp(1n+List.length(&2, T.Fact, N0), N0, o, y, N.eq_of_is_eq(o, y, L.and_r(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o, y), ec2)), oz(Sub.nat_member(TF.TC(), F.relation_code(q)), Tree.alive_path(1n+List.length(&2, T.Fact, N0), N0, o), mt(F.relation_code(q), F.relation_code(rel), N.eq_of_is_eq(F.relation_code(q), F.relation_code(rel), L.and_l(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o, y), ec2)), inr), ek))
    case False{}:
      ih(ex)

def ep_fd(scan: List<&2, T.Fact>, +N0: List<&2, T.Fact>, +rel: T.Relation, +y: Nat, e: {EL.ep(scan, N0) == True{} : Bool}, +inr: {Sub.nat_member(TF.TC(), F.relation_code(rel)) == True{} : Bool}, ex: {F.exists(F.field(scan, rel, y)) == True{} : Bool}) -> {Tree.alive_path(1n+List.length(&2, T.Fact, N0), N0, y) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({Tree.alive_path(1n+List.length(&2, T.Fact, N0), N0, y) == True{} : Bool}, ex)
    case T.Fact{+q, +o, +s, +v} <> +t:
      +e2 = e
      epc(Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, y), q, o, s, v, t, N0, rel, y, {==}, ex, L.and_l(EL.epok(N0, T.Fact{q, o, s, v}), EL.ep(t, N0), e2), inr, x => ep_fd(t, N0, rel, y, L.and_r(EL.epok(N0, T.Fact{q, o, s, v}), EL.ep(t, N0), e2), inr, x))

def k2d(b1: Bool, b2: Bool, b3: Bool, b4: Bool, -G: Type, e: {Nat.is_ge(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 2n) == True{} : Bool}, f2: {b2 == True{} : Bool} -> G, f3: {b3 == True{} : Bool} -> G, f4: {b4 == True{} : Bool} -> G) -> G:
  match b1 b2 b3 b4:
    case True{} _ _ _:
      L.absurd_ft(G, e)
    case False{} True{} _ _:
      f2({==})
    case False{} False{} True{} _:
      f3({==})
    case False{} False{} False{} True{}:
      f4({==})
    case False{} False{} False{} False{}:
      L.absurd_ft(G, e)

# Every content node, tombstoned or not, has a finite chain.
def ep_at(+xs: List<&2, T.Fact>, +y: Nat, +e: {EL.EP(xs) == True{} : Bool}, k: {Nat.is_ge(Tree.node_kind(xs, y), 2n) == True{} : Bool}) -> {Tree.alive_path(1n+List.length(&2, T.Fact, xs), P.proj(TF.TC(), xs), y) == True{} : Bool}:
  PM.ph(1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), List.length(&2, T.Fact, xs), P.proj(TF.TC(), xs), y, SZ.bd(xs), k2d(Nat.is_eq(y, 0n), F.exists(F.field(xs, T.Space{}, y)), F.exists(F.field(xs, T.Folder{}, y)), F.exists(F.field(xs, T.Page{}, y)), {Tree.alive_path(1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), P.proj(TF.TC(), xs), y) == True{} : Bool}, k, x => ep_fd(xs, P.proj(TF.TC(), xs), T.Space{}, y, e, {==}, x), x => ep_fd(xs, P.proj(TF.TC(), xs), T.Folder{}, y, e, {==}, x), x => ep_fd(xs, P.proj(TF.TC(), xs), T.Page{}, y, e, {==}, x)))
