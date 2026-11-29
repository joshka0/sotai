import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/replay.bend as R
import ../kernel/authority.bend as Auth

# Operations which take a content target. Creation names only its parent.
type Attempt is Data:
  TryGrant{who: T.Subject, rank: Nat}
  TryRevoke{who: T.Subject}
  TryRestrict{}
  TryUnrestrict{}
  TryPublish{}
  TryUnpublish{}
  TryCreateLink{expiry: Maybe<&2, Nat>}
  TryCreateFolder{}
  TryCreatePage{}
  TryCreateAgent{maximum: Nat}
  TryEditAgent{id: Nat, maximum: Nat}
  TryDelete{}
  TryMoveSource{destination: Nat}
  TryMoveDestination{source: Nat}

def at_resource(+op: Attempt, +r: Nat) -> T.Command:
  match op:
    case TryGrant{who, rank}: T.Grant{r, who, rank}
    case TryRevoke{who}: T.Revoke{r, who}
    case TryRestrict{}: T.Restrict{r}
    case TryUnrestrict{}: T.Unrestrict{r}
    case TryPublish{}: T.Publish{r}
    case TryUnpublish{}: T.Unpublish{r}
    case TryCreateLink{expiry}: T.CreateLink{r, expiry}
    case TryCreateFolder{}: T.CreateFolder{r}
    case TryCreatePage{}: T.CreatePage{r}
    case TryCreateAgent{maximum}: T.CreateAgent{maximum, Some{[r]}}
    case TryEditAgent{id, maximum}: T.EditAgent{id, maximum, Some{[r]}}
    case TryDelete{}: T.DeleteResource{r}
    case TryMoveSource{destination}: T.MoveResource{r, destination}
    case TryMoveDestination{source}: T.MoveResource{source, r}

# R40/57/105: hidden content gives identical outcomes for every actor.
# An active admin person sees every live resource, so nothing is hidden from it.
law hidden_and_missing_command_outcomes_agree:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: T.Actor
  for +op: Attempt
  for +hidden: Nat
  for +missing: Nat
  for unreadable: {Auth.visible(R.snapshot(s), actor, hidden) == False{} : Bool}
  for missing_kind: {Tree.node_kind(R.snapshot(s), missing) == 0n : Nat}
  {K.apply(s, actor, at_resource(op, hidden), at) == K.apply(s, actor, at_resource(op, missing), at) : T.Outcome}
