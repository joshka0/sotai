import Base
import ../kernel/types.bend as T
import ../kernel/authority.bend as Auth
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/reachability.bend as RC
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./tg-lib.bend as TG
import ./facts-lib.bend as FL
import ./inv-groups-step.bend as GS
import ./ul-dec.bend as UD
import ./af-dec.bend as ADc
import ./uk-wg.bend as UW

# A permitted grant names a target the kernel accepts.
def gt_of(actor: T.Actor, +xs: List<&2, T.Fact>, +r: Nat, +g: T.Subject, +v: Nat, +at: Nat, perm: {RC.permitted(C.decision(xs, actor, T.Grant{r, g, v}, at)) == True{} : Bool}) -> {D.grant_target(xs, g) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      +c = UD.gate_b(Tree.alive(xs, r) && (D.grant_target(xs, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n))) && (False{} || (Nat.is_ge(v, 1n) && Nat.is_le(v, 4n))), T.Permit{}, T.Invalid{}, Ox.gate_inv(D.grantee_known_to(xs, u, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n)), D.valid_then(Tree.alive(xs, r) && (D.grant_target(xs, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n))) && (False{} || (Nat.is_ge(v, 1n) && Nat.is_le(v, 4n))), T.Permit{}), T.NotFoundReason{}, Ox.gate_inv(D.manages(xs, u, r) || D.recover(xs, u, r, g), Bool.pick(T.Decision, D.grantee_known_to(xs, u, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n)), D.valid_then(Tree.alive(xs, r) && (D.grant_target(xs, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n))) && (False{} || (Nat.is_ge(v, 1n) && Nat.is_le(v, 4n))), T.Permit{}), T.Reject{T.NotFoundReason{}}), T.Forbidden{}, Ox.gate_inv(Sub.active(xs, u), C.person_decision(xs, u, T.Grant{r, g, v}, at), T.Forbidden{}, GS.perm_eq(C.decision(xs, T.Person{u}, T.Grant{r, g, v}, at), perm)))))
      FL.or_elim(D.grant_target(xs, g), False{}, {D.grant_target(xs, g) == True{} : Bool}, L.and_r(Tree.alive(xs, r), D.grant_target(xs, g) || False{}, L.and_l(Tree.alive(xs, r) && (D.grant_target(xs, g) || False{}), Nat.is_ge(v, 1n) && Nat.is_le(v, 4n), c)), x => x, y => L.absurd_ft({D.grant_target(xs, g) == True{} : Bool}, y))
    case T.Token{+a}:
      +c = UD.gate_b(Tree.alive(xs, r) && (D.grant_target(xs, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n))) && (False{} || (Nat.is_ge(v, 1n) && Nat.is_le(v, 4n))), T.Permit{}, T.Invalid{}, Ox.gate_inv(D.grantee_known_to(xs, F.number(F.field(xs, T.AgentOwner{}, a)), g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n)), D.valid_then(Tree.alive(xs, r) && (D.grant_target(xs, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n))) && (False{} || (Nat.is_ge(v, 1n) && Nat.is_le(v, 4n))), T.Permit{}), T.NotFoundReason{}, Ox.gate_inv(D.manages(xs, F.number(F.field(xs, T.AgentOwner{}, a)), r) || D.recover(xs, F.number(F.field(xs, T.AgentOwner{}, a)), r, g), Bool.pick(T.Decision, D.grantee_known_to(xs, F.number(F.field(xs, T.AgentOwner{}, a)), g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n)), D.valid_then(Tree.alive(xs, r) && (D.grant_target(xs, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n))) && (False{} || (Nat.is_ge(v, 1n) && Nat.is_le(v, 4n))), T.Permit{}), T.Reject{T.NotFoundReason{}}), T.Forbidden{}, TG.tg_dec(Auth.can(xs, T.Token{a}, T.Share{}, r), g, False{}, D.grant_decision(xs, F.number(F.field(xs, T.AgentOwner{}, a)), r, g, v, False{}), Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.Grant{r, g, v}, at), T.Forbidden{}, GS.perm_eq(C.decision(xs, T.Token{a}, T.Grant{r, g, v}, at), perm))))))
      FL.or_elim(D.grant_target(xs, g), False{}, {D.grant_target(xs, g) == True{} : Bool}, L.and_r(Tree.alive(xs, r), D.grant_target(xs, g) || False{}, L.and_l(Tree.alive(xs, r) && (D.grant_target(xs, g) || False{}), Nat.is_ge(v, 1n) && Nat.is_le(v, 4n), c)), x => x, y => L.absurd_ft({D.grant_target(xs, g) == True{} : Bool}, y))
    case T.Sync{}:
      Ox.rp_absurd({D.grant_target(xs, g) == True{} : Bool}, T.Forbidden{}, GS.perm_eq(C.decision(xs, T.Sync{}, T.Grant{r, g, v}, at), perm))
    case T.SignIn{}:
      Ox.rp_absurd({D.grant_target(xs, g) == True{} : Bool}, T.Forbidden{}, GS.perm_eq(C.decision(xs, T.SignIn{}, T.Grant{r, g, v}, at), perm))

