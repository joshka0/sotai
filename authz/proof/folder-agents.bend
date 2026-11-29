import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/subjects.bend as Sub
import ../kernel/anonymous.bend as Anon
import ../kernel/agents.bend as Agents
import ../laws/intent-folder-creator.bend as Creator
import ./logic.bend as L
import ./proj.bend as P
import ./ts-lib.bend as TS
import ./ph-cnt.bend as PN
import ./lm-gw.bend as LG
import ./ap-lib.bend as AP
import ./folder-erasure.bend as E
import ./folder-access.bend as A
import ./folder-public.bend as Pub
import ./folder-agent-walk.bend as AW

def scope_test(+xs: List<&2, T.Fact>, +agent: Nat, +id: Nat, rel: T.Relation, +o: Nat, +s: Nat) -> Bool:
  F.same_relation(rel, T.AgentScope{}) && Nat.is_eq(o, agent) && (Nat.is_eq(Tree.node_kind(xs, s), 2n) || Nat.is_eq(Tree.node_kind(xs, s), 3n)) && Tree.alive(xs, s) && Tree.beneath(xs, s, id)

def scope_head(+xs: List<&2, T.Fact>, +agent: Nat, +id: Nat, +rel: T.Relation, +o: Nat, +s: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, a: {Tree.alive(xs, id) == True{} : Bool}) -> {scope_test(Creator.erase(xs), agent, id, rel, o, s) == scope_test(xs, agent, id, rel, o, s) : Bool}:
  %Equal.sym(Nat, Tree.node_kind(Creator.erase(xs), s), Tree.node_kind(xs, s), AP.kd_eq(Creator.erase(xs), xs, s, E.projection(AP.TRC(), xs, {==}))) : {F.same_relation(rel, T.AgentScope{}) && Nat.is_eq(o, agent) && (Nat.is_eq(_, 2n) || Nat.is_eq(_, 3n)) && Tree.alive(Creator.erase(xs), s) && Tree.beneath(Creator.erase(xs), s, id) == scope_test(xs, agent, id, rel, o, s) : Bool}
  %Equal.sym(Bool, Tree.alive(Creator.erase(xs), s), Tree.alive(xs, s), E.alive(xs, s)) : {F.same_relation(rel, T.AgentScope{}) && Nat.is_eq(o, agent) && (Nat.is_eq(Tree.node_kind(xs, s), 2n) || Nat.is_eq(Tree.node_kind(xs, s), 3n)) && _ && Tree.beneath(Creator.erase(xs), s, id) == scope_test(xs, agent, id, rel, o, s) : Bool}
  %A.beneath(xs, s, id, ts, bd, a) : {F.same_relation(rel, T.AgentScope{}) && Nat.is_eq(o, agent) && (Nat.is_eq(Tree.node_kind(xs, s), 2n) || Nat.is_eq(Tree.node_kind(xs, s), 3n)) && Tree.alive(xs, s) && Tree.beneath(Creator.erase(xs), s, id) == F.same_relation(rel, T.AgentScope{}) && Nat.is_eq(o, agent) && (Nat.is_eq(Tree.node_kind(xs, s), 2n) || Nat.is_eq(Tree.node_kind(xs, s), 3n)) && Tree.alive(xs, s) && _ : Bool}
  {==}

def scope_keep(+xs: List<&2, T.Fact>, +agent: Nat, +id: Nat, +rel: T.Relation, +o: Nat, +s: Nat, +v: Nat, +rest: List<&2, T.Fact>, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, a: {Tree.alive(xs, id) == True{} : Bool}, ih: {Agents.scope_match(Creator.erase(rest), Creator.erase(xs), agent, id) == Agents.scope_match(rest, xs, agent, id) : Bool}) -> {Agents.scope_match(T.Fact{rel, o, s, v} <> Creator.erase(rest), Creator.erase(xs), agent, id) == Agents.scope_match(T.Fact{rel, o, s, v} <> rest, xs, agent, id) : Bool}:
  %scope_head(xs, agent, id, rel, o, s, ts, bd, a) : {scope_test(Creator.erase(xs), agent, id, rel, o, s) || Agents.scope_match(Creator.erase(rest), Creator.erase(xs), agent, id) == _ || Agents.scope_match(rest, xs, agent, id) : Bool}
  %ih : {scope_test(Creator.erase(xs), agent, id, rel, o, s) || Agents.scope_match(Creator.erase(rest), Creator.erase(xs), agent, id) == scope_test(Creator.erase(xs), agent, id, rel, o, s) || _ : Bool}
  {==}

