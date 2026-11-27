import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/commands.bend as C
import ../kernel/authority.bend as Auth
import ../kernel/delegation.bend as D
import ../laws/intent-audits.bend as IAu
import ./logic.bend as L
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./outcomes.bend as Ox
import ./ts-lib.bend as TS
import ./pz-lib.bend as Z
import ./ad-lib.bend as AL
import ./ni-move.bend as NM
import ./ep-lib2.bend as EL2
import ./ep-mv2.bend as MV2
import ./sa-ch.bend as SC

def aa(+xs: List<&2, T.Fact>, actor: T.Actor) -> {V.admin_actor(xs, actor) == IAu.actor_admin(xs, actor) : Bool}:
  match actor:
    case T.Person{+u}:
      {==}
    case T.Token{+a}:
      {==}
    case T.Sync{}:
      {==}
    case T.SignIn{}:
      {==}

def dl_dec(+xs: List<&2, T.Fact>, actor: T.Actor, +r: Nat, +at: Nat, dec: {C.decision(xs, actor, T.DeleteResource{r}, at) == T.Permit{} : T.Decision}) -> {Tree.alive(xs, r) && Nat.is_gt(r, 0n) == True{} : Bool}:
  match actor:
    case T.Person{+p}:
      NM.vt_k(Tree.alive(xs, r) && Nat.is_gt(r, 0n), Bool.pick(T.Decision, Nat.is_eq(Tree.node_kind(xs, r), 2n), D.require(V.admin_actor(xs, T.Person{p}) || Auth.can(xs, T.Person{p}, T.Manage{}, r)), Bool.pick(T.Decision, Auth.all_below(V.candidates(xs), xs, T.Person{p}, r, T.Read{}), D.require(Auth.all_below(V.candidates(xs), xs, T.Person{p}, r, T.Delete{})), T.Reject{T.NotFoundReason{}})), Ox.gate_inv(Sub.active(xs, p), C.person_decision(xs, p, T.DeleteResource{r}, at), T.Forbidden{}, dec))
    case T.Token{+a}:
      NM.vt_k(Tree.alive(xs, r) && Nat.is_gt(r, 0n), Bool.pick(T.Decision, Nat.is_eq(Tree.node_kind(xs, r), 2n), D.require(V.admin_actor(xs, T.Token{a}) || Auth.can(xs, T.Token{a}, T.Manage{}, r)), Bool.pick(T.Decision, Auth.all_below(V.candidates(xs), xs, T.Token{a}, r, T.Read{}), D.require(Auth.all_below(V.candidates(xs), xs, T.Token{a}, r, T.Delete{})), T.Reject{T.NotFoundReason{}})), Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.DeleteResource{r}, at), T.Forbidden{}, dec))
    case T.Sync{}:
      Ox.rp_absurd({Tree.alive(xs, r) && Nat.is_gt(r, 0n) == True{} : Bool}, T.Forbidden{}, dec)
    case T.SignIn{}:
      Ox.rp_absurd({Tree.alive(xs, r) && Nat.is_gt(r, 0n) == True{} : Bool}, T.Forbidden{}, dec)

def ak(k: Bool) -> {k && True{} == k : Bool}:
  match k:
    case True{}:
      {==}
    case False{}:
      {==}

def dq(A: Bool, k: Bool, E: Bool, rs: Bool, link: {E == True{} : Bool} -> {k == rs : Bool}) -> {(A || k) && E == (True{} && E) && (A || rs) : Bool}:
  match A E:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} True{}:
      %link({==}) : {k && True{} == _ : Bool}
      ak(k)
    case False{} False{}:
      L.and_false_r(k, False{}, {==})

