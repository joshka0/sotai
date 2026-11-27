import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ../kernel/views.bend as V
import ../kernel/space-directory.bend as Directory
import ./support.bend as S

# R41/54/68: exact lookup and signed-in manager metadata.
law lookup_has_only_matching_unique_resources:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +q: T.Request
  for +action: T.Action
  for +kind: T.ResourceType
  for +within: Maybe<&2, Nat>
  for +r: Nat
  for +assignment: T.Fact
  {S.unique_result(K.lookup(s, q, action, kind, within)) && S.implies(V.scope_readable(R.snapshot(s), q, within) && V.within_scope(R.snapshot(s), within, r) && Nat.is_eq(Tree.node_kind(R.snapshot(s), r), V.type_code(kind)), S.bool_same(V.listed_result(K.lookup(s, q, action, kind, within), r), K.check(s, q, action, r))) && S.implies(V.listed_result(K.lookup(s, q, action, kind, within), r), V.within_scope(R.snapshot(s), within, r) && Nat.is_eq(Tree.node_kind(R.snapshot(s), r), V.type_code(kind)) && K.check(s, q, action, r)) && S.unique_ids(Directory.ids(K.space_directory(s, q))) && S.implies(V.listed(Directory.ids(K.space_directory(s, q)), r), Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 2n) && Tree.alive(R.snapshot(s), r) && V.visible(R.snapshot(s), q, r)) && S.implies(Tree.alive(R.snapshot(s), r) && Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 2n) && V.visible(R.snapshot(s), q, r), V.listed(Directory.ids(K.space_directory(s, q)), r)) && S.metadata_valid(K.space_directory(s, q), R.snapshot(s)) && S.implies(Bool.not(S.signed_in(R.snapshot(s), q)), S.no_manager_metadata(K.space_directory(s, q))) && S.implies(S.signed_in(R.snapshot(s), q) && V.listed(Directory.ids(K.space_directory(s, q)), r) && S.manager_assignment(R.snapshot(s), r, assignment), Directory.manager_present(K.space_directory(s, q), r, assignment)) == True{} : Bool}

law unreadable_lookup_scope_is_not_found:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +q: T.Request
  for +action: T.Action
  for +kind: T.ResourceType
  for +within: Nat
  for unreadable: {K.check(s, q, T.Read{}, within) == False{} : Bool}
  {K.lookup(s, q, action, kind, Some{within}) == T.LookupNotFound{} : T.LookupAnswer}

# R43: no session is dropped or closed below its freshly computed rank.
law live_sessions_refresh_exactly:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +actor: T.Actor
  for +cmd: T.Command
  for +now: Nat
  for +sessions: List<&2, T.LiveSession>
  for accepted: {S.succeeds(K.apply(s, actor, cmd, now)) == True{} : Bool}
  {S.accepted_live_exact(s, actor, cmd, now, sessions, K.apply_live(s, actor, cmd, now, sessions)) == True{} : Bool}

law clock_refresh_preserves_sessions:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +now: Nat
  for +sessions: List<&2, T.LiveSession>
  {S.exact_sessions(s, now, sessions, K.tick(s, now, sessions)) == True{} : Bool}
