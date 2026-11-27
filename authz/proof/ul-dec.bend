import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/authority.bend as Auth
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/delegation.bend as D
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../laws/support.bend as S
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./tg-lib.bend as TG
import ./ni-move.bend as NM
import ./space-creator.bend as SC

def gate_b(b: Bool, -x: T.Decision, -rs: T.Reason, e: {Bool.pick(T.Decision, b, x, T.Reject{rs}) == T.Permit{} : T.Decision}) -> {b == True{} : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      Ox.rp_absurd({False{} == True{} : Bool}, rs, e)

# A permitted restriction comes from an active person.
def act_r(+s: T.State, +u: Nat, +r: Nat, +at: Nat, e: {S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)) == True{} : Bool}) -> {Sub.active(Replay.snapshot(s), u) == True{} : Bool}:
  gate_b(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Restrict{r}, at), T.Forbidden{}, Ox.dec_of_succ(s, T.Person{u}, T.Restrict{r}, at, e))

def rk_dec(+xs: List<&2, T.Fact>, actor: T.Actor, +r: Nat, +u: Nat, +rank: Nat, +at: Nat, dec: {C.decision(xs, actor, T.Grant{r, T.User{u}, rank}, at) == T.Permit{} : T.Decision}) -> {Nat.is_eq(rank, 0n) == False{} : Bool}:
  match actor:
    case T.Person{+p}:
      +d1 = Ox.gate_inv(Sub.active(xs, p), C.person_decision(xs, p, T.Grant{r, T.User{u}, rank}, at), T.Forbidden{}, dec)
      +d2 = Ox.gate_inv(D.manages(xs, p, r) || D.recover(xs, p, r, T.User{u}), Bool.pick(T.Decision, D.grantee_known_to(xs, p, T.User{u}) || (False{} && Nat.is_gt(F.grant_value(xs, T.User{u}, r), 0n)), D.valid_then(Tree.alive(xs, r) && (D.grant_target(xs, T.User{u}) || (False{} && Nat.is_gt(F.grant_value(xs, T.User{u}, r), 0n))) && (False{} || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()))), T.Permit{}), T.Reject{T.NotFoundReason{}}), T.Forbidden{}, d1)
      +d3 = Ox.gate_inv(D.grantee_known_to(xs, p, T.User{u}) || (False{} && Nat.is_gt(F.grant_value(xs, T.User{u}, r), 0n)), D.valid_then(Tree.alive(xs, r) && (D.grant_target(xs, T.User{u}) || (False{} && Nat.is_gt(F.grant_value(xs, T.User{u}, r), 0n))) && (False{} || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()))), T.Permit{}), T.NotFoundReason{}, d2)
      +c = NM.vt_k(Tree.alive(xs, r) && (D.grant_target(xs, T.User{u}) || (False{} && Nat.is_gt(F.grant_value(xs, T.User{u}, r), 0n))) && (False{} || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()))), T.Permit{}, d3)
      SC.ne0(rank, L.and_l(Nat.is_ge(rank, T.viewer()), Nat.is_le(rank, T.manager()), L.and_r(Tree.alive(xs, r) && (D.grant_target(xs, T.User{u}) || (False{} && Nat.is_gt(F.grant_value(xs, T.User{u}, r), 0n))), False{} || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager())), c)))
    case T.Token{+b}:
      +d1 = TG.tg_dec(Auth.can(xs, T.Token{b}, T.Share{}, r), T.User{u}, False{}, D.grant_decision(xs, F.number(F.field(xs, T.AgentOwner{}, b)), r, T.User{u}, rank, False{}), Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{b})), C.token_decision(xs, b, T.Grant{r, T.User{u}, rank}, at), T.Forbidden{}, dec))
      +d2 = Ox.gate_inv(D.manages(xs, F.number(F.field(xs, T.AgentOwner{}, b)), r) || D.recover(xs, F.number(F.field(xs, T.AgentOwner{}, b)), r, T.User{u}), Bool.pick(T.Decision, D.grantee_known_to(xs, F.number(F.field(xs, T.AgentOwner{}, b)), T.User{u}) || (False{} && Nat.is_gt(F.grant_value(xs, T.User{u}, r), 0n)), D.valid_then(Tree.alive(xs, r) && (D.grant_target(xs, T.User{u}) || (False{} && Nat.is_gt(F.grant_value(xs, T.User{u}, r), 0n))) && (False{} || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()))), T.Permit{}), T.Reject{T.NotFoundReason{}}), T.Forbidden{}, d1)
      +d3 = Ox.gate_inv(D.grantee_known_to(xs, F.number(F.field(xs, T.AgentOwner{}, b)), T.User{u}) || (False{} && Nat.is_gt(F.grant_value(xs, T.User{u}, r), 0n)), D.valid_then(Tree.alive(xs, r) && (D.grant_target(xs, T.User{u}) || (False{} && Nat.is_gt(F.grant_value(xs, T.User{u}, r), 0n))) && (False{} || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()))), T.Permit{}), T.NotFoundReason{}, d2)
      +c = NM.vt_k(Tree.alive(xs, r) && (D.grant_target(xs, T.User{u}) || (False{} && Nat.is_gt(F.grant_value(xs, T.User{u}, r), 0n))) && (False{} || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()))), T.Permit{}, d3)
      SC.ne0(rank, L.and_l(Nat.is_ge(rank, T.viewer()), Nat.is_le(rank, T.manager()), L.and_r(Tree.alive(xs, r) && (D.grant_target(xs, T.User{u}) || (False{} && Nat.is_gt(F.grant_value(xs, T.User{u}, r), 0n))), False{} || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager())), c)))
    case T.Sync{}:
      Ox.rp_absurd({Nat.is_eq(rank, 0n) == False{} : Bool}, T.Forbidden{}, dec)
    case T.SignIn{}:
      Ox.rp_absurd({Nat.is_eq(rank, 0n) == False{} : Bool}, T.Forbidden{}, dec)

# A permitted grant has a nonzero rank.
def rk_g(+s: T.State, +actor: T.Actor, +r: Nat, +u: Nat, +rank: Nat, +at: Nat, e: {S.succeeds(K.apply(s, actor, T.Grant{r, T.User{u}, rank}, at)) == True{} : Bool}) -> {Nat.is_eq(rank, 0n) == False{} : Bool}:
  rk_dec(Replay.snapshot(s), actor, r, u, rank, at, Ox.dec_of_succ(s, actor, T.Grant{r, T.User{u}, rank}, at, e))