def scope_step(rel: T.Relation, +o: Nat, +s: Nat, +v: Nat, +rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +agent: Nat, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, a: {Tree.alive(xs, id) == True{} : Bool}, ih: {Agents.scope_match(Creator.erase(rest), Creator.erase(xs), agent, id) == Agents.scope_match(rest, xs, agent, id) : Bool}) -> {Agents.scope_match(Creator.erase(T.Fact{rel, o, s, v} <> rest), Creator.erase(xs), agent, id) == Agents.scope_match(T.Fact{rel, o, s, v} <> rest, xs, agent, id) : Bool}:
  match rel:
    case T.KnownUser{}: scope_keep(xs, agent, id, T.KnownUser{}, o, s, v, rest, ts, bd, a, ih)
    case T.Active{}: scope_keep(xs, agent, id, T.Active{}, o, s, v, rest, ts, bd, a, ih)
    case T.Admin{}: scope_keep(xs, agent, id, T.Admin{}, o, s, v, rest, ts, bd, a, ih)
    case T.CreatorUser{}: scope_keep(xs, agent, id, T.CreatorUser{}, o, s, v, rest, ts, bd, a, ih)
    case T.CreatorGroup{}: scope_keep(xs, agent, id, T.CreatorGroup{}, o, s, v, rest, ts, bd, a, ih)
    case T.LocalGroup{}: scope_keep(xs, agent, id, T.LocalGroup{}, o, s, v, rest, ts, bd, a, ih)
    case T.SyncedGroup{}: scope_keep(xs, agent, id, T.SyncedGroup{}, o, s, v, rest, ts, bd, a, ih)
    case T.MemberUser{}: scope_keep(xs, agent, id, T.MemberUser{}, o, s, v, rest, ts, bd, a, ih)
    case T.MemberGroup{}: scope_keep(xs, agent, id, T.MemberGroup{}, o, s, v, rest, ts, bd, a, ih)
    case T.GroupManager{}: scope_keep(xs, agent, id, T.GroupManager{}, o, s, v, rest, ts, bd, a, ih)
    case T.Space{}: scope_keep(xs, agent, id, T.Space{}, o, s, v, rest, ts, bd, a, ih)
    case T.Folder{}: scope_keep(xs, agent, id, T.Folder{}, o, s, v, rest, ts, bd, a, ih)
    case T.Page{}: scope_keep(xs, agent, id, T.Page{}, o, s, v, rest, ts, bd, a, ih)
    case T.Tombstone{}: scope_keep(xs, agent, id, T.Tombstone{}, o, s, v, rest, ts, bd, a, ih)
    case T.GrantUser{}: scope_keep(xs, agent, id, T.GrantUser{}, o, s, v, rest, ts, bd, a, ih)
    case T.GrantGroup{}: scope_keep(xs, agent, id, T.GrantGroup{}, o, s, v, rest, ts, bd, a, ih)
    case T.Restricted{}: scope_keep(xs, agent, id, T.Restricted{}, o, s, v, rest, ts, bd, a, ih)
    case T.Published{}: scope_keep(xs, agent, id, T.Published{}, o, s, v, rest, ts, bd, a, ih)
    case T.AgentOwner{}: scope_keep(xs, agent, id, T.AgentOwner{}, o, s, v, rest, ts, bd, a, ih)
    case T.AgentMaximum{}: scope_keep(xs, agent, id, T.AgentMaximum{}, o, s, v, rest, ts, bd, a, ih)
    case T.AgentScope{}: scope_keep(xs, agent, id, T.AgentScope{}, o, s, v, rest, ts, bd, a, ih)
    case T.AgentBounded{}: scope_keep(xs, agent, id, T.AgentBounded{}, o, s, v, rest, ts, bd, a, ih)
    case T.AgentRevoked{}: scope_keep(xs, agent, id, T.AgentRevoked{}, o, s, v, rest, ts, bd, a, ih)
    case T.LinkTarget{}: scope_keep(xs, agent, id, T.LinkTarget{}, o, s, v, rest, ts, bd, a, ih)
    case T.LinkCreator{}: scope_keep(xs, agent, id, T.LinkCreator{}, o, s, v, rest, ts, bd, a, ih)
    case T.LinkExpiry{}: scope_keep(xs, agent, id, T.LinkExpiry{}, o, s, v, rest, ts, bd, a, ih)
    case T.LinkRevoked{}: scope_keep(xs, agent, id, T.LinkRevoked{}, o, s, v, rest, ts, bd, a, ih)
    case T.GrantAgent{}: scope_keep(xs, agent, id, T.GrantAgent{}, o, s, v, rest, ts, bd, a, ih)
    case T.RestrictGrant{}: scope_keep(xs, agent, id, T.RestrictGrant{}, o, s, v, rest, ts, bd, a, ih)
    case T.UsedId{}: scope_keep(xs, agent, id, T.UsedId{}, o, s, v, rest, ts, bd, a, ih)
    case T.SyncedUser{}: scope_keep(xs, agent, id, T.SyncedUser{}, o, s, v, rest, ts, bd, a, ih)
    case T.GroupDeleted{}: scope_keep(xs, agent, id, T.GroupDeleted{}, o, s, v, rest, ts, bd, a, ih)
    case T.SyncDisabled{}: scope_keep(xs, agent, id, T.SyncDisabled{}, o, s, v, rest, ts, bd, a, ih)
    case T.LocalDisabled{}: scope_keep(xs, agent, id, T.LocalDisabled{}, o, s, v, rest, ts, bd, a, ih)
    case T.UserDeleted{}: scope_keep(xs, agent, id, T.UserDeleted{}, o, s, v, rest, ts, bd, a, ih)
    case T.FolderCreator{}: ih

