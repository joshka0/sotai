import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/lifecycle.bend as Life
import ../laws/support.bend as S
import ../laws/intent-predicates.bend as P
import ../laws/lifecycle.bend as LifeLaws
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./inv-groups.bend as G
import ./inv-groups-reach.bend as GR
import ./sync-laws.bend as SL

def fg_of(gt: Bool, ge: Bool, gd: Bool, e: {gt && Bool.not(ge || gd) == True{} : Bool}) -> {gt && Bool.not(ge) && Bool.not(gd) == True{} : Bool}:
  match gt ge gd:
    case True{} False{} False{}:
      {==}
    case True{} True{} _:
      L.absurd_ft({True{} && Bool.not(True{}) && Bool.not(gd) == True{} : Bool}, e)
    case True{} False{} True{}:
      L.absurd_ft({True{} && Bool.not(False{}) && Bool.not(True{}) == True{} : Bool}, e)
    case False{} _ _:
      L.absurd_ft({False{} && Bool.not(ge) && Bool.not(gd) == True{} : Bool}, e)

def sync_off(b: Bool, -x: T.Decision, e: {b == False{} : Bool}, ex: {x == T.Permit{} : T.Decision}) -> {Bool.pick(T.Decision, b, T.Reject{T.SyncOnly{}}, x) == T.Permit{} : T.Decision}:
  match b:
    case True{}:
      L.absurd({T.Reject{T.SyncOnly{}} == T.Permit{} : T.Decision}, e)
    case False{}:
      ex

def fresh_both(+s: T.State, +at: Nat, +u: Nat, +fresh: Nat, +act: {Sub.active(Replay.snapshot(s), u) == True{} : Bool}, +adm: {Sub.admin(Replay.snapshot(s), u) == True{} : Bool}, +gfh: {Life.group_fresh(Replay.snapshot(s), fresh) == True{} : Bool}) -> {S.succeeds(K.apply(s, T.Person{u}, T.CreateGroup{fresh, False{}}, at)) && S.succeeds(K.apply(s, T.Sync{}, T.CreateGroup{fresh, True{}}, at)) == True{} : Bool}:
  O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.CreateGroup{fresh, False{}}, at)), S.succeeds(K.apply(s, T.Sync{}, T.CreateGroup{fresh, True{}}, at)), O.succeeds_of(s, T.Person{u}, T.CreateGroup{fresh, False{}}, at, O.accepted(s, T.Person{u}, T.CreateGroup{fresh, False{}}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.CreateGroup{fresh, False{}}, at), T.Forbidden{}, act, Dec.gate_permit(Sub.admin(Replay.snapshot(s), u), D.valid_then(Life.group_fresh(Replay.snapshot(s), fresh) && Bool.not(False{}), T.Permit{}), T.Forbidden{}, adm, SL.vt_perm(Life.group_fresh(Replay.snapshot(s), fresh) && Bool.not(False{}), O.and_true(Life.group_fresh(Replay.snapshot(s), fresh), Bool.not(False{}), gfh, {==})))))), O.succeeds_of(s, T.Sync{}, T.CreateGroup{fresh, True{}}, at, O.accepted(s, T.Sync{}, T.CreateGroup{fresh, True{}}, at, SL.vt_perm(Life.group_fresh(Replay.snapshot(s), fresh) && True{}, O.and_true(Life.group_fresh(Replay.snapshot(s), fresh), True{}, gfh, {==})))))

