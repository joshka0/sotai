import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as Replay
import ../kernel/audits.bend as Audits
import ../laws/support.bend as S
import ../laws/audits.bend as AuditLaws
import ../laws/intent-audits.bend as Intent
import ./logic.bend as L

def AuditLaws.space_audit_reader_policy(s, valid, q, space):
  match q:
    case T.Request{who, now, link}:
      match who:
        case T.User{u}:
          {==}
        case T.Group{g}:
          {==}
        case T.Agent{a}:
          {==}
        case T.Anonymous{}:
          {==}

def owner_test(m: Maybe<&2, Nat>, +u: Nat) -> {F.exists(m) && Nat.is_eq(F.number(m), u) == S.maybe_same(m, Some{u}) : Bool}:
  match m:
    case None{}:
      {==}
    case Some{x}:
      {==}

def AuditLaws.agent_revocation_audit_policy(s, valid, q, a):
  match q:
    case T.Request{who, now, link}:
      match who:
        case T.User{+u}:
          %Equal.sym(Bool, F.exists(F.field(Replay.snapshot(s), T.AgentOwner{}, a)) && Nat.is_eq(F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), u), S.maybe_same(F.field(Replay.snapshot(s), T.AgentOwner{}, a), Some{u}), owner_test(F.field(Replay.snapshot(s), T.AgentOwner{}, a), u)) : {Bool.pick(List<&2, T.AuditEntry>, Sub.active(Replay.snapshot(s), u) && (Sub.admin(Replay.snapshot(s), u) || _), Audits.agent_events(s, a), Nil{}) == Bool.pick(List<&2, T.AuditEntry>, Sub.active(Replay.snapshot(s), u) && (Sub.admin(Replay.snapshot(s), u) || S.maybe_same(F.field(Replay.snapshot(s), T.AgentOwner{}, a), Some{u})), Audits.agent_events(s, a), Nil{}) : List<&2, T.AuditEntry>}
          {==}
        case T.Group{g}:
          {==}
        case T.Agent{b}:
          {==}
        case T.Anonymous{}:
          {==}

def put_pick(b: Bool, -x: T.AuditEntry, -l: List<&2, T.AuditEntry>) -> {List.filter.put(T.AuditEntry, x, l, b) == Bool.pick(List<&2, T.AuditEntry>, b, x <> l, l) : List<&2, T.AuditEntry>}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}

def revoke_step(+before: T.State, -actor: T.Actor, +a: Nat, +agent: Nat, ih: {Audits.agent_events(before, agent) == Intent.agent_history(before, agent) : List<&2, T.AuditEntry>}) -> {List.filter.put(T.AuditEntry, T.AuditEntry{actor, T.RevokeAgent{a}}, Audits.agent_events(before, agent), Nat.is_eq(a, agent)) == Bool.pick(List<&2, T.AuditEntry>, Nat.is_eq(a, agent), T.AuditEntry{actor, T.RevokeAgent{a}} <> Intent.agent_history(before, agent), Intent.agent_history(before, agent)) : List<&2, T.AuditEntry>}:
  %Equal.sym(List<&2, T.AuditEntry>, Audits.agent_events(before, agent), Intent.agent_history(before, agent), ih) : {List.filter.put(T.AuditEntry, T.AuditEntry{actor, T.RevokeAgent{a}}, _, Nat.is_eq(a, agent)) == Bool.pick(List<&2, T.AuditEntry>, Nat.is_eq(a, agent), T.AuditEntry{actor, T.RevokeAgent{a}} <> Intent.agent_history(before, agent), Intent.agent_history(before, agent)) : List<&2, T.AuditEntry>}
  put_pick(Nat.is_eq(a, agent), T.AuditEntry{actor, T.RevokeAgent{a}}, Intent.agent_history(before, agent))

def agent_events_exact(s: T.State, +agent: Nat) -> {Audits.agent_events(s, agent) == Intent.agent_history(s, agent) : List<&2, T.AuditEntry>}:
  match s:
    case T.Genesis{adm, users, seed}:
      {==}
    case T.Event{+before, +actor, cmd, at}:
      match cmd:
        case T.FirstSignIn{+nu, +sy, +inv}:
          agent_events_exact(before, agent)
        case T.Grant{+r, +g, +v}:
          agent_events_exact(before, agent)
        case T.Revoke{+r, +g}:
          agent_events_exact(before, agent)
        case T.Restrict{+r}:
          agent_events_exact(before, agent)
        case T.Unrestrict{+r}:
          agent_events_exact(before, agent)
        case T.Publish{+r}:
          agent_events_exact(before, agent)
        case T.Unpublish{+r}:
          agent_events_exact(before, agent)
        case T.CreateLink{+r, +e}:
          agent_events_exact(before, agent)
        case T.RevokeLink{+l}:
          agent_events_exact(before, agent)
        case T.CreateSpace{}:
          agent_events_exact(before, agent)
        case T.CreateFolder{+p}:
          agent_events_exact(before, agent)
        case T.CreatePage{+p}:
          agent_events_exact(before, agent)
        case T.DeleteResource{+r}:
          agent_events_exact(before, agent)
        case T.MoveResource{+r, +d}:
          agent_events_exact(before, agent)
        case T.CreateGroup{+g, +sy}:
          agent_events_exact(before, agent)
        case T.RenameGroup{+g, +name}:
          agent_events_exact(before, agent)
        case T.DeleteGroup{+g}:
          agent_events_exact(before, agent)
        case T.SetMembers{+g, +ms}:
          agent_events_exact(before, agent)
        case T.AddMember{+g, +m}:
          agent_events_exact(before, agent)
        case T.RemoveMember{+g, +m}:
          agent_events_exact(before, agent)
        case T.AppointManager{+g, +v}:
          agent_events_exact(before, agent)
        case T.RemoveManager{+g, +v}:
          agent_events_exact(before, agent)
        case T.EnableUser{+v}:
          agent_events_exact(before, agent)
        case T.DisableUser{+v}:
          agent_events_exact(before, agent)
        case T.DeleteUser{+v}:
          agent_events_exact(before, agent)
        case T.AddAdmin{+v}:
          agent_events_exact(before, agent)
        case T.RemoveAdmin{+v}:
          agent_events_exact(before, agent)
        case T.GrantCreator{+g}:
          agent_events_exact(before, agent)
        case T.RevokeCreator{+g}:
          agent_events_exact(before, agent)
        case T.CreateAgent{+mx, +sc}:
          agent_events_exact(before, agent)
        case T.EditAgent{+a, +mx, +sc}:
          agent_events_exact(before, agent)
        case T.RevokeAgent{+a}:
          revoke_step(before, actor, a, agent, agent_events_exact(before, agent))
        case T.ProvisionUser{+u, +active}:
          agent_events_exact(before, agent)
        case T.ConvertUser{+u}:
          agent_events_exact(before, agent)
        case T.AdminBatch{+changes}:
          agent_events_exact(before, agent)

def AuditLaws.agent_audit_contents_are_exact(s, valid, agent):
  agent_events_exact(s, agent)