def scope(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +agent: Nat, +id: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, +a: {Tree.alive(xs, id) == True{} : Bool}) -> {Agents.scope_match(Creator.erase(scan), Creator.erase(xs), agent, id) == Agents.scope_match(scan, xs, agent, id) : Bool}:
  match scan:
    case Nil{}: {==}
    case T.Fact{+rel, +o, +s, +v} <> +rest:
      scope_step(rel, o, s, v, rest, xs, agent, id, ts, bd, a, scope(rest, xs, agent, id, ts, bd, a))

def ceiling(+xs: List<&2, T.Fact>, +agent: Nat, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, a: {Tree.alive(xs, id) == True{} : Bool}) -> {Agents.ceiling(Creator.erase(xs), agent, id) == Agents.ceiling(xs, agent, id) : Nat}:
  %Equal.sym(Bool, F.flag(Creator.erase(xs), T.AgentBounded{}, agent), F.flag(xs, T.AgentBounded{}, agent), LG.has_eq([21n], Creator.erase(xs), xs, T.Fact{T.AgentBounded{}, agent, 0n, 0n}, {==}, E.projection([21n], xs, {==}))) : {Bool.pick(Nat, Bool.not(_) || Agents.scope_match(Creator.erase(xs), Creator.erase(xs), agent, id), F.number(F.field(Creator.erase(xs), T.AgentMaximum{}, agent)), 0n) == Agents.ceiling(xs, agent, id) : Nat}
  %Equal.sym(Bool, Agents.scope_match(Creator.erase(xs), Creator.erase(xs), agent, id), Agents.scope_match(xs, xs, agent, id), scope(xs, xs, agent, id, ts, bd, a)) : {Bool.pick(Nat, Bool.not(F.flag(xs, T.AgentBounded{}, agent)) || _, F.number(F.field(Creator.erase(xs), T.AgentMaximum{}, agent)), 0n) == Agents.ceiling(xs, agent, id) : Nat}
  %E.field(xs, T.AgentMaximum{}, agent, [19n], {==}, {==}) : {Bool.pick(Nat, Bool.not(F.flag(xs, T.AgentBounded{}, agent)) || Agents.scope_match(xs, xs, agent, id), F.number(F.field(Creator.erase(xs), T.AgentMaximum{}, agent)), 0n) == Bool.pick(Nat, Bool.not(F.flag(xs, T.AgentBounded{}, agent)) || Agents.scope_match(xs, xs, agent, id), F.number(_), 0n) : Nat}
  {==}

