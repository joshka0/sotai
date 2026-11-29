import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/subjects.bend as Subjects
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ./support.bend as S

# Intent helpers; they never call the kernel's batch decision, routing or fold.
def admin_only_read(+s: T.State, +q: T.Request, +r: Nat) -> Bool:
  match q:
    case T.Request{T.User{u}, now, link}: Subjects.admin(R.snapshot(s), u) && Nat.is_eq(S.user_rank(s, u, now, link, r), 0n)
    case other: False{}

def single(+c: T.SpaceChange) -> T.Command:
  match c:
    case T.SpaceGrant{r, who, rank}: T.Grant{r, who, rank}
    case T.SpaceRevoke{r, who}: T.Revoke{r, who}

def target(+c: T.SpaceChange) -> Nat:
  match c:
    case T.SpaceGrant{r, who, rank}: r
    case T.SpaceRevoke{r, who}: r

def recipient(+c: T.SpaceChange) -> T.Subject:
  match c:
    case T.SpaceGrant{r, who, rank}: who
    case T.SpaceRevoke{r, who}: who

def space_change(+xs: List<&2, T.Fact>, +c: T.SpaceChange) -> Bool:
  Nat.is_eq(Tree.node_kind(xs, target(c)), 2n) && S.user_or_group(recipient(c))

def single_refusal(+index: Nat, +out: T.Outcome, +rest: List<&2, T.Refusal>) -> List<&2, T.Refusal>:
  match out:
    case T.Accepted{t}: rest
    case T.Rejected{reason}: T.Refusal{index, reason} <> rest

# A change outside rule 108 is invalid; a target the admin cannot see is not found.
def change_outcome(+s: T.State, +u: Nat, +c: T.SpaceChange, +at: Nat) -> T.Outcome:
  Bool.pick(T.Outcome, space_change(R.snapshot(s), c), K.apply(s, T.Person{u}, single(c), at),
    T.Rejected{Bool.pick(T.Reason, K.check(s, S.request(u), T.Read{}, target(c)), T.Invalid{}, T.NotFoundReason{})})

def expected_refusals(+changes: List<&2, T.SpaceChange>, +s: T.State, +u: Nat, +at: Nat, +index: Nat) -> List<&2, T.Refusal>:
  match changes:
    case Nil{}: Nil{}
    case +c <> rest: single_refusal(index, change_outcome(s, u, c, at), expected_refusals(rest, s, u, at, 1n+index))

def batch_outcome(+found: List<&2, T.Refusal>, +accepted: T.State) -> T.Outcome:
  match found:
    case Nil{}: T.Accepted{accepted}
    case h <> t: T.Rejected{T.BatchRefused{h <> t}}

def singles(+changes: List<&2, T.SpaceChange>, +s: T.State, +actor: T.Actor, +at: Nat) -> T.State:
  match changes:
    case Nil{}: s
    case c <> rest: singles(rest, T.Event{s, actor, single(c), at}, actor, at)

# R107/112: a read that only rule 105 allows is marked; every other answer is check.
law admin_only_reads_are_marked:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +q: T.Request
  for +r: Nat
  {K.read_answer(s, q, r) == Bool.pick(T.ReadAnswer, K.check(s, q, T.Read{}, r), Bool.pick(T.ReadAnswer, admin_only_read(s, q, r), T.FoundByAdminRead{}, T.Found{}), T.NotFound{}) : T.ReadAnswer}

# R110: an admin's batch is accepted exactly when each change alone would be,
# and its refusal names every refused change with that change's own reason.
law admin_batch_matches_single_changes:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +c: T.SpaceChange
  for +rest: List<&2, T.SpaceChange>
  for administrator: {Subjects.admin(R.snapshot(s), u) == True{} : Bool}
  {(K.apply(s, T.Person{u}, T.AdminBatch{c <> rest}, at), K.apply(s, T.Person{u}, T.AdminBatch{Nil{}}, at)) == (batch_outcome(expected_refusals(c <> rest, s, u, at, 0n), T.Event{s, T.Person{u}, T.AdminBatch{c <> rest}, at}), T.Rejected{T.Invalid{}}) : T.Outcome & T.Outcome}

# R108/110: a batch has the effect and the space audit of its changes run one by one.
law admin_batch_applies_changes_in_order:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +actor: T.Actor
  for +changes: List<&2, T.SpaceChange>
  for +at: Nat
  for +q: T.Request
  for +space: Nat
  {(R.snapshot(T.Event{s, actor, T.AdminBatch{changes}, at}), K.audit(T.Event{s, actor, T.AdminBatch{changes}, at}, q, space)) == (R.snapshot(singles(changes, s, actor, at)), K.audit(singles(changes, s, actor, at), q, space)) : List<&2, T.Fact> & List<&2, T.AuditEntry>}
