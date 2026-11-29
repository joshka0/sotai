import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as Replay
import ../kernel/users.bend as Users
import ../laws/support.bend as S
import ../laws/lifecycle-invariants.bend as LI
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./has.bend as H
import ./facts-lib.bend as FL
import ./audits.bend as AU
import ./uq-lib.bend as U
import ./rv-ao.bend as RA
import ./rv-noao.bend as RN
import ./ao-reach.bend as AOR
import ./af-del.bend as AD
import ./delete-user.bend as DU

# The deletion frame: survivors are fresh and old or markers; fresh old facts survive.

def imp_mp(p: Bool, -q: Bool, i: {Bool.not(p) || q == True{} : Bool}, hp: {p == True{} : Bool}) -> {q == True{} : Bool}:
  match p:
    case True{}:
      i
    case False{}:
      L.absurd_ft({q == True{} : Bool}, hp)

# A revocation the reservation added names an agent the user owned.
def core2(b: Bool, c: Bool, +xs: List<&2, T.Fact>, +u: Nat, +o: Nat, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, eb: {F.has(xs, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) == b : Bool}, ec: {LI.owned(xs, o, u) == c : Bool}) -> {S.implies(F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), T.Fact{T.AgentRevoked{}, o, 0n, 0n}), b || c) == True{} : Bool}:
  match b c:
    case True{} True{}:
      L.or_true_r(Bool.not(F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), T.Fact{T.AgentRevoked{}, o, 0n, 0n})))
    case True{} False{}:
      L.or_true_r(Bool.not(F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), T.Fact{T.AgentRevoked{}, o, 0n, 0n})))
    case False{} True{}:
      L.or_true_r(Bool.not(F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), T.Fact{T.AgentRevoked{}, o, 0n, 0n})))
    case False{} False{}:
      %Equal.sym(Bool, F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), T.Fact{T.AgentRevoked{}, o, 0n, 0n}), False{}, RA.ra_down(xs, u, Users.prune(xs, xs, u), o, Equal.trans(Bool, F.has(Users.prune(xs, xs, u), T.Fact{T.AgentRevoked{}, o, 0n, 0n}), F.has(xs, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) && Users.keep(xs, u, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), False{}, DU.has_prune(xs, xs, u, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), L.and_false_l(F.has(xs, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), Users.keep(xs, u, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), eb)), RN.ao_noao(xs, o, u, ao, Equal.trans(Bool, F.exists(F.field(xs, T.AgentOwner{}, o)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, o)), u), S.maybe_same(F.field(xs, T.AgentOwner{}, o), Some{u}), False{}, AU.owner_test(F.field(xs, T.AgentOwner{}, o), u), ec)))) : {S.implies(_, False{}) == True{} : Bool}
      {==}

def ar_imp(+xs: List<&2, T.Fact>, +u: Nat, f: T.Fact, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, +ea: {DU.ar(f) == True{} : Bool}) -> {S.implies(F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), f), F.has(xs, f) || LI.deletion_added_fact(xs, u, f)) == True{} : Bool}:
  match f:
    case T.Fact{+rel, +o, +w, +v}:
      %Equal.sym(T.Relation, rel, T.AgentRevoked{}, FL.code_inj(rel, T.AgentRevoked{}, N.eq_of_is_eq(F.relation_code(rel), F.relation_code(T.AgentRevoked{}), L.and_l(F.same_relation(rel, T.AgentRevoked{}), Nat.is_eq(w, 0n), L.and_l(F.same_relation(rel, T.AgentRevoked{}) && Nat.is_eq(w, 0n), Nat.is_eq(v, 0n), ea))))) : {S.implies(F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), T.Fact{_, o, w, v}), F.has(xs, T.Fact{_, o, w, v}) || LI.deletion_added_fact(xs, u, T.Fact{_, o, w, v})) == True{} : Bool}
      %Equal.sym(Nat, w, 0n, N.eq_of_is_eq(w, 0n, L.and_r(F.same_relation(rel, T.AgentRevoked{}), Nat.is_eq(w, 0n), L.and_l(F.same_relation(rel, T.AgentRevoked{}) && Nat.is_eq(w, 0n), Nat.is_eq(v, 0n), ea)))) : {S.implies(F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), T.Fact{T.AgentRevoked{}, o, _, v}), F.has(xs, T.Fact{T.AgentRevoked{}, o, _, v}) || LI.deletion_added_fact(xs, u, T.Fact{T.AgentRevoked{}, o, _, v})) == True{} : Bool}
      %Equal.sym(Nat, v, 0n, N.eq_of_is_eq(v, 0n, L.and_r(F.same_relation(rel, T.AgentRevoked{}) && Nat.is_eq(w, 0n), Nat.is_eq(v, 0n), ea))) : {S.implies(F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), T.Fact{T.AgentRevoked{}, o, 0n, _}), F.has(xs, T.Fact{T.AgentRevoked{}, o, 0n, _}) || LI.deletion_added_fact(xs, u, T.Fact{T.AgentRevoked{}, o, 0n, _})) == True{} : Bool}
      core2(F.has(xs, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), LI.owned(xs, o, u), xs, u, o, ao, {==}, {==})