def allowance(+xs: List<&2, T.Fact>, +agent: Nat, +id: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, +a: {Tree.alive(xs, id) == True{} : Bool}) -> {Agents.allowance(Creator.erase(xs), agent, id) == Agents.allowance(xs, agent, id) : Nat}:
  %ceiling(xs, agent, id, ts, bd, a) : {Nat.max(Agents.ceiling(Creator.erase(xs), agent, id), Agents.own_grant(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), agent, id)) == Nat.max(_, Agents.own_grant(1n+List.length(&2, T.Fact, xs), xs, agent, id)) : Nat}
  %AW.own(xs, agent, id, ts, bd, a) : {Nat.max(Agents.ceiling(Creator.erase(xs), agent, id), Agents.own_grant(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), agent, id)) == Nat.max(Agents.ceiling(Creator.erase(xs), agent, id), _) : Nat}
  {==}

def live(+xs: List<&2, T.Fact>, +agent: Nat) -> {Agents.live(Creator.erase(xs), agent) == Agents.live(xs, agent) : Bool}:
  %E.field(xs, T.AgentOwner{}, agent, [18n], {==}, {==}) : {F.exists(F.field(Creator.erase(xs), T.AgentOwner{}, agent)) && Bool.not(F.flag(Creator.erase(xs), T.AgentRevoked{}, agent)) == F.exists(_) && Bool.not(F.flag(xs, T.AgentRevoked{}, agent)) : Bool}
  %LG.has_eq([22n], Creator.erase(xs), xs, T.Fact{T.AgentRevoked{}, agent, 0n, 0n}, {==}, E.projection([22n], xs, {==})) : {F.exists(F.field(Creator.erase(xs), T.AgentOwner{}, agent)) && Bool.not(F.flag(Creator.erase(xs), T.AgentRevoked{}, agent)) == F.exists(F.field(Creator.erase(xs), T.AgentOwner{}, agent)) && Bool.not(_) : Bool}
  {==}

def zeros(b: Bool) -> {Bool.pick(Nat, b, 0n, 0n) == 0n : Nat}:
  match b:
    case True{}: {==}
    case False{}: {==}

def dead_gate(b: Bool, -n: Nat) -> {Bool.pick(Nat, b && False{}, n, 0n) == 0n : Nat}:
  match b:
    case True{}: {==}
    case False{}: {==}

def private_dead(+xs: List<&2, T.Fact>, +u: Nat, +id: Nat, dead: {Tree.alive(xs, id) == False{} : Bool}) -> {Roles.private_role(xs, u, id) == 0n : Nat}:
  %Equal.sym(Bool, Tree.alive(xs, id), False{}, dead) : {Bool.pick(Nat, Sub.active(xs, u) && _, A.core(xs, u, id), 0n) == 0n : Nat}
  dead_gate(Sub.active(xs, u), A.core(xs, u, id))

def public_dead(+xs: List<&2, T.Fact>, +now: Nat, +link: Maybe<&2, Nat>, +id: Nat, dead: {Tree.alive(xs, id) == False{} : Bool}) -> {Anon.public_role(xs, now, link, id) == 0n : Nat}:
  %Equal.sym(Bool, Tree.alive(xs, id), False{}, dead) : {Bool.pick(Nat, _ && (Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, id) || Anon.link_access(xs, now, link, id)), 1n, 0n) == 0n : Nat}
  {==}

