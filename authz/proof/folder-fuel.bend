import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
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

# Finite node chains make inherited-role fuel irrelevant beyond the root step.
def stable_case(z: Bool, k: Bool, +q: Nat, +p: Nat, +r: Nat, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, ez: {Nat.is_eq(id, 0n) == z : Bool}, ek: {Nat.is_eq(Tree.node_kind(xs, id), 2n) == k : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, a: {Tree.alive_path(1n+q, P.proj(TF.TC(), xs), id) == True{} : Bool}, +gp: {Nat.is_ge(p, 1n+q) == True{} : Bool}, +gr: {Nat.is_ge(r, 1n+q) == True{} : Bool}, ih: {Tree.alive_path(q, P.proj(TF.TC(), xs), Tree.parent(xs, id)) == True{} : Bool} -> {Roles.inherited(p, xs, u, Tree.parent(xs, id)) == Roles.inherited(r, xs, u, Tree.parent(xs, id)) : Nat}) -> {Roles.inherited(1n+p, xs, u, id) == Roles.inherited(1n+r, xs, u, id) : Nat}:
  match z k:
    case True{} _:
      %Equal.sym(Nat, id, 0n, N.eq_of_is_eq(id, 0n, ez)) : {Roles.inherited(1n+p, xs, u, _) == Roles.inherited(1n+r, xs, u, _) : Nat}
      {==}
    case False{} True{}:
      +p0 = SM.par0(xs, id, ek, ts)
      Equal.trans(Nat, Roles.inherited(1n+p, xs, u, id), Roles.inherited(2n, xs, u, id), Roles.inherited(1n+r, xs, u, id), SI.inh_ws(1n+p, xs, u, id, p0, N.ge_trans(p, 1n+q, 1n, gp, N.ge_zero(q))), Equal.sym(Nat, Roles.inherited(1n+r, xs, u, id), Roles.inherited(2n, xs, u, id), SI.inh_ws(1n+r, xs, u, id, p0, N.ge_trans(r, 1n+q, 1n, gr, N.ge_zero(q)))))
    case False{} False{}:
      SI.inh_q(Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), Roles.direct(xs, xs, u, id), Roles.inherited(p, xs, u, Tree.parent(xs, id)), Roles.inherited(r, xs, u, Tree.parent(xs, id)), e => ih(SA.nt_step(xs, id, q, a, ez, ek)))

def stable(q: Nat, p: Nat, r: Nat, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, a: {Tree.alive_path(q, P.proj(TF.TC(), xs), id) == True{} : Bool}, gp: {Nat.is_ge(p, 1n+q) == True{} : Bool}, gr: {Nat.is_ge(r, 1n+q) == True{} : Bool}) -> {Roles.inherited(p, xs, u, id) == Roles.inherited(r, xs, u, id) : Nat}:
  match q p r:
    case 0n _ _:
      L.absurd_ft({Roles.inherited(p, xs, u, id) == Roles.inherited(r, xs, u, id) : Nat}, a)
    case 1n+q0 0n _:
      L.absurd_ft({0n == Roles.inherited(r, xs, u, id) : Nat}, gp)
    case 1n+q0 1n+p0 0n:
      L.absurd_ft({Roles.inherited(1n+p0, xs, u, id) == 0n : Nat}, gr)
    case 1n+(+q0) 1n+(+p0) 1n+(+r0):
      +gpp = gp
      +grr = gr
      stable_case(Nat.is_eq(id, 0n), Nat.is_eq(Tree.node_kind(xs, id), 2n), q0, p0, r0, xs, u, id, {==}, {==}, ts, a, gpp, grr, e => stable(q0, p0, r0, xs, u, Tree.parent(xs, id), ts, e, gpp, grr))

