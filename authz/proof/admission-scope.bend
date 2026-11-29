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
import ../laws/actor-scope.bend as Scope
import ../laws/admission.bend as Admission
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec

import ./scope-helpers.bend as SH

def scope_sync(+s: T.State, +at: Nat, cmd: T.Command) -> {S.implies(Bool.not(Scope.sync_allowed(cmd) && Scope.sync_target(Replay.snapshot(s), cmd)), Bool.not(S.succeeds(K.apply(s, T.Sync{}, cmd, at)))) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +inv}:
      SH.sync_imp(s, at, T.FirstSignIn{nu, sy, inv}, h => {==})
    case T.Grant{+r, +g, +v}:
      SH.sync_imp(s, at, T.Grant{r, g, v}, h => {==})
    case T.Revoke{+r, +g}:
      SH.sync_imp(s, at, T.Revoke{r, g}, h => {==})
    case T.Restrict{+r}:
      SH.sync_imp(s, at, T.Restrict{r}, h => {==})
    case T.Unrestrict{+r}:
      SH.sync_imp(s, at, T.Unrestrict{r}, h => {==})
    case T.Publish{+r}:
      SH.sync_imp(s, at, T.Publish{r}, h => {==})
    case T.Unpublish{+r}:
      SH.sync_imp(s, at, T.Unpublish{r}, h => {==})
    case T.CreateLink{+r, +e}:
      SH.sync_imp(s, at, T.CreateLink{r, e}, h => {==})
    case T.RevokeLink{+l}:
      SH.sync_imp(s, at, T.RevokeLink{l}, h => {==})
    case T.CreateSpace{}:
      SH.sync_imp(s, at, T.CreateSpace{}, h => {==})
    case T.CreateFolder{+p}:
      SH.sync_imp(s, at, T.CreateFolder{p}, h => {==})
    case T.CreatePage{+p}:
      SH.sync_imp(s, at, T.CreatePage{p}, h => {==})
    case T.DeleteResource{+r}:
      SH.sync_imp(s, at, T.DeleteResource{r}, h => {==})
    case T.MoveResource{+r, +d}:
      SH.sync_imp(s, at, T.MoveResource{r, d}, h => {==})
    case T.CreateGroup{+g, +sy}:
      SH.sync_imp(s, at, T.CreateGroup{g, sy}, h => Dec.vt_off(Life.group_fresh(Replay.snapshot(s), g) && sy, T.Permit{}, L.and_false_r(Life.group_fresh(Replay.snapshot(s), g), sy, L.not_true(sy, h))))
    case T.RenameGroup{+g, +name}:
      SH.sync_imp(s, at, T.RenameGroup{g, name}, h => Dec.vt_off(Nat.is_gt(g, 0n) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), T.Permit{}, L.and_false_r(Nat.is_gt(g, 0n), F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), L.not_true(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), h))))
    case T.DeleteGroup{+g}:
      SH.sync_imp(s, at, T.DeleteGroup{g}, h => Dec.vt_off(Nat.is_gt(g, 0n) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), T.Permit{}, L.and_false_r(Nat.is_gt(g, 0n), F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), L.not_true(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), h))))
    case T.SetMembers{+g, +ms}:
      SH.sync_imp(s, at, T.SetMembers{g, ms}, h => Dec.vt_off(Nat.is_gt(g, 0n) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g) && D.members_valid(Replay.snapshot(s), g, ms), T.Permit{}, SH.setm(Nat.is_gt(g, 0n), F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), D.members_valid(Replay.snapshot(s), g, ms), Scope.nested_members_allowed(ms, Replay.snapshot(s)), L.not_true(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g) && Scope.nested_members_allowed(ms, Replay.snapshot(s)), h), e => SH.mvf(Replay.snapshot(s), g, ms, e))))
    case T.AddMember{+g, +m}:
      SH.sync_imp(s, at, T.AddMember{g, m}, h => SH.add_v(Replay.snapshot(s), g, m, L.not_true(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g) && Scope.nested_member_allowed(Replay.snapshot(s), m), h)))
    case T.RemoveMember{+g, +m}:
      SH.sync_imp(s, at, T.RemoveMember{g, m}, h => SH.rem_v(Replay.snapshot(s), g, m, L.not_true(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), h)))
    case T.AppointManager{+g, +v}:
      SH.sync_imp(s, at, T.AppointManager{g, v}, h => {==})
    case T.RemoveManager{+g, +v}:
      SH.sync_imp(s, at, T.RemoveManager{g, v}, h => {==})
    case T.EnableUser{+v}:
      SH.sync_imp(s, at, T.EnableUser{v}, h => Dec.vt_off(F.flag(Replay.snapshot(s), T.KnownUser{}, v) && F.flag(Replay.snapshot(s), T.SyncedUser{}, v), T.Permit{}, L.and_false_r(F.flag(Replay.snapshot(s), T.KnownUser{}, v), F.flag(Replay.snapshot(s), T.SyncedUser{}, v), L.not_true(F.flag(Replay.snapshot(s), T.SyncedUser{}, v), h))))
    case T.DisableUser{+v}:
      SH.sync_imp(s, at, T.DisableUser{v}, h => Dec.vt_off(F.flag(Replay.snapshot(s), T.SyncedUser{}, v), D.removal(Replay.snapshot(s), v), L.not_true(F.flag(Replay.snapshot(s), T.SyncedUser{}, v), h)))
    case T.DeleteUser{+v}:
      SH.sync_imp(s, at, T.DeleteUser{v}, h => Dec.vt_off(F.flag(Replay.snapshot(s), T.SyncedUser{}, v), D.removal(Replay.snapshot(s), v), L.not_true(F.flag(Replay.snapshot(s), T.SyncedUser{}, v), h)))
    case T.AddAdmin{+v}:
      SH.sync_imp(s, at, T.AddAdmin{v}, h => {==})
    case T.RemoveAdmin{+v}:
      SH.sync_imp(s, at, T.RemoveAdmin{v}, h => {==})
    case T.GrantCreator{+g}:
      SH.sync_imp(s, at, T.GrantCreator{g}, h => {==})
    case T.RevokeCreator{+g}:
      SH.sync_imp(s, at, T.RevokeCreator{g}, h => {==})
    case T.CreateAgent{+mx, +sc}:
      SH.sync_imp(s, at, T.CreateAgent{mx, sc}, h => {==})
    case T.EditAgent{+a, +mx, +sc}:
      SH.sync_imp(s, at, T.EditAgent{a, mx, sc}, h => {==})
    case T.RevokeAgent{+a}:
      SH.sync_imp(s, at, T.RevokeAgent{a}, h => {==})
    case T.ProvisionUser{+v, +active}:
      {==}
    case T.ConvertUser{+v}:
      SH.sync_imp(s, at, T.ConvertUser{v}, h => Dec.vt_off(F.flag(Replay.snapshot(s), T.KnownUser{}, v) && Bool.not(F.flag(Replay.snapshot(s), T.SyncedUser{}, v)), D.require(Bool.not(F.flag(Replay.snapshot(s), T.Admin{}, v))), L.and_false_r(F.flag(Replay.snapshot(s), T.KnownUser{}, v), Bool.not(F.flag(Replay.snapshot(s), T.SyncedUser{}, v)), L.not_true(Bool.not(F.flag(Replay.snapshot(s), T.SyncedUser{}, v)), h))))

    case T.AdminBatch{+changes}:
      SH.sync_imp(s, at, T.AdminBatch{changes}, h => {==})

