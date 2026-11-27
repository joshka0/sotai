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
import ./roles-basic.bend as RB

def Groups.disabled_user(s, valid, u, now, link, action, r, disabled):
  RB.can_zero(Replay.snapshot(s), T.Request{T.User{u}, now, link}, action, r, RB.user_role_off(Replay.snapshot(s), u, now, link, r, disabled))

def Groups.groups_never_request(s, valid, g, now, link, action, r):
  RB.can_zero(Replay.snapshot(s), T.Request{T.Group{g}, now, link}, action, r, {==})

def mem_zero(-xs: List<&2, T.Fact>, -who: T.Subject, -add: Bool, -sync: Bool, auth: Bool) -> {O.rej(D.membership(xs, 0n, who, add, auth, sync)) == True{} : Bool}:
  match auth:
    case True{}:
      {==}
    case False{}:
      {==}

def finish_zero(-xs: List<&2, T.Fact>, -who: T.Subject, -add: Bool, d: T.Decision) -> {O.rej(C.token_membership_finish(xs, 0n, who, add, d)) == True{} : Bool}:
  match d:
    case T.Permit{}:
      {==}
    case T.Reject{r}:
      {==}

def everyone_add(+xs: List<&2, T.Fact>, actor: T.Actor, +who: T.Subject, -at: Nat) -> {O.rej(C.decision(xs, actor, T.AddMember{0n, who}, at)) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      Dec.gate(Sub.active(xs, u), C.person_decision(xs, u, T.AddMember{0n, who}, at), T.Forbidden{}, mem_zero(xs, who, True{}, False{}, F.has(xs, T.Fact{T.GroupManager{}, 0n, u, 0n})))
    case T.Token{+a}:
      Dec.gate(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.AddMember{0n, who}, at), T.Forbidden{}, finish_zero(xs, who, True{}, C.token_control(xs, a, F.has(xs, T.Fact{T.GroupManager{}, 0n, F.number(F.field(xs, T.AgentOwner{}, a)), 0n}))))
    case T.Sync{}:
      {==}
    case T.SignIn{}:
      {==}

def everyone_remove(+xs: List<&2, T.Fact>, actor: T.Actor, +who: T.Subject, -at: Nat) -> {O.rej(C.decision(xs, actor, T.RemoveMember{0n, who}, at)) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      Dec.gate(Sub.active(xs, u), C.person_decision(xs, u, T.RemoveMember{0n, who}, at), T.Forbidden{}, mem_zero(xs, who, False{}, False{}, F.has(xs, T.Fact{T.GroupManager{}, 0n, u, 0n})))
    case T.Token{+a}:
      Dec.gate(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.RemoveMember{0n, who}, at), T.Forbidden{}, finish_zero(xs, who, False{}, C.token_control(xs, a, F.has(xs, T.Fact{T.GroupManager{}, 0n, F.number(F.field(xs, T.AgentOwner{}, a)), 0n}))))
    case T.Sync{}:
      {==}
    case T.SignIn{}:
      {==}

def Groups.everyone_immutable(s, valid, at, actor, who):
  O.or_false(S.succeeds(K.apply(s, actor, T.AddMember{0n, who}, at)), S.succeeds(K.apply(s, actor, T.RemoveMember{0n, who}, at)), O.rejected(s, actor, T.AddMember{0n, who}, at, everyone_add(Replay.snapshot(s), actor, who, at)), O.rejected(s, actor, T.RemoveMember{0n, who}, at, everyone_remove(Replay.snapshot(s), actor, who, at)))

def Groups.disabled_person_commands_fail(s, valid, at, u, cmd, disabled):
  O.rejected(s, T.Person{u}, cmd, at, Dec.gate_off(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, cmd, at), T.Forbidden{}, disabled))

def mem_cycle(+xs: List<&2, T.Fact>, +g: Nat, +h: Nat, +sync: Bool, auth: Bool, e: {Sub.contains_group(xs, h, g) == True{} : Bool}) -> {O.rej(D.membership(xs, g, T.Group{h}, True{}, auth, sync)) == True{} : Bool}:
  Dec.m_cyc(Sub.contains_group(xs, h, g), auth, Nat.is_eq(g, 0n), Bool.not(sync) && F.flag(xs, T.SyncedGroup{}, g), Bool.pick(Bool, sync, F.flag(xs, T.SyncedGroup{}, g), F.flag(xs, T.LocalGroup{}, g)) && D.member_valid(xs, T.Group{h}) && (Bool.not(sync && True{}) || D.sync_nested_member(xs, T.Group{h})), e)

def finish_cycle(+xs: List<&2, T.Fact>, +g: Nat, +h: Nat, d: T.Decision, e: {Sub.contains_group(xs, h, g) == True{} : Bool}) -> {O.rej(C.token_membership_finish(xs, g, T.Group{h}, True{}, d)) == True{} : Bool}:
  match d:
    case T.Permit{}:
      mem_cycle(xs, g, h, False{}, True{}, e)
    case T.Reject{r}:
      {==}