def ud_added(+xs: List<&2, T.Fact>, +u: Nat, +f: T.Fact, he: {F.fact_eq(T.Fact{T.UserDeleted{}, u, 0n, 0n}, f) == True{} : Bool}) -> {F.has(xs, f) || LI.deletion_added_fact(xs, u, f) == True{} : Bool}:
  %FL.fact_eq_eq(T.Fact{T.UserDeleted{}, u, 0n, 0n}, f, he) : {F.has(xs, _) || LI.deletion_added_fact(xs, u, _) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(u, u), True{}, N.is_eq_refl(u)) : {F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) || (_ || False{}) == True{} : Bool}
  L.or_true_r(F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}))

def ra_added(+xs: List<&2, T.Fact>, +u: Nat, +f: T.Fact, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, +hr: {F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), f) == True{} : Bool}) -> {F.has(xs, f) || LI.deletion_added_fact(xs, u, f) == True{} : Bool}:
  FL.or_elim(DU.ar(f), F.has(Users.prune(xs, xs, u), f), {F.has(xs, f) || LI.deletion_added_fact(xs, u, f) == True{} : Bool}, DU.ra(xs, u, Users.prune(xs, xs, u), f, hr), ha => imp_mp(F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), f), F.has(xs, f) || LI.deletion_added_fact(xs, u, f), ar_imp(xs, u, f, ao, ha), hr), hp => L.or_true_l(F.has(xs, f), LI.deletion_added_fact(xs, u, f), L.and_l(F.has(xs, f), Users.keep(xs, u, f), Equal.trans(Bool, F.has(xs, f) && Users.keep(xs, u, f), F.has(Users.prune(xs, xs, u), f), True{}, Equal.sym(Bool, F.has(Users.prune(xs, xs, u), f), F.has(xs, f) && Users.keep(xs, u, f), DU.has_prune(xs, xs, u, f)), hp))))

# A surviving fact is the deletion marker or survived the reservation.
def split(+xs: List<&2, T.Fact>, +u: Nat, +f: T.Fact, -G: Type, h: {F.has(Users.delete(xs, u), f) == True{} : Bool}, fu: {F.fact_eq(T.Fact{T.UserDeleted{}, u, 0n, 0n}, f) == True{} : Bool} -> G, fr: {F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), f) == True{} : Bool} -> G) -> G:
  FL.or_elim(F.fact_eq(T.Fact{T.UserDeleted{}, u, 0n, 0n}, f), F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), f) && Bool.not(F.fact_eq(f, T.Fact{T.UserDeleted{}, u, 0n, 0n})), G, Equal.trans(Bool, F.fact_eq(T.Fact{T.UserDeleted{}, u, 0n, 0n}, f) || (F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), f) && Bool.not(F.fact_eq(f, T.Fact{T.UserDeleted{}, u, 0n, 0n}))), F.has(Users.delete(xs, u), f), True{}, Equal.sym(Bool, F.has(Users.delete(xs, u), f), F.fact_eq(T.Fact{T.UserDeleted{}, u, 0n, 0n}, f) || (F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), f) && Bool.not(F.fact_eq(f, T.Fact{T.UserDeleted{}, u, 0n, 0n}))), H.has_put(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), T.Fact{T.UserDeleted{}, u, 0n, 0n}, f)), h), fu, hr => fr(L.and_l(F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), f), Bool.not(F.fact_eq(f, T.Fact{T.UserDeleted{}, u, 0n, 0n})), hr)))