def scope_sign(+s: T.State, +at: Nat, cmd: T.Command) -> {S.implies(Bool.not(Scope.sign_in_allowed(cmd)), Bool.not(S.succeeds(K.apply(s, T.SignIn{}, cmd, at)))) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +inv}:
      {==}
    case T.Grant{+r, +g, +v}:
      SH.sign_imp(s, at, T.Grant{r, g, v}, {==})
    case T.Revoke{+r, +g}:
      SH.sign_imp(s, at, T.Revoke{r, g}, {==})
    case T.Restrict{+r}:
      SH.sign_imp(s, at, T.Restrict{r}, {==})
    case T.Unrestrict{+r}:
      SH.sign_imp(s, at, T.Unrestrict{r}, {==})
    case T.Publish{+r}:
      SH.sign_imp(s, at, T.Publish{r}, {==})
    case T.Unpublish{+r}:
      SH.sign_imp(s, at, T.Unpublish{r}, {==})
    case T.CreateLink{+r, +e}:
      SH.sign_imp(s, at, T.CreateLink{r, e}, {==})
    case T.RevokeLink{+l}:
      SH.sign_imp(s, at, T.RevokeLink{l}, {==})
    case T.CreateSpace{}:
      SH.sign_imp(s, at, T.CreateSpace{}, {==})
    case T.CreateFolder{+p}:
      SH.sign_imp(s, at, T.CreateFolder{p}, {==})
    case T.CreatePage{+p}:
      SH.sign_imp(s, at, T.CreatePage{p}, {==})
    case T.DeleteResource{+r}:
      SH.sign_imp(s, at, T.DeleteResource{r}, {==})
    case T.MoveResource{+r, +d}:
      SH.sign_imp(s, at, T.MoveResource{r, d}, {==})
    case T.CreateGroup{+g, +sy}:
      SH.sign_imp(s, at, T.CreateGroup{g, sy}, {==})
    case T.RenameGroup{+g, +name}:
      SH.sign_imp(s, at, T.RenameGroup{g, name}, {==})
    case T.DeleteGroup{+g}:
      SH.sign_imp(s, at, T.DeleteGroup{g}, {==})
    case T.SetMembers{+g, +ms}:
      SH.sign_imp(s, at, T.SetMembers{g, ms}, {==})
    case T.AddMember{+g, +m}:
      SH.sign_imp(s, at, T.AddMember{g, m}, {==})
    case T.RemoveMember{+g, +m}:
      SH.sign_imp(s, at, T.RemoveMember{g, m}, {==})
    case T.AppointManager{+g, +v}:
      SH.sign_imp(s, at, T.AppointManager{g, v}, {==})
    case T.RemoveManager{+g, +v}:
      SH.sign_imp(s, at, T.RemoveManager{g, v}, {==})
    case T.EnableUser{+v}:
      SH.sign_imp(s, at, T.EnableUser{v}, {==})
    case T.DisableUser{+v}:
      SH.sign_imp(s, at, T.DisableUser{v}, {==})
    case T.DeleteUser{+v}:
      SH.sign_imp(s, at, T.DeleteUser{v}, {==})
    case T.AddAdmin{+v}:
      SH.sign_imp(s, at, T.AddAdmin{v}, {==})
    case T.RemoveAdmin{+v}:
      SH.sign_imp(s, at, T.RemoveAdmin{v}, {==})
    case T.GrantCreator{+g}:
      SH.sign_imp(s, at, T.GrantCreator{g}, {==})
    case T.RevokeCreator{+g}:
      SH.sign_imp(s, at, T.RevokeCreator{g}, {==})
    case T.CreateAgent{+mx, +sc}:
      SH.sign_imp(s, at, T.CreateAgent{mx, sc}, {==})
    case T.EditAgent{+a, +mx, +sc}:
      SH.sign_imp(s, at, T.EditAgent{a, mx, sc}, {==})
    case T.RevokeAgent{+a}:
      SH.sign_imp(s, at, T.RevokeAgent{a}, {==})
    case T.ProvisionUser{+v, +active}:
      SH.sign_imp(s, at, T.ProvisionUser{v, active}, {==})
    case T.ConvertUser{+v}:
      SH.sign_imp(s, at, T.ConvertUser{v}, {==})

    case T.AdminBatch{+changes}:
      SH.sign_imp(s, at, T.AdminBatch{changes}, {==})

