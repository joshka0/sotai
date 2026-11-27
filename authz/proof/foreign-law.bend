import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/agents.bend as Agents
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../laws/support.bend as S
import ../laws/lifecycle.bend as Life
import ./logic.bend as L
import ./outcomes.bend as O
import ./manage.bend as M
import ./inv-rank-step.bend as RS
import ./inv-rank-use.bend as RU

def nfp(-s: T.State, -actor: T.Actor, -cmd: T.Command, -at: Nat, b: Bool) -> {S.not_found(C.commit_decision(s, actor, cmd, at, Bool.pick(T.Decision, b, T.Reject{T.NotFoundReason{}}, T.Reject{T.NotFoundReason{}}))) == True{} : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}

def nf_of(+s: T.State, +actor: T.Actor, +cmd: T.Command, -at: Nat, e: {C.decision(Replay.snapshot(s), actor, cmd, at) == T.Reject{T.NotFoundReason{}} : T.Decision}) -> {S.not_found(K.apply(s, actor, cmd, at)) == True{} : Bool}:
  %Equal.sym(T.Decision, C.decision(Replay.snapshot(s), actor, cmd, at), T.Reject{T.NotFoundReason{}}, e) : {S.not_found(C.commit_decision(s, actor, cmd, at, C.masked(Replay.snapshot(s), actor, cmd, _))) == True{} : Bool}
  nfp(s, actor, cmd, at, C.targets_visible(Replay.snapshot(s), actor, C.command_targets(Replay.snapshot(s), cmd)))

def ak_false(m: Maybe<&2, Nat>, -ad: Bool, +u: Nat, e1: {ad == False{} : Bool}, e2: {S.maybe_same(m, Some{u}) == False{} : Bool}) -> {F.exists(m) && (ad || Nat.is_eq(F.number(m), u)) == False{} : Bool}:
  match m:
    case None{}:
      {==}
    case Some{o}:
      %Equal.sym(Bool, ad, False{}, e1) : {True{} && (_ || Nat.is_eq(o, u)) == False{} : Bool}
      e2

def pp_nf(b: Bool, k: Bool, -x: T.Decision, eb: {b == True{} : Bool}, ek: {k == False{} : Bool}) -> {Bool.pick(T.Decision, b, Bool.pick(T.Decision, k, x, T.Reject{T.NotFoundReason{}}), T.Reject{T.Forbidden{}}) == T.Reject{T.NotFoundReason{}} : T.Decision}:
  match b k:
    case True{} False{}:
      {==}
    case True{} True{}:
      L.absurd({x == T.Reject{T.NotFoundReason{}} : T.Decision}, ek)
    case False{} _:
      L.absurd_ft({T.Reject{T.Forbidden{}} == T.Reject{T.NotFoundReason{}} : T.Decision}, eb)

def g_nf(auth: Bool, known: Bool, -valid: Bool, ea: {auth == True{} : Bool}, ek: {known == False{} : Bool}) -> {M.gshape(auth, known, valid) == T.Reject{T.NotFoundReason{}} : T.Decision}:
  match auth known:
    case True{} False{}:
      {==}
    case True{} True{}:
      L.absurd({M.gshape(True{}, True{}, valid) == T.Reject{T.NotFoundReason{}} : T.Decision}, ek)
    case False{} _:
      L.absurd_ft({M.gshape(False{}, known, valid) == T.Reject{T.NotFoundReason{}} : T.Decision}, ea)

def pk_nf(b: Bool, -x: T.Decision, eb: {b == True{} : Bool}, ex: {x == T.Reject{T.NotFoundReason{}} : T.Decision}) -> {Bool.pick(T.Decision, b, x, T.Reject{T.Forbidden{}}) == T.Reject{T.NotFoundReason{}} : T.Decision}:
  match b:
    case True{}:
      ex
    case False{}:
      L.absurd_ft({T.Reject{T.Forbidden{}} == T.Reject{T.NotFoundReason{}} : T.Decision}, eb)

def gt0_false(x: Nat, e: {Nat.is_eq(x, 0n) == True{} : Bool}) -> {Nat.is_gt(x, 0n) == False{} : Bool}:
  match x:
    case 0n:
      {==}
    case 1n+p:
      L.absurd_ft({True{} == False{} : Bool}, e)

