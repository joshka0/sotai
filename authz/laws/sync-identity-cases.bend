import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/subjects.bend as Subjects
import ./support.bend as S
import ./progress-cases.bend as C
import ./round6-cases.bend as Round6

def forbidden(+out: T.Outcome) -> Bool:
  match out:
    case T.Rejected{T.Forbidden{}}: True{}
    case other: False{}

def invalid(+out: T.Outcome) -> Bool:
  match out:
    case T.Rejected{T.Invalid{}}: True{}
    case other: False{}

# R95/6: an active provisioned user joins everyone and synced groups and takes grants.
def provision_active_user_case() -> Bool:
  +after = {T.Event{C.world(), T.Sync{}, T.ProvisionUser{8n, True{}}, 0n} : T.State}
  +grouped = {T.Event{after, T.Sync{}, T.AddMember{50n, T.User{8n}}, 0n} : T.State}
  +granted = {T.Event{grouped, T.Person{2n}, T.Grant{1n, T.User{8n}, 1n}, 0n} : T.State}
  K.reachable(granted) && Subjects.active(R.snapshot(after), 8n) && Subjects.member(R.snapshot(after), 0n, 8n) && F.flag(R.snapshot(after), T.SyncedUser{}, 8n) && Bool.not(F.flag(R.snapshot(after), T.Admin{}, 8n)) && Subjects.member(R.snapshot(grouped), 50n, 8n) && Bool.not(K.check(after, S.request(8n), T.Read{}, 3n)) && K.check(granted, S.request(8n), T.Read{}, 3n) && Bool.not(K.check(granted, S.request(8n), T.Edit{}, 3n)) && S.succeeds(K.apply(granted, T.Sync{}, T.DeleteUser{8n}, 0n)) && invalid(K.apply(after, T.Sync{}, T.ProvisionUser{8n, True{}}, 0n))

# R94/95: an inactive provisioned user stays out of everyone until the sync enables it.
def provision_inactive_user_case() -> Bool:
  +after = {T.Event{C.world(), T.Sync{}, T.ProvisionUser{9n, False{}}, 0n} : T.State}
  +enabled = {T.Event{after, T.Sync{}, T.EnableUser{9n}, 0n} : T.State}
  K.reachable(enabled) && F.flag(R.snapshot(after), T.KnownUser{}, 9n) && F.flag(R.snapshot(after), T.SyncedUser{}, 9n) && Bool.not(Subjects.active(R.snapshot(after), 9n)) && Bool.not(Subjects.member(R.snapshot(after), 0n, 9n)) && Bool.not(S.succeeds(K.apply(after, T.Person{1n}, T.EnableUser{9n}, 0n))) && Subjects.active(R.snapshot(enabled), 9n) && Subjects.member(R.snapshot(enabled), 0n, 9n)

# R97: provisioning never takes a known, inactive, deleted or zero id, and only the sync provisions.
def provision_refusal_case() -> Bool:
  +deleted = {T.Event{C.world(), T.Sync{}, T.DeleteUser{4n}, 0n} : T.State}
  K.reachable(deleted) && invalid(K.apply(C.world(), T.Sync{}, T.ProvisionUser{4n, True{}}, 0n)) && invalid(K.apply(C.world(), T.Sync{}, T.ProvisionUser{3n, True{}}, 0n)) && invalid(K.apply(C.world(), T.Sync{}, T.ProvisionUser{5n, False{}}, 0n)) && invalid(K.apply(C.world(), T.Sync{}, T.ProvisionUser{1n, True{}}, 0n)) && invalid(K.apply(C.world(), T.Sync{}, T.ProvisionUser{0n, True{}}, 0n)) && invalid(K.apply(deleted, T.Sync{}, T.ProvisionUser{4n, True{}}, 0n)) && invalid(K.apply(deleted, T.Sync{}, T.ProvisionUser{4n, False{}}, 0n)) && S.succeeds(K.apply(deleted, T.Sync{}, T.ProvisionUser{8n, True{}}, 0n)) && forbidden(K.apply(C.world(), T.Person{1n}, T.ProvisionUser{8n, True{}}, 0n)) && forbidden(K.apply(C.world(), T.Token{1n}, T.ProvisionUser{8n, True{}}, 0n)) && forbidden(K.apply(C.world(), T.SignIn{}, T.ProvisionUser{8n, True{}}, 0n))

# User 3 is a local editor of space 1 with a local group membership and an agent.
def local_account() -> T.State:
  +grouped = {T.Event{Round6.local_group(), T.Person{2n}, T.AddMember{40n, T.User{3n}}, 0n} : T.State}
  T.Event{grouped, T.Person{3n}, T.CreateAgent{3n, None{}}, 0n}

