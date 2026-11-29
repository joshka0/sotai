import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/mutations.bend as M
import ../kernel/users.bend as Users
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/seed.bend as Seed
import ../kernel/reachability.bend as RC0
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./proj-delete.bend as PD
import ./proj-users.bend as PU
import ./frame.bend as FR
import ./manage.bend as Mg
import ./inv-groups-step.bend as GS
import ./inv-rank.bend as IR
import ./inv-rank-ops2.bend as R2

import ./inv-rank-dec.bend as RD
import ./batch-rank.bend as BR

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, +iv: {IR.IR(xs) == True{} : Bool}, perm: {RC0.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {IR.IR(R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      R2.admit_r(xs, nu, sy, invt, iv)
    case T.Grant{+r, +g, +v}:
      R2.write_grant_r(xs, g, r, v, RD.rank_of(xs, actor, r, g, v, at, RD.perm_eq(C.decision(xs, actor, T.Grant{r, g, v}, at), perm)), iv)
    case T.Revoke{+r, +g}:
      R2.write_grant_r(xs, g, r, 0n, {==}, iv)
    case T.Restrict{+r}:
      R2.ar_pick(F.flag(xs, T.Restricted{}, r), xs, M.manager_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), R.actor_user(xs, actor), r, True{}), iv, R2.manager_grant_r(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), R.actor_user(xs, actor), r, True{}, R2.ar_eq(xs, F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), P.proj_put_out(IR.rcodes(), xs, T.Fact{T.Restricted{}, r, 0n, 0n}, {==}), iv)))
    case T.Unrestrict{+r}:
      R2.ar_pick(F.flag(xs, T.Restricted{}, r), M.unrestrict(xs, r), xs, R2.unrestrict_r(xs, r, iv), iv)
    case T.Publish{+r}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.Publish{r}), FR.frame(IR.rcodes(), xs, actor, T.Publish{r}, {==}), iv)
    case T.Unpublish{+r}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame(IR.rcodes(), xs, actor, T.Unpublish{r}, {==}), iv)
    case T.CreateLink{+r, +e}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.CreateLink{r, e}), FR.frame(IR.rcodes(), xs, actor, T.CreateLink{r, e}, {==}), iv)
    case T.RevokeLink{+l}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame(IR.rcodes(), xs, actor, T.RevokeLink{l}, {==}), iv)
    case T.CreateSpace{}:
      R2.manager_grant_r(F.put(A.reserve(xs), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), R.actor_user(xs, actor), A.next_id(xs), False{}, R2.ar_eq(xs, F.put(A.reserve(xs), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), PG.tr(P.proj(IR.rcodes(), F.put(A.reserve(xs), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n})), P.proj(IR.rcodes(), A.reserve(xs)), P.proj(IR.rcodes(), xs), P.proj_put_out(IR.rcodes(), A.reserve(xs), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, {==}), P.proj_put_out(IR.rcodes(), xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, {==})), iv))
    case T.CreateFolder{+p}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.CreateFolder{p}), FR.frame(IR.rcodes(), xs, actor, T.CreateFolder{p}, {==}), iv)
    case T.CreatePage{+p}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.CreatePage{p}), FR.frame(IR.rcodes(), xs, actor, T.CreatePage{p}, {==}), iv)
    case T.DeleteResource{+r}:
      R2.ar_eq(M.prune_subtree(xs, xs, r), M.delete_subtree(xs, r), PD.proj_tombstones(IR.rcodes(), xs, xs, r, M.prune_subtree(xs, xs, r), {==}), IR.ar_prune_subtree(xs, xs, r, iv))
    case T.MoveResource{+r, +d}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.MoveResource{r, d}), FR.frame(IR.rcodes(), xs, actor, T.MoveResource{r, d}, {==}), iv)
    case T.CreateGroup{+g, +sy}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), FR.frame(IR.rcodes(), xs, actor, T.CreateGroup{g, sy}, {==}), iv)
    case T.RenameGroup{+g, +name}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame(IR.rcodes(), xs, actor, T.RenameGroup{g, name}, {==}), iv)
    case T.DeleteGroup{+g}:
      IR.ar_delete_group(xs, g, iv)
    case T.SetMembers{+g, +ms}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), FR.frame(IR.rcodes(), xs, actor, T.SetMembers{g, ms}, {==}), iv)
    case T.AddMember{+g, +m}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.AddMember{g, m}), FR.frame(IR.rcodes(), xs, actor, T.AddMember{g, m}, {==}), iv)
    case T.RemoveMember{+g, +m}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), FR.frame(IR.rcodes(), xs, actor, T.RemoveMember{g, m}, {==}), iv)
    case T.AppointManager{+g, +v}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame(IR.rcodes(), xs, actor, T.AppointManager{g, v}, {==}), iv)
    case T.RemoveManager{+g, +v}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame(IR.rcodes(), xs, actor, T.RemoveManager{g, v}, {==}), iv)
    case T.EnableUser{+v}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.EnableUser{v}), FR.frame(IR.rcodes(), xs, actor, T.EnableUser{v}, {==}), iv)
    case T.DisableUser{+v}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.DisableUser{v}), FR.frame(IR.rcodes(), xs, actor, T.DisableUser{v}, {==}), iv)
    case T.DeleteUser{+v}:
      R2.ar_eq(Users.prune(xs, xs, v), Users.delete(xs, v), PG.tr(P.proj(IR.rcodes(), Users.delete(xs, v)), P.proj(IR.rcodes(), Users.reserve_agents(xs, v, Users.prune(xs, xs, v))), P.proj(IR.rcodes(), Users.prune(xs, xs, v)), P.proj_put_out(IR.rcodes(), Users.reserve_agents(xs, v, Users.prune(xs, xs, v)), T.Fact{T.UserDeleted{}, v, 0n, 0n}, {==}), PU.proj_reserve(IR.rcodes(), xs, v, Users.prune(xs, xs, v), {==})), IR.ar_prune(xs, xs, v, iv))
    case T.AddAdmin{+v}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame(IR.rcodes(), xs, actor, T.AddAdmin{v}, {==}), iv)
    case T.RemoveAdmin{+v}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame(IR.rcodes(), xs, actor, T.RemoveAdmin{v}, {==}), iv)
    case T.GrantCreator{+g}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame(IR.rcodes(), xs, actor, T.GrantCreator{g}, {==}), iv)
    case T.RevokeCreator{+g}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame(IR.rcodes(), xs, actor, T.RevokeCreator{g}, {==}), iv)
    case T.CreateAgent{+mx, +sc}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), FR.frame(IR.rcodes(), xs, actor, T.CreateAgent{mx, sc}, {==}), iv)
    case T.EditAgent{+ag, +mx, +sc}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), FR.frame(IR.rcodes(), xs, actor, T.EditAgent{ag, mx, sc}, {==}), iv)
    case T.RevokeAgent{+ag}:
      R2.ar_eq(Users.drop_agent_grants(xs, ag), F.put(Users.drop_agent_grants(xs, ag), T.Fact{T.AgentRevoked{}, ag, 0n, 0n}), P.proj_put_out(IR.rcodes(), Users.drop_agent_grants(xs, ag), T.Fact{T.AgentRevoked{}, ag, 0n, 0n}, {==}), IR.ar_dag(xs, ag, iv))
    case T.ProvisionUser{+u, +active}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.ProvisionUser{u, active}), FR.frame(IR.rcodes(), xs, actor, T.ProvisionUser{u, active}, {==}), iv)
    case T.ConvertUser{+u}:
      R2.ar_eq(xs, R.evolve(xs, actor, T.ConvertUser{u}), FR.frame(IR.rcodes(), xs, actor, T.ConvertUser{u}, {==}), iv)

    case T.AdminBatch{+changes}:
      BR.batch_step(xs, actor, changes, at, iv, RD.perm_eq(C.decision(xs, actor, T.AdminBatch{changes}, at), perm))