def scope_actor(+s: T.State, +at: Nat, cmd: T.Command, actor: T.Actor) -> {S.implies(Scope.sign_in_allowed(cmd) && Bool.not(Scope.is_sign_in(actor)), Bool.not(S.succeeds(K.apply(s, actor, cmd, at)))) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +inv}:
      match actor:
        case T.Person{+u}:
          L.not_false(S.succeeds(K.apply(s, T.Person{u}, T.FirstSignIn{nu, sy, inv}, at)), O.rejected(s, T.Person{u}, T.FirstSignIn{nu, sy, inv}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.FirstSignIn{nu, sy, inv}, at), T.Forbidden{}, {==})))
        case T.Token{+a}:
          L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.FirstSignIn{nu, sy, inv}, at)), O.rejected(s, T.Token{a}, T.FirstSignIn{nu, sy, inv}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.FirstSignIn{nu, sy, inv}, at), T.Forbidden{}, {==})))
        case T.Sync{}:
          L.not_false(S.succeeds(K.apply(s, T.Sync{}, T.FirstSignIn{nu, sy, inv}, at)), O.rejected(s, T.Sync{}, T.FirstSignIn{nu, sy, inv}, at, {==}))
        case T.SignIn{}:
          {==}
    case T.Grant{+r, +g, +v}:
      {==}
    case T.Revoke{+r, +g}:
      {==}
    case T.Restrict{+r}:
      {==}
    case T.Unrestrict{+r}:
      {==}
    case T.Publish{+r}:
      {==}
    case T.Unpublish{+r}:
      {==}
    case T.CreateLink{+r, +e}:
      {==}
    case T.RevokeLink{+l}:
      {==}
    case T.CreateSpace{}:
      {==}
    case T.CreateFolder{+p}:
      {==}
    case T.CreatePage{+p}:
      {==}
    case T.DeleteResource{+r}:
      {==}
    case T.MoveResource{+r, +d}:
      {==}
    case T.CreateGroup{+g, +sy}:
      {==}
    case T.RenameGroup{+g, +name}:
      {==}
    case T.DeleteGroup{+g}:
      {==}
    case T.SetMembers{+g, +ms}:
      {==}
    case T.AddMember{+g, +m}:
      {==}
    case T.RemoveMember{+g, +m}:
      {==}
    case T.AppointManager{+g, +v}:
      {==}
    case T.RemoveManager{+g, +v}:
      {==}
    case T.EnableUser{+v}:
      {==}
    case T.DisableUser{+v}:
      {==}
    case T.DeleteUser{+v}:
      {==}
    case T.AddAdmin{+v}:
      {==}
    case T.RemoveAdmin{+v}:
      {==}
    case T.GrantCreator{+g}:
      {==}
    case T.RevokeCreator{+g}:
      {==}
    case T.CreateAgent{+mx, +sc}:
      {==}
    case T.EditAgent{+a, +mx, +sc}:
      {==}
    case T.RevokeAgent{+a}:
      {==}
    case T.ProvisionUser{+v, +active}:
      {==}
    case T.ConvertUser{+v}:
      {==}

    case T.AdminBatch{+changes}:
      {==}


def Admission.system_actors_have_limited_scope(s, valid, at, cmd, actor):
  O.and_true(S.implies(Bool.not(Scope.sync_allowed(cmd) && Scope.sync_target(Replay.snapshot(s), cmd)), Bool.not(S.succeeds(K.apply(s, T.Sync{}, cmd, at)))) && S.implies(Bool.not(Scope.sign_in_allowed(cmd)), Bool.not(S.succeeds(K.apply(s, T.SignIn{}, cmd, at)))), S.implies(Scope.sign_in_allowed(cmd) && Bool.not(Scope.is_sign_in(actor)), Bool.not(S.succeeds(K.apply(s, actor, cmd, at)))), O.and_true(S.implies(Bool.not(Scope.sync_allowed(cmd) && Scope.sync_target(Replay.snapshot(s), cmd)), Bool.not(S.succeeds(K.apply(s, T.Sync{}, cmd, at)))), S.implies(Bool.not(Scope.sign_in_allowed(cmd)), Bool.not(S.succeeds(K.apply(s, T.SignIn{}, cmd, at)))), scope_sync(s, at, cmd), scope_sign(s, at, cmd)), scope_actor(s, at, cmd, actor))
