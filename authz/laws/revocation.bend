import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/replay.bend as R
import ../kernel/anonymous.bend as Anonymous
import ../kernel/subjects.bend as Subjects
import ../kernel/tree.bend as Tree
import ./support.bend as S

# R42/105: removal of the last effective membership grant affects the next request;
# afterwards the user reads only through rule 105, as an active admin on a live resource.
law membership_revocation_is_current:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: T.Actor
  for +g: Nat
  for +u: Nat
  for +r: Nat
  for accepted: {S.succeeds(K.apply(s, actor, T.RemoveMember{g, T.User{u}}, at)) == True{} : Bool}
  for no_remaining_grants: {S.no_grants(R.snapshot(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at}), R.snapshot(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at}), u) == True{} : Bool}
  for not_published: {Anonymous.public_path(1n+List.length(&2, T.Fact, R.snapshot(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at})), R.snapshot(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at}), r) == False{} : Bool}
  {K.check(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at}, S.request(u), T.Read{}, r) == (Subjects.admin(R.snapshot(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at}), u) && Tree.alive(R.snapshot(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at}), r)) : Bool}
