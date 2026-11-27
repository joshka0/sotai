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
import ./group-laws.bend as GL

def sm_who(+s: T.State, +at: Nat, +g: Nat, who: T.Subject, +g0: {Nat.is_eq(g, 0n) == False{} : Bool}, +synced: {F.flag(Replay.snapshot(s), T.SyncedGroup{}, g) == True{} : Bool}, +mv: {P.member_valid(Replay.snapshot(s), who) == True{} : Bool}, +ac: {P.member_cycle(Replay.snapshot(s), g, who) == False{} : Bool}) -> {S.implies(P.sync_member_valid(Replay.snapshot(s), who), S.succeeds(K.apply(s, T.Sync{}, T.AddMember{g, who}, at))) && S.succeeds(K.apply(s, T.Sync{}, T.RemoveMember{g, who}, at)) == True{} : Bool}:
  match who:
    case T.User{+v}:
      O.and_true(S.implies(P.sync_member_valid(Replay.snapshot(s), T.User{v}), S.succeeds(K.apply(s, T.Sync{}, T.AddMember{g, T.User{v}}, at))), S.succeeds(K.apply(s, T.Sync{}, T.RemoveMember{g, T.User{v}}, at)), L.impl_intro(P.sync_member_valid(Replay.snapshot(s), T.User{v}), S.succeeds(K.apply(s, T.Sync{}, T.AddMember{g, T.User{v}}, at)), h => O.succeeds_of(s, T.Sync{}, T.AddMember{g, T.User{v}}, at, O.accepted(s, T.Sync{}, T.AddMember{g, T.User{v}}, at, GL.m_permit(True{}, Nat.is_eq(g, 0n), Bool.not(True{}) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), Bool.pick(Bool, True{}, F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), F.flag(Replay.snapshot(s), T.LocalGroup{}, g)) && D.member_valid(Replay.snapshot(s), T.User{v}) && (Bool.not(True{} && True{}) || D.sync_nested_member(Replay.snapshot(s), T.User{v})), True{} && D.member_cycle(Replay.snapshot(s), g, T.User{v}), {==}, g0, {==}, O.and_true(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g) && F.flag(Replay.snapshot(s), T.KnownUser{}, v), Bool.not(True{} && True{}) || D.sync_nested_member(Replay.snapshot(s), T.User{v}), O.and_true(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), F.flag(Replay.snapshot(s), T.KnownUser{}, v), synced, mv), L.and_r(F.flag(Replay.snapshot(s), T.KnownUser{}, v), F.flag(Replay.snapshot(s), T.SyncedUser{}, v), h)), ac)))), O.succeeds_of(s, T.Sync{}, T.RemoveMember{g, T.User{v}}, at, O.accepted(s, T.Sync{}, T.RemoveMember{g, T.User{v}}, at, GL.m_permit(True{}, Nat.is_eq(g, 0n), Bool.not(True{}) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), Bool.pick(Bool, True{}, F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), F.flag(Replay.snapshot(s), T.LocalGroup{}, g)) && D.member_valid(Replay.snapshot(s), T.User{v}) && (Bool.not(True{} && False{}) || D.sync_nested_member(Replay.snapshot(s), T.User{v})), False{} && D.member_cycle(Replay.snapshot(s), g, T.User{v}), {==}, g0, {==}, O.and_true(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g) && F.flag(Replay.snapshot(s), T.KnownUser{}, v), Bool.not(True{} && False{}) || D.sync_nested_member(Replay.snapshot(s), T.User{v}), O.and_true(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), F.flag(Replay.snapshot(s), T.KnownUser{}, v), synced, mv), {==}), {==}))))
    case T.Group{+hh}:
      O.and_true(S.implies(P.sync_member_valid(Replay.snapshot(s), T.Group{hh}), S.succeeds(K.apply(s, T.Sync{}, T.AddMember{g, T.Group{hh}}, at))), S.succeeds(K.apply(s, T.Sync{}, T.RemoveMember{g, T.Group{hh}}, at)), L.impl_intro(P.sync_member_valid(Replay.snapshot(s), T.Group{hh}), S.succeeds(K.apply(s, T.Sync{}, T.AddMember{g, T.Group{hh}}, at)), h => O.succeeds_of(s, T.Sync{}, T.AddMember{g, T.Group{hh}}, at, O.accepted(s, T.Sync{}, T.AddMember{g, T.Group{hh}}, at, GL.m_permit(True{}, Nat.is_eq(g, 0n), Bool.not(True{}) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), Bool.pick(Bool, True{}, F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), F.flag(Replay.snapshot(s), T.LocalGroup{}, g)) && D.member_valid(Replay.snapshot(s), T.Group{hh}) && (Bool.not(True{} && True{}) || D.sync_nested_member(Replay.snapshot(s), T.Group{hh})), True{} && D.member_cycle(Replay.snapshot(s), g, T.Group{hh}), {==}, g0, {==}, O.and_true(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g) && Sub.group_exists(Replay.snapshot(s), hh), Bool.not(True{} && True{}) || D.sync_nested_member(Replay.snapshot(s), T.Group{hh}), O.and_true(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), Sub.group_exists(Replay.snapshot(s), hh), synced, mv), L.and_r(Sub.group_exists(Replay.snapshot(s), hh), F.flag(Replay.snapshot(s), T.SyncedGroup{}, hh), h)), ac)))), O.succeeds_of(s, T.Sync{}, T.RemoveMember{g, T.Group{hh}}, at, O.accepted(s, T.Sync{}, T.RemoveMember{g, T.Group{hh}}, at, GL.m_permit(True{}, Nat.is_eq(g, 0n), Bool.not(True{}) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), Bool.pick(Bool, True{}, F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), F.flag(Replay.snapshot(s), T.LocalGroup{}, g)) && D.member_valid(Replay.snapshot(s), T.Group{hh}) && (Bool.not(True{} && False{}) || D.sync_nested_member(Replay.snapshot(s), T.Group{hh})), False{} && D.member_cycle(Replay.snapshot(s), g, T.Group{hh}), {==}, g0, {==}, O.and_true(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g) && Sub.group_exists(Replay.snapshot(s), hh), Bool.not(True{} && False{}) || D.sync_nested_member(Replay.snapshot(s), T.Group{hh}), O.and_true(F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), Sub.group_exists(Replay.snapshot(s), hh), synced, mv), {==}), {==}))))
    case T.Agent{+a}:
      L.absurd_ft({S.implies(P.sync_member_valid(Replay.snapshot(s), T.Agent{a}), S.succeeds(K.apply(s, T.Sync{}, T.AddMember{g, T.Agent{a}}, at))) && S.succeeds(K.apply(s, T.Sync{}, T.RemoveMember{g, T.Agent{a}}, at)) == True{} : Bool}, mv)
    case T.Anonymous{}:
      L.absurd_ft({S.implies(P.sync_member_valid(Replay.snapshot(s), T.Anonymous{}), S.succeeds(K.apply(s, T.Sync{}, T.AddMember{g, T.Anonymous{}}, at))) && S.succeeds(K.apply(s, T.Sync{}, T.RemoveMember{g, T.Anonymous{}}, at)) == True{} : Bool}, mv)

