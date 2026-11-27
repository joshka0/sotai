import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/replay.bend as Replay
import ../kernel/delegation.bend as D
import ../kernel/authority.bend as Auth
import ../kernel/commands.bend as C
import ../laws/intent-predicates.bend as P
import ../laws/move-progress.bend as MP
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./decisions.bend as Dec
import ./editor-create.bend as EC
import ./gl-law.bend as GLL
import ./ts-lib.bend as TS
import ./ts-reach.bend as TR
import ./ad-scan.bend as AS

def sda(actor: T.Actor, +xs: List<&2, T.Fact>, +root: Nat, -at: Nat, e: {MP.space_delete_authority(xs, actor, root, at) == True{} : Bool}) -> {D.require(V.admin_actor(xs, actor) || Auth.can(xs, actor, T.Manage{}, root)) == T.Permit{} : T.Decision}:
  match actor:
    case T.Person{+u}:
      Dec.gate_permit(Sub.admin(xs, u) || V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, root), T.Permit{}, T.Forbidden{}, e, {==})
    case T.Token{a}:
      L.absurd_ft({D.require(V.admin_actor(xs, T.Token{a}) || Auth.can(xs, T.Token{a}, T.Manage{}, root)) == T.Permit{} : T.Decision}, e)
    case T.Sync{}:
      L.absurd_ft({D.require(V.admin_actor(xs, T.Sync{}) || Auth.can(xs, T.Sync{}, T.Manage{}, root)) == T.Permit{} : T.Decision}, e)
    case T.SignIn{}:
      L.absurd_ft({D.require(V.admin_actor(xs, T.SignIn{}) || Auth.can(xs, T.SignIn{}, T.Manage{}, root)) == T.Permit{} : T.Decision}, e)

def dpick(b: Bool, +xs: List<&2, T.Fact>, +actor: T.Actor, +root: Nat, +at: Nat, e: {Bool.pick(Bool, b, MP.space_delete_authority(xs, actor, root, at), Nat.is_ge(Tree.node_kind(xs, root), 3n) && V.can(xs, P.actor_request(actor, at), T.Delete{}, root) && MP.editable_subtree(xs, xs, P.actor_request(actor, at), root)) == True{} : Bool}, rp: {Nat.is_gt(root, 0n) == True{} : Bool}, ts: {TS.ts(xs, xs) == True{} : Bool}) -> {Bool.pick(T.Decision, b, D.require(V.admin_actor(xs, actor) || Auth.can(xs, actor, T.Manage{}, root)), Bool.pick(T.Decision, Auth.all_below(V.candidates(xs), xs, actor, root, T.Read{}), D.require(Auth.all_below(V.candidates(xs), xs, actor, root, T.Delete{})), T.Reject{T.NotFoundReason{}})) == T.Permit{} : T.Decision}:
  match b:
    case True{}:
      sda(actor, xs, root, at, e)
    case False{}:
      +e2 = e
      +ab = AS.abd(xs, xs, actor, at, root, GLL.allin_self(xs), L.and_r(Nat.is_ge(Tree.node_kind(xs, root), 3n) && V.can(xs, P.actor_request(actor, at), T.Delete{}, root), MP.editable_subtree(xs, xs, P.actor_request(actor, at), root), e2), L.and_l(Nat.is_ge(Tree.node_kind(xs, root), 3n), V.can(xs, P.actor_request(actor, at), T.Delete{}, root), L.and_l(Nat.is_ge(Tree.node_kind(xs, root), 3n) && V.can(xs, P.actor_request(actor, at), T.Delete{}, root), MP.editable_subtree(xs, xs, P.actor_request(actor, at), root), e2)), rp, ts)
      Dec.gate_permit(Auth.all_below(V.candidates(xs), xs, actor, root, T.Read{}), D.require(Auth.all_below(V.candidates(xs), xs, actor, root, T.Delete{})), T.NotFoundReason{}, AS.ab_mono(V.candidates(xs), xs, actor, root, ab), Dec.gate_permit(Auth.all_below(V.candidates(xs), xs, actor, root, T.Delete{}), T.Permit{}, T.Forbidden{}, ab, {==}))

