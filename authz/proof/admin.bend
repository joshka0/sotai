import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../laws/support.bend as S
import ../laws/intent-predicates.bend as P
import ../laws/admin.bend as Admin
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec

# The kernel and intent spellings of "another active admin" agree.
def other_eq(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +t: Nat) -> {D.other_admin(scan, xs, t) == P.another_admin(scan, xs, t) : Bool}:
  match scan:
    case Nil{}:
      {==}
    case h <> rest:
      match h:
        case T.Fact{r, +o, z, w}:
          match r:
            case T.KnownUser{}:
              other_eq(rest, xs, t)
            case T.Active{}:
              other_eq(rest, xs, t)
            case T.Admin{}:
              %Equal.sym(Bool, D.other_admin(rest, xs, t), P.another_admin(rest, xs, t), other_eq(rest, xs, t)) : {(Nat.is_ne(o, t) && Sub.active(xs, o)) || _ == (Nat.is_ne(o, t) && Sub.active(xs, o)) || P.another_admin(rest, xs, t) : Bool}
              {==}
            case T.CreatorUser{}:
              other_eq(rest, xs, t)
            case T.CreatorGroup{}:
              other_eq(rest, xs, t)
            case T.LocalGroup{}:
              other_eq(rest, xs, t)
            case T.SyncedGroup{}:
              other_eq(rest, xs, t)
            case T.MemberUser{}:
              other_eq(rest, xs, t)
            case T.MemberGroup{}:
              other_eq(rest, xs, t)
            case T.GroupManager{}:
              other_eq(rest, xs, t)
            case T.Space{}:
              other_eq(rest, xs, t)
            case T.Folder{}:
              other_eq(rest, xs, t)
            case T.Page{}:
              other_eq(rest, xs, t)
            case T.Tombstone{}:
              other_eq(rest, xs, t)
            case T.GrantUser{}:
              other_eq(rest, xs, t)
            case T.GrantGroup{}:
              other_eq(rest, xs, t)
            case T.GrantAgent{}:
              other_eq(rest, xs, t)
            case T.RestrictGrant{}:
              other_eq(rest, xs, t)
            case T.UsedId{}:
              other_eq(rest, xs, t)
            case T.SyncedUser{}:
              other_eq(rest, xs, t)
            case T.GroupDeleted{}:
              other_eq(rest, xs, t)
            case T.SyncDisabled{}:
              other_eq(rest, xs, t)
            case T.LocalDisabled{}:
              other_eq(rest, xs, t)
            case T.UserDeleted{}:
              other_eq(rest, xs, t)
            case T.Restricted{}:
              other_eq(rest, xs, t)
            case T.Published{}:
              other_eq(rest, xs, t)
            case T.AgentOwner{}:
              other_eq(rest, xs, t)
            case T.AgentMaximum{}:
              other_eq(rest, xs, t)
            case T.AgentScope{}:
              other_eq(rest, xs, t)
            case T.AgentBounded{}:
              other_eq(rest, xs, t)
            case T.AgentRevoked{}:
              other_eq(rest, xs, t)
            case T.LinkTarget{}:
              other_eq(rest, xs, t)
            case T.LinkCreator{}:
              other_eq(rest, xs, t)
            case T.LinkExpiry{}:
              other_eq(rest, xs, t)
            case T.LinkRevoked{}:
              other_eq(rest, xs, t)

            case T.FolderCreator{}:
              other_eq(rest, xs, t)

def last_eq(+xs: List<&2, T.Fact>, +v: Nat, e: {P.last_admin(xs, v) == False{} : Bool}) -> {D.last_admin(xs, v) == False{} : Bool}:
  %Equal.sym(Bool, D.other_admin(xs, xs, v), P.another_admin(xs, xs, v), other_eq(xs, xs, v)) : {Sub.admin(xs, v) && Bool.not(_) == False{} : Bool}
  e

