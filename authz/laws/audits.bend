import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/subjects.bend as Subjects
import ../kernel/replay.bend as R
import ../kernel/allocation.bend as A
import ../kernel/audits.bend as Audits
import ./support.bend as S
import ./intent-audits.bend as Intent

def admin_reader(+xs: List<&2, T.Fact>, +q: T.Request) -> Bool:
  match q:
    case T.Request{T.User{u}, now, link}: Subjects.admin(xs, u)
    case other: False{}

def space_reader(+s: T.State, +q: T.Request, +space: Nat) -> Bool:
  K.check(s, q, T.Audit{}, space) || (Nat.is_eq(Tree.node_kind(R.snapshot(s), space), 2n) && F.flag(R.snapshot(s), T.Tombstone{}, space) && admin_reader(R.snapshot(s), q))

def agent_reader(+xs: List<&2, T.Fact>, +q: T.Request, +a: Nat) -> Bool:
  match q:
    case T.Request{T.User{u}, now, link}: Subjects.active(xs, u) && (Subjects.admin(xs, u) || S.maybe_same(F.field(xs, T.AgentOwner{}, a), Some{u}))
    case other: False{}

# MA1: exact contents include genesis, payload, inclusion, and exclusion.
law space_audit_contents_are_exact:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +space: Nat
  {Audits.space_events(s, space) == Intent.space_history(s, space) : List<&2, T.AuditEntry>}

law agent_audit_contents_are_exact:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +agent: Nat
  {Audits.agent_events(s, agent) == Intent.agent_history(s, agent) : List<&2, T.AuditEntry>}

# R28/40/72: also fixes the public view on every unauthorized request.
law space_audit_reader_policy:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +q: T.Request
  for +space: Nat
  {K.audit(s, q, space) == Bool.pick(List<&2, T.AuditEntry>, space_reader(s, q, space), Audits.space_events(s, space), Nil{}) : List<&2, T.AuditEntry>}

# R48/72: observable owner/admin audit.
law agent_revocation_audit_policy:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +q: T.Request
  for +a: Nat
  {K.agent_audit(s, q, a) == Bool.pick(List<&2, T.AuditEntry>, agent_reader(R.snapshot(s), q, a), Audits.agent_events(s, a), Nil{}) : List<&2, T.AuditEntry>}

law admin_agent_revocation_records_readable_event:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +a: Nat
  for +u: Nat
  for admin: {Subjects.admin(R.snapshot(s), u) == True{} : Bool}
  for exists: {F.exists(F.field(R.snapshot(s), T.AgentOwner{}, a)) == True{} : Bool}
  {S.succeeds(K.apply(s, T.Person{u}, T.RevokeAgent{a}, at)) && Nat.is_eq(List.length(&2, T.AuditEntry, K.agent_audit(T.Event{s, T.Person{u}, T.RevokeAgent{a}, at}, S.request(u), a)), 1n+List.length(&2, T.AuditEntry, K.agent_audit(s, S.request(u), a))) == True{} : Bool}