def Life.foreign_agent_commands_are_not_found(s, valid, at, u, a, r, rank, scopes, active, not_admin, not_owner):
  +act = active
  +akf = ak_false(F.field(Replay.snapshot(s), T.AgentOwner{}, a), Sub.admin(Replay.snapshot(s), u), u, not_admin, not_owner)
  +inv = RS.reach(s, valid)
  O.and_true(S.not_found(K.apply(s, T.Person{u}, T.EditAgent{a, rank, scopes}, at)) && S.not_found(K.apply(s, T.Person{u}, T.RevokeAgent{a}, at)), S.implies(K.check(s, S.request(u), T.Manage{}, r), S.not_found(K.apply(s, T.Person{u}, T.Grant{r, T.Agent{a}, rank}, at)) && S.implies(Nat.is_eq(F.grant_value(Replay.snapshot(s), T.Agent{a}, r), 0n), S.not_found(K.apply(s, T.Person{u}, T.Revoke{r, T.Agent{a}}, at)))),
    O.and_true(S.not_found(K.apply(s, T.Person{u}, T.EditAgent{a, rank, scopes}, at)), S.not_found(K.apply(s, T.Person{u}, T.RevokeAgent{a}, at)), nf_of(s, T.Person{u}, T.EditAgent{a, rank, scopes}, at, pp_nf(Sub.active(Replay.snapshot(s), u), D.agent_known_to(Replay.snapshot(s), u, a), D.valid_then(Agents.live(Replay.snapshot(s), a) && D.ceiling_valid(Replay.snapshot(s), rank, scopes) && D.ceiling_visible(Replay.snapshot(s), u, scopes), D.require(Nat.is_eq(F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), u))), act, akf)), nf_of(s, T.Person{u}, T.RevokeAgent{a}, at, pp_nf(Sub.active(Replay.snapshot(s), u), D.agent_known_to(Replay.snapshot(s), u, a), T.Permit{}, act, akf))),
    L.impl_intro(K.check(s, S.request(u), T.Manage{}, r), S.not_found(K.apply(s, T.Person{u}, T.Grant{r, T.Agent{a}, rank}, at)) && S.implies(Nat.is_eq(F.grant_value(Replay.snapshot(s), T.Agent{a}, r), 0n), S.not_found(K.apply(s, T.Person{u}, T.Revoke{r, T.Agent{a}}, at))), +h => O.and_true(S.not_found(K.apply(s, T.Person{u}, T.Grant{r, T.Agent{a}, rank}, at)), S.implies(Nat.is_eq(F.grant_value(Replay.snapshot(s), T.Agent{a}, r), 0n), S.not_found(K.apply(s, T.Person{u}, T.Revoke{r, T.Agent{a}}, at))), nf_of(s, T.Person{u}, T.Grant{r, T.Agent{a}, rank}, at, pk_nf(Sub.active(Replay.snapshot(s), u), D.grant_decision(Replay.snapshot(s), u, r, T.Agent{a}, rank, False{}), act, g_nf(D.manages(Replay.snapshot(s), u, r) || (D.recover(Replay.snapshot(s), u, r, T.Agent{a})), D.grantee_known_to(Replay.snapshot(s), u, T.Agent{a}) || (False{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), T.Agent{a}, r), 0n)), Tree.alive(Replay.snapshot(s), r) && (D.grant_target(Replay.snapshot(s), T.Agent{a}) || (False{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), T.Agent{a}, r), 0n))) && (False{} || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()))), L.or_true_l(D.manages(Replay.snapshot(s), u, r), D.recover(Replay.snapshot(s), u, r, T.Agent{a}), RU.manages_of(Replay.snapshot(s), u, r, inv, h)), O.or_false(D.agent_known_to(Replay.snapshot(s), u, a), False{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), T.Agent{a}, r), 0n), akf, {==})))), L.impl_intro(Nat.is_eq(F.grant_value(Replay.snapshot(s), T.Agent{a}, r), 0n), S.not_found(K.apply(s, T.Person{u}, T.Revoke{r, T.Agent{a}}, at)), hz => nf_of(s, T.Person{u}, T.Revoke{r, T.Agent{a}}, at, pk_nf(Sub.active(Replay.snapshot(s), u), D.grant_decision(Replay.snapshot(s), u, r, T.Agent{a}, 0n, True{}), act, g_nf(D.manages(Replay.snapshot(s), u, r) || (D.recover(Replay.snapshot(s), u, r, T.Agent{a})), D.grantee_known_to(Replay.snapshot(s), u, T.Agent{a}) || (True{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), T.Agent{a}, r), 0n)), Tree.alive(Replay.snapshot(s), r) && (D.grant_target(Replay.snapshot(s), T.Agent{a}) || (True{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), T.Agent{a}, r), 0n))) && (True{} || (Nat.is_ge(0n, T.viewer()) && Nat.is_le(0n, T.manager()))), L.or_true_l(D.manages(Replay.snapshot(s), u, r), D.recover(Replay.snapshot(s), u, r, T.Agent{a}), RU.manages_of(Replay.snapshot(s), u, r, inv, h)), O.or_false(D.agent_known_to(Replay.snapshot(s), u, a), True{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), T.Agent{a}, r), 0n), akf, gt0_false(F.grant_value(Replay.snapshot(s), T.Agent{a}, r), hz)))))))))
