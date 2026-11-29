import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/subjects.bend as Subjects
import ../kernel/tree.bend as Tree
import ../kernel/audits.bend as Audits
import ./support.bend as S
import ./intent-predicates.bend as P

def user_or_group(+who: T.Subject) -> Bool:
  match who:
    case T.User{u}: True{}
    case T.Group{g}: True{}
    case other: False{}

def share(+s: T.State, +a: Nat, +r: Nat) -> Bool:
  K.check(s, T.Request{T.Agent{a}, 0n, None{}}, T.Share{}, r)

def owner(+s: T.State, +a: Nat) -> Nat:
  F.number(F.field(R.snapshot(s), T.AgentOwner{}, a))

def grant_allowed(+s: T.State, +a: Nat, +r: Nat, +who: T.Subject, +rank: Nat, +at: Nat) -> Bool:
  P.active_actor(R.snapshot(s), T.Token{a}) && share(s, a, r) && user_or_group(who) && S.succeeds(K.apply(s, T.Person{owner(s, a)}, T.Grant{r, who, rank}, at))

def revoke_allowed(+s: T.State, +a: Nat, +r: Nat, +who: T.Subject, +at: Nat) -> Bool:
  P.active_actor(R.snapshot(s), T.Token{a}) && share(s, a, r) && S.succeeds(K.apply(s, T.Person{owner(s, a)}, T.Revoke{r, who}, at))

law token_grant_exactly_bounded:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +a: Nat
  for +r: Nat
  for +who: T.Subject
  for +rank: Nat
  for +at: Nat
  {S.succeeds(K.apply(s, T.Token{a}, T.Grant{r, who, rank}, at)) == grant_allowed(s, a, r, who, rank, at) : Bool}

law token_revoke_exactly_bounded:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +a: Nat
  for +r: Nat
  for +who: T.Subject
  for +at: Nat
  {S.succeeds(K.apply(s, T.Token{a}, T.Revoke{r, who}, at)) == revoke_allowed(s, a, r, who, at) : Bool}

law token_never_grants_agent_or_anonymous:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +a: Nat
  for +r: Nat
  for +recipient: Nat
  for +rank: Nat
  for +at: Nat
  {S.succeeds(K.apply(s, T.Token{a}, T.Grant{r, T.Agent{recipient}, rank}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.Grant{r, T.Anonymous{}, rank}, at)) == False{} : Bool}

law token_grant_retains_actor:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +a: Nat
  for +r: Nat
  for +who: T.Subject
  for +rank: Nat
  for +at: Nat
  for allowed: {grant_allowed(s, a, r, who, rank, at) == True{} : Bool}
  {K.apply(s, T.Token{a}, T.Grant{r, who, rank}, at) == T.Accepted{T.Event{s, T.Token{a}, T.Grant{r, who, rank}, at}} : T.Outcome}

law token_revoke_retains_actor:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +a: Nat
  for +r: Nat
  for +who: T.Subject
  for +at: Nat
  for allowed: {revoke_allowed(s, a, r, who, at) == True{} : Bool}
  {K.apply(s, T.Token{a}, T.Revoke{r, who}, at) == T.Accepted{T.Event{s, T.Token{a}, T.Revoke{r, who}, at}} : T.Outcome}

law token_grant_enters_space_audit:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +a: Nat
  for +r: Nat
  for +who: T.Subject
  for +rank: Nat
  for +at: Nat
  for +space: Nat
  for allowed: {grant_allowed(s, a, r, who, rank, at) == True{} : Bool}
  for target: {Nat.is_eq(Tree.node_kind(R.snapshot(s), space), 2n) && Tree.beneath(R.snapshot(s), space, r) == True{} : Bool}
  {Audits.space_events(T.Event{s, T.Token{a}, T.Grant{r, who, rank}, at}, space) == T.AuditEntry{T.Token{a}, T.Grant{r, who, rank}} <> Audits.space_events(s, space) : List<&2, T.AuditEntry>}

law token_revoke_enters_space_audit:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +a: Nat
  for +r: Nat
  for +who: T.Subject
  for +at: Nat
  for +space: Nat
  for allowed: {revoke_allowed(s, a, r, who, at) == True{} : Bool}
  for target: {Nat.is_eq(Tree.node_kind(R.snapshot(s), space), 2n) && Tree.beneath(R.snapshot(s), space, r) == True{} : Bool}
  {Audits.space_events(T.Event{s, T.Token{a}, T.Revoke{r, who}, at}, space) == T.AuditEntry{T.Token{a}, T.Revoke{r, who}} <> Audits.space_events(s, space) : List<&2, T.AuditEntry>}
