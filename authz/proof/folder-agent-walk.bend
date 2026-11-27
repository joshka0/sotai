import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/agents.bend as Agents
import ../laws/intent-folder-creator.bend as Creator
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ts-lib.bend as TS
import ./sm-lib.bend as SM
import ./svw-inh1.bend as SI
import ./sv-anc.bend as SA
import ./rc-inh.bend as RI
import ./ph-cnt.bend as PN
import ./lm-gw.bend as LG
import ./ap-lib.bend as AP
import ./folder-erasure.bend as E
import ./folder-access.bend as A

def own_space1(p: Nat, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, p0: {Tree.parent(xs, id) == 0n : Nat}, ge: {Nat.is_ge(p, 1n) == True{} : Bool}) -> {Agents.own_grant(1n+p, xs, u, id) == Agents.own_grant(2n, xs, u, id) : Nat}:
  match p:
    case 0n: L.absurd_ft({Agents.own_grant(1n, xs, u, id) == Agents.own_grant(2n, xs, u, id) : Nat}, ge)
    case 1n+(+q):
      %Equal.sym(Nat, Tree.parent(xs, id), 0n, p0) : {Nat.max(F.grant_value(xs, T.Agent{u}, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), z => 0n, z => Agents.own_grant(1n+q, xs, u, _))(Unit{})) == Nat.max(F.grant_value(xs, T.Agent{u}, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), z => 0n, z => Agents.own_grant(1n, xs, u, _))(Unit{})) : Nat}
      {==}

def own_space(f: Nat, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, p0: {Tree.parent(xs, id) == 0n : Nat}, ge: {Nat.is_ge(f, 2n) == True{} : Bool}) -> {Agents.own_grant(f, xs, u, id) == Agents.own_grant(2n, xs, u, id) : Nat}:
  match f:
    case 0n: L.absurd_ft({0n == Agents.own_grant(2n, xs, u, id) : Nat}, ge)
    case 1n+p: own_space1(p, xs, u, id, p0, ge)

def own_stable_case(z: Bool, k: Bool, +q: Nat, +p: Nat, +r: Nat, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, ez: {Nat.is_eq(id, 0n) == z : Bool}, ek: {Nat.is_eq(Tree.node_kind(xs, id), 2n) == k : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, a: {Tree.alive_path(1n+q, P.proj(TF.TC(), xs), id) == True{} : Bool}, +gp: {Nat.is_ge(p, 1n+q) == True{} : Bool}, +gr: {Nat.is_ge(r, 1n+q) == True{} : Bool}, ih: {Tree.alive_path(q, P.proj(TF.TC(), xs), Tree.parent(xs, id)) == True{} : Bool} -> {Agents.own_grant(p, xs, u, Tree.parent(xs, id)) == Agents.own_grant(r, xs, u, Tree.parent(xs, id)) : Nat}) -> {Agents.own_grant(1n+p, xs, u, id) == Agents.own_grant(1n+r, xs, u, id) : Nat}:
  match z k:
    case True{} _:
      %Equal.sym(Nat, id, 0n, N.eq_of_is_eq(id, 0n, ez)) : {Agents.own_grant(1n+p, xs, u, _) == Agents.own_grant(1n+r, xs, u, _) : Nat}
      {==}
    case False{} True{}:
      +p0 = SM.par0(xs, id, ek, ts)
      Equal.trans(Nat, Agents.own_grant(1n+p, xs, u, id), Agents.own_grant(2n, xs, u, id), Agents.own_grant(1n+r, xs, u, id), own_space(1n+p, xs, u, id, p0, N.ge_trans(p, 1n+q, 1n, gp, N.ge_zero(q))), Equal.sym(Nat, Agents.own_grant(1n+r, xs, u, id), Agents.own_grant(2n, xs, u, id), own_space(1n+r, xs, u, id, p0, N.ge_trans(r, 1n+q, 1n, gr, N.ge_zero(q)))))
    case False{} False{}:
      SI.inh_q(Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), F.grant_value(xs, T.Agent{u}, id), Agents.own_grant(p, xs, u, Tree.parent(xs, id)), Agents.own_grant(r, xs, u, Tree.parent(xs, id)), e => ih(SA.nt_step(xs, id, q, a, ez, ek)))

def own_stable(q: Nat, p: Nat, r: Nat, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, a: {Tree.alive_path(q, P.proj(TF.TC(), xs), id) == True{} : Bool}, gp: {Nat.is_ge(p, 1n+q) == True{} : Bool}, gr: {Nat.is_ge(r, 1n+q) == True{} : Bool}) -> {Agents.own_grant(p, xs, u, id) == Agents.own_grant(r, xs, u, id) : Nat}:
  match q p r:
    case 0n _ _:
      L.absurd_ft({Agents.own_grant(p, xs, u, id) == Agents.own_grant(r, xs, u, id) : Nat}, a)
    case 1n+q0 0n _:
      L.absurd_ft({0n == Agents.own_grant(r, xs, u, id) : Nat}, gp)
    case 1n+q0 1n+p0 0n:
      L.absurd_ft({Agents.own_grant(1n+p0, xs, u, id) == 0n : Nat}, gr)
    case 1n+(+q0) 1n+(+p0) 1n+(+r0):
      +gpp = gp
      +grr = gr
      own_stable_case(Nat.is_eq(id, 0n), Nat.is_eq(Tree.node_kind(xs, id), 2n), q0, p0, r0, xs, u, id, {==}, {==}, ts, a, gpp, grr, e => own_stable(q0, p0, r0, xs, u, Tree.parent(xs, id), ts, e, gpp, grr))