def removal_permit(-xs: List<&2, T.Fact>, -v: Nat, known: {F.flag(xs, T.KnownUser{}, v) == True{} : Bool}, nl: {D.last_admin(xs, v) == False{} : Bool}) -> {D.removal(xs, v) == T.Permit{} : T.Decision}:
  %Equal.sym(Bool, F.flag(xs, T.KnownUser{}, v), True{}, known) : {D.valid_then(_, Bool.pick(T.Decision, D.last_admin(xs, v), T.Reject{T.LastAdmin{}}, T.Permit{})) == T.Permit{} : T.Decision}
  %Equal.sym(Bool, D.last_admin(xs, v), False{}, nl) : {D.valid_then(True{}, Bool.pick(T.Decision, _, T.Reject{T.LastAdmin{}}, T.Permit{})) == T.Permit{} : T.Decision}
  {==}

def vt_permit(-k: Bool, -x: T.Decision, ek: {k == True{} : Bool}, ex: {x == T.Permit{} : T.Decision}) -> {D.valid_then(k, x) == T.Permit{} : T.Decision}:
  %Equal.sym(Bool, k, True{}, ek) : {D.valid_then(_, x) == T.Permit{} : T.Decision}
  ex

def vt_req_permit(-k: Bool, -a: Bool, ek: {k == True{} : Bool}, ea: {a == True{} : Bool}) -> {D.valid_then(k, D.require(a)) == T.Permit{} : T.Decision}:
  %Equal.sym(Bool, k, True{}, ek) : {D.valid_then(_, D.require(a)) == T.Permit{} : T.Decision}
  %Equal.sym(Bool, a, True{}, ea) : {D.valid_then(True{}, D.require(_)) == T.Permit{} : T.Decision}
  {==}