# Only a known user can be disabled.
def dis_ku(actor: T.Actor, +xs: List<&2, T.Fact>, +v: Nat, +at: Nat, perm: {RC.permitted(C.decision(xs, actor, T.DisableUser{v}, at)) == True{} : Bool}) -> {F.flag(xs, T.KnownUser{}, v) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      UD.gate_b(F.flag(xs, T.KnownUser{}, v), Bool.pick(T.Decision, D.last_admin(xs, v), T.Reject{T.LastAdmin{}}, T.Permit{}), T.Invalid{}, Ox.gate_inv(Sub.admin(xs, u), D.removal(xs, v), T.Forbidden{}, Ox.gate_inv(Sub.active(xs, u), C.person_decision(xs, u, T.DisableUser{v}, at), T.Forbidden{}, GS.perm_eq(C.decision(xs, T.Person{u}, T.DisableUser{v}, at), perm))))
    case T.Token{+a}:
      ADc.rr(F.exists(Sub.actor_owner(xs, T.Token{a})), T.Forbidden{}, T.Forbidden{}, {F.flag(xs, T.KnownUser{}, v) == True{} : Bool}, GS.perm_eq(C.decision(xs, T.Token{a}, T.DisableUser{v}, at), perm))
    case T.Sync{}:
      UD.gate_b(F.flag(xs, T.KnownUser{}, v), Bool.pick(T.Decision, D.last_admin(xs, v), T.Reject{T.LastAdmin{}}, T.Permit{}), T.Invalid{}, Ox.gate_inv(F.flag(xs, T.SyncedUser{}, v), D.removal(xs, v), T.Invalid{}, GS.perm_eq(C.decision(xs, T.Sync{}, T.DisableUser{v}, at), perm)))
    case T.SignIn{}:
      Ox.rp_absurd({F.flag(xs, T.KnownUser{}, v) == True{} : Bool}, T.Forbidden{}, GS.perm_eq(C.decision(xs, T.SignIn{}, T.DisableUser{v}, at), perm))

def okm_m(m: Maybe<&2, Nat>, +xs: List<&2, T.Fact>, ea: {Sub.active(xs, F.number(m)) == True{} : Bool}) -> {UW.okm(xs, m) == True{} : Bool}:
  match m:
    case None{}:
      {==}
    case Some{+w}:
      L.and_l(F.flag(xs, T.KnownUser{}, w), F.flag(xs, T.Active{}, w), L.and_l(F.flag(xs, T.KnownUser{}, w) && F.flag(xs, T.Active{}, w), Bool.not(F.flag(xs, T.SyncDisabled{}, w) || F.flag(xs, T.LocalDisabled{}, w)), ea))

def ab(b: Bool, m: Maybe<&2, Nat>, +xs: List<&2, T.Fact>, f: {b == True{} : Bool} -> {UW.okm(xs, m) == True{} : Bool}) -> {UW.okm(xs, Bool.pick(Maybe<&2, Nat>, b, m, None{})) == True{} : Bool}:
  match b:
    case True{}:
      f({==})
    case False{}:
      {==}

# An acting user is a known user.
def au_ku(actor: T.Actor, +xs: List<&2, T.Fact>) -> {UW.okm(xs, R.actor_user(xs, actor)) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      ab(Sub.active(xs, u), Some{u}, xs, x => okm_m(Some{u}, xs, x))
    case T.Token{+a}:
      ab(F.exists(F.field(xs, T.AgentOwner{}, a)) && Bool.not(F.flag(xs, T.AgentRevoked{}, a)) && Sub.active(xs, F.number(F.field(xs, T.AgentOwner{}, a))), F.field(xs, T.AgentOwner{}, a), xs, x => okm_m(F.field(xs, T.AgentOwner{}, a), xs, L.and_r(F.exists(F.field(xs, T.AgentOwner{}, a)) && Bool.not(F.flag(xs, T.AgentRevoked{}, a)), Sub.active(xs, F.number(F.field(xs, T.AgentOwner{}, a))), x)))
    case T.Sync{}:
      {==}
    case T.SignIn{}:
      {==}