def cycle_rej(+xs: List<&2, T.Fact>, actor: T.Actor, +g: Nat, +h: Nat, -at: Nat, e: {Sub.contains_group(xs, h, g) == True{} : Bool}) -> {O.rej(C.decision(xs, actor, T.AddMember{g, T.Group{h}}, at)) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      Dec.gate(Sub.active(xs, u), C.person_decision(xs, u, T.AddMember{g, T.Group{h}}, at), T.Forbidden{}, mem_cycle(xs, g, h, False{}, F.has(xs, T.Fact{T.GroupManager{}, g, u, 0n}), e))
    case T.Token{+a}:
      Dec.gate(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.AddMember{g, T.Group{h}}, at), T.Forbidden{}, finish_cycle(xs, g, h, C.token_control(xs, a, F.has(xs, T.Fact{T.GroupManager{}, g, F.number(F.field(xs, T.AgentOwner{}, a)), 0n})), e))
    case T.Sync{}:
      mem_cycle(xs, g, h, True{}, True{}, e)
    case T.SignIn{}:
      {==}

def Groups.reject_group_cycle(s, valid, at, actor, g, h, path):
  O.rejected(s, actor, T.AddMember{g, T.Group{h}}, at, cycle_rej(Replay.snapshot(s), actor, g, h, at, path))

def m_sb_eq(sb: Bool, auth: Bool, g0: Bool, -v: Bool, -cyc: Bool, e: {sb == True{} : Bool}) -> {O.rej(Dec.mshape(auth, g0, sb, v, cyc)) == True{} : Bool}:
  match sb:
    case True{}:
      Dec.m_sb(auth, g0, v, cyc)
    case False{}:
      L.absurd_ft({O.rej(Dec.mshape(auth, g0, False{}, v, cyc)) == True{} : Bool}, e)

def mem_synced(+xs: List<&2, T.Fact>, +g: Nat, -who: T.Subject, -add: Bool, auth: Bool, e: {F.flag(xs, T.SyncedGroup{}, g) == True{} : Bool}) -> {O.rej(D.membership(xs, g, who, add, auth, False{})) == True{} : Bool}:
  m_sb_eq(F.flag(xs, T.SyncedGroup{}, g), auth, Nat.is_eq(g, 0n), F.flag(xs, T.LocalGroup{}, g) && D.member_valid(xs, who) && (Bool.not(False{} && add) || D.sync_nested_member(xs, who)), add && D.member_cycle(xs, g, who), e)

def Groups.sync_only(s, valid, at, u, g, who, synced):
  +e = synced
  O.or_false(S.succeeds(K.apply(s, T.Person{u}, T.AddMember{g, who}, at)), S.succeeds(K.apply(s, T.Person{u}, T.RemoveMember{g, who}, at)),
    O.rejected(s, T.Person{u}, T.AddMember{g, who}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.AddMember{g, who}, at), T.Forbidden{}, mem_synced(Replay.snapshot(s), g, who, True{}, F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, u, 0n}), e))),
    O.rejected(s, T.Person{u}, T.RemoveMember{g, who}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.RemoveMember{g, who}, at), T.Forbidden{}, mem_synced(Replay.snapshot(s), g, who, False{}, F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, u, 0n}), e))))

def mem_unauth(-xs: List<&2, T.Fact>, -g: Nat, -who: T.Subject, -add: Bool, -sync: Bool, auth: Bool, e: {auth == False{} : Bool}) -> {O.rej(D.membership(xs, g, who, add, auth, sync)) == True{} : Bool}:
  match auth:
    case True{}:
      L.absurd({O.rej(D.membership(xs, g, who, add, True{}, sync)) == True{} : Bool}, e)
    case False{}:
      {==}

def Groups.membership_authority(s, valid, at, u, g, who, not_manager):
  +e = not_manager
  O.or_false(S.succeeds(K.apply(s, T.Person{u}, T.AddMember{g, who}, at)), S.succeeds(K.apply(s, T.Person{u}, T.RemoveMember{g, who}, at)),
    O.rejected(s, T.Person{u}, T.AddMember{g, who}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.AddMember{g, who}, at), T.Forbidden{}, mem_unauth(Replay.snapshot(s), g, who, True{}, False{}, F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, u, 0n}), e))),
    O.rejected(s, T.Person{u}, T.RemoveMember{g, who}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.RemoveMember{g, who}, at), T.Forbidden{}, mem_unauth(Replay.snapshot(s), g, who, False{}, False{}, F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, u, 0n}), e))))

def hit_zero(-xs: List<&2, T.Fact>, -u: Nat, -rest: Bool, e: {Sub.active(xs, u) == True{} : Bool}) -> {Sub.group_hit(xs, 0n, u, True{}) || rest == True{} : Bool}:
  %Equal.sym(Bool, Sub.active(xs, u), True{}, e) : {Bool.or(Bool.and(_, Bool.or(Nat.is_eq(0n, 0n), F.has(xs, T.Fact{T.MemberUser{}, 0n, u, 0n}))), rest) == True{} : Bool}
  {==}

def Groups.everyone_active_users(s, valid, u, enabled):
  hit_zero(Replay.snapshot(s), u, Sub.group_walk(List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), Sub.fresh_ids(List.append(&2, Nat, [], Sub.group_children(Sub.member_edges(Replay.snapshot(s), 0n))), [0n]), [0n], u, True{}), enabled)
