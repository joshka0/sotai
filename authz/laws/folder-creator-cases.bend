import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/views.bend as V
import ./support.bend as S
import ./progress-cases.bend as C
import ./intent-folder-creator.bend as Creator

# The world of progress-cases: admin 1 and manager 2 manage space 1; user 3 is
# its editor; user 4 has no role. Folder 2 (made by 2) holds page 3.
def ev(+s: T.State, +u: Nat, +cmd: T.Command) -> T.State: T.Event{s, T.Person{u}, cmd, 0n}
def ok(+s: T.State, +u: Nat, +cmd: T.Command) -> Bool: S.succeeds(K.apply(s, T.Person{u}, cmd, 0n))
def recorded(+s: T.State, +f: Nat) -> Maybe<&2, Nat>: F.field(R.snapshot(s), T.FolderCreator{}, f)
def exact(+s: T.State, +f: Nat) -> Bool: S.maybe_same(recorded(s, f), Creator.creator(s, f))
def audit_length(+s: T.State) -> Nat: List.length(&2, T.AuditEntry, K.audit(s, S.request(2n), 1n))

# In `base`, user 4 reads the space and editor 3 makes the empty folder 4.
def base() -> T.State: ev(ev(C.world(), 2n, T.Grant{1n, T.User{4n}, 1n}), 3n, T.CreateFolder{1n})
def private() -> T.State: ev(base(), 3n, T.Restrict{4n})

# K01: the creator restricts, becomes manager and shares with user 4, who has no role in the space;
# a reader of the space loses the folder and a manager of the space keeps it.
def creator_restricts_case() -> Bool:
  +shared = {ev(ev(ev(C.world(), 3n, T.CreateFolder{1n}), 3n, T.Restrict{4n}), 3n, T.Grant{4n, T.User{4n}, 1n}) : T.State}
  K.reachable(shared) && S.maybe_same(recorded(base(), 4n), Some{3n}) && K.check(base(), S.request(4n), T.Read{}, 4n) &&
    Bool.not(K.check(base(), S.request(3n), T.Manage{}, 4n)) && K.check(private(), S.request(3n), T.Manage{}, 4n) &&
    Bool.not(K.check(private(), S.request(4n), T.Read{}, 4n)) && K.check(private(), S.request(2n), T.Manage{}, 4n) &&
    K.check(shared, S.request(4n), T.Read{}, 4n) && Bool.not(K.check(shared, S.request(4n), T.Read{}, 1n))

# K02, K05: not another person's folder, and not a page.
def other_creator_and_page_case() -> Bool:
  +theirs = {ev(base(), 2n, T.CreateFolder{1n}) : T.State}
  +page = {ev(base(), 3n, T.CreatePage{1n}) : T.State}
  K.reachable(theirs) && K.reachable(page) && Bool.not(ok(theirs, 3n, T.Restrict{5n})) && ok(theirs, 2n, T.Restrict{5n}) && Bool.not(ok(page, 3n, T.Restrict{5n}))

# K03: a live child blocks, also one the creator cannot see; a deleted child does not.
def child_case() -> Bool:
  +filled = {ev(base(), 3n, T.CreatePage{4n}) : T.State}
  +emptied = {ev(filled, 3n, T.DeleteResource{5n}) : T.State}
  +hidden = {ev(ev(base(), 2n, T.CreateFolder{4n}), 2n, T.Restrict{5n}) : T.State}
  K.reachable(emptied) && K.reachable(hidden) && Bool.not(ok(filled, 3n, T.Restrict{4n})) && ok(filled, 2n, T.Restrict{4n}) && ok(emptied, 3n, T.Restrict{4n}) &&
    Bool.not(K.check(hidden, S.request(3n), T.Read{}, 5n)) && Bool.not(ok(hidden, 3n, T.Restrict{4n}))

# K04: without Create in the parent the creator is refused.
def lost_create_case() -> Bool:
  +lowered = {ev(base(), 2n, T.Grant{1n, T.User{3n}, 1n}) : T.State}
  K.reachable(lowered) && S.maybe_same(recorded(lowered, 4n), Some{3n}) && Bool.not(ok(lowered, 3n, T.Restrict{4n}))