# R96/90/91: conversion keeps access and lets the sync manage the account.
def conversion_keeps_account_case() -> Bool:
  +s = local_account()
  +after = {T.Event{s, T.Sync{}, T.ConvertUser{3n}, 0n} : T.State}
  +grouped = {T.Event{after, T.Sync{}, T.AddMember{50n, T.User{3n}}, 0n} : T.State}
  +agent = {T.Request{T.Agent{3n}, 0n, None{}} : T.Request}
  K.reachable(grouped) && Bool.not(F.flag(R.snapshot(s), T.SyncedUser{}, 3n)) && F.flag(R.snapshot(after), T.SyncedUser{}, 3n) && Subjects.active(R.snapshot(after), 3n) && Nat.is_eq(F.grant_value(R.snapshot(after), T.User{3n}, 1n), 3n) && K.check(after, S.request(3n), T.Edit{}, 3n) && Subjects.member(R.snapshot(after), 40n, 3n) && K.check(s, agent, T.Edit{}, 3n) && K.check(after, agent, T.Edit{}, 3n) && Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.AddMember{50n, T.User{3n}}, 0n))) && Subjects.member(R.snapshot(grouped), 50n, 3n) && Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.DeleteUser{3n}, 0n))) && S.succeeds(K.apply(after, T.Sync{}, T.DisableUser{3n}, 0n)) && S.succeeds(K.apply(after, T.Sync{}, T.DeleteUser{3n}, 0n)) && invalid(K.apply(after, T.Sync{}, T.ConvertUser{3n}, 0n))

# R96: conversion keeps an inactive or locally disabled account inactive.
def conversion_keeps_status_case() -> Bool:
  +inactive = {T.Event{C.world(), T.Sync{}, T.ConvertUser{5n}, 0n} : T.State}
  +disabled = {T.Event{C.world(), T.Person{1n}, T.DisableUser{3n}, 0n} : T.State}
  +converted = {T.Event{disabled, T.Sync{}, T.ConvertUser{3n}, 0n} : T.State}
  +enabled = {T.Event{converted, T.Sync{}, T.EnableUser{3n}, 0n} : T.State}
  K.reachable(inactive) && K.reachable(enabled) && F.flag(R.snapshot(inactive), T.SyncedUser{}, 5n) && Bool.not(Subjects.active(R.snapshot(inactive), 5n)) && F.flag(R.snapshot(converted), T.SyncedUser{}, 3n) && Bool.not(Subjects.active(R.snapshot(converted), 3n)) && Bool.not(Subjects.active(R.snapshot(enabled), 3n)) && F.flag(R.snapshot(enabled), T.LocalDisabled{}, 3n)

# R96/97/103/104: the sync never converts an admin, a synced, unknown or deleted user; no other
# actor converts. A demoted admin converts and may get the admin role back.
def conversion_refusal_case() -> Bool:
  +promoted = {T.Event{C.world(), T.Person{1n}, T.AddAdmin{2n}, 0n} : T.State}
  +disabled = {T.Event{promoted, T.Person{1n}, T.DisableUser{2n}, 0n} : T.State}
  +demoted = {T.Event{promoted, T.Person{1n}, T.RemoveAdmin{2n}, 0n} : T.State}
  +deleted = {T.Event{C.world(), T.Person{1n}, T.DeleteUser{3n}, 0n} : T.State}
  +restored = {T.Event{T.Event{demoted, T.Sync{}, T.ConvertUser{2n}, 0n}, T.Person{1n}, T.AddAdmin{2n}, 0n} : T.State}
  K.reachable(disabled) && K.reachable(restored) && Subjects.admin(R.snapshot(restored), 2n) && F.flag(R.snapshot(restored), T.SyncedUser{}, 2n) && K.reachable(demoted) && K.reachable(deleted) && forbidden(K.apply(C.world(), T.Sync{}, T.ConvertUser{1n}, 0n)) && forbidden(K.apply(promoted, T.Sync{}, T.ConvertUser{2n}, 0n)) && forbidden(K.apply(disabled, T.Sync{}, T.ConvertUser{2n}, 0n)) && S.succeeds(K.apply(demoted, T.Sync{}, T.ConvertUser{2n}, 0n)) && invalid(K.apply(C.world(), T.Sync{}, T.ConvertUser{4n}, 0n)) && invalid(K.apply(C.world(), T.Sync{}, T.ConvertUser{99n}, 0n)) && invalid(K.apply(deleted, T.Sync{}, T.ConvertUser{3n}, 0n)) && forbidden(K.apply(C.world(), T.Person{1n}, T.ConvertUser{3n}, 0n)) && forbidden(K.apply(C.world(), T.Token{1n}, T.ConvertUser{3n}, 0n)) && forbidden(K.apply(C.world(), T.SignIn{}, T.ConvertUser{3n}, 0n))

def main() -> Bool:
  provision_active_user_case() && provision_inactive_user_case() && provision_refusal_case() && conversion_keeps_account_case() && conversion_keeps_status_case() && conversion_refusal_case()
