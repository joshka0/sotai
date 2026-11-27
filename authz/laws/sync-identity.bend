import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Subjects
import ../kernel/replay.bend as R
import ./support.bend as S

# R95/97: a provisioned user takes an id that no user has held.
def unused_user(+xs: List<&2, T.Fact>, +u: Nat) -> Bool:
  Nat.is_gt(u, 0n) && Bool.not(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u))

# R96/97: the sync converts only a known local account that is not an instance admin.
def convertible(+xs: List<&2, T.Fact>, +u: Nat) -> Bool:
  F.flag(xs, T.KnownUser{}, u) && Bool.not(F.flag(xs, T.SyncedUser{}, u) || F.flag(xs, T.Admin{}, u))

def user_marker(+rel: T.Relation, +object: Nat, +subject: Nat, +value: Nat, +u: Nat) -> Bool:
  Nat.is_eq(object, u) && Nat.is_eq(subject, 0n) && Nat.is_eq(value, 0n) && (F.same_relation(rel, T.KnownUser{}) || F.same_relation(rel, T.Active{}) || F.same_relation(rel, T.SyncedUser{}) || F.same_relation(rel, T.SyncDisabled{}))

# These are the only facts provisioning may change.
def provisioning_fact(+fact: T.Fact, +u: Nat) -> Bool:
  match fact:
    case T.Fact{rel, object, subject, value}: user_marker(rel, object, subject, value, u)

# This is the only fact conversion may change.
def conversion_fact(+fact: T.Fact, +u: Nat) -> Bool:
  match fact:
    case T.Fact{rel, object, subject, value}: Nat.is_eq(object, u) && Nat.is_eq(subject, 0n) && Nat.is_eq(value, 0n) && F.same_relation(rel, T.SyncedUser{})

def is_sync(+actor: T.Actor) -> Bool:
  match actor:
    case T.Sync{}: True{}
    case other: False{}

# R95/97/6/102: provisioning adds a new synced user, active and in everyone exactly when Entra
# says active; an inactive one is disabled by the sync.
law sync_provisioning_adds_a_new_synced_user:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +active: Bool
  for +fact: T.Fact
  for unused: {unused_user(R.snapshot(s), u) == True{} : Bool}
  {S.succeeds(K.apply(s, T.Sync{}, T.ProvisionUser{u, active}, at)) && F.flag(R.snapshot(T.Event{s, T.Sync{}, T.ProvisionUser{u, active}, at}), T.KnownUser{}, u) && F.flag(R.snapshot(T.Event{s, T.Sync{}, T.ProvisionUser{u, active}, at}), T.SyncedUser{}, u) && S.bool_same(F.flag(R.snapshot(T.Event{s, T.Sync{}, T.ProvisionUser{u, active}, at}), T.SyncDisabled{}, u), Bool.not(active)) && S.bool_same(Subjects.active(R.snapshot(T.Event{s, T.Sync{}, T.ProvisionUser{u, active}, at}), u), active) && S.bool_same(Subjects.member(R.snapshot(T.Event{s, T.Sync{}, T.ProvisionUser{u, active}, at}), 0n, u), active) && S.implies(Bool.not(provisioning_fact(fact, u)), S.bool_same(F.has(R.snapshot(T.Event{s, T.Sync{}, T.ProvisionUser{u, active}, at}), fact), F.has(R.snapshot(s), fact))) == True{} : Bool}

# R96: conversion adds SyncedUser and keeps every grant, membership, agent and status fact.
law sync_conversion_keeps_the_account:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +fact: T.Fact
  for local: {convertible(R.snapshot(s), u) == True{} : Bool}
  {S.succeeds(K.apply(s, T.Sync{}, T.ConvertUser{u}, at)) && F.flag(R.snapshot(T.Event{s, T.Sync{}, T.ConvertUser{u}, at}), T.SyncedUser{}, u) && S.implies(Bool.not(conversion_fact(fact, u)), S.bool_same(F.has(R.snapshot(T.Event{s, T.Sync{}, T.ConvertUser{u}, at}), fact), F.has(R.snapshot(s), fact))) == True{} : Bool}

# R96/97: no reused id, admin, synced, unknown or deleted target, and no actor but the sync.
law sync_identity_commands_refuse_invalid_requests:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +active: Bool
  for +actor: T.Actor
  {S.implies(Bool.not(unused_user(R.snapshot(s), u)), Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.ProvisionUser{u, active}, at)))) && S.implies(Bool.not(convertible(R.snapshot(s), u)), Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.ConvertUser{u}, at)))) && S.implies(Bool.not(is_sync(actor)), Bool.not(S.succeeds(K.apply(s, actor, T.ProvisionUser{u, active}, at))) && Bool.not(S.succeeds(K.apply(s, actor, T.ConvertUser{u}, at)))) == True{} : Bool}