def a_ud(+xs: List<&2, T.Fact>, +u: Nat, +f: T.Fact, +he: {F.fact_eq(T.Fact{T.UserDeleted{}, u, 0n, 0n}, f) == True{} : Bool}) -> {Bool.not(LI.stale_user_fact(xs, u, f)) && (F.has(xs, f) || LI.deletion_added_fact(xs, u, f)) == True{} : Bool}:
  O.and_true(Bool.not(LI.stale_user_fact(xs, u, f)), F.has(xs, f) || LI.deletion_added_fact(xs, u, f), L.not_false(LI.stale_user_fact(xs, u, f), DU.ud_case(xs, u, f, he)), ud_added(xs, u, f, he))

def a_ra(+xs: List<&2, T.Fact>, +u: Nat, +f: T.Fact, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, +hr: {F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), f) == True{} : Bool}) -> {Bool.not(LI.stale_user_fact(xs, u, f)) && (F.has(xs, f) || LI.deletion_added_fact(xs, u, f)) == True{} : Bool}:
  O.and_true(Bool.not(LI.stale_user_fact(xs, u, f)), F.has(xs, f) || LI.deletion_added_fact(xs, u, f), L.not_false(LI.stale_user_fact(xs, u, f), DU.survive(xs, u, f, hr)), ra_added(xs, u, f, ao, hr))

def part_a(+xs: List<&2, T.Fact>, +u: Nat, +f: T.Fact, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, h: {F.has(Users.delete(xs, u), f) == True{} : Bool}) -> {Bool.not(LI.stale_user_fact(xs, u, f)) && (F.has(xs, f) || LI.deletion_added_fact(xs, u, f)) == True{} : Bool}:
  split(xs, u, f, {Bool.not(LI.stale_user_fact(xs, u, f)) && (F.has(xs, f) || LI.deletion_added_fact(xs, u, f)) == True{} : Bool}, h, he => a_ud(xs, u, f, he), hr => a_ra(xs, u, f, ao, hr))

