import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/subjects.bend as Subjects
import ../kernel/views.bend as V
import ./support.bend as S

# Describe the relation set without calling grants-view.grants.
def grant_on(+xs: List<&2, T.Fact>, +r: Nat, +fact: T.Fact) -> Bool:
  match fact:
    case T.Fact{rel, o, who, rank}: Nat.is_eq(o, r) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.GrantGroup{}) || F.same_relation(rel, T.GrantAgent{})) && F.has(xs, fact)

def unique_facts(+xs: List<&2, T.Fact>) -> Bool:
  match xs:
    case Nil{}: True{}
    case h <> rest: Bool.not(F.has(rest, h)) && unique_facts(rest)

def real_grants(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +r: Nat) -> Bool:
  match scan:
    case Nil{}: True{}
    case h <> rest: grant_on(xs, r, h) && real_grants(rest, xs, r)

def exact_grant_result(+out: T.GrantAnswer, +xs: List<&2, T.Fact>, +r: Nat, +fact: T.Fact) -> Bool:
  match out:
    case T.GrantResults{tuples}: unique_facts(tuples) && real_grants(tuples, xs, r) && S.bool_same(F.has(tuples, fact), grant_on(xs, r, fact))
    case T.GrantsNotFound{}: False{}

# R59: an authorized result must exist and include all and only actual grants.
law grant_listing_is_exact:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +u: Nat
  for +r: Nat
  for +fact: T.Fact
  for visible: {V.visible(R.snapshot(s), S.request(u), r) == True{} : Bool}
  for authorized: {Subjects.admin(R.snapshot(s), u) || K.check(s, S.request(u), T.Manage{}, r) == True{} : Bool}
  {exact_grant_result(K.list_grants(s, S.request(u), r), R.snapshot(s), r, fact) == True{} : Bool}

# R43/58: constrains recheck independently of both refresh implementations.
law session_rank_matches_current_permissions:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +q: T.Request
  for +r: Nat
  {K.recheck(s, q, r) == S.policy_rank(s, q, r) : Nat}