def creator(+s: T.State, +at: Nat, +u: Nat, who: T.Subject, +act: {Sub.active(Replay.snapshot(s), u) == True{} : Bool}, +adm: {Sub.admin(Replay.snapshot(s), u) == True{} : Bool}, +ct: {P.member_valid(Replay.snapshot(s), who) == True{} : Bool}, add: Bool) -> {S.succeeds(K.apply(s, T.Person{u}, Bool.pick(T.Command, add, T.GrantCreator{who}, T.RevokeCreator{who}), at)) == True{} : Bool}:
  match who add:
    case T.User{+w} True{}:
      O.succeeds_of(s, T.Person{u}, T.GrantCreator{T.User{w}}, at, O.accepted(s, T.Person{u}, T.GrantCreator{T.User{w}}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.GrantCreator{T.User{w}}, at), T.Forbidden{}, act, Dec.gate_permit(Sub.admin(Replay.snapshot(s), u), D.valid_then(Life.creator_target(Replay.snapshot(s), T.User{w}), T.Permit{}), T.Forbidden{}, adm, SL.vt_perm(Life.creator_target(Replay.snapshot(s), T.User{w}), ct)))))
    case T.User{+w} False{}:
      O.succeeds_of(s, T.Person{u}, T.RevokeCreator{T.User{w}}, at, O.accepted(s, T.Person{u}, T.RevokeCreator{T.User{w}}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.RevokeCreator{T.User{w}}, at), T.Forbidden{}, act, Dec.gate_permit(Sub.admin(Replay.snapshot(s), u), D.valid_then(Life.creator_target(Replay.snapshot(s), T.User{w}), T.Permit{}), T.Forbidden{}, adm, SL.vt_perm(Life.creator_target(Replay.snapshot(s), T.User{w}), ct)))))
    case T.Group{+h} True{}:
      O.succeeds_of(s, T.Person{u}, T.GrantCreator{T.Group{h}}, at, O.accepted(s, T.Person{u}, T.GrantCreator{T.Group{h}}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.GrantCreator{T.Group{h}}, at), T.Forbidden{}, act, Dec.gate_permit(Sub.admin(Replay.snapshot(s), u), D.valid_then(Life.creator_target(Replay.snapshot(s), T.Group{h}), T.Permit{}), T.Forbidden{}, adm, SL.vt_perm(Life.creator_target(Replay.snapshot(s), T.Group{h}), ct)))))
    case T.Group{+h} False{}:
      O.succeeds_of(s, T.Person{u}, T.RevokeCreator{T.Group{h}}, at, O.accepted(s, T.Person{u}, T.RevokeCreator{T.Group{h}}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.RevokeCreator{T.Group{h}}, at), T.Forbidden{}, act, Dec.gate_permit(Sub.admin(Replay.snapshot(s), u), D.valid_then(Life.creator_target(Replay.snapshot(s), T.Group{h}), T.Permit{}), T.Forbidden{}, adm, SL.vt_perm(Life.creator_target(Replay.snapshot(s), T.Group{h}), ct)))))
    case T.Agent{+a} _:
      L.absurd_ft({S.succeeds(K.apply(s, T.Person{u}, Bool.pick(T.Command, add, T.GrantCreator{T.Agent{a}}, T.RevokeCreator{T.Agent{a}}), at)) == True{} : Bool}, ct)
    case T.Anonymous{} _:
      L.absurd_ft({S.succeeds(K.apply(s, T.Person{u}, Bool.pick(T.Command, add, T.GrantCreator{T.Anonymous{}}, T.RevokeCreator{T.Anonymous{}}), at)) == True{} : Bool}, ct)

