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
import ../laws/command-progress.bend as Progress
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./inv-groups.bend as G
import ./inv-groups-reach.bend as GR

def m_permit(auth: Bool, g0: Bool, sb: Bool, v: Bool, cyc: Bool, ea: {auth == True{} : Bool}, eg: {g0 == False{} : Bool}, es: {sb == False{} : Bool}, ev: {v == True{} : Bool}, ec: {cyc == False{} : Bool}) -> {Dec.mshape(auth, g0, sb, v, cyc) == T.Permit{} : T.Decision}:
  match auth:
    case False{}:
      L.absurd_ft({Dec.mshape(False{}, g0, sb, v, cyc) == T.Permit{} : T.Decision}, ea)
    case True{}:
      match g0:
        case True{}:
          L.absurd({Dec.mshape(True{}, True{}, sb, v, cyc) == T.Permit{} : T.Decision}, eg)
        case False{}:
          match sb:
            case True{}:
              L.absurd({Dec.mshape(True{}, False{}, True{}, v, cyc) == T.Permit{} : T.Decision}, es)
            case False{}:
              match v:
                case False{}:
                  L.absurd_ft({Dec.mshape(True{}, False{}, False{}, False{}, cyc) == T.Permit{} : T.Decision}, ev)
                case True{}:
                  match cyc:
                    case True{}:
                      L.absurd({Dec.mshape(True{}, False{}, False{}, True{}, True{}) == T.Permit{} : T.Decision}, ec)
                    case False{}:
                      {==}

