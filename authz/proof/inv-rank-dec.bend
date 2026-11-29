import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/mutations.bend as M
import ../kernel/users.bend as Users
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/seed.bend as Seed
import ../kernel/reachability.bend as RC0
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./tg-lib.bend as TG
import ../kernel/authority.bend as Auth
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./proj-delete.bend as PD
import ./proj-users.bend as PU
import ./frame.bend as FR
import ./manage.bend as Mg
import ./inv-groups-step.bend as GS
import ./inv-rank.bend as IR
import ./inv-rank-ops2.bend as R2

def perm_eq(d: T.Decision, e: {RC0.permitted(d) == True{} : Bool}) -> {d == T.Permit{} : T.Decision}:
  GS.perm_eq(d, e)

def g_valid(auth: Bool, known: Bool, valid: Bool, e: {Mg.gshape(auth, known, valid) == T.Permit{} : T.Decision}) -> {valid == True{} : Bool}:
  match auth known valid:
    case True{} True{} True{}:
      {==}
    case True{} True{} False{}:
      Ox.rp_absurd({False{} == True{} : Bool}, T.Invalid{}, e)
    case True{} False{} _:
      Ox.rp_absurd({valid == True{} : Bool}, T.NotFoundReason{}, e)
    case False{} _ _:
      Ox.rp_absurd({valid == True{} : Bool}, T.Forbidden{}, e)

def rank_of(+xs: List<&2, T.Fact>, actor: T.Actor, +r: Nat, +g: T.Subject, +v: Nat, -at: Nat, dec: {C.decision(xs, actor, T.Grant{r, g, v}, at) == T.Permit{} : T.Decision}) -> {Nat.is_le(v, 4n) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      L.and_r(Nat.is_ge(v, T.viewer()), Nat.is_le(v, T.manager()), L.and_r(Tree.alive(xs, r) && (D.grant_target(xs, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n))), False{} || (Nat.is_ge(v, T.viewer()) && Nat.is_le(v, T.manager())), g_valid(D.manages(xs, u, r) || D.recover(xs, u, r, g), D.grantee_known_to(xs, u, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n)), Tree.alive(xs, r) && (D.grant_target(xs, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n))) && (False{} || (Nat.is_ge(v, T.viewer()) && Nat.is_le(v, T.manager()))), Ox.gate_inv(Sub.active(xs, u), C.person_decision(xs, u, T.Grant{r, g, v}, at), T.Forbidden{}, dec))))
    case T.Token{+a}:
      L.and_r(Nat.is_ge(v, T.viewer()), Nat.is_le(v, T.manager()), L.and_r(Tree.alive(xs, r) && (D.grant_target(xs, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n))), False{} || (Nat.is_ge(v, T.viewer()) && Nat.is_le(v, T.manager())), g_valid(D.manages(xs, F.number(F.field(xs, T.AgentOwner{}, a)), r) || D.recover(xs, F.number(F.field(xs, T.AgentOwner{}, a)), r, g), D.grantee_known_to(xs, F.number(F.field(xs, T.AgentOwner{}, a)), g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n)), Tree.alive(xs, r) && (D.grant_target(xs, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n))) && (False{} || (Nat.is_ge(v, T.viewer()) && Nat.is_le(v, T.manager()))), TG.tg_dec(Auth.can(xs, T.Token{a}, T.Share{}, r), g, False{}, D.grant_decision(xs, F.number(F.field(xs, T.AgentOwner{}, a)), r, g, v, False{}), Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.Grant{r, g, v}, at), T.Forbidden{}, dec)))))
    case T.Sync{}:
      Ox.rp_absurd({Nat.is_le(v, 4n) == True{} : Bool}, T.Forbidden{}, dec)
    case T.SignIn{}:
      Ox.rp_absurd({Nat.is_le(v, 4n) == True{} : Bool}, T.Forbidden{}, dec)