# K16: no repeat for a creator who is not manager; a manager's repeat is accepted.
def repeat_case() -> Bool:
  +closed = {ev(ev(base(), 2n, T.Restrict{4n}), 2n, T.Grant{4n, T.User{3n}, 3n}) : T.State}
  K.reachable(closed) && K.check(closed, S.request(3n), T.Read{}, 4n) && Bool.not(ok(closed, 3n, T.Restrict{4n})) && ok(closed, 2n, T.Restrict{4n})

# K08: unrestrict removes the rule 22 grant and inherited access returns.
def unrestrict_case() -> Bool:
  +opened = {ev(private(), 3n, T.Unrestrict{4n}) : T.State}
  K.reachable(opened) && Bool.not(K.check(opened, S.request(3n), T.Manage{}, 4n)) && K.check(opened, S.request(3n), T.Edit{}, 4n) && K.check(opened, S.request(4n), T.Read{}, 4n) &&
    S.maybe_same(recorded(opened, 4n), Some{3n}) && ok(opened, 3n, T.Restrict{4n})

# K13, K10: the record ends with the person or the folder; a token's folder has none.
def lifetime_case() -> Bool:
  +gone = {ev(base(), 1n, T.DeleteUser{3n}) : T.State}
  +deleted = {ev(base(), 2n, T.DeleteResource{4n}) : T.State}
  +by_token = {T.Event{base(), T.Token{1n}, T.CreateFolder{1n}, 0n} : T.State}
  +disabled = {ev(ev(base(), 1n, T.DisableUser{3n}), 1n, T.EnableUser{3n}) : T.State}
  K.reachable(gone) && K.reachable(deleted) && K.reachable(by_token) && K.reachable(disabled) &&
    S.maybe_same(recorded(gone, 4n), None{}) && S.maybe_same(recorded(deleted, 4n), None{}) && S.maybe_same(recorded(by_token, 5n), None{}) &&
    Bool.not(ok(by_token, 2n, T.Revoke{1n, T.User{9n}})) && S.maybe_same(recorded(disabled, 4n), Some{3n}) && ok(disabled, 3n, T.Restrict{4n}) &&
    exact(gone, 4n) && exact(deleted, 4n) && exact(by_token, 5n) && exact(disabled, 4n) && exact(private(), 4n) && exact(C.world(), 2n)

# K14: after a move the right follows the current parent, in both directions.
def move_case() -> Bool:
  +moved = {ev(base(), 3n, T.MoveResource{4n, 2n}) : T.State}
  +shut = {ev(ev(moved, 2n, T.Restrict{2n}), 2n, T.Grant{2n, T.User{3n}, 1n}) : T.State}
  +kept = {ev(ev(moved, 2n, T.Grant{2n, T.User{3n}, 3n}), 2n, T.Grant{1n, T.User{3n}, 1n}) : T.State}
  K.reachable(moved) && K.reachable(shut) && K.reachable(kept) && S.maybe_same(recorded(moved, 4n), Some{3n}) && ok(moved, 3n, T.Restrict{4n}) && exact(moved, 4n) &&
    S.maybe_same(recorded(shut, 4n), Some{3n}) && K.check(shut, S.request(3n), T.Read{}, 4n) && Bool.not(K.check(shut, S.request(3n), T.Create{}, 2n)) && Bool.not(ok(shut, 3n, T.Restrict{4n})) &&
    Bool.not(K.check(kept, S.request(3n), T.Create{}, 1n)) && K.check(kept, S.request(3n), T.Create{}, 2n) && ok(kept, 3n, T.Restrict{4n})

# Copied word for word from laws/lifecycle-invariants.bend, which a case module cannot import because it
# holds open laws. Keep the three definitions equal to their source.
def owned(+xs: List<&2, T.Fact>, +a: Nat, +u: Nat) -> Bool:
  S.maybe_same(F.field(xs, T.AgentOwner{}, a), Some{u})

def stale_user_fact(+before: List<&2, T.Fact>, +u: Nat, +fact: T.Fact) -> Bool:
  match fact:
    case T.Fact{rel, o, who, rank}:
      (Nat.is_eq(o, u) && (F.same_relation(rel, T.KnownUser{}) || F.same_relation(rel, T.Active{}) || F.same_relation(rel, T.Admin{}) || F.same_relation(rel, T.CreatorUser{}) || F.same_relation(rel, T.SyncedUser{}) || F.same_relation(rel, T.SyncDisabled{}) || F.same_relation(rel, T.LocalDisabled{}))) ||
      (Nat.is_eq(who, u) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.GroupManager{}) || F.same_relation(rel, T.RestrictGrant{}) || F.same_relation(rel, T.FolderCreator{}))) ||
      (owned(before, o, u) && (F.same_relation(rel, T.AgentOwner{}) || F.same_relation(rel, T.AgentMaximum{}) || F.same_relation(rel, T.AgentScope{}) || F.same_relation(rel, T.AgentBounded{}))) || (F.same_relation(rel, T.GrantAgent{}) && owned(before, who, u))

