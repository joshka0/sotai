import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anonymous
import ../kernel/replay.bend as Replay
import ../kernel/mutations.bend as Mu
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../laws/support.bend as S
import ../laws/intent-predicates.bend as P
import ../laws/command-progress.bend as Progress
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./facts-lib.bend as FL
import ./manage.bend as M
import ./grant-value.bend as GV
import ./inv-rank-step.bend as RS
import ./inv-rank-use.bend as RU
import ./policy-law.bend as PL

def gk_of_rec(+xs: List<&2, T.Fact>, +u: Nat, g: T.Subject, e: {P.grant_recipient(xs, u, g) == True{} : Bool}) -> {D.grantee_known_to(xs, u, g) == True{} : Bool}:
  match g:
    case T.User{v}:
      {==}
    case T.Group{h}:
      {==}
    case T.Agent{+a}:
      L.and_r(P.agent_exists(xs, a), P.agent_known(xs, u, a), e)
    case T.Anonymous{}:
      L.absurd_ft({True{} == True{} : Bool}, e)

def gt_of_rec(+xs: List<&2, T.Fact>, +u: Nat, g: T.Subject, e: {P.grant_recipient(xs, u, g) == True{} : Bool}) -> {D.grant_target(xs, g) == True{} : Bool}:
  match g:
    case T.User{v}:
      e
    case T.Group{h}:
      e
    case T.Agent{+a}:
      L.and_l(P.agent_exists(xs, a), P.agent_known(xs, u, a), e)
    case T.Anonymous{}:
      L.absurd_ft({False{} == True{} : Bool}, e)

def gv_revoke(+xs: List<&2, T.Fact>, +g: T.Subject, +r: Nat) -> {Nat.is_eq(F.grant_value(Mu.write_grant(xs, g, r, 0n), g, r), 0n) == True{} : Bool}:
  %Equal.sym(Nat, F.grant_value(Mu.write_grant(xs, g, r, 0n), g, r), 0n, GV.gv0(Mu.write_grant(xs, g, r, 0n), g, r, GV.nm_dk(Mu.clear_origin(xs, g, r), g, r))) : {Nat.is_eq(_, 0n) == True{} : Bool}
  {==}

def gv_grant(+xs: List<&2, T.Fact>, +r: Nat, rank: Nat, g: T.Subject, e: {Nat.is_ge(rank, 1n) == True{} : Bool}) -> {Nat.is_eq(F.grant_value(Mu.write_grant(xs, g, r, rank), g, r), rank) == True{} : Bool}:
  match rank:
    case 0n:
      L.absurd_ft({Nat.is_eq(F.grant_value(Mu.write_grant(xs, g, r, 0n), g, r), 0n) == True{} : Bool}, e)
    case 1n+(+p):
      match g:
        case T.User{+u}:
          %Equal.sym(Bool, F.fact_eq(T.Fact{T.GrantUser{}, r, u, 1n+p}, T.Fact{T.GrantUser{}, r, u, 1n+p}), True{}, FL.fact_eq_refl(T.Fact{T.GrantUser{}, r, u, 1n+p})) : {Nat.is_eq(Bool.pick(Nat, _ || False{}, 1n+p, F.grant_value(F.remove(F.drop_key(F.drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 1n+p}), T.Fact{T.GrantUser{}, r, u, 1n+p}), T.User{u}, r)), 1n+p) == True{} : Bool}
          N.is_eq_refl(1n+p)
        case T.Group{+h}:
          %Equal.sym(Bool, F.fact_eq(T.Fact{T.GrantGroup{}, r, h, 1n+p}, T.Fact{T.GrantGroup{}, r, h, 1n+p}), True{}, FL.fact_eq_refl(T.Fact{T.GrantGroup{}, r, h, 1n+p})) : {Nat.is_eq(Bool.pick(Nat, _ || False{}, 1n+p, F.grant_value(F.remove(F.drop_key(xs, T.Fact{T.GrantGroup{}, r, h, 1n+p}), T.Fact{T.GrantGroup{}, r, h, 1n+p}), T.Group{h}, r)), 1n+p) == True{} : Bool}
          N.is_eq_refl(1n+p)
        case T.Agent{+a}:
          %Equal.sym(Bool, F.fact_eq(T.Fact{T.GrantAgent{}, r, a, 1n+p}, T.Fact{T.GrantAgent{}, r, a, 1n+p}), True{}, FL.fact_eq_refl(T.Fact{T.GrantAgent{}, r, a, 1n+p})) : {Nat.is_eq(Bool.pick(Nat, _ || False{}, 1n+p, F.grant_value(F.remove(F.drop_key(xs, T.Fact{T.GrantAgent{}, r, a, 1n+p}), T.Fact{T.GrantAgent{}, r, a, 1n+p}), T.Agent{a}, r)), 1n+p) == True{} : Bool}
          N.is_eq_refl(1n+p)
        case T.Anonymous{}:
          %Equal.sym(Bool, F.fact_eq(T.Fact{T.GrantUser{}, r, 0n, 1n+p}, T.Fact{T.GrantUser{}, r, 0n, 1n+p}), True{}, FL.fact_eq_refl(T.Fact{T.GrantUser{}, r, 0n, 1n+p})) : {Nat.is_eq(Bool.pick(Nat, _ || False{}, 1n+p, F.grant_value(F.remove(F.drop_key(xs, T.Fact{T.GrantUser{}, r, 0n, 1n+p}), T.Fact{T.GrantUser{}, r, 0n, 1n+p}), T.Anonymous{}, r)), 1n+p) == True{} : Bool}
          N.is_eq_refl(1n+p)