def mvs_eq(+xs: List<&2, T.Fact>, +g: Nat, ms: List<&2, T.Subject>) -> {D.members_valid(xs, g, ms) == P.members_valid(xs, g, ms) : Bool}:
  match ms:
    case Nil{}:
      {==}
    case h <> +rest:
      match h:
        case T.User{+v}:
          %Equal.sym(Bool, D.members_valid(xs, g, rest), P.members_valid(xs, g, rest), mvs_eq(xs, g, rest)) : {F.flag(xs, T.KnownUser{}, v) && F.flag(xs, T.SyncedUser{}, v) && Bool.not(False{}) && _ == P.members_valid(xs, g, T.User{v} <> rest) : Bool}
          {==}
        case T.Group{+hh}:
          %Equal.sym(Bool, D.members_valid(xs, g, rest), P.members_valid(xs, g, rest), mvs_eq(xs, g, rest)) : {Sub.group_exists(xs, hh) && F.flag(xs, T.SyncedGroup{}, hh) && Bool.not(D.member_cycle(xs, g, T.Group{hh})) && _ == P.members_valid(xs, g, T.Group{hh} <> rest) : Bool}
          {==}
        case T.Agent{a}:
          {==}
        case T.Anonymous{}:
          {==}

def vt_perm(-k: Bool, e: {k == True{} : Bool}) -> {D.valid_then(k, T.Permit{}) == T.Permit{} : T.Decision}:
  %Equal.sym(Bool, k, True{}, e) : {D.valid_then(_, T.Permit{}) == T.Permit{} : T.Decision}
  {==}

def Progress.sync_membership_succeeds(s, valid, at, g, who, members, synced, member_valid, acyclic, set_valid):
  +inv = GR.reach(s, valid)
  +sy = synced
  +gt = GR.flag_gt(Replay.snapshot(s), T.SyncedGroup{}, g, inv, {==}, sy)
  O.and_true(S.implies(P.sync_member_valid(Replay.snapshot(s), who), S.succeeds(K.apply(s, T.Sync{}, T.AddMember{g, who}, at))) && S.succeeds(K.apply(s, T.Sync{}, T.RemoveMember{g, who}, at)) && S.succeeds(K.apply(s, T.Sync{}, T.SetMembers{g, members}, at)), S.succeeds(K.apply(s, T.Sync{}, T.DeleteGroup{g}, at)),
    O.and_true(S.implies(P.sync_member_valid(Replay.snapshot(s), who), S.succeeds(K.apply(s, T.Sync{}, T.AddMember{g, who}, at))) && S.succeeds(K.apply(s, T.Sync{}, T.RemoveMember{g, who}, at)), S.succeeds(K.apply(s, T.Sync{}, T.SetMembers{g, members}, at)),
      sm_who(s, at, g, who, G.flag_pos(Replay.snapshot(s), T.SyncedGroup{}, g, inv, {==}, sy), sy, member_valid, acyclic),
      O.succeeds_of(s, T.Sync{}, T.SetMembers{g, members}, at, O.accepted(s, T.Sync{}, T.SetMembers{g, members}, at, vt_perm(Nat.is_gt(g, 0n) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g) && D.members_valid(Replay.snapshot(s), g, members), O.and_true(Nat.is_gt(g, 0n) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), D.members_valid(Replay.snapshot(s), g, members), O.and_true(Nat.is_gt(g, 0n), F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), gt, sy), Equal.trans(Bool, D.members_valid(Replay.snapshot(s), g, members), P.members_valid(Replay.snapshot(s), g, members), True{}, mvs_eq(Replay.snapshot(s), g, members), set_valid)))))),
    O.succeeds_of(s, T.Sync{}, T.DeleteGroup{g}, at, O.accepted(s, T.Sync{}, T.DeleteGroup{g}, at, vt_perm(Nat.is_gt(g, 0n) && F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), O.and_true(Nat.is_gt(g, 0n), F.flag(Replay.snapshot(s), T.SyncedGroup{}, g), gt, sy)))))
