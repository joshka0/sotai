import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/agents.bend as Agents
import ../kernel/views.bend as V
import ../kernel/grants-view.bend as G
import ../laws/support.bend as S
import ../laws/lifecycle.bend as Life
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./manage.bend as M

def list_shape(al: Bool, vi: Bool, ad: Bool, cm: Bool, -R: T.GrantAnswer, e1: {ad && vi == False{} : Bool}, e2: {cm == False{} : Bool}) -> {Bool.pick(T.GrantAnswer, al && vi && (ad || cm), R, T.GrantsNotFound{}) == T.GrantsNotFound{} : T.GrantAnswer}:
  match al vi ad cm:
    case True{} True{} True{} _:
      L.absurd({Bool.pick(T.GrantAnswer, True{}, R, T.GrantsNotFound{}) == T.GrantsNotFound{} : T.GrantAnswer}, e1)
    case True{} True{} False{} True{}:
      L.absurd({Bool.pick(T.GrantAnswer, True{}, R, T.GrantsNotFound{}) == T.GrantsNotFound{} : T.GrantAnswer}, e2)
    case True{} True{} False{} False{}:
      {==}
    case True{} False{} _ _:
      {==}
    case False{} _ _ _:
      {==}

def Life.grants_are_private(s, valid, u, r, not_visible_admin, not_manager):
  list_shape(Tree.alive(Replay.snapshot(s), r), V.visible(Replay.snapshot(s), T.Request{T.User{u}, 0n, None{}}, r), Sub.admin(Replay.snapshot(s), u), V.can(Replay.snapshot(s), T.Request{T.User{u}, 0n, None{}}, T.Manage{}, r), T.GrantResults{G.grants(Replay.snapshot(s), r)}, not_visible_admin, not_manager)

def same_rej(-s: T.State, -actor: T.Actor, -c1: T.Command, -c2: T.Command, -at: Nat, b: Bool) -> {C.commit_decision(s, actor, c1, at, Bool.pick(T.Decision, b, T.Reject{T.Forbidden{}}, T.Reject{T.NotFoundReason{}})) == C.commit_decision(s, actor, c2, at, Bool.pick(T.Decision, b, T.Reject{T.Forbidden{}}, T.Reject{T.NotFoundReason{}})) : T.Outcome}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}

def Life.unauthorized_grant_revoke_have_same_denial(s, valid, at, u, r, a, b, rank, not_visible_admin, not_manager):
  +nmg = M.not_manages(Replay.snapshot(s), u, r, not_manager)
  +nva = not_visible_admin
  %Equal.sym(T.Decision, C.decision(Replay.snapshot(s), T.Person{u}, T.Grant{r, a, rank}, at), T.Reject{T.Forbidden{}}, Dec.pick_same(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Grant{r, a, rank}, at), T.Forbidden{}, M.gd_forbid_eq(Replay.snapshot(s), u, r, a, rank, False{}, O.or_false(D.manages(Replay.snapshot(s), u, r), D.recover(Replay.snapshot(s), u, r, a), nmg, M.rec_false(Replay.snapshot(s), u, r, a, rank, nva))))) : {C.commit_decision(s, T.Person{u}, T.Grant{r, a, rank}, at, C.masked(Replay.snapshot(s), T.Person{u}, T.Grant{r, a, rank}, _)) == K.apply(s, T.Person{u}, T.Revoke{r, b}, at) : T.Outcome}
  %Equal.sym(T.Decision, C.decision(Replay.snapshot(s), T.Person{u}, T.Revoke{r, b}, at), T.Reject{T.Forbidden{}}, Dec.pick_same(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Revoke{r, b}, at), T.Forbidden{}, M.gd_forbid_eq(Replay.snapshot(s), u, r, b, 0n, True{}, O.or_false(D.manages(Replay.snapshot(s), u, r), D.recover(Replay.snapshot(s), u, r, b), nmg, M.rec_false(Replay.snapshot(s), u, r, b, 0n, nva))))) : {C.commit_decision(s, T.Person{u}, T.Grant{r, a, rank}, at, C.masked(Replay.snapshot(s), T.Person{u}, T.Grant{r, a, rank}, T.Reject{T.Forbidden{}})) == C.commit_decision(s, T.Person{u}, T.Revoke{r, b}, at, C.masked(Replay.snapshot(s), T.Person{u}, T.Revoke{r, b}, _)) : T.Outcome}
  same_rej(s, T.Person{u}, T.Grant{r, a, rank}, T.Revoke{r, b}, at, C.targets_visible(Replay.snapshot(s), T.Person{u}, [r]))

def Life.agent_edit_needs_owner(s, valid, at, u, a, rank, scopes, other_owner):
  O.rejected(s, T.Person{u}, T.EditAgent{a, rank, scopes}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.EditAgent{a, rank, scopes}, at), T.Forbidden{}, Dec.gate(D.agent_known_to(Replay.snapshot(s), u, a), D.valid_then(Agents.live(Replay.snapshot(s), a) && D.ceiling_valid(Replay.snapshot(s), rank, scopes) && D.ceiling_visible(Replay.snapshot(s), u, scopes), D.require(Nat.is_eq(F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), u))), T.NotFoundReason{}, Dec.vt(Agents.live(Replay.snapshot(s), a) && D.ceiling_valid(Replay.snapshot(s), rank, scopes) && D.ceiling_visible(Replay.snapshot(s), u, scopes), D.require(Nat.is_eq(F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), u)), Dec.require_off(Nat.is_eq(F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), u), N.eq_false_of_ne(Nat.cmp(F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), u), other_owner))))))