# Deletion authority makes the kernel decision a permit.
def del_ok(+xs: List<&2, T.Fact>, +actor: T.Actor, +root: Nat, +at: Nat, auth: {MP.delete_authority(xs, actor, root, at) == True{} : Bool}, ts: {TS.ts(xs, xs) == True{} : Bool}) -> {Auth.delete(xs, actor, root) == T.Permit{} : T.Decision}:
  +a2 = auth
  +v = L.and_l(Tree.alive(xs, root) && Nat.is_gt(root, 0n), Bool.pick(Bool, Nat.is_eq(Tree.node_kind(xs, root), 2n), MP.space_delete_authority(xs, actor, root, at), Nat.is_ge(Tree.node_kind(xs, root), 3n) && V.can(xs, P.actor_request(actor, at), T.Delete{}, root) && MP.editable_subtree(xs, xs, P.actor_request(actor, at), root)), a2)
  Dec.gate_permit(Tree.alive(xs, root) && Nat.is_gt(root, 0n), Bool.pick(T.Decision, Nat.is_eq(Tree.node_kind(xs, root), 2n), D.require(V.admin_actor(xs, actor) || Auth.can(xs, actor, T.Manage{}, root)), Bool.pick(T.Decision, Auth.all_below(V.candidates(xs), xs, actor, root, T.Read{}), D.require(Auth.all_below(V.candidates(xs), xs, actor, root, T.Delete{})), T.Reject{T.NotFoundReason{}})), T.Invalid{}, v, dpick(Nat.is_eq(Tree.node_kind(xs, root), 2n), xs, actor, root, at, L.and_r(Tree.alive(xs, root) && Nat.is_gt(root, 0n), Bool.pick(Bool, Nat.is_eq(Tree.node_kind(xs, root), 2n), MP.space_delete_authority(xs, actor, root, at), Nat.is_ge(Tree.node_kind(xs, root), 3n) && V.can(xs, P.actor_request(actor, at), T.Delete{}, root) && MP.editable_subtree(xs, xs, P.actor_request(actor, at), root)), a2), L.and_r(Tree.alive(xs, root), Nat.is_gt(root, 0n), v), ts))

def dec(actor: T.Actor, +xs: List<&2, T.Fact>, +root: Nat, +at: Nat, active: {P.active_actor(xs, actor) == True{} : Bool}, auth: {MP.delete_authority(xs, actor, root, at) == True{} : Bool}, ts: {TS.ts(xs, xs) == True{} : Bool}) -> {C.decision(xs, actor, T.DeleteResource{root}, at) == T.Permit{} : T.Decision}:
  match actor:
    case T.Person{+u}:
      Dec.gate_permit(Sub.active(xs, u), C.person_decision(xs, u, T.DeleteResource{root}, at), T.Forbidden{}, active, del_ok(xs, T.Person{u}, root, at, auth, ts))
    case T.Token{+a}:
      +ac = active
      Dec.gate_permit(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.DeleteResource{root}, at), T.Forbidden{}, EC.tok_live(F.exists(F.field(xs, T.AgentOwner{}, a)) && Bool.not(F.flag(xs, T.AgentRevoked{}, a)) && Sub.active(xs, F.number(F.field(xs, T.AgentOwner{}, a))), F.field(xs, T.AgentOwner{}, a), ac, L.and_l(F.exists(F.field(xs, T.AgentOwner{}, a)), Bool.not(F.flag(xs, T.AgentRevoked{}, a)), L.and_l(F.exists(F.field(xs, T.AgentOwner{}, a)) && Bool.not(F.flag(xs, T.AgentRevoked{}, a)), Sub.active(xs, F.number(F.field(xs, T.AgentOwner{}, a))), ac))), del_ok(xs, T.Token{a}, root, at, auth, ts))
    case T.Sync{}:
      L.absurd_ft({C.decision(xs, T.Sync{}, T.DeleteResource{root}, at) == T.Permit{} : T.Decision}, active)
    case T.SignIn{}:
      L.absurd_ft({C.decision(xs, T.SignIn{}, T.DeleteResource{root}, at) == T.Permit{} : T.Decision}, active)

def MP.authorized_deletion_succeeds(s, valid, at, actor, root, active, authority):
  Ox.accepted(s, actor, T.DeleteResource{root}, at, dec(actor, Replay.snapshot(s), root, at, active, authority, TR.reach(s, valid)))
