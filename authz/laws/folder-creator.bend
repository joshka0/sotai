import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ../kernel/views.bend as V
import ../kernel/audits.bend as Audits
import ./support.bend as S
import ./intent-folder-creator.bend as Creator

# The four access changes of rule 140, at one content resource.
type Change is Data:
  ChangeGrant{who: T.Subject, rank: Nat}
  ChangeRevoke{who: T.Subject}
  ChangeRestrict{}
  ChangeUnrestrict{}

def change_at(+op: Change, +r: Nat) -> T.Command:
  match op:
    case ChangeGrant{who, rank}: T.Grant{r, who, rank}
    case ChangeRevoke{who}: T.Revoke{r, who}
    case ChangeRestrict{}: T.Restrict{r}
    case ChangeUnrestrict{}: T.Unrestrict{r}

# R137: progress. The creator of a live, empty, open folder restricts it.
law creator_restricts_empty_folder:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +r: Nat
  for alive: {Tree.alive(R.snapshot(s), r) == True{} : Bool}
  for eligible: {Creator.may_restrict(s, u, r) == True{} : Bool}
  {S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)) == True{} : Bool}

# R138: the recorded creator is exactly the creator read from the log.
law folder_creator_exact:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +f: Nat
  {F.field(R.snapshot(s), T.FolderCreator{}, f) == Creator.creator(s, f) : Maybe<&2, Nat>}

# R138: the creator record gives no role and no access. `apply` and audits are not compared.
law creator_gives_no_access:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +q: T.Request
  for +action: T.Action
  for +r: Nat
  {S.bool_same(V.can(Creator.erase(R.snapshot(s)), q, action, r), K.check(s, q, action, r)) && Nat.is_eq(V.granted_role(Creator.erase(R.snapshot(s)), q, r), V.granted_role(R.snapshot(s), q, r)) && S.bool_same(V.admin_read(Creator.erase(R.snapshot(s)), q, r), V.admin_read(R.snapshot(s), q, r)) == True{} : Bool}

# R140: a person's accepted access change on a folder or page is the newest entry of its space's audit.
law person_access_change_is_audited:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +op: Change
  for +r: Nat
  for +space: Nat
  for space_kind: {Tree.node_kind(R.snapshot(s), space) == 2n : Nat}
  for below: {Tree.beneath(R.snapshot(s), space, r) == True{} : Bool}
  for content: {Nat.is_ge(Tree.node_kind(R.snapshot(s), r), 3n) == True{} : Bool}
  for accepted: {S.succeeds(K.apply(s, T.Person{u}, change_at(op, r), at)) == True{} : Bool}
  {Audits.space_events(T.Event{s, T.Person{u}, change_at(op, r), at}, space) == T.AuditEntry{T.Person{u}, change_at(op, r)} <> Audits.space_events(s, space) : List<&2, T.AuditEntry>}