def lm_who(+s: T.State, +at: Nat, +u: Nat, +g: Nat, who: T.Subject, +enabled: {Sub.active(Replay.snapshot(s), u) == True{} : Bool}, +local: {F.flag(Replay.snapshot(s), T.LocalGroup{}, g) == True{} : Bool}, +manager: {F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, u, 0n}) == True{} : Bool}, +g0: {Nat.is_eq(g, 0n) == False{} : Bool}, +ns: {F.flag(Replay.snapshot(s), T.SyncedGroup{}, g) == False{} : Bool}, +mv: {P.member_valid(Replay.snapshot(s), who) == True{} : Bool}, +ac: {P.member_cycle(Replay.snapshot(s), g, who) == False{} : Bool}) -> {S.succeeds(K.apply(s, T.Person{u}, T.AddMember{g, who}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RemoveMember{g, who}, at)) == True{} : Bool}:
  match who:
    case T.User{+v}:
      O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.AddMember{g, T.User{v}}, at)), S.succeeds(K.apply(s, T.Person{u}, T.RemoveMember{g, T.User{v}}, at)), O.succeeds_of(s, T.Person{u}, T.AddMember{g, T.User{v}}, at, O.accepted(s, T.Person{u}, T.AddMember{g, T.User{v}}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.AddMember{g, T.User{v}}, at), T.Forbidden{}, enabled, m_permit(F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, u, 0n}), Nat.is_eq(g, 0n), Bool.not(False{}) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), Bool.pick(Bool, False{}, F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), F.flag(Replay.snapshot(s), T.LocalGroup{}, g)) && D.member_valid(Replay.snapshot(s), T.User{v}) && (Bool.not(False{} && True{}) || D.sync_nested_member(Replay.snapshot(s), T.User{v})), True{} && D.member_cycle(Replay.snapshot(s), g, T.User{v}), manager, g0, ns, O.and_true(F.flag(Replay.snapshot(s), T.LocalGroup{}, g) && D.member_valid(Replay.snapshot(s), T.User{v}), Bool.not(False{} && True{}) || D.sync_nested_member(Replay.snapshot(s), T.User{v}), O.and_true(F.flag(Replay.snapshot(s), T.LocalGroup{}, g), D.member_valid(Replay.snapshot(s), T.User{v}), local, mv), {==}), ac)))), O.succeeds_of(s, T.Person{u}, T.RemoveMember{g, T.User{v}}, at, O.accepted(s, T.Person{u}, T.RemoveMember{g, T.User{v}}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.RemoveMember{g, T.User{v}}, at), T.Forbidden{}, enabled, m_permit(F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, u, 0n}), Nat.is_eq(g, 0n), Bool.not(False{}) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), Bool.pick(Bool, False{}, F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), F.flag(Replay.snapshot(s), T.LocalGroup{}, g)) && D.member_valid(Replay.snapshot(s), T.User{v}) && (Bool.not(False{} && False{}) || D.sync_nested_member(Replay.snapshot(s), T.User{v})), False{} && D.member_cycle(Replay.snapshot(s), g, T.User{v}), manager, g0, ns, O.and_true(F.flag(Replay.snapshot(s), T.LocalGroup{}, g) && D.member_valid(Replay.snapshot(s), T.User{v}), Bool.not(False{} && False{}) || D.sync_nested_member(Replay.snapshot(s), T.User{v}), O.and_true(F.flag(Replay.snapshot(s), T.LocalGroup{}, g), D.member_valid(Replay.snapshot(s), T.User{v}), local, mv), {==}), {==})))))
    case T.Group{+h}:
      O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.AddMember{g, T.Group{h}}, at)), S.succeeds(K.apply(s, T.Person{u}, T.RemoveMember{g, T.Group{h}}, at)), O.succeeds_of(s, T.Person{u}, T.AddMember{g, T.Group{h}}, at, O.accepted(s, T.Person{u}, T.AddMember{g, T.Group{h}}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.AddMember{g, T.Group{h}}, at), T.Forbidden{}, enabled, m_permit(F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, u, 0n}), Nat.is_eq(g, 0n), Bool.not(False{}) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), Bool.pick(Bool, False{}, F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), F.flag(Replay.snapshot(s), T.LocalGroup{}, g)) && D.member_valid(Replay.snapshot(s), T.Group{h}) && (Bool.not(False{} && True{}) || D.sync_nested_member(Replay.snapshot(s), T.Group{h})), True{} && D.member_cycle(Replay.snapshot(s), g, T.Group{h}), manager, g0, ns, O.and_true(F.flag(Replay.snapshot(s), T.LocalGroup{}, g) && D.member_valid(Replay.snapshot(s), T.Group{h}), Bool.not(False{} && True{}) || D.sync_nested_member(Replay.snapshot(s), T.Group{h}), O.and_true(F.flag(Replay.snapshot(s), T.LocalGroup{}, g), D.member_valid(Replay.snapshot(s), T.Group{h}), local, mv), {==}), ac)))), O.succeeds_of(s, T.Person{u}, T.RemoveMember{g, T.Group{h}}, at, O.accepted(s, T.Person{u}, T.RemoveMember{g, T.Group{h}}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.RemoveMember{g, T.Group{h}}, at), T.Forbidden{}, enabled, m_permit(F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, u, 0n}), Nat.is_eq(g, 0n), Bool.not(False{}) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), Bool.pick(Bool, False{}, F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), F.flag(Replay.snapshot(s), T.LocalGroup{}, g)) && D.member_valid(Replay.snapshot(s), T.Group{h}) && (Bool.not(False{} && False{}) || D.sync_nested_member(Replay.snapshot(s), T.Group{h})), False{} && D.member_cycle(Replay.snapshot(s), g, T.Group{h}), manager, g0, ns, O.and_true(F.flag(Replay.snapshot(s), T.LocalGroup{}, g) && D.member_valid(Replay.snapshot(s), T.Group{h}), Bool.not(False{} && False{}) || D.sync_nested_member(Replay.snapshot(s), T.Group{h}), O.and_true(F.flag(Replay.snapshot(s), T.LocalGroup{}, g), D.member_valid(Replay.snapshot(s), T.Group{h}), local, mv), {==}), {==})))))
    case T.Agent{+a}:
      L.absurd_ft({S.succeeds(K.apply(s, T.Person{u}, T.AddMember{g, T.Agent{a}}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RemoveMember{g, T.Agent{a}}, at)) == True{} : Bool}, mv)
    case T.Anonymous{}:
      L.absurd_ft({S.succeeds(K.apply(s, T.Person{u}, T.AddMember{g, T.Anonymous{}}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RemoveMember{g, T.Anonymous{}}, at)) == True{} : Bool}, mv)

def Progress.local_manager_membership_succeeds(s, valid, at, u, g, who, enabled, local, manager, member_valid, acyclic):
  +inv = GR.reach(s, valid)
  +lc = local
  lm_who(s, at, u, g, who, enabled, lc, manager, G.flag_pos(Replay.snapshot(s), T.LocalGroup{}, g, inv, {==}, lc), G.local_not_synced(Replay.snapshot(s), g, inv, lc), member_valid, acyclic)