# A non-node record supplies the extra walk step.
def spare_creator(scan: List<&2, T.Fact>, +f: Nat, ex: {F.exists(F.field(scan, T.FolderCreator{}, f)) == True{} : Bool}) -> {Nat.is_ge(List.length(&2, T.Fact, scan), 1n+PN.cnt(scan)) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({Nat.is_ge(0n, 1n) == True{} : Bool}, ex)
    case T.Fact{r, +o, +u, +v} <> +rest:
      match r:
        case T.KnownUser{}: PN.cnt_len(rest)
        case T.Active{}: PN.cnt_len(rest)
        case T.Admin{}: PN.cnt_len(rest)
        case T.CreatorUser{}: PN.cnt_len(rest)
        case T.CreatorGroup{}: PN.cnt_len(rest)
        case T.LocalGroup{}: PN.cnt_len(rest)
        case T.SyncedGroup{}: PN.cnt_len(rest)
        case T.MemberUser{}: PN.cnt_len(rest)
        case T.MemberGroup{}: PN.cnt_len(rest)
        case T.GroupManager{}: PN.cnt_len(rest)
        case T.Space{}: PN.cnt_len(rest)
        case T.Folder{}: spare_creator(rest, f, ex)
        case T.Page{}: spare_creator(rest, f, ex)
        case T.Tombstone{}: PN.cnt_len(rest)
        case T.GrantUser{}: PN.cnt_len(rest)
        case T.GrantGroup{}: PN.cnt_len(rest)
        case T.Restricted{}: PN.cnt_len(rest)
        case T.Published{}: PN.cnt_len(rest)
        case T.AgentOwner{}: PN.cnt_len(rest)
        case T.AgentMaximum{}: PN.cnt_len(rest)
        case T.AgentScope{}: PN.cnt_len(rest)
        case T.AgentBounded{}: PN.cnt_len(rest)
        case T.AgentRevoked{}: PN.cnt_len(rest)
        case T.LinkTarget{}: PN.cnt_len(rest)
        case T.LinkCreator{}: PN.cnt_len(rest)
        case T.LinkExpiry{}: PN.cnt_len(rest)
        case T.LinkRevoked{}: PN.cnt_len(rest)
        case T.GrantAgent{}: PN.cnt_len(rest)
        case T.RestrictGrant{}: PN.cnt_len(rest)
        case T.UsedId{}: PN.cnt_len(rest)
        case T.SyncedUser{}: PN.cnt_len(rest)
        case T.GroupDeleted{}: PN.cnt_len(rest)
        case T.SyncDisabled{}: PN.cnt_len(rest)
        case T.LocalDisabled{}: PN.cnt_len(rest)
        case T.UserDeleted{}: PN.cnt_len(rest)
        case T.FolderCreator{}: PN.cnt_len(rest)

# A non-node record supplies the extra walk step.
def spare_known(scan: List<&2, T.Fact>, +f: Nat, ex: {F.flag(scan, T.KnownUser{}, f) == True{} : Bool}) -> {Nat.is_ge(List.length(&2, T.Fact, scan), 1n+PN.cnt(scan)) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({Nat.is_ge(0n, 1n) == True{} : Bool}, ex)
    case T.Fact{r, +o, +u, +v} <> +rest:
      match r:
        case T.KnownUser{}: PN.cnt_len(rest)
        case T.Active{}: PN.cnt_len(rest)
        case T.Admin{}: PN.cnt_len(rest)
        case T.CreatorUser{}: PN.cnt_len(rest)
        case T.CreatorGroup{}: PN.cnt_len(rest)
        case T.LocalGroup{}: PN.cnt_len(rest)
        case T.SyncedGroup{}: PN.cnt_len(rest)
        case T.MemberUser{}: PN.cnt_len(rest)
        case T.MemberGroup{}: PN.cnt_len(rest)
        case T.GroupManager{}: PN.cnt_len(rest)
        case T.Space{}: PN.cnt_len(rest)
        case T.Folder{}: spare_known(rest, f, ex)
        case T.Page{}: spare_known(rest, f, ex)
        case T.Tombstone{}: PN.cnt_len(rest)
        case T.GrantUser{}: PN.cnt_len(rest)
        case T.GrantGroup{}: PN.cnt_len(rest)
        case T.Restricted{}: PN.cnt_len(rest)
        case T.Published{}: PN.cnt_len(rest)
        case T.AgentOwner{}: PN.cnt_len(rest)
        case T.AgentMaximum{}: PN.cnt_len(rest)
        case T.AgentScope{}: PN.cnt_len(rest)
        case T.AgentBounded{}: PN.cnt_len(rest)
        case T.AgentRevoked{}: PN.cnt_len(rest)
        case T.LinkTarget{}: PN.cnt_len(rest)
        case T.LinkCreator{}: PN.cnt_len(rest)
        case T.LinkExpiry{}: PN.cnt_len(rest)
        case T.LinkRevoked{}: PN.cnt_len(rest)
        case T.GrantAgent{}: PN.cnt_len(rest)
        case T.RestrictGrant{}: PN.cnt_len(rest)
        case T.UsedId{}: PN.cnt_len(rest)
        case T.SyncedUser{}: PN.cnt_len(rest)
        case T.GroupDeleted{}: PN.cnt_len(rest)
        case T.SyncDisabled{}: PN.cnt_len(rest)
        case T.LocalDisabled{}: PN.cnt_len(rest)
        case T.UserDeleted{}: PN.cnt_len(rest)
        case T.FolderCreator{}: PN.cnt_len(rest)