def deletion_added_fact(+before: List<&2, T.Fact>, +u: Nat, +fact: T.Fact) -> Bool:
  match fact:
    case T.Fact{rel, o, who, rank}:
      Nat.is_eq(who, 0n) && Nat.is_eq(rank, 0n) && ((F.same_relation(rel, T.UserDeleted{}) && Nat.is_eq(o, u)) || (F.same_relation(rel, T.AgentRevoked{}) && owned(before, o, u)))

# Rule 73 with rule 138: the conclusion of deleted_user_has_no_authority_records at one input.
def deletion_law_at(+s: T.State, +actor: T.Actor, +u: Nat, +fact: T.Fact) -> Bool:
  S.implies(F.has(R.snapshot(T.Event{s, actor, T.DeleteUser{u}, 0n}), fact), Bool.not(stale_user_fact(R.snapshot(s), u, fact)) && (F.has(R.snapshot(s), fact) || deletion_added_fact(R.snapshot(s), u, fact))) &&
    S.implies(Bool.not(stale_user_fact(R.snapshot(s), u, fact)) && F.has(R.snapshot(s), fact), F.has(R.snapshot(T.Event{s, actor, T.DeleteUser{u}, 0n}), fact))

# The deleted person's creator record goes; another person's record stays.
def deletion_law_case() -> Bool:
  +two = {ev(base(), 2n, T.CreateFolder{1n}) : T.State}
  ok(two, 1n, T.DeleteUser{3n}) && F.has(R.snapshot(two), T.Fact{T.FolderCreator{}, 4n, 3n, 0n}) && Bool.not(F.has(R.snapshot(ev(two, 1n, T.DeleteUser{3n})), T.Fact{T.FolderCreator{}, 4n, 3n, 0n})) &&
    F.has(R.snapshot(ev(two, 1n, T.DeleteUser{3n})), T.Fact{T.FolderCreator{}, 5n, 2n, 0n}) &&
    deletion_law_at(two, T.Person{1n}, 3n, T.Fact{T.FolderCreator{}, 4n, 3n, 0n}) && deletion_law_at(two, T.Person{1n}, 3n, T.Fact{T.FolderCreator{}, 5n, 2n, 0n})

# K09, K17: both changes are the newest audit entries; a manager's grant on the space itself adds none.
def audit_case() -> Bool:
  +shared = {ev(private(), 3n, T.Grant{4n, T.User{5n}, 1n}) : T.State}
  +on_space = {ev(shared, 2n, T.Grant{1n, T.User{5n}, 1n}) : T.State}
  K.reachable(on_space) && Nat.is_eq(audit_length(private()), 1n+audit_length(base())) && Nat.is_eq(audit_length(shared), 2n+audit_length(base())) &&
    Nat.is_eq(audit_length(on_space), audit_length(shared)) && Nat.is_eq(List.length(&2, T.AuditEntry, K.audit(shared, S.request(3n), 1n)), 0n) &&
    Nat.is_eq(List.length(&2, T.AuditEntry, K.audit(shared, S.request(3n), 4n)), 0n)

# The record changes no current access.
def no_access_case() -> Bool:
  S.bool_same(V.can(Creator.erase(R.snapshot(base())), S.request(3n), T.Manage{}, 4n), K.check(base(), S.request(3n), T.Manage{}, 4n)) &&
    S.bool_same(V.can(Creator.erase(R.snapshot(private())), S.request(4n), T.Read{}, 4n), K.check(private(), S.request(4n), T.Read{}, 4n)) &&
    S.maybe_same(F.field(Creator.erase(R.snapshot(base())), T.FolderCreator{}, 4n), None{})

def main() -> Bool:
  creator_restricts_case() && other_creator_and_page_case() && child_case() && lost_create_case() && repeat_case() && unrestrict_case() && lifetime_case() && move_case() && deletion_law_case() && audit_case() && no_access_case()
