import Base
import ../Kernel.bend as K
import ../kernel/types.bend as Types
import ../kernel/subjects.bend as Subjects
import ../kernel/replay.bend as Replay
import ./support.bend as Support

def initial() -> Types.State:
  Types.Genesis{1n, [2n, 3n, 4n], [Types.Fact{Types.KnownUser{}, 5n, 0n, 0n}, Types.Fact{Types.SyncedGroup{}, 50n, 0n, 0n}, Types.Fact{Types.SyncedUser{}, 4n, 0n, 0n}]}

def space() -> Types.State: Types.Event{initial(), Types.Person{1n}, Types.CreateSpace{}, 0n}
def delegated() -> Types.State: Types.Event{space(), Types.Person{1n}, Types.Grant{1n, Types.User{2n}, 4n}, 0n}
def world_tree() -> Types.State:
  Types.Event{Types.Event{Types.Event{delegated(), Types.Person{2n}, Types.Grant{1n, Types.User{3n}, 3n}, 0n}, Types.Person{2n}, Types.CreateFolder{1n}, 0n}, Types.Person{2n}, Types.CreatePage{2n}, 0n}
def world() -> Types.State:
  Types.Event{Types.Event{world_tree(), Types.Person{2n}, Types.CreateAgent{4n, None{}}, 0n}, Types.Person{2n}, Types.CreateAgent{1n, Some{[2n]}}, 0n}

def restricted() -> Types.State: Types.Event{world(), Types.Person{2n}, Types.Restrict{2n}, 0n}
def published() -> Types.State: Types.Event{restricted(), Types.Person{2n}, Types.Publish{1n}, 0n}
def shared() -> Types.State: Types.Event{world(), Types.Person{2n}, Types.CreateLink{2n, Some{10n}}, 0n}
def unmanaged() -> Types.State:
  Types.Event{Types.Event{delegated(), Types.Person{1n}, Types.Revoke{1n, Types.User{1n}}, 0n}, Types.Person{2n}, Types.Revoke{1n, Types.User{2n}}, 0n}

def progress_creation_case() -> Bool:
  K.reachable(world()) && Support.succeeds(K.apply(initial(), Types.Person{1n}, Types.CreateSpace{}, 0n)) && K.check(world(), Support.request(2n), Types.Manage{}, 3n)
def progress_lower_grant_case() -> Bool:
  +s = {Types.Event{world(), Types.Person{2n}, Types.Grant{3n, Types.User{4n}, 3n}, 0n} : Types.State}
  K.reachable(s) && K.check(s, Support.request(4n), Types.Edit{}, 3n) && Bool.not(K.check(s, Support.request(4n), Types.Read{}, 2n))
def progress_group_case() -> Bool:
  +s = {Types.Event{Types.Event{Types.Event{world(), Types.Person{1n}, Types.CreateGroup{40n, False{}}, 0n}, Types.Person{1n}, Types.AppointManager{40n, 2n}, 0n}, Types.Person{2n}, Types.AddMember{40n, Types.User{4n}}, 0n} : Types.State}
  +t = {Types.Event{s, Types.Person{2n}, Types.Grant{1n, Types.Group{40n}, 3n}, 0n} : Types.State}
  K.reachable(t) && K.check(t, Support.request(4n), Types.Edit{}, 3n)
def progress_sync_case() -> Bool:
  +s = {Types.Event{world(), Types.Sync{}, Types.AddMember{50n, Types.User{4n}}, 0n} : Types.State}
  K.reachable(s) && Subjects.member(Replay.snapshot(s), 50n, 4n) && Bool.not(Support.succeeds(K.apply(s, Types.Person{1n}, Types.RemoveMember{50n, Types.User{4n}}, 0n)))
def progress_restriction_case() -> Bool:
  +sticky = {Types.Event{restricted(), Types.Person{1n}, Types.Revoke{1n, Types.User{2n}}, 0n} : Types.State}
  K.reachable(sticky) && K.check(sticky, Support.request(2n), Types.Manage{}, 3n) && K.reachable(restricted()) && K.check(world(), Support.request(3n), Types.Edit{}, 3n) && Bool.not(K.check(restricted(), Support.request(3n), Types.Read{}, 3n)) && K.check(restricted(), Support.request(2n), Types.Manage{}, 3n)