def Admin.admin_user_lifecycle_succeeds(s, valid, at, u, v, administrator, known, not_last):
  +adm = administrator
  +act = L.and_l(Sub.active(Replay.snapshot(s), u), F.flag(Replay.snapshot(s), T.Admin{}, u), adm)
  +kn = known
  +nl = last_eq(Replay.snapshot(s), v, not_last)
  O.and_true(S.implies(Bool.not(F.flag(Replay.snapshot(s), T.SyncDisabled{}, v)), S.succeeds(K.apply(s, T.Person{u}, T.EnableUser{v}, at))) && S.implies(F.flag(Replay.snapshot(s), T.SyncedUser{}, v), S.succeeds(K.apply(s, T.Sync{}, T.DisableUser{v}, at))) && S.succeeds(K.apply(s, T.Person{u}, T.DisableUser{v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.DeleteUser{v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.AddAdmin{v}, at)), S.succeeds(K.apply(s, T.Person{u}, T.RemoveAdmin{v}, at)), O.and_true(S.implies(Bool.not(F.flag(Replay.snapshot(s), T.SyncDisabled{}, v)), S.succeeds(K.apply(s, T.Person{u}, T.EnableUser{v}, at))) && S.implies(F.flag(Replay.snapshot(s), T.SyncedUser{}, v), S.succeeds(K.apply(s, T.Sync{}, T.DisableUser{v}, at))) && S.succeeds(K.apply(s, T.Person{u}, T.DisableUser{v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.DeleteUser{v}, at)), S.succeeds(K.apply(s, T.Person{u}, T.AddAdmin{v}, at)), O.and_true(S.implies(Bool.not(F.flag(Replay.snapshot(s), T.SyncDisabled{}, v)), S.succeeds(K.apply(s, T.Person{u}, T.EnableUser{v}, at))) && S.implies(F.flag(Replay.snapshot(s), T.SyncedUser{}, v), S.succeeds(K.apply(s, T.Sync{}, T.DisableUser{v}, at))) && S.succeeds(K.apply(s, T.Person{u}, T.DisableUser{v}, at)), S.succeeds(K.apply(s, T.Person{u}, T.DeleteUser{v}, at)), O.and_true(S.implies(Bool.not(F.flag(Replay.snapshot(s), T.SyncDisabled{}, v)), S.succeeds(K.apply(s, T.Person{u}, T.EnableUser{v}, at))) && S.implies(F.flag(Replay.snapshot(s), T.SyncedUser{}, v), S.succeeds(K.apply(s, T.Sync{}, T.DisableUser{v}, at))), S.succeeds(K.apply(s, T.Person{u}, T.DisableUser{v}, at)), O.and_true(S.implies(Bool.not(F.flag(Replay.snapshot(s), T.SyncDisabled{}, v)), S.succeeds(K.apply(s, T.Person{u}, T.EnableUser{v}, at))), S.implies(F.flag(Replay.snapshot(s), T.SyncedUser{}, v), S.succeeds(K.apply(s, T.Sync{}, T.DisableUser{v}, at))), L.impl_intro(Bool.not(F.flag(Replay.snapshot(s), T.SyncDisabled{}, v)), S.succeeds(K.apply(s, T.Person{u}, T.EnableUser{v}, at)), h => O.succeeds_of(s, T.Person{u}, T.EnableUser{v}, at, O.accepted(s, T.Person{u}, T.EnableUser{v}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.EnableUser{v}, at), T.Forbidden{}, act, vt_req_permit(F.flag(Replay.snapshot(s), T.KnownUser{}, v), Sub.admin(Replay.snapshot(s), u) && Bool.not(F.flag(Replay.snapshot(s), T.SyncDisabled{}, v)), kn, O.and_true(Sub.admin(Replay.snapshot(s), u), Bool.not(F.flag(Replay.snapshot(s), T.SyncDisabled{}, v)), adm, h)))))), L.impl_intro(F.flag(Replay.snapshot(s), T.SyncedUser{}, v), S.succeeds(K.apply(s, T.Sync{}, T.DisableUser{v}, at)), h => O.succeeds_of(s, T.Sync{}, T.DisableUser{v}, at, O.accepted(s, T.Sync{}, T.DisableUser{v}, at, vt_permit(F.flag(Replay.snapshot(s), T.SyncedUser{}, v), D.removal(Replay.snapshot(s), v), h, removal_permit(Replay.snapshot(s), v, kn, nl)))))), O.succeeds_of(s, T.Person{u}, T.DisableUser{v}, at, O.accepted(s, T.Person{u}, T.DisableUser{v}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.DisableUser{v}, at), T.Forbidden{}, act, Dec.gate_permit(Sub.admin(Replay.snapshot(s), u), D.removal(Replay.snapshot(s), v), T.Forbidden{}, adm, removal_permit(Replay.snapshot(s), v, kn, nl)))))), O.succeeds_of(s, T.Person{u}, T.DeleteUser{v}, at, O.accepted(s, T.Person{u}, T.DeleteUser{v}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.DeleteUser{v}, at), T.Forbidden{}, act, Dec.gate_permit(Sub.admin(Replay.snapshot(s), u), D.removal(Replay.snapshot(s), v), T.Forbidden{}, adm, removal_permit(Replay.snapshot(s), v, kn, nl)))))), O.succeeds_of(s, T.Person{u}, T.AddAdmin{v}, at, O.accepted(s, T.Person{u}, T.AddAdmin{v}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.AddAdmin{v}, at), T.Forbidden{}, act, vt_req_permit(F.flag(Replay.snapshot(s), T.KnownUser{}, v), Sub.admin(Replay.snapshot(s), u), kn, adm))))), O.succeeds_of(s, T.Person{u}, T.RemoveAdmin{v}, at, O.accepted(s, T.Person{u}, T.RemoveAdmin{v}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.RemoveAdmin{v}, at), T.Forbidden{}, act, Dec.gate_permit(Sub.admin(Replay.snapshot(s), u), D.removal(Replay.snapshot(s), v), T.Forbidden{}, adm, removal_permit(Replay.snapshot(s), v, kn, nl))))))