def Progress.manager_grant_revoke_succeed(s, valid, at, u, r, g, rank, manager, content, rank_valid):
  +mc = manager
  +rv = rank_valid
  +mg = RU.manages_of(Replay.snapshot(s), u, r, RS.reach(s, valid), mc)
  +act = PL.act_of(Sub.active(Replay.snapshot(s), u), Nat.max(Roles.private_role(Replay.snapshot(s), u, r), Anonymous.public_role(Replay.snapshot(s), 0n, None{}, r)), RU.ge4_max(Anonymous.user_role(Replay.snapshot(s), u, 0n, None{}, r), Sub.admin(Replay.snapshot(s), u) && Tree.alive(Replay.snapshot(s), r), mc))
  +al = PL.al_of(Sub.active(Replay.snapshot(s), u), Tree.alive(Replay.snapshot(s), r), Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), u, Tree.space_of(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r)), T.manager()), T.manager(), 0n)), mg)
  O.and_true(S.implies(P.grant_recipient(Replay.snapshot(s), u, g), S.succeeds(K.apply(s, T.Person{u}, T.Grant{r, g, rank}, at)) && Nat.is_eq(F.grant_value(Replay.snapshot(T.Event{s, T.Person{u}, T.Grant{r, g, rank}, at}), g, r), rank)), S.implies(P.grant_recipient(Replay.snapshot(s), u, g) || Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n), S.succeeds(K.apply(s, T.Person{u}, T.Revoke{r, g}, at)) && Nat.is_eq(F.grant_value(Replay.snapshot(T.Event{s, T.Person{u}, T.Revoke{r, g}, at}), g, r), 0n)), L.impl_intro(P.grant_recipient(Replay.snapshot(s), u, g), S.succeeds(K.apply(s, T.Person{u}, T.Grant{r, g, rank}, at)) && Nat.is_eq(F.grant_value(Replay.snapshot(T.Event{s, T.Person{u}, T.Grant{r, g, rank}, at}), g, r), rank), +h => O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.Grant{r, g, rank}, at)), Nat.is_eq(F.grant_value(Replay.snapshot(T.Event{s, T.Person{u}, T.Grant{r, g, rank}, at}), g, r), rank), O.succeeds_of(s, T.Person{u}, T.Grant{r, g, rank}, at, O.accepted(s, T.Person{u}, T.Grant{r, g, rank}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Grant{r, g, rank}, at), T.Forbidden{}, act, M.g_permit(D.manages(Replay.snapshot(s), u, r) || (D.recover(Replay.snapshot(s), u, r, g)), D.grantee_known_to(Replay.snapshot(s), u, g) || (False{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n)), Tree.alive(Replay.snapshot(s), r) && (D.grant_target(Replay.snapshot(s), g) || (False{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n))) && (False{} || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()))), L.or_true_l(D.manages(Replay.snapshot(s), u, r), D.recover(Replay.snapshot(s), u, r, g), mg), L.or_true_l(D.grantee_known_to(Replay.snapshot(s), u, g), False{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n), gk_of_rec(Replay.snapshot(s), u, g, h)), O.and_true(Tree.alive(Replay.snapshot(s), r) && (D.grant_target(Replay.snapshot(s), g) || (False{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n))), False{} || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager())), O.and_true(Tree.alive(Replay.snapshot(s), r), D.grant_target(Replay.snapshot(s), g) || (False{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n)), al, L.or_true_l(D.grant_target(Replay.snapshot(s), g), False{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n), gt_of_rec(Replay.snapshot(s), u, g, h))), rv))))), gv_grant(Replay.snapshot(s), r, rank, g, L.and_l(Nat.is_ge(rank, T.viewer()), Nat.is_le(rank, T.manager()), rv)))), L.impl_intro(P.grant_recipient(Replay.snapshot(s), u, g) || Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n), S.succeeds(K.apply(s, T.Person{u}, T.Revoke{r, g}, at)) && Nat.is_eq(F.grant_value(Replay.snapshot(T.Event{s, T.Person{u}, T.Revoke{r, g}, at}), g, r), 0n), +h => O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.Revoke{r, g}, at)), Nat.is_eq(F.grant_value(Replay.snapshot(T.Event{s, T.Person{u}, T.Revoke{r, g}, at}), g, r), 0n), O.succeeds_of(s, T.Person{u}, T.Revoke{r, g}, at, O.accepted(s, T.Person{u}, T.Revoke{r, g}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Revoke{r, g}, at), T.Forbidden{}, act, M.g_permit(D.manages(Replay.snapshot(s), u, r) || (D.recover(Replay.snapshot(s), u, r, g)), D.grantee_known_to(Replay.snapshot(s), u, g) || (True{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n)), Tree.alive(Replay.snapshot(s), r) && (D.grant_target(Replay.snapshot(s), g) || (True{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n))) && (True{} || (Nat.is_ge(0n, T.viewer()) && Nat.is_le(0n, T.manager()))), L.or_true_l(D.manages(Replay.snapshot(s), u, r), D.recover(Replay.snapshot(s), u, r, g), mg), FL.or_elim(P.grant_recipient(Replay.snapshot(s), u, g), Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n), {D.grantee_known_to(Replay.snapshot(s), u, g) || (True{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n)) == True{} : Bool}, h, h1 => L.or_true_l(D.grantee_known_to(Replay.snapshot(s), u, g), True{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n), gk_of_rec(Replay.snapshot(s), u, g, h1)), h2 => L.or_true_r2(D.grantee_known_to(Replay.snapshot(s), u, g), True{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n), h2)), O.and_true(Tree.alive(Replay.snapshot(s), r) && (D.grant_target(Replay.snapshot(s), g) || (True{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n))), True{} || (Nat.is_ge(0n, T.viewer()) && Nat.is_le(0n, T.manager())), O.and_true(Tree.alive(Replay.snapshot(s), r), D.grant_target(Replay.snapshot(s), g) || (True{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n)), al, FL.or_elim(P.grant_recipient(Replay.snapshot(s), u, g), Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n), {D.grant_target(Replay.snapshot(s), g) || (True{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n)) == True{} : Bool}, h, h1 => L.or_true_l(D.grant_target(Replay.snapshot(s), g), True{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n), gt_of_rec(Replay.snapshot(s), u, g, h1)), h2 => L.or_true_r2(D.grant_target(Replay.snapshot(s), g), True{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), g, r), 0n), h2))), {==}))))), gv_revoke(Replay.snapshot(s), g, r))))