def user_dead(+xs: List<&2, T.Fact>, +u: Nat, +now: Nat, +link: Maybe<&2, Nat>, +id: Nat, +dead: {Tree.alive(xs, id) == False{} : Bool}) -> {Anon.user_role(xs, u, now, link, id) == 0n : Nat}:
  %Equal.sym(Nat, Roles.private_role(xs, u, id), 0n, private_dead(xs, u, id, dead)) : {Bool.pick(Nat, Sub.active(xs, u), Nat.max(_, Anon.public_role(xs, now, link, id)), 0n) == 0n : Nat}
  %Equal.sym(Nat, Anon.public_role(xs, now, link, id), 0n, public_dead(xs, now, link, id, dead)) : {Bool.pick(Nat, Sub.active(xs, u), Nat.max(0n, _), 0n) == 0n : Nat}
  zeros(Sub.active(xs, u))

def agent_dead(+xs: List<&2, T.Fact>, +agent: Nat, +now: Nat, +link: Maybe<&2, Nat>, +id: Nat, +dead: {Tree.alive(xs, id) == False{} : Bool}) -> {Agents.agent_role(xs, agent, now, link, id) == 0n : Nat}:
  +owner = F.number(F.field(xs, T.AgentOwner{}, agent))
  %Equal.sym(Nat, Anon.user_role(xs, owner, now, None{}, id), 0n, user_dead(xs, owner, now, None{}, id, dead)) : {Bool.pick(Nat, Agents.live(xs, agent) && Sub.active(xs, owner), Nat.max(Nat.min(_, Nat.min(Agents.allowance(xs, agent, id), 3n)), Anon.public_role(xs, now, link, id)), 0n) == 0n : Nat}
  %Equal.sym(Nat, Anon.public_role(xs, now, link, id), 0n, public_dead(xs, now, link, id, dead)) : {Bool.pick(Nat, Agents.live(xs, agent) && Sub.active(xs, owner), Nat.max(Nat.min(0n, Nat.min(Agents.allowance(xs, agent, id), 3n)), _), 0n) == 0n : Nat}
  zeros(Agents.live(xs, agent) && Sub.active(xs, owner))

def active_owner(+xs: List<&2, T.Fact>, +agent: Nat) -> {Sub.active(Creator.erase(xs), F.number(F.field(Creator.erase(xs), T.AgentOwner{}, agent))) == Sub.active(xs, F.number(F.field(xs, T.AgentOwner{}, agent))) : Bool}:
  %Equal.sym(Maybe<&2, Nat>, F.field(Creator.erase(xs), T.AgentOwner{}, agent), F.field(xs, T.AgentOwner{}, agent), E.field(xs, T.AgentOwner{}, agent, [18n], {==}, {==})) : {Sub.active(Creator.erase(xs), F.number(_)) == Sub.active(xs, F.number(F.field(xs, T.AgentOwner{}, agent))) : Bool}
  LG.act_eq(Creator.erase(xs), xs, F.number(F.field(xs, T.AgentOwner{}, agent)), E.projection(LG.GW(), xs, {==}))

def owner_role(+xs: List<&2, T.Fact>, +agent: Nat, +now: Nat, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}) -> {Anon.user_role(Creator.erase(xs), F.number(F.field(Creator.erase(xs), T.AgentOwner{}, agent)), now, None{}, id) == Anon.user_role(xs, F.number(F.field(xs, T.AgentOwner{}, agent)), now, None{}, id) : Nat}:
  %Equal.sym(Maybe<&2, Nat>, F.field(Creator.erase(xs), T.AgentOwner{}, agent), F.field(xs, T.AgentOwner{}, agent), E.field(xs, T.AgentOwner{}, agent, [18n], {==}, {==})) : {Anon.user_role(Creator.erase(xs), F.number(_), now, None{}, id) == Anon.user_role(xs, F.number(F.field(xs, T.AgentOwner{}, agent)), now, None{}, id) : Nat}
  Pub.user_role(xs, F.number(F.field(xs, T.AgentOwner{}, agent)), now, None{}, id, ts, bd)