def LifeLaws.admin_group_and_creator_changes_succeed(s, valid, at, u, v, g, who, name, fresh, administrator, known, group_exists, creator_target):
  +inv = GR.reach(s, valid)
  +adm = administrator
  +act = L.and_l(Sub.active(Replay.snapshot(s), u), F.flag(Replay.snapshot(s), T.Admin{}, u), adm)
  +ge = group_exists
  +kn = known
  +ct = creator_target
  O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.AppointManager{g, v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RemoveManager{g, v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.GrantCreator{who}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RevokeCreator{who}, at)) && S.implies(P.fresh_group(Replay.snapshot(s), fresh), S.succeeds(K.apply(s, T.Person{u}, T.CreateGroup{fresh, False{}}, at)) && S.succeeds(K.apply(s, T.Sync{}, T.CreateGroup{fresh, True{}}, at))) && S.implies(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), S.succeeds(K.apply(s, T.Sync{}, T.RenameGroup{g, name}, at))), S.implies(F.flag(Replay.snapshot(s), T.LocalGroup{}, g), S.succeeds(K.apply(s, T.Person{u}, T.RenameGroup{g, name}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.DeleteGroup{g}, at))), O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.AppointManager{g, v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RemoveManager{g, v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.GrantCreator{who}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RevokeCreator{who}, at)) && S.implies(P.fresh_group(Replay.snapshot(s), fresh), S.succeeds(K.apply(s, T.Person{u}, T.CreateGroup{fresh, False{}}, at)) && S.succeeds(K.apply(s, T.Sync{}, T.CreateGroup{fresh, True{}}, at))), S.implies(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), S.succeeds(K.apply(s, T.Sync{}, T.RenameGroup{g, name}, at))), O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.AppointManager{g, v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RemoveManager{g, v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.GrantCreator{who}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RevokeCreator{who}, at)), S.implies(P.fresh_group(Replay.snapshot(s), fresh), S.succeeds(K.apply(s, T.Person{u}, T.CreateGroup{fresh, False{}}, at)) && S.succeeds(K.apply(s, T.Sync{}, T.CreateGroup{fresh, True{}}, at))), O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.AppointManager{g, v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RemoveManager{g, v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.GrantCreator{who}, at)), S.succeeds(K.apply(s, T.Person{u}, T.RevokeCreator{who}, at)), O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.AppointManager{g, v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RemoveManager{g, v}, at)), S.succeeds(K.apply(s, T.Person{u}, T.GrantCreator{who}, at)), O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.AppointManager{g, v}, at)), S.succeeds(K.apply(s, T.Person{u}, T.RemoveManager{g, v}, at)), O.succeeds_of(s, T.Person{u}, T.AppointManager{g, v}, at, O.accepted(s, T.Person{u}, T.AppointManager{g, v}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.AppointManager{g, v}, at), T.Forbidden{}, act, Dec.gate_permit(Sub.admin(Replay.snapshot(s), u), D.valid_then(Sub.group_exists(Replay.snapshot(s), g) && F.flag(Replay.snapshot(s), T.KnownUser{}, v), T.Permit{}), T.Forbidden{}, adm, SL.vt_perm(Sub.group_exists(Replay.snapshot(s), g) && F.flag(Replay.snapshot(s), T.KnownUser{}, v), O.and_true(Sub.group_exists(Replay.snapshot(s), g), F.flag(Replay.snapshot(s), T.KnownUser{}, v), ge, kn)))))), O.succeeds_of(s, T.Person{u}, T.RemoveManager{g, v}, at, O.accepted(s, T.Person{u}, T.RemoveManager{g, v}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.RemoveManager{g, v}, at), T.Forbidden{}, act, Dec.gate_permit(Sub.admin(Replay.snapshot(s), u), D.valid_then(Sub.group_exists(Replay.snapshot(s), g) && F.flag(Replay.snapshot(s), T.KnownUser{}, v), T.Permit{}), T.Forbidden{}, adm, SL.vt_perm(Sub.group_exists(Replay.snapshot(s), g) && F.flag(Replay.snapshot(s), T.KnownUser{}, v), O.and_true(Sub.group_exists(Replay.snapshot(s), g), F.flag(Replay.snapshot(s), T.KnownUser{}, v), ge, kn))))))), creator(s, at, u, who, act, adm, ct, True{})), creator(s, at, u, who, act, adm, ct, False{})), L.impl_intro(P.fresh_group(Replay.snapshot(s), fresh), S.succeeds(K.apply(s, T.Person{u}, T.CreateGroup{fresh, False{}}, at)) && S.succeeds(K.apply(s, T.Sync{}, T.CreateGroup{fresh, True{}}, at)), h => fresh_both(s, at, u, fresh, act, adm, fg_of(Nat.is_gt(fresh, 0n), Sub.group_exists(Replay.snapshot(s), fresh), F.flag(Replay.snapshot(s), T.GroupDeleted{}, fresh), h)))), L.impl_intro(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), S.succeeds(K.apply(s, T.Sync{}, T.RenameGroup{g, name}, at)), +h => O.succeeds_of(s, T.Sync{}, T.RenameGroup{g, name}, at, O.accepted(s, T.Sync{}, T.RenameGroup{g, name}, at, SL.vt_perm(Nat.is_gt(g, 0n) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), O.and_true(Nat.is_gt(g, 0n), F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), GR.flag_gt(Replay.snapshot(s), T.SyncedGroup{}, g, inv, {==}, h), h)))))), L.impl_intro(F.flag(Replay.snapshot(s), T.LocalGroup{}, g), S.succeeds(K.apply(s, T.Person{u}, T.RenameGroup{g, name}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.DeleteGroup{g}, at)), +h => O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.RenameGroup{g, name}, at)), S.succeeds(K.apply(s, T.Person{u}, T.DeleteGroup{g}, at)), O.succeeds_of(s, T.Person{u}, T.RenameGroup{g, name}, at, O.accepted(s, T.Person{u}, T.RenameGroup{g, name}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.RenameGroup{g, name}, at), T.Forbidden{}, act, Dec.gate_permit(Sub.admin(Replay.snapshot(s), u), Bool.pick(T.Decision, F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), T.Reject{T.SyncOnly{}}, D.valid_then(F.flag(Replay.snapshot(s), T.LocalGroup{}, g), T.Permit{})), T.Forbidden{}, adm, sync_off(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), D.valid_then(F.flag(Replay.snapshot(s), T.LocalGroup{}, g), T.Permit{}), G.local_not_synced(Replay.snapshot(s), g, inv, h), SL.vt_perm(F.flag(Replay.snapshot(s), T.LocalGroup{}, g), h)))))), O.succeeds_of(s, T.Person{u}, T.DeleteGroup{g}, at, O.accepted(s, T.Person{u}, T.DeleteGroup{g}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.DeleteGroup{g}, at), T.Forbidden{}, act, Dec.gate_permit(Sub.admin(Replay.snapshot(s), u), Bool.pick(T.Decision, F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), T.Reject{T.SyncOnly{}}, D.valid_then(F.flag(Replay.snapshot(s), T.LocalGroup{}, g), T.Permit{})), T.Forbidden{}, adm, sync_off(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), D.valid_then(F.flag(Replay.snapshot(s), T.LocalGroup{}, g), T.Permit{}), G.local_not_synced(Replay.snapshot(s), g, inv, h), SL.vt_perm(F.flag(Replay.snapshot(s), T.LocalGroup{}, g), h)))))))))