def lkb(c: Bool, -R: Nat, +xs: List<&2, T.Fact>, +r: Nat, +space: Nat, ec: {Nat.is_eq(Tree.node_kind(xs, r), 2n) == c : Bool}, ks: {Nat.is_eq(Tree.node_kind(xs, space), 2n) == True{} : Bool}, E: {Nat.is_eq(Bool.pick(Unit -> Nat, c || Nat.is_eq(r, 0n), u => r, u => R)(Unit{}), space) == True{} : Bool}) -> {c == Nat.is_eq(r, space) : Bool}:
  match c:
    case True{}:
      Equal.sym(Bool, Nat.is_eq(r, space), True{}, E)
    case False{}:
      Equal.sym(Bool, Nat.is_eq(r, space), False{}, MV2.nes(r, space, SC.txb(Nat.is_eq(space, r), xs, space, r, {==}, ks, ec)))

def dlb(b: Bool, +xs: List<&2, T.Fact>, +actor: T.Actor, +r: Nat, +space: Nat, eb: {Nat.is_eq(Tree.node_kind(xs, space), 2n) == b : Bool}, +iv: {Z.allz(xs) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +a: {Tree.alive_path(1n+List.length(&2, T.Fact, xs), P.proj(TF.TC(), xs), r) == True{} : Bool}, nz: {Nat.is_eq(r, 0n) == False{} : Bool}) -> {(V.admin_actor(xs, actor) || Nat.is_eq(Tree.node_kind(xs, r), 2n)) && Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space) == (b && Tree.beneath(xs, space, r)) && (IAu.actor_admin(xs, actor) || Nat.is_eq(r, space)) : Bool}:
  match b:
    case True{}:
      +eb2 = eb
      %Equal.sym(Bool, Tree.beneath(xs, space, r), Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space), SC.ch(1n+List.length(&2, T.Fact, xs), xs, r, space, ts, eb2, a)) : {(V.admin_actor(xs, actor) || Nat.is_eq(Tree.node_kind(xs, r), 2n)) && Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space) == (True{} && _) && (IAu.actor_admin(xs, actor) || Nat.is_eq(r, space)) : Bool}
      %aa(xs, actor) : {(V.admin_actor(xs, actor) || Nat.is_eq(Tree.node_kind(xs, r), 2n)) && Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space) == (True{} && Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space)) && (_ || Nat.is_eq(r, space)) : Bool}
      dq(V.admin_actor(xs, actor), Nat.is_eq(Tree.node_kind(xs, r), 2n), Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space), Nat.is_eq(r, space), x => lkb(Nat.is_eq(Tree.node_kind(xs, r), 2n), Tree.space_of(List.length(&2, T.Fact, xs), xs, Tree.parent(xs, r)), xs, r, space, {==}, eb2, x))
    case False{}:
      L.and_false_r(V.admin_actor(xs, actor) || Nat.is_eq(Tree.node_kind(xs, r), 2n), Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space), SC.txb(Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space), xs, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space, {==}, SC.ch2(1n+List.length(&2, T.Fact, xs), xs, r, iv, a, nz), eb))

# Deleting r is audited in a space exactly when the intent requires it.
def dlq(+xs: List<&2, T.Fact>, +actor: T.Actor, +r: Nat, +space: Nat, +iv: {Z.allz(xs) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, ok: {Tree.alive(xs, r) && Nat.is_gt(r, 0n) == True{} : Bool}) -> {(V.admin_actor(xs, actor) || Nat.is_eq(Tree.node_kind(xs, r), 2n)) && Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space) == (Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)) && (IAu.actor_admin(xs, actor) || Nat.is_eq(r, space)) : Bool}:
  +ok2 = ok
  dlb(Nat.is_eq(Tree.node_kind(xs, space), 2n), xs, actor, r, space, {==}, iv, ts, EL2.ap_N(1n+List.length(&2, T.Fact, xs), xs, r, L.and_l(Tree.alive(xs, r), Nat.is_gt(r, 0n), ok2)), AL.gz_ne(r, L.and_r(Tree.alive(xs, r), Nat.is_gt(r, 0n), ok2)))
