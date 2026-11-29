import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/authority.bend as Auth
import ../kernel/exposure.bend as Ex
import ../kernel/reachability.bend as RC
import ./logic.bend as L
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ts-cmd.bend as TC
import ./inv-groups-step.bend as GS
import ./mw-gain3.bend as MG3
import ./ep-lib.bend as EL
import ./ep-lib2.bend as EL2
import ./ep-k.bend as TO
import ./ep-mv1.bend as MV1
import ./ep-mv2.bend as MV2
import ./ep-mv3.bend as MV3

def emb(b: Bool, +xs: List<&2, T.Fact>, +r: Nat, +d: Nat, eb: {Nat.is_eq(Tree.node_kind(xs, r), 3n) == b : Bool}, +k: {Nat.is_ge(Tree.node_kind(xs, r), 3n) == True{} : Bool}, +ar: {Tree.alive(xs, r) == True{} : Bool}, +al: {Tree.alive(xs, d) == True{} : Bool}, +nb: {Tree.beneath(xs, r, d) == False{} : Bool}, +e: {EL.EP(xs) == True{} : Bool}) -> {EL.EP(F.set_field(xs, Bool.pick(T.Relation, b, T.Folder{}, T.Page{}), r, d, 0n)) == True{} : Bool}:
  match b:
    case True{}:
      +rnz = TO.r1(Nat.is_eq(r, 0n), F.exists(F.field(xs, T.Space{}, r)), F.exists(F.field(xs, T.Folder{}, r)), F.exists(F.field(xs, T.Page{}, r)), k)
      +ns = TC.k3s(Nat.is_eq(r, 0n), F.exists(F.field(xs, T.Space{}, r)), F.exists(F.field(xs, T.Folder{}, r)), F.exists(F.field(xs, T.Page{}, r)), k)
      +kN = MV2.tn(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, T.Folder{}, r, d, 0n)), r), Tree.node_kind(F.set_field(xs, T.Folder{}, r, d, 0n), r), 3n, EL.kdn(F.set_field(xs, T.Folder{}, r, d, 0n), r), MV1.ky_fo(xs, r, d, rnz, ns))
      MV3.em(xs, T.Folder{}, r, d, 1n+List.length(&2, T.Fact, xs), 1n+List.length(&2, T.Fact, xs), MV3.kg(P.proj(TF.TC(), F.set_field(xs, T.Folder{}, r, d, 0n)), r, 3n, kN, {==}), MV3.nt(P.proj(TF.TC(), F.set_field(xs, T.Folder{}, r, d, 0n)), r, 3n, kN, rnz, {==}), MV2.tn(Tree.parent(P.proj(TF.TC(), F.set_field(xs, T.Folder{}, r, d, 0n)), r), Tree.parent(F.set_field(xs, T.Folder{}, r, d, 0n), r), d, EL.pan(F.set_field(xs, T.Folder{}, r, d, 0n), r), MV1.py_fo(xs, r, d)), MV2.av(1n+List.length(&2, T.Fact, xs), xs, T.Folder{}, r, d, d, EL2.ap_N(1n+List.length(&2, T.Fact, xs), xs, d, al), nb), EL2.ap_N(1n+List.length(&2, T.Fact, xs), xs, r, ar), e)
    case False{}:
      +eb2 = eb
      +rnz = TO.r1(Nat.is_eq(r, 0n), F.exists(F.field(xs, T.Space{}, r)), F.exists(F.field(xs, T.Folder{}, r)), F.exists(F.field(xs, T.Page{}, r)), k)
      +ns = TC.k3s(Nat.is_eq(r, 0n), F.exists(F.field(xs, T.Space{}, r)), F.exists(F.field(xs, T.Folder{}, r)), F.exists(F.field(xs, T.Page{}, r)), k)
      +kN = MV2.tn(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, T.Page{}, r, d, 0n)), r), Tree.node_kind(F.set_field(xs, T.Page{}, r, d, 0n), r), 4n, EL.kdn(F.set_field(xs, T.Page{}, r, d, 0n), r), MV1.ky_pg(xs, r, d, rnz, ns, TO.k4f(Nat.is_eq(r, 0n), F.exists(F.field(xs, T.Space{}, r)), F.exists(F.field(xs, T.Folder{}, r)), F.exists(F.field(xs, T.Page{}, r)), k, eb2)))
      MV3.em(xs, T.Page{}, r, d, 1n+List.length(&2, T.Fact, xs), 1n+List.length(&2, T.Fact, xs), MV3.kg(P.proj(TF.TC(), F.set_field(xs, T.Page{}, r, d, 0n)), r, 4n, kN, {==}), MV3.nt(P.proj(TF.TC(), F.set_field(xs, T.Page{}, r, d, 0n)), r, 4n, kN, rnz, {==}), MV2.tn(Tree.parent(P.proj(TF.TC(), F.set_field(xs, T.Page{}, r, d, 0n)), r), Tree.parent(F.set_field(xs, T.Page{}, r, d, 0n), r), d, EL.pan(F.set_field(xs, T.Page{}, r, d, 0n), r), MV1.py_pg(xs, r, d, TO.k4f(Nat.is_eq(r, 0n), F.exists(F.field(xs, T.Space{}, r)), F.exists(F.field(xs, T.Folder{}, r)), F.exists(F.field(xs, T.Page{}, r)), k, eb2))), MV2.av(1n+List.length(&2, T.Fact, xs), xs, T.Page{}, r, d, d, EL2.ap_N(1n+List.length(&2, T.Fact, xs), xs, d, al), nb), EL2.ap_N(1n+List.length(&2, T.Fact, xs), xs, r, ar), e)

# An accepted move keeps every chain finite.
def ep_move(+actor: T.Actor, +xs: List<&2, T.Fact>, +r: Nat, +d: Nat, +at: Nat, perm: {RC.permitted(C.decision(xs, actor, T.MoveResource{r, d}, at)) == True{} : Bool}, +e: {EL.EP(xs) == True{} : Bool}) -> {EL.EP(R.evolve(xs, actor, T.MoveResource{r, d})) == True{} : Bool}:
  +ok = MG3.ok_of(actor, xs, r, d, at, GS.perm_eq(C.decision(xs, actor, T.MoveResource{r, d}, at), perm))
  +sh = L.and_l(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, r), 4n)) && Bool.not(Tree.beneath(xs, r, d)), Bool.not(Ex.widens(xs, r, d, at)) || Auth.can(xs, actor, T.Manage{}, r), ok)
  +abc = L.and_l(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, r), 4n)), Bool.not(Tree.beneath(xs, r, d)), sh)
  +ab = L.and_l(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n), Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, r), 4n)), abc)
  +pv = L.and_r(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n), Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, r), 4n)), abc)
  emb(Nat.is_eq(Tree.node_kind(xs, r), 3n), xs, r, d, {==}, L.and_r(Tree.alive(xs, r), Nat.is_ge(Tree.node_kind(xs, r), 3n), ab), L.and_l(Tree.alive(xs, r), Nat.is_ge(Tree.node_kind(xs, r), 3n), ab), L.and_l(Tree.alive(xs, d), Nat.is_eq(Tree.node_kind(xs, d), 2n) || Nat.is_eq(Tree.node_kind(xs, d), 3n) || (Nat.is_eq(Tree.node_kind(xs, r), 4n) && Nat.is_eq(Tree.node_kind(xs, d), 4n)), pv), L.not_true(Tree.beneath(xs, r, d), L.and_r(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, r), 4n)), Bool.not(Tree.beneath(xs, r, d)), sh)), e)