def progress_publication_case() -> Bool:
  +s = {Types.Event{published(), Types.Person{2n}, Types.Publish{3n}, 0n} : Types.State}
  K.reachable(s) && K.check(published(), Support.anon(), Types.Read{}, 1n) && Bool.not(K.check(published(), Support.anon(), Types.Read{}, 3n)) && K.check(s, Support.anon(), Types.Read{}, 3n) && Bool.not(K.check(s, Support.anon(), Types.Edit{}, 3n))
def progress_link_case() -> Bool:
  +lost = {Types.Event{shared(), Types.Person{1n}, Types.Revoke{1n, Types.User{2n}}, 0n} : Types.State}
  +restored = {Types.Event{lost, Types.Person{1n}, Types.Grant{1n, Types.User{2n}, 3n}, 0n} : Types.State}
  K.reachable(restored) && Bool.not(K.check(lost, Types.Request{Types.Anonymous{}, 9n, Some{4n}}, Types.Read{}, 3n)) && K.check(restored, Types.Request{Types.Anonymous{}, 9n, Some{4n}}, Types.Read{}, 3n) && K.reachable(shared()) && K.check(shared(), Types.Request{Types.Anonymous{}, 9n, Some{4n}}, Types.Read{}, 3n) && Bool.not(K.check(shared(), Types.Request{Types.Anonymous{}, 11n, Some{4n}}, Types.Read{}, 3n))
def progress_agent_case() -> Bool:
  K.reachable(world()) && K.check(world(), Types.Request{Types.Agent{1n}, 0n, None{}}, Types.Edit{}, 3n) && Bool.not(K.check(world(), Types.Request{Types.Agent{1n}, 0n, None{}}, Types.Manage{}, 3n)) && K.check(world(), Types.Request{Types.Agent{2n}, 0n, None{}}, Types.Read{}, 3n) && Bool.not(K.check(world(), Types.Request{Types.Agent{2n}, 0n, None{}}, Types.Read{}, 1n)) && Bool.not(K.check(world(), Types.Request{Types.Agent{2n}, 0n, None{}}, Types.Edit{}, 3n))
def progress_creator_case() -> Bool:
  +s = {Types.Event{initial(), Types.Person{1n}, Types.GrantCreator{Types.Group{0n}}, 0n} : Types.State}
  +t = {Types.Event{s, Types.Person{4n}, Types.CreateSpace{}, 0n} : Types.State}
  K.reachable(t) && K.check(t, Support.request(4n), Types.Manage{}, 1n) && K.check(t, Support.request(1n), Types.Read{}, 1n) && Bool.not(K.check(t, Support.request(1n), Types.Comment{}, 1n))
def progress_recovery_case() -> Bool:
  +s = {Types.Event{unmanaged(), Types.Person{1n}, Types.Grant{1n, Types.User{1n}, 4n}, 0n} : Types.State}
  K.reachable(unmanaged()) && K.check(unmanaged(), Support.request(1n), Types.Read{}, 1n) && Bool.not(K.check(unmanaged(), Support.request(1n), Types.Manage{}, 1n)) && Bool.not(K.check(unmanaged(), Support.request(2n), Types.Manage{}, 1n)) && K.reachable(s) && K.check(s, Support.request(1n), Types.Manage{}, 1n) && Nat.is_gt(List.length(&2, Types.AuditEntry, K.audit(s, Support.request(1n), 1n)), 0n)
def progress_revocation_case() -> Bool:
  +s = {Types.Event{world(), Types.Person{2n}, Types.Revoke{1n, Types.User{3n}}, 0n} : Types.State}
  K.reachable(s) && K.check(world(), Support.request(3n), Types.Edit{}, 3n) && Bool.not(K.check(s, Support.request(3n), Types.Read{}, 3n)) && Support.live_safe(K.apply_live(world(), Types.Person{2n}, Types.Revoke{1n, Types.User{3n}}, 0n, [Types.LiveSession{Support.request(3n), 3n, 3n}]))
def progress_disabled_case() -> Bool:
  +s = {Types.Event{world(), Types.Person{2n}, Types.Publish{1n}, 0n} : Types.State}
  K.reachable(s) && K.check(s, Support.anon(), Types.Read{}, 3n) && Bool.not(K.check(s, Support.request(5n), Types.Read{}, 3n)) && Bool.not(Support.succeeds(K.apply(initial(), Types.Person{1n}, Types.DisableUser{1n}, 0n)))

def main() -> Bool:
  progress_creation_case() && progress_lower_grant_case() && progress_group_case() && progress_sync_case() && progress_restriction_case() && progress_publication_case() && progress_link_case() && progress_agent_case() && progress_creator_case() && progress_recovery_case() && progress_revocation_case() && progress_disabled_case()
