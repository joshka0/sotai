import Base
import ./types.bend as Types
import ./views.bend as Views
import ./commands.bend as Commands

def at_time(+req: Types.Request, +now: Nat) -> Types.Request:
  match req:
    case Types.Request{subject, old, link}: Types.Request{subject, now, link}

def refresh(+state: Types.State, +now: Nat, +sessions: List<&2, Types.LiveSession>) -> List<&2, Types.LiveSession>:
  match sessions:
    case Nil{}: Nil{}
    case Types.LiveSession{req, r, previous} <> rest:
      Types.LiveSession{at_time(req, now), r, Views.recheck(state, at_time(req, now), r)} <> refresh(state, now, rest)

def live_finish(+sessions: List<&2, Types.LiveSession>, +now: Nat, +result: Types.Outcome) -> Types.LiveOutcome:
  match result:
    case Types.Accepted{s}: Types.AcceptedLive{s, refresh(s, now, sessions)}
    case Types.Rejected{reason}: Types.RejectedLive{reason, sessions}

def apply_live(+state: Types.State, +actor: Types.Actor, +cmd: Types.Command, +now: Nat, +sessions: List<&2, Types.LiveSession>) -> Types.LiveOutcome:
  live_finish(sessions, now, Commands.apply(state, actor, cmd, now))

# The server invokes tick at every pending link deadline, even without commands.
def tick(+state: Types.State, +now: Nat, +sessions: List<&2, Types.LiveSession>) -> List<&2, Types.LiveSession>:
  refresh(state, now, sessions)
