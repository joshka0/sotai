import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ../laws/command-progress.bend as Progress
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./manage.bend as M

def pos_of_kind(-xs: List<&2, T.Fact>, r: Nat, e: {Nat.is_ge(Tree.node_kind(xs, r), 2n) == True{} : Bool}) -> {Nat.is_gt(r, 0n) == True{} : Bool}:
  match r:
    case 0n:
      L.absurd_ft({Nat.is_gt(0n, 0n) == True{} : Bool}, e)
    case 1n+p:
      {==}

