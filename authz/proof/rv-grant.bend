import Base
import ../kernel/types.bend as T
import ../kernel/authority.bend as Auth
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/allocation.bend as A
import ../kernel/users.bend as Users
import ../kernel/mutations.bend as M
import ../kernel/tree.bend as Tree
import ../kernel/delegation.bend as D
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./tg-lib.bend as TG
import ./frame.bend as FR
import ./inv-groups-step.bend as GS
import ./ni-move.bend as NM
import ./uq-lib.bend as U
import ./rv-lib.bend as RV
import ./rv-frame.bend as RFr
import ./rv-filt.bend as RF
import ./rv-wg.bend as RW
import ./rv-del.bend as RD
import ./rv-rev.bend as RR

def or_f(x: Bool, e: {x || False{} == True{} : Bool}) -> {x == True{} : Bool}:
  match x:
    case True{}:
      {==}
    case False{}:
      e

def live_nr(+xs: List<&2, T.Fact>, +a: Nat, +r: Nat, +v: Nat, e: {Tree.alive(xs, r) && (D.grant_target(xs, T.Agent{a}) || (False{} && Nat.is_gt(F.grant_value(xs, T.Agent{a}, r), 0n))) && (False{} || (Nat.is_ge(v, T.viewer()) && Nat.is_le(v, T.manager()))) == True{} : Bool}) -> {F.flag(xs, T.AgentRevoked{}, a) == False{} : Bool}:
  L.not_true(F.flag(xs, T.AgentRevoked{}, a), L.and_r(F.exists(F.field(xs, T.AgentOwner{}, a)), Bool.not(F.flag(xs, T.AgentRevoked{}, a)), or_f(F.exists(F.field(xs, T.AgentOwner{}, a)) && Bool.not(F.flag(xs, T.AgentRevoked{}, a)), L.and_r(Tree.alive(xs, r), F.exists(F.field(xs, T.AgentOwner{}, a)) && Bool.not(F.flag(xs, T.AgentRevoked{}, a)) || False{}, L.and_l(Tree.alive(xs, r) && (F.exists(F.field(xs, T.AgentOwner{}, a)) && Bool.not(F.flag(xs, T.AgentRevoked{}, a)) || False{}), False{} || (Nat.is_ge(v, T.viewer()) && Nat.is_le(v, T.manager())), e)))))

# A permitted grant names a live agent.
def gd_ar(+xs: List<&2, T.Fact>, actor: T.Actor, +r: Nat, +a: Nat, +v: Nat, +at: Nat, dec: {C.decision(xs, actor, T.Grant{r, T.Agent{a}, v}, at) == T.Permit{} : T.Decision}) -> {F.flag(xs, T.AgentRevoked{}, a) == False{} : Bool}:
  match actor:
    case T.Person{+p}:
      +d1 = Ox.gate_inv(Sub.active(xs, p), C.person_decision(xs, p, T.Grant{r, T.Agent{a}, v}, at), T.Forbidden{}, dec)
      +d2 = Ox.gate_inv(D.manages(xs, p, r) || D.recover(xs, p, r, T.Agent{a}), Bool.pick(T.Decision, D.grantee_known_to(xs, p, T.Agent{a}) || (False{} && Nat.is_gt(F.grant_value(xs, T.Agent{a}, r), 0n)), D.valid_then(Tree.alive(xs, r) && (D.grant_target(xs, T.Agent{a}) || (False{} && Nat.is_gt(F.grant_value(xs, T.Agent{a}, r), 0n))) && (False{} || (Nat.is_ge(v, T.viewer()) && Nat.is_le(v, T.manager()))), T.Permit{}), T.Reject{T.NotFoundReason{}}), T.Forbidden{}, d1)
      +d3 = Ox.gate_inv(D.grantee_known_to(xs, p, T.Agent{a}) || (False{} && Nat.is_gt(F.grant_value(xs, T.Agent{a}, r), 0n)), D.valid_then(Tree.alive(xs, r) && (D.grant_target(xs, T.Agent{a}) || (False{} && Nat.is_gt(F.grant_value(xs, T.Agent{a}, r), 0n))) && (False{} || (Nat.is_ge(v, T.viewer()) && Nat.is_le(v, T.manager()))), T.Permit{}), T.NotFoundReason{}, d2)
      live_nr(xs, a, r, v, NM.vt_k(Tree.alive(xs, r) && (D.grant_target(xs, T.Agent{a}) || (False{} && Nat.is_gt(F.grant_value(xs, T.Agent{a}, r), 0n))) && (False{} || (Nat.is_ge(v, T.viewer()) && Nat.is_le(v, T.manager()))), T.Permit{}, d3))
    case T.Token{+b}:
      L.absurd_ft({F.flag(xs, T.AgentRevoked{}, a) == False{} : Bool}, TG.tg_grantee(Auth.can(xs, T.Token{b}, T.Share{}, r), T.Agent{a}, False{}, D.grant_decision(xs, F.number(F.field(xs, T.AgentOwner{}, b)), r, T.Agent{a}, v, False{}), Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{b})), C.token_decision(xs, b, T.Grant{r, T.Agent{a}, v}, at), T.Forbidden{}, dec)))
    case T.Sync{}:
      Ox.rp_absurd({F.flag(xs, T.AgentRevoked{}, a) == False{} : Bool}, T.Forbidden{}, dec)
    case T.SignIn{}:
      Ox.rp_absurd({F.flag(xs, T.AgentRevoked{}, a) == False{} : Bool}, T.Forbidden{}, dec)

def gr_hg(+xs: List<&2, T.Fact>, +actor: T.Actor, +r: Nat, g: T.Subject, +v: Nat, +at: Nat, dec: {C.decision(xs, actor, T.Grant{r, g, v}, at) == T.Permit{} : T.Decision}) -> {RV.rok(xs, F.numbered_grant(g, r, v)) == True{} : Bool}:
  match g:
    case T.User{u}:
      {==}
    case T.Group{h}:
      {==}
    case T.Agent{+a}:
      L.not_false(F.flag(xs, T.AgentRevoked{}, a), gd_ar(xs, actor, r, a, v, at, dec))
    case T.Anonymous{}:
      {==}