def bits(+live: Bool, +active: Bool, +user: Nat, +allow: Nat, +pub: Nat) -> Nat:
  Bool.pick(Nat, live && active, Nat.max(Nat.min(user, Nat.min(allow, 3n)), pub), 0n)

def bits_eq(+l1: Bool, +l2: Bool, +a1: Bool, +a2: Bool, +u1: Nat, +u2: Nat, +al1: Nat, +al2: Nat, +p1: Nat, +p2: Nat, hl: {l1 == l2 : Bool}, ha: {a1 == a2 : Bool}, hu: {u1 == u2 : Nat}, hal: {al1 == al2 : Nat}, hp: {p1 == p2 : Nat}) -> {bits(l1, a1, u1, al1, p1) == bits(l2, a2, u2, al2, p2) : Nat}:
  %hl : {bits(l1, a1, u1, al1, p1) == bits(_, a2, u2, al2, p2) : Nat}
  %ha : {bits(l1, a1, u1, al1, p1) == bits(l1, _, u2, al2, p2) : Nat}
  %hu : {bits(l1, a1, u1, al1, p1) == bits(l1, a1, _, al2, p2) : Nat}
  %hal : {bits(l1, a1, u1, al1, p1) == bits(l1, a1, u1, _, p2) : Nat}
  %hp : {bits(l1, a1, u1, al1, p1) == bits(l1, a1, u1, al1, _) : Nat}
  {==}

def role_gate(+xs: List<&2, T.Fact>, +agent: Nat, +now: Nat, +link: Maybe<&2, Nat>, +id: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, a: Bool, ea: {Tree.alive(xs, id) == a : Bool}) -> {Agents.agent_role(Creator.erase(xs), agent, now, link, id) == Agents.agent_role(xs, agent, now, link, id) : Nat}:
  match a:
    case False{}:
      +dd = ea
      Equal.trans(Nat, Agents.agent_role(Creator.erase(xs), agent, now, link, id), 0n, Agents.agent_role(xs, agent, now, link, id), agent_dead(Creator.erase(xs), agent, now, link, id, Equal.trans(Bool, Tree.alive(Creator.erase(xs), id), Tree.alive(xs, id), False{}, E.alive(xs, id), dd)), Equal.sym(Nat, Agents.agent_role(xs, agent, now, link, id), 0n, agent_dead(xs, agent, now, link, id, dd)))
    case True{}:
      +ys = Creator.erase(xs)
      bits_eq(Agents.live(ys, agent), Agents.live(xs, agent), Sub.active(ys, F.number(F.field(ys, T.AgentOwner{}, agent))), Sub.active(xs, F.number(F.field(xs, T.AgentOwner{}, agent))), Anon.user_role(ys, F.number(F.field(ys, T.AgentOwner{}, agent)), now, None{}, id), Anon.user_role(xs, F.number(F.field(xs, T.AgentOwner{}, agent)), now, None{}, id), Agents.allowance(ys, agent, id), Agents.allowance(xs, agent, id), Anon.public_role(ys, now, link, id), Anon.public_role(xs, now, link, id), live(xs, agent), active_owner(xs, agent), owner_role(xs, agent, now, id, ts, bd), allowance(xs, agent, id, ts, bd, ea), Pub.public_role(xs, now, link, id, ts, bd))

def role(+xs: List<&2, T.Fact>, +agent: Nat, +now: Nat, +link: Maybe<&2, Nat>, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}) -> {Agents.agent_role(Creator.erase(xs), agent, now, link, id) == Agents.agent_role(xs, agent, now, link, id) : Nat}:
  role_gate(xs, agent, now, link, id, ts, bd, Tree.alive(xs, id), {==})