def gen_r(scan: List<&2, T.Fact>, +all: List<&2, T.Fact>, +admin: Nat, +users: List<&2, Nat>, e: {Seed.seed_valid(scan, all, admin, users) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), scan)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case h <> +rest:
      match h:
        case T.Fact{r, +o, +z, +v}:
          match r:
            case T.KnownUser{}:
              gen_r(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.KnownUser{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e))
            case T.Active{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.Active{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.Admin{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.Admin{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.CreatorUser{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.CreatorUser{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.CreatorGroup{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.CreatorGroup{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.LocalGroup{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.LocalGroup{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.SyncedGroup{}:
              gen_r(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.SyncedGroup{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e))
            case T.MemberUser{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.MemberUser{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.MemberGroup{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.MemberGroup{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.GroupManager{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.GroupManager{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.Space{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.Space{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.Folder{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.Folder{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.Page{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.Page{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.Tombstone{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.Tombstone{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.GrantUser{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.GrantUser{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.GrantGroup{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.GrantGroup{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.Restricted{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.Restricted{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.Published{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.Published{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.AgentOwner{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.AgentOwner{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.AgentMaximum{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.AgentMaximum{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.AgentScope{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.AgentScope{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.AgentBounded{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.AgentBounded{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.AgentRevoked{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.AgentRevoked{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.LinkTarget{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.LinkTarget{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.LinkCreator{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.LinkCreator{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.LinkExpiry{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.LinkExpiry{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.LinkRevoked{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.LinkRevoked{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.FolderCreator{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.FolderCreator{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.GrantAgent{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.GrantAgent{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.RestrictGrant{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.RestrictGrant{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.UsedId{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.UsedId{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.SyncedUser{}:
              gen_r(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.SyncedUser{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e))
            case T.GroupDeleted{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.GroupDeleted{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.SyncDisabled{}:
              gen_r(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.SyncDisabled{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e))
            case T.LocalDisabled{}:
              gen_r(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.LocalDisabled{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e))
            case T.UserDeleted{}:
              L.absurd_ft({IR.allr(P.proj(IR.rcodes(), T.Fact{T.UserDeleted{}, o, z, v} <> rest)) == True{} : Bool}, e)

def df_nil(users: List<&2, Nat>) -> {P.proj(IR.rcodes(), R.directory_facts(users)) == Nil{} : List<&2, T.Fact>}:
  match users:
    case Nil{}:
      {==}
    case u <> +rest:
      df_nil(rest)

# Every reachable state satisfies the grant invariant.
def reach(s: T.State, valid: {RC0.reachable(s) == True{} : Bool}) -> {IR.IR(R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      %Equal.sym(List<&2, T.Fact>, P.proj(IR.rcodes(), List.append(&2, T.Fact, R.directory_facts(users), seed)), List.append(&2, T.Fact, P.proj(IR.rcodes(), R.directory_facts(users)), P.proj(IR.rcodes(), seed)), P.proj_append(IR.rcodes(), R.directory_facts(users), seed)) : {IR.allr(_) == True{} : Bool}
      %Equal.sym(List<&2, T.Fact>, P.proj(IR.rcodes(), R.directory_facts(users)), Nil{}, df_nil(users)) : {IR.allr(List.append(&2, T.Fact, _, P.proj(IR.rcodes(), seed))) == True{} : Bool}
      gen_r(seed, seed, a, users, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      step(R.snapshot(before), actor, cmd, at, reach(before, L.and_l(RC0.reachable(before), RC0.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)), L.and_r(RC0.reachable(before), RC0.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))

