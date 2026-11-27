import Base
import ./types.bend as Types
import ./replay.bend as Replay
import ./commands.bend as Commands
import ./seed.bend as Seed

def permitted(+d: Types.Decision) -> Bool:
  match d:
    case Types.Permit{}: True{}
    case Types.Reject{r}: False{}

def reachable(+state: Types.State) -> Bool:
  match state:
    case Types.Genesis{a, users, agents}: Seed.seed_valid(agents, agents, a, users)
    case Types.Event{+before, +actor, +cmd, +at}: reachable(before) && permitted(Commands.decision(Replay.snapshot(before), actor, cmd, at))
