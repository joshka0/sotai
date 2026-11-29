import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anonymous
import ../kernel/replay.bend as Replay
import ../kernel/mutations.bend as M
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../laws/support.bend as S
import ../laws/command-progress.bend as Progress
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./facts-lib.bend as FL
import ./inv-rank-step.bend as RS
import ./inv-rank-use.bend as RU

def act_of(A: Bool, -x: Nat, e: {Nat.is_ge(Bool.pick(Nat, A, x, 0n), 4n) == True{} : Bool}) -> {A == True{} : Bool}:
  match A:
    case True{}:
      {==}
    case False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)

def al_of(A: Bool, AL: Bool, -M0: Nat, e: {Nat.is_eq(Bool.pick(Nat, A && AL, M0, 0n), 4n) == True{} : Bool}) -> {AL == True{} : Bool}:
  match A AL:
    case _ True{}:
      {==}
    case True{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case False{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)

def sf_refl(xs: List<&2, T.Fact>) -> {S.same_facts(xs, xs) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      O.and_true(F.fact_eq(h, h), S.same_facts(t, t), FL.fact_eq_refl(h), sf_refl(t))

def sf_restrict(+s: T.State, +u: Nat, +r: Nat, -at: Nat, hf: {F.flag(Replay.snapshot(s), T.Restricted{}, r) == True{} : Bool}) -> {S.same_facts(Replay.snapshot(T.Event{s, T.Person{u}, T.Restrict{r}, at}), Replay.snapshot(s)) == True{} : Bool}:
  %Equal.sym(Bool, F.flag(Replay.snapshot(s), T.Restricted{}, r), True{}, hf) : {S.same_facts(Bool.pick(List<&2, T.Fact>, _, Replay.snapshot(s), M.manager_grant(F.put(Replay.snapshot(s), T.Fact{T.Restricted{}, r, 0n, 0n}), Replay.actor_user(Replay.snapshot(s), T.Person{u}), r, True{})), Replay.snapshot(s)) == True{} : Bool}
  sf_refl(Replay.snapshot(s))

def sf_unrestrict(+s: T.State, +u: Nat, +r: Nat, -at: Nat, hf: {Bool.not(F.flag(Replay.snapshot(s), T.Restricted{}, r)) == True{} : Bool}) -> {S.same_facts(Replay.snapshot(T.Event{s, T.Person{u}, T.Unrestrict{r}, at}), Replay.snapshot(s)) == True{} : Bool}:
  %Equal.sym(Bool, F.flag(Replay.snapshot(s), T.Restricted{}, r), False{}, L.not_true(F.flag(Replay.snapshot(s), T.Restricted{}, r), hf)) : {S.same_facts(Bool.pick(List<&2, T.Fact>, _, M.unrestrict(Replay.snapshot(s), r), Replay.snapshot(s)), Replay.snapshot(s)) == True{} : Bool}
  sf_refl(Replay.snapshot(s))

def Progress.manager_policy_changes_succeed(s, valid, at, u, r, manager, content):
  +mc = manager
  +ct = content
  +mg = RU.manages_of(Replay.snapshot(s), u, r, RS.reach(s, valid), mc)
  +act = act_of(Sub.active(Replay.snapshot(s), u), Nat.max(Roles.private_role(Replay.snapshot(s), u, r), Anonymous.public_role(Replay.snapshot(s), 0n, None{}, r)), RU.ge4_max(Anonymous.user_role(Replay.snapshot(s), u, 0n, None{}, r), Sub.admin(Replay.snapshot(s), u) && Tree.alive(Replay.snapshot(s), r), mc))
  +al = al_of(Sub.active(Replay.snapshot(s), u), Tree.alive(Replay.snapshot(s), r), Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), u, Tree.space_of(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r)), T.manager()), T.manager(), 0n)), mg)
  O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.Publish{r}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.Unpublish{r}, at)), S.implies(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.Unrestrict{r}, at)) && S.implies(F.flag(Replay.snapshot(s), T.Restricted{}, r), S.same_facts(Replay.snapshot(T.Event{s, T.Person{u}, T.Restrict{r}, at}), Replay.snapshot(s))) && S.implies(Bool.not(F.flag(Replay.snapshot(s), T.Restricted{}, r)), S.same_facts(Replay.snapshot(T.Event{s, T.Person{u}, T.Unrestrict{r}, at}), Replay.snapshot(s)))), O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.Publish{r}, at)), S.succeeds(K.apply(s, T.Person{u}, T.Unpublish{r}, at)), O.succeeds_of(s, T.Person{u}, T.Publish{r}, at, O.accepted(s, T.Person{u}, T.Publish{r}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Publish{r}, at), T.Forbidden{}, act, Dec.vt_req_permit(Tree.alive(Replay.snapshot(s), r) && Nat.is_gt(r, 0n), D.manages(Replay.snapshot(s), u, r), O.and_true(Tree.alive(Replay.snapshot(s), r), Nat.is_gt(r, 0n), al, ct), mg)))), O.succeeds_of(s, T.Person{u}, T.Unpublish{r}, at, O.accepted(s, T.Person{u}, T.Unpublish{r}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Unpublish{r}, at), T.Forbidden{}, act, Dec.vt_req_permit(Tree.alive(Replay.snapshot(s), r) && Nat.is_gt(r, 0n), D.manages(Replay.snapshot(s), u, r), O.and_true(Tree.alive(Replay.snapshot(s), r), Nat.is_gt(r, 0n), al, ct), mg))))), L.impl_intro(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.Unrestrict{r}, at)) && S.implies(F.flag(Replay.snapshot(s), T.Restricted{}, r), S.same_facts(Replay.snapshot(T.Event{s, T.Person{u}, T.Restrict{r}, at}), Replay.snapshot(s))) && S.implies(Bool.not(F.flag(Replay.snapshot(s), T.Restricted{}, r)), S.same_facts(Replay.snapshot(T.Event{s, T.Person{u}, T.Unrestrict{r}, at}), Replay.snapshot(s))), +h => O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.Unrestrict{r}, at)) && S.implies(F.flag(Replay.snapshot(s), T.Restricted{}, r), S.same_facts(Replay.snapshot(T.Event{s, T.Person{u}, T.Restrict{r}, at}), Replay.snapshot(s))), S.implies(Bool.not(F.flag(Replay.snapshot(s), T.Restricted{}, r)), S.same_facts(Replay.snapshot(T.Event{s, T.Person{u}, T.Unrestrict{r}, at}), Replay.snapshot(s))), O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.Unrestrict{r}, at)), S.implies(F.flag(Replay.snapshot(s), T.Restricted{}, r), S.same_facts(Replay.snapshot(T.Event{s, T.Person{u}, T.Restrict{r}, at}), Replay.snapshot(s))), O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)), S.succeeds(K.apply(s, T.Person{u}, T.Unrestrict{r}, at)), O.succeeds_of(s, T.Person{u}, T.Restrict{r}, at, O.accepted(s, T.Person{u}, T.Restrict{r}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Restrict{r}, at), T.Forbidden{}, act, Dec.vt_req_permit(Tree.alive(Replay.snapshot(s), r) && Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), D.manages(Replay.snapshot(s), u, r) || C.creator_restricts(Replay.snapshot(s), u, r), O.and_true(Tree.alive(Replay.snapshot(s), r), Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), al, h), L.or_true_l(D.manages(Replay.snapshot(s), u, r), C.creator_restricts(Replay.snapshot(s), u, r), mg))))), O.succeeds_of(s, T.Person{u}, T.Unrestrict{r}, at, O.accepted(s, T.Person{u}, T.Unrestrict{r}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Unrestrict{r}, at), T.Forbidden{}, act, Dec.vt_req_permit(Tree.alive(Replay.snapshot(s), r) && Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), D.manages(Replay.snapshot(s), u, r), O.and_true(Tree.alive(Replay.snapshot(s), r), Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), al, h), mg))))), L.impl_intro(F.flag(Replay.snapshot(s), T.Restricted{}, r), S.same_facts(Replay.snapshot(T.Event{s, T.Person{u}, T.Restrict{r}, at}), Replay.snapshot(s)), hf => sf_restrict(s, u, r, at, hf))), L.impl_intro(Bool.not(F.flag(Replay.snapshot(s), T.Restricted{}, r)), S.same_facts(Replay.snapshot(T.Event{s, T.Person{u}, T.Unrestrict{r}, at}), Replay.snapshot(s)), hf => sf_unrestrict(s, u, r, at, hf)))))
