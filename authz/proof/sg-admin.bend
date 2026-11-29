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
import ../laws/subjects-groups.bend as Groups
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec

def Groups.local_group_authority(s, valid, u, at, cmd, not_admin):
  match cmd:
    case T.FirstSignIn{+nu, +sy, +inv}:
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
      L.not_false(S.succeeds(K.apply(s, T.Person{u}, T.CreateGroup{g, sy}, at)), O.rejected(s, T.Person{u}, T.CreateGroup{g, sy}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.CreateGroup{g, sy}, at), T.Forbidden{}, Dec.gate_off(Sub.admin(Replay.snapshot(s), u), D.valid_then(Life.group_fresh(Replay.snapshot(s), g) && Bool.not(sy), T.Permit{}), T.Forbidden{}, not_admin))))
    case T.RenameGroup{+g, +name}:
      L.not_false(S.succeeds(K.apply(s, T.Person{u}, T.RenameGroup{g, name}, at)), O.rejected(s, T.Person{u}, T.RenameGroup{g, name}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.RenameGroup{g, name}, at), T.Forbidden{}, Dec.gate_off(Sub.admin(Replay.snapshot(s), u), Bool.pick(T.Decision, F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), T.Reject{T.SyncOnly{}}, D.valid_then(F.flag(Replay.snapshot(s), T.LocalGroup{}, g), T.Permit{})), T.Forbidden{}, not_admin))))
    case T.DeleteGroup{+g}:
      L.not_false(S.succeeds(K.apply(s, T.Person{u}, T.DeleteGroup{g}, at)), O.rejected(s, T.Person{u}, T.DeleteGroup{g}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.DeleteGroup{g}, at), T.Forbidden{}, Dec.gate_off(Sub.admin(Replay.snapshot(s), u), Bool.pick(T.Decision, F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), T.Reject{T.SyncOnly{}}, D.valid_then(F.flag(Replay.snapshot(s), T.LocalGroup{}, g), T.Permit{})), T.Forbidden{}, not_admin))))
    case T.SetMembers{+g, +ms}:
      {==}
    case T.AddMember{+g, +m}:
      {==}
    case T.RemoveMember{+g, +m}:
      {==}
    case T.AppointManager{+g, +v}:
      L.not_false(S.succeeds(K.apply(s, T.Person{u}, T.AppointManager{g, v}, at)), O.rejected(s, T.Person{u}, T.AppointManager{g, v}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.AppointManager{g, v}, at), T.Forbidden{}, Dec.gate_off(Sub.admin(Replay.snapshot(s), u), D.valid_then(Sub.group_exists(Replay.snapshot(s), g) && F.flag(Replay.snapshot(s), T.KnownUser{}, v), T.Permit{}), T.Forbidden{}, not_admin))))
    case T.RemoveManager{+g, +v}:
      L.not_false(S.succeeds(K.apply(s, T.Person{u}, T.RemoveManager{g, v}, at)), O.rejected(s, T.Person{u}, T.RemoveManager{g, v}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.RemoveManager{g, v}, at), T.Forbidden{}, Dec.gate_off(Sub.admin(Replay.snapshot(s), u), D.valid_then(Sub.group_exists(Replay.snapshot(s), g) && F.flag(Replay.snapshot(s), T.KnownUser{}, v), T.Permit{}), T.Forbidden{}, not_admin))))
    case T.EnableUser{+v}:
      L.not_false(S.succeeds(K.apply(s, T.Person{u}, T.EnableUser{v}, at)), O.rejected(s, T.Person{u}, T.EnableUser{v}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.EnableUser{v}, at), T.Forbidden{}, Dec.vt_req(F.flag(Replay.snapshot(s), T.KnownUser{}, v), Sub.admin(Replay.snapshot(s), u) && Bool.not(F.flag(Replay.snapshot(s), T.SyncDisabled{}, v)), L.and_false_l(Sub.admin(Replay.snapshot(s), u), Bool.not(F.flag(Replay.snapshot(s), T.SyncDisabled{}, v)), not_admin)))))
    case T.DisableUser{+v}:
      L.not_false(S.succeeds(K.apply(s, T.Person{u}, T.DisableUser{v}, at)), O.rejected(s, T.Person{u}, T.DisableUser{v}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.DisableUser{v}, at), T.Forbidden{}, Dec.gate_off(Sub.admin(Replay.snapshot(s), u), D.removal(Replay.snapshot(s), v), T.Forbidden{}, not_admin))))
    case T.DeleteUser{+v}:
      L.not_false(S.succeeds(K.apply(s, T.Person{u}, T.DeleteUser{v}, at)), O.rejected(s, T.Person{u}, T.DeleteUser{v}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.DeleteUser{v}, at), T.Forbidden{}, Dec.gate_off(Sub.admin(Replay.snapshot(s), u), D.removal(Replay.snapshot(s), v), T.Forbidden{}, not_admin))))
    case T.AddAdmin{+v}:
      L.not_false(S.succeeds(K.apply(s, T.Person{u}, T.AddAdmin{v}, at)), O.rejected(s, T.Person{u}, T.AddAdmin{v}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.AddAdmin{v}, at), T.Forbidden{}, Dec.vt_req(F.flag(Replay.snapshot(s), T.KnownUser{}, v), Sub.admin(Replay.snapshot(s), u), not_admin))))
    case T.RemoveAdmin{+v}:
      L.not_false(S.succeeds(K.apply(s, T.Person{u}, T.RemoveAdmin{v}, at)), O.rejected(s, T.Person{u}, T.RemoveAdmin{v}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.RemoveAdmin{v}, at), T.Forbidden{}, Dec.gate_off(Sub.admin(Replay.snapshot(s), u), D.removal(Replay.snapshot(s), v), T.Forbidden{}, not_admin))))
    case T.GrantCreator{+g}:
      L.not_false(S.succeeds(K.apply(s, T.Person{u}, T.GrantCreator{g}, at)), O.rejected(s, T.Person{u}, T.GrantCreator{g}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.GrantCreator{g}, at), T.Forbidden{}, Dec.gate_off(Sub.admin(Replay.snapshot(s), u), D.valid_then(Life.creator_target(Replay.snapshot(s), g), T.Permit{}), T.Forbidden{}, not_admin))))
    case T.RevokeCreator{+g}:
      L.not_false(S.succeeds(K.apply(s, T.Person{u}, T.RevokeCreator{g}, at)), O.rejected(s, T.Person{u}, T.RevokeCreator{g}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.RevokeCreator{g}, at), T.Forbidden{}, Dec.gate_off(Sub.admin(Replay.snapshot(s), u), D.valid_then(Life.creator_target(Replay.snapshot(s), g), T.Permit{}), T.Forbidden{}, not_admin))))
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
      L.not_false(S.succeeds(K.apply(s, T.Person{u}, T.AdminBatch{changes}, at)), O.rejected(s, T.Person{u}, T.AdminBatch{changes}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.AdminBatch{changes}, at), T.Forbidden{}, Dec.gate_off(Sub.admin(Replay.snapshot(s), u), D.valid_then(C.nonempty(changes), C.batch_verdict(C.refusals(changes, Replay.snapshot(s), u, 0n))), T.Forbidden{}, not_admin))))
