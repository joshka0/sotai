import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/allocation.bend as A
import ../kernel/mutations.bend as M
import ../kernel/tree.bend as Tree
import ../kernel/commands.bend as C
import ../kernel/authority.bend as Auth
import ../kernel/delegation.bend as D
import ../kernel/exposure.bend as Ex
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ni-lib.bend as NL
import ./ni-lib3.bend as NL3
import ./ni-del.bend as ND

def vt_k(k: Bool, -x: T.Decision, e: {D.valid_then(k, x) == T.Permit{} : T.Decision}) -> {k == True{} : Bool}:
  match k:
    case True{}:
      {==}
    case False{}:
      Ox.rp_absurd({False{} == True{} : Bool}, T.Invalid{}, e)

def mv_k(+xs: List<&2, T.Fact>, +actor: T.Actor, +r: Nat, +d: Nat, +now: Nat, e: {Auth.move(xs, actor, r, d, now) == T.Permit{} : T.Decision}) -> {Nat.is_ge(Tree.node_kind(xs, r), 3n) == True{} : Bool}:
  +c = vt_k(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, r), 4n)) && Bool.not(Tree.beneath(xs, r, d)), D.require(Auth.can(xs, actor, T.MoveContent{}, r) && Auth.can(xs, actor, T.Create{}, d) && (Bool.not(Ex.widens(xs, r, d, now)) || Auth.can(xs, actor, T.Manage{}, r))), e)
  L.and_r(Tree.alive(xs, r), Nat.is_ge(Tree.node_kind(xs, r), 3n), L.and_l(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n), Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, r), 4n)), L.and_l(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, r), 4n)), Bool.not(Tree.beneath(xs, r, d)), c)))

def k3(b1: Bool, b2: Bool, b3: Bool, b4: Bool, -G: Type, e: {Nat.is_ge(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == True{} : Bool}, f3: {b3 == True{} : Bool} -> G, f4: {b4 == True{} : Bool} -> G) -> G:
  match b1 b2 b3 b4:
    case True{} _ _ _:
      L.absurd_ft(G, e)
    case False{} True{} _ _:
      L.absurd_ft(G, e)
    case False{} False{} True{} _:
      f3({==})
    case False{} False{} False{} True{}:
      f4({==})
    case False{} False{} False{} False{}:
      L.absurd_ft(G, e)

# A movable node names an id below the bound.
def mv_ge(+xs: List<&2, T.Fact>, +r: Nat, +n: Nat, e: {Nat.is_ge(Tree.node_kind(xs, r), 3n) == True{} : Bool}, +a: {NL.allr(n, xs) == True{} : Bool}) -> {Nat.is_ge(n, 1n+r) == True{} : Bool}:
  k3(Nat.is_eq(r, 0n), F.exists(F.field(xs, T.Space{}, r)), F.exists(F.field(xs, T.Folder{}, r)), F.exists(F.field(xs, T.Page{}, r)), {Nat.is_ge(n, 1n+r) == True{} : Bool}, e, x => NL3.field_ge(xs, T.Folder{}, r, n, x, {==}, a), x => NL3.field_ge(xs, T.Page{}, r, n, x, {==}, a))

def mv_set(b: Bool, +xs: List<&2, T.Fact>, +r: Nat, +d: Nat, +n: Nat, ge: {Nat.is_ge(n, 1n+r) == True{} : Bool}, a: {NL.allr(n, xs) == True{} : Bool}) -> {NL.allr(n, F.set_field(xs, Bool.pick(T.Relation, b, T.Folder{}, T.Page{}), r, d, 0n)) == True{} : Bool}:
  match b:
    case True{}:
      Ox.and_true(NL.ok(n, T.Fact{T.Folder{}, r, d, 0n}), NL.allr(n, F.drop_field(xs, T.Folder{}, r)), ge, NL.allr_df(n, xs, T.Folder{}, r, a))
    case False{}:
      Ox.and_true(NL.ok(n, T.Fact{T.Page{}, r, d, 0n}), NL.allr(n, F.drop_field(xs, T.Page{}, r)), ge, NL.allr_df(n, xs, T.Page{}, r, a))

def mv_dec(+xs: List<&2, T.Fact>, actor: T.Actor, +r: Nat, +d: Nat, +at: Nat, dec: {C.decision(xs, actor, T.MoveResource{r, d}, at) == T.Permit{} : T.Decision}) -> {Nat.is_ge(Tree.node_kind(xs, r), 3n) == True{} : Bool}:
  match actor:
    case T.Person{+p}:
      mv_k(xs, T.Person{p}, r, d, at, Ox.gate_inv(Sub.active(xs, p), C.person_decision(xs, p, T.MoveResource{r, d}, at), T.Forbidden{}, dec))
    case T.Token{+a}:
      mv_k(xs, T.Token{a}, r, d, at, Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.MoveResource{r, d}, at), T.Forbidden{}, dec))
    case T.Sync{}:
      Ox.rp_absurd({Nat.is_ge(Tree.node_kind(xs, r), 3n) == True{} : Bool}, T.Forbidden{}, dec)
    case T.SignIn{}:
      Ox.rp_absurd({Nat.is_ge(Tree.node_kind(xs, r), 3n) == True{} : Bool}, T.Forbidden{}, dec)

# A move rewrites the parent of an existing node only.
def ni_move(+xs: List<&2, T.Fact>, +r: Nat, +d: Nat, k: {Nat.is_ge(Tree.node_kind(xs, r), 3n) == True{} : Bool}, fr: {P.proj([29n], M.move(xs, r, d)) == P.proj([29n], xs) : List<&2, T.Fact>}, +a: {NL.NI(xs) == True{} : Bool}) -> {NL.NI(M.move(xs, r, d)) == True{} : Bool}:
  ND.ni_same(xs, M.move(xs, r, d), fr, mv_set(Nat.is_eq(Tree.node_kind(xs, r), 3n), xs, r, d, A.next_id(xs), mv_ge(xs, r, A.next_id(xs), k, a), a))