# Converse of keep_not_stale: a fact that is not stale is kept by the prune.
def keep_fresh(+xs: List<&2, T.Fact>, +u: Nat, f: T.Fact, e: {LI.stale_user_fact(xs, u, f) == False{} : Bool}) -> {Users.keep(xs, u, f) == True{} : Bool}:
  match f:
    case T.Fact{+r, +o, +who, +v}:
      %Equal.sym(Bool, F.exists(F.field(xs, T.AgentOwner{}, o)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, o)), u), S.maybe_same(F.field(xs, T.AgentOwner{}, o), Some{u}), AU.owner_test(F.field(xs, T.AgentOwner{}, o), u)) : {Bool.not((Nat.is_eq(o, u) && (F.same_relation(r, T.KnownUser{}) || F.same_relation(r, T.Active{}) || F.same_relation(r, T.Admin{}) || F.same_relation(r, T.CreatorUser{}) || F.same_relation(r, T.SyncedUser{}) || F.same_relation(r, T.SyncDisabled{}) || F.same_relation(r, T.LocalDisabled{}))) || (Nat.is_eq(who, u) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.RestrictGrant{}) || F.same_relation(r, T.FolderCreator{}))) || (_ && (F.same_relation(r, T.AgentOwner{}) || F.same_relation(r, T.AgentMaximum{}) || F.same_relation(r, T.AgentScope{}) || F.same_relation(r, T.AgentBounded{}))) || (F.same_relation(r, T.GrantAgent{}) && (F.exists(F.field(xs, T.AgentOwner{}, who)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, who)), u)))) == True{} : Bool}
      %Equal.sym(Bool, F.exists(F.field(xs, T.AgentOwner{}, who)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, who)), u), S.maybe_same(F.field(xs, T.AgentOwner{}, who), Some{u}), AU.owner_test(F.field(xs, T.AgentOwner{}, who), u)) : {Bool.not((Nat.is_eq(o, u) && (F.same_relation(r, T.KnownUser{}) || F.same_relation(r, T.Active{}) || F.same_relation(r, T.Admin{}) || F.same_relation(r, T.CreatorUser{}) || F.same_relation(r, T.SyncedUser{}) || F.same_relation(r, T.SyncDisabled{}) || F.same_relation(r, T.LocalDisabled{}))) || (Nat.is_eq(who, u) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.RestrictGrant{}) || F.same_relation(r, T.FolderCreator{}))) || (S.maybe_same(F.field(xs, T.AgentOwner{}, o), Some{u}) && (F.same_relation(r, T.AgentOwner{}) || F.same_relation(r, T.AgentMaximum{}) || F.same_relation(r, T.AgentScope{}) || F.same_relation(r, T.AgentBounded{}))) || (F.same_relation(r, T.GrantAgent{}) && _)) == True{} : Bool}
      L.not_false(LI.stale_user_fact(xs, u, T.Fact{r, o, who, v}), e)

def part_b(+xs: List<&2, T.Fact>, +u: Nat, +f: T.Fact, +h: {Bool.not(LI.stale_user_fact(xs, u, f)) && F.has(xs, f) == True{} : Bool}) -> {F.has(Users.delete(xs, u), f) == True{} : Bool}:
  H.put_mono(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), T.Fact{T.UserDeleted{}, u, 0n, 0n}, f, AD.rs_mono(xs, u, Users.prune(xs, xs, u), f, Equal.trans(Bool, F.has(Users.prune(xs, xs, u), f), F.has(xs, f) && Users.keep(xs, u, f), True{}, DU.has_prune(xs, xs, u, f), O.and_true(F.has(xs, f), Users.keep(xs, u, f), L.and_r(Bool.not(LI.stale_user_fact(xs, u, f)), F.has(xs, f), h), keep_fresh(xs, u, f, L.not_true(LI.stale_user_fact(xs, u, f), L.and_l(Bool.not(LI.stale_user_fact(xs, u, f)), F.has(xs, f), h)))))))

def frame(+xs: List<&2, T.Fact>, +u: Nat, +f: T.Fact, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}) -> {S.implies(F.has(Users.delete(xs, u), f), Bool.not(LI.stale_user_fact(xs, u, f)) && (F.has(xs, f) || LI.deletion_added_fact(xs, u, f))) && S.implies(Bool.not(LI.stale_user_fact(xs, u, f)) && F.has(xs, f), F.has(Users.delete(xs, u), f)) == True{} : Bool}:
  O.and_true(S.implies(F.has(Users.delete(xs, u), f), Bool.not(LI.stale_user_fact(xs, u, f)) && (F.has(xs, f) || LI.deletion_added_fact(xs, u, f))), S.implies(Bool.not(LI.stale_user_fact(xs, u, f)) && F.has(xs, f), F.has(Users.delete(xs, u), f)), L.impl_intro(F.has(Users.delete(xs, u), f), Bool.not(LI.stale_user_fact(xs, u, f)) && (F.has(xs, f) || LI.deletion_added_fact(xs, u, f)), h => part_a(xs, u, f, ao, h)), L.impl_intro(Bool.not(LI.stale_user_fact(xs, u, f)) && F.has(xs, f), F.has(Users.delete(xs, u), f), h => part_b(xs, u, f, h)))

def LI.deleted_user_has_no_authority_records(s, valid, at, actor, u, fact, accepted):
  frame(Replay.snapshot(s), u, fact, AOR.reach(s, valid))