def value_step(rel: T.Relation, +o: Nat, +who: Nat, +v: Nat, +rest: List<&2, T.Fact>, +u: Nat, +id: Nat, ih: {F.grant_value(Creator.erase(rest), T.Agent{u}, id) == F.grant_value(rest, T.Agent{u}, id) : Nat}) -> {F.grant_value(Creator.erase(T.Fact{rel, o, who, v} <> rest), T.Agent{u}, id) == F.grant_value(T.Fact{rel, o, who, v} <> rest, T.Agent{u}, id) : Nat}:
  match rel:
    case T.KnownUser{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.KnownUser{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.Active{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.Active{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.Admin{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.Admin{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.CreatorUser{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.CreatorUser{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.CreatorGroup{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.CreatorGroup{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.LocalGroup{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.LocalGroup{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.SyncedGroup{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.SyncedGroup{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.MemberUser{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.MemberUser{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.MemberGroup{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.MemberGroup{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.GroupManager{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.GroupManager{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.Space{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.Space{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.Folder{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.Folder{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.Page{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.Page{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.Tombstone{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.Tombstone{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.GrantUser{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.GrantUser{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.GrantGroup{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.GrantGroup{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.Restricted{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.Restricted{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.Published{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.Published{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.AgentOwner{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.AgentOwner{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.AgentMaximum{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.AgentMaximum{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.AgentScope{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.AgentScope{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.AgentBounded{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.AgentBounded{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.AgentRevoked{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.AgentRevoked{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.LinkTarget{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.LinkTarget{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.LinkCreator{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.LinkCreator{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.LinkExpiry{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.LinkExpiry{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.LinkRevoked{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.LinkRevoked{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.GrantAgent{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.GrantAgent{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.RestrictGrant{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.RestrictGrant{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.UsedId{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.UsedId{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.SyncedUser{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.SyncedUser{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.GroupDeleted{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.GroupDeleted{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.SyncDisabled{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.SyncDisabled{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.LocalDisabled{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.LocalDisabled{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.UserDeleted{}: Equal.cong(Nat, Nat, n => Bool.pick(Nat, F.has([T.Fact{T.UserDeleted{}, o, who, v}], F.numbered_grant(T.Agent{u}, id, v)), v, n), F.grant_value(Creator.erase(rest), T.Agent{u}, id), F.grant_value(rest, T.Agent{u}, id), ih)
    case T.FolderCreator{}: ih

def value(xs: List<&2, T.Fact>, +u: Nat, +id: Nat) -> {F.grant_value(Creator.erase(xs), T.Agent{u}, id) == F.grant_value(xs, T.Agent{u}, id) : Nat}:
  match xs:
    case Nil{}: {==}
    case T.Fact{+rel, +o, +who, +v} <> +rest:
      value_step(rel, o, who, v, rest, u, id, value(rest, u, id))

def own_frame(f: Nat, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat) -> {Agents.own_grant(f, Creator.erase(xs), u, id) == Agents.own_grant(f, xs, u, id) : Nat}:
  match f:
    case 0n: {==}
    case 1n+(+p):
      %Equal.sym(Nat, F.grant_value(Creator.erase(xs), T.Agent{u}, id), F.grant_value(xs, T.Agent{u}, id), value(xs, u, id)) : {Nat.max(_, Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.flag(Creator.erase(xs), T.Restricted{}, id), z => 0n, z => Agents.own_grant(p, Creator.erase(xs), u, Tree.parent(Creator.erase(xs), id)))(Unit{})) == Agents.own_grant(1n+p, xs, u, id) : Nat}
      %Equal.sym(Bool, F.flag(Creator.erase(xs), T.Restricted{}, id), F.flag(xs, T.Restricted{}, id), LG.has_eq([16n], Creator.erase(xs), xs, T.Fact{T.Restricted{}, id, 0n, 0n}, {==}, E.projection([16n], xs, {==}))) : {Nat.max(F.grant_value(xs, T.Agent{u}, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || _, z => 0n, z => Agents.own_grant(p, Creator.erase(xs), u, Tree.parent(Creator.erase(xs), id)))(Unit{})) == Agents.own_grant(1n+p, xs, u, id) : Nat}
      %Equal.sym(Nat, Tree.parent(Creator.erase(xs), id), Tree.parent(xs, id), AP.pa_eq(Creator.erase(xs), xs, id, E.projection(AP.TRC(), xs, {==}))) : {Nat.max(F.grant_value(xs, T.Agent{u}, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), z => 0n, z => Agents.own_grant(p, Creator.erase(xs), u, _))(Unit{})) == Agents.own_grant(1n+p, xs, u, id) : Nat}
      %own_frame(p, xs, u, Tree.parent(xs, id)) : {Nat.max(F.grant_value(xs, T.Agent{u}, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), z => 0n, z => Agents.own_grant(p, Creator.erase(xs), u, Tree.parent(xs, id)))(Unit{})) == Nat.max(F.grant_value(xs, T.Agent{u}, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), z => 0n, z => _)(Unit{})) : Nat}
      {==}


def own(+xs: List<&2, T.Fact>, +u: Nat, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, +bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, a: {Tree.alive(xs, id) == True{} : Bool}) -> {Agents.own_grant(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), u, id) == Agents.own_grant(1n+List.length(&2, T.Fact, xs), xs, u, id) : Nat}:
  +fe : Nat = 1n+List.length(&2, T.Fact, Creator.erase(xs))
  +fo : Nat = 1n+List.length(&2, T.Fact, xs)
  Equal.trans(Nat, Agents.own_grant(fe, Creator.erase(xs), u, id), Agents.own_grant(fe, xs, u, id), Agents.own_grant(fo, xs, u, id), own_frame(fe, xs, u, id), own_stable(1n+PN.cnt(xs), fe, fo, xs, u, id, ts, A.chain(xs, id, a), bd, A.old_bound(xs, bd)))
