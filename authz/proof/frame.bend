import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/mutations.bend as M
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ./logic.bend as L
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./proj-delete.bend as PD
import ./proj-users.bend as PU
import ./proj-users2.bend as PU2
import ./proj-agents.bend as PA
import ./touched.bend as TC
import ./frame-b.bend as FB
import ./proj-groups.bend as PGr
import ../kernel/tree.bend as Tree
import ../kernel/users.bend as Users

def folder_out(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +n: Nat, actor: T.Actor, out: {Sub.nat_member(codes, 35n) == False{} : Bool}) -> {P.proj(codes, F.add_optional(xs, R.folder_creator(n, actor))) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match actor:
    case T.Person{+u}: P.proj_put_out(codes, xs, T.Fact{T.FolderCreator{}, n, u, 0n}, out)
    case T.Token{a}: {==}
    case T.Sync{}: {==}
    case T.SignIn{}: {==}

def rel_out(c: Bool, +codes: List<&2, Nat>, -X: T.Relation, -Y: T.Relation, nx: {Sub.nat_member(codes, F.relation_code(X)) == False{} : Bool}, ny: {Sub.nat_member(codes, F.relation_code(Y)) == False{} : Bool}) -> {Sub.nat_member(codes, F.relation_code(Bool.pick(T.Relation, c, X, Y))) == False{} : Bool}:
  match c:
    case True{}:
      nx
    case False{}:
      ny

def provision_known(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat, +ok: {P.outs(codes, [0n, 1n, 30n, 32n]) == True{} : Bool}) -> {P.proj(codes, Users.provision(xs, u, True{})) == P.proj(codes, xs) : List<&2, T.Fact>}:
  +x1 = F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n})
  +x2 = F.put(x1, T.Fact{T.Active{}, u, 0n, 0n})
  PG.tr(P.proj(codes, F.put(x2, T.Fact{T.SyncedUser{}, u, 0n, 0n})), P.proj(codes, x2), P.proj(codes, xs), P.proj_put_out(codes, x2, T.Fact{T.SyncedUser{}, u, 0n, 0n}, P.out_of(codes, [0n, 1n, 30n, 32n], 30n, ok, {==})), PG.tr(P.proj(codes, x2), P.proj(codes, x1), P.proj(codes, xs), P.proj_put_out(codes, x1, T.Fact{T.Active{}, u, 0n, 0n}, P.out_of(codes, [0n, 1n, 30n, 32n], 1n, ok, {==})), P.proj_put_out(codes, xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, P.out_of(codes, [0n, 1n, 30n, 32n], 0n, ok, {==}))))

def provision_frame(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat, active: Bool, +ok: {P.outs(codes, [0n, 1n, 30n, 32n]) == True{} : Bool}) -> {P.proj(codes, Users.provision(xs, u, active)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match active:
    case True{}:
      provision_known(codes, xs, u, ok)
    case False{}:
      +x1 = F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n})
      +x2 = F.put(x1, T.Fact{T.Active{}, u, 0n, 0n})
      +x3 = F.put(x2, T.Fact{T.SyncedUser{}, u, 0n, 0n})
      PG.tr(P.proj(codes, F.put(x3, T.Fact{T.SyncDisabled{}, u, 0n, 0n})), P.proj(codes, x3), P.proj(codes, xs), P.proj_put_out(codes, x3, T.Fact{T.SyncDisabled{}, u, 0n, 0n}, P.out_of(codes, [0n, 1n, 30n, 32n], 32n, ok, {==})), provision_known(codes, xs, u, ok))

def batch_frame(changes: List<&2, T.SpaceChange>, +codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +ok: {P.outs(codes, [14n, 15n, 27n, 28n]) == True{} : Bool}) -> {P.proj(codes, R.change_grants(changes, xs)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match changes:
    case Nil{}:
      {==}
    case T.SpaceGrant{+r, +g, +v} <> +rest:
      PG.tr(P.proj(codes, R.change_grants(rest, M.write_grant(xs, g, r, v))), P.proj(codes, M.write_grant(xs, g, r, v)), P.proj(codes, xs), batch_frame(rest, codes, M.write_grant(xs, g, r, v), ok), PG.proj_write_grant(codes, xs, g, r, v, P.out_of(codes, [14n, 15n, 27n, 28n], 14n, ok, {==}), P.out_of(codes, [14n, 15n, 27n, 28n], 15n, ok, {==}), P.out_of(codes, [14n, 15n, 27n, 28n], 27n, ok, {==}), P.out_of(codes, [14n, 15n, 27n, 28n], 28n, ok, {==})))
    case T.SpaceRevoke{+r, +g} <> +rest:
      PG.tr(P.proj(codes, R.change_grants(rest, M.write_grant(xs, g, r, 0n))), P.proj(codes, M.write_grant(xs, g, r, 0n)), P.proj(codes, xs), batch_frame(rest, codes, M.write_grant(xs, g, r, 0n), ok), PG.proj_write_grant(codes, xs, g, r, 0n, P.out_of(codes, [14n, 15n, 27n, 28n], 14n, ok, {==}), P.out_of(codes, [14n, 15n, 27n, 28n], 15n, ok, {==}), P.out_of(codes, [14n, 15n, 27n, 28n], 27n, ok, {==}), P.out_of(codes, [14n, 15n, 27n, 28n], 28n, ok, {==})))

# Every command leaves the projection onto untouched relations unchanged.
def frame(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +ok: {P.outs(codes, TC.touched(cmd)) == True{} : Bool}) -> {P.proj(codes, R.evolve(xs, actor, cmd)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +inv}:
      FB.fr_signin(codes, xs, actor, nu, sy, inv, ok)
    case T.Grant{+r, +g, +v}:
      PG.proj_write_grant(codes, xs, g, r, v, P.out_of(codes, TC.touched(T.Grant{r, g, v}), 14n, ok, {==}), P.out_of(codes, TC.touched(T.Grant{r, g, v}), 15n, ok, {==}), P.out_of(codes, TC.touched(T.Grant{r, g, v}), 27n, ok, {==}), P.out_of(codes, TC.touched(T.Grant{r, g, v}), 28n, ok, {==}))
    case T.Revoke{+r, +g}:
      PG.proj_write_grant(codes, xs, g, r, 0n, P.out_of(codes, TC.touched(T.Revoke{r, g}), 14n, ok, {==}), P.out_of(codes, TC.touched(T.Revoke{r, g}), 15n, ok, {==}), P.out_of(codes, TC.touched(T.Revoke{r, g}), 27n, ok, {==}), P.out_of(codes, TC.touched(T.Revoke{r, g}), 28n, ok, {==}))
    case T.Restrict{+r}:
      FB.fr_restrict(codes, xs, actor, r, ok)
    case T.Unrestrict{+r}:
      P.pick_proj(F.flag(xs, T.Restricted{}, r), codes, M.unrestrict(xs, r), xs, P.proj(codes, xs), PG.proj_unrestrict(codes, xs, r, P.out_of(codes, TC.touched(T.Unrestrict{r}), 14n, ok, {==}), P.out_of(codes, TC.touched(T.Unrestrict{r}), 15n, ok, {==}), P.out_of(codes, TC.touched(T.Unrestrict{r}), 27n, ok, {==}), P.out_of(codes, TC.touched(T.Unrestrict{r}), 28n, ok, {==}), P.out_of(codes, TC.touched(T.Unrestrict{r}), 16n, ok, {==})), {==})
    case T.Publish{+r}:
      P.proj_put_out(codes, xs, T.Fact{T.Published{}, r, 0n, 0n}, P.out_of(codes, TC.touched(T.Publish{r}), 17n, ok, {==}))
    case T.Unpublish{+r}:
      P.proj_remove_out(codes, xs, T.Fact{T.Published{}, r, 0n, 0n}, P.out_of(codes, TC.touched(T.Unpublish{r}), 17n, ok, {==}))
    case T.CreateLink{+r, +e}:
      FB.fr_link(codes, xs, actor, r, e, ok)
    case T.RevokeLink{+l}:
      P.proj_put_out(codes, xs, T.Fact{T.LinkRevoked{}, l, 0n, 0n}, P.out_of(codes, TC.touched(T.RevokeLink{l}), 26n, ok, {==}))
    case T.CreateSpace{}:
      FB.fr_space(codes, xs, actor, ok)
    case T.CreateFolder{+p}:
      PG.tr(P.proj(codes, F.add_optional(F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), R.folder_creator(A.next_id(xs), actor))), P.proj(codes, F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n})), P.proj(codes, xs), folder_out(codes, F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), A.next_id(xs), actor, P.out_of(codes, TC.touched(T.CreateFolder{p}), 35n, ok, {==})), PG.tr(P.proj(codes, F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n})), P.proj(codes, A.reserve(xs)), P.proj(codes, xs), P.proj_put_out(codes, A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, P.out_of(codes, TC.touched(T.CreateFolder{p}), 11n, ok, {==})), P.proj_put_out(codes, xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, P.out_of(codes, TC.touched(T.CreateFolder{p}), 29n, ok, {==}))))
    case T.CreatePage{+p}:
      PG.tr(P.proj(codes, F.put(A.reserve(xs), T.Fact{T.Page{}, A.next_id(xs), p, 0n})), P.proj(codes, A.reserve(xs)), P.proj(codes, xs), P.proj_put_out(codes, A.reserve(xs), T.Fact{T.Page{}, A.next_id(xs), p, 0n}, P.out_of(codes, TC.touched(T.CreatePage{p}), 12n, ok, {==})), P.proj_put_out(codes, xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, P.out_of(codes, TC.touched(T.CreatePage{p}), 29n, ok, {==})))
    case T.DeleteResource{+r}:
      FB.fr_delres(codes, xs, actor, r, ok)
    case T.MoveResource{+r, +d}:
      P.proj_set_field_out(codes, xs, Bool.pick(T.Relation, Nat.is_eq(Tree.node_kind(xs, r), 3n), T.Folder{}, T.Page{}), r, d, 0n, rel_out(Nat.is_eq(Tree.node_kind(xs, r), 3n), codes, T.Folder{}, T.Page{}, P.out_of(codes, TC.touched(T.MoveResource{r, d}), 11n, ok, {==}), P.out_of(codes, TC.touched(T.MoveResource{r, d}), 12n, ok, {==})))
    case T.CreateGroup{+g, +sy}:
      P.proj_put_out(codes, xs, T.Fact{Bool.pick(T.Relation, sy, T.SyncedGroup{}, T.LocalGroup{}), g, 0n, 0n}, rel_out(sy, codes, T.SyncedGroup{}, T.LocalGroup{}, P.out_of(codes, TC.touched(T.CreateGroup{g, sy}), 6n, ok, {==}), P.out_of(codes, TC.touched(T.CreateGroup{g, sy}), 5n, ok, {==})))
    case T.RenameGroup{+g, +name}:
      {==}
    case T.DeleteGroup{+g}:
      PGr.proj_delete_group(codes, xs, g, P.out_of(codes, TC.touched(T.DeleteGroup{g}), 5n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteGroup{g}), 6n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteGroup{g}), 9n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteGroup{g}), 4n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteGroup{g}), 7n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteGroup{g}), 8n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteGroup{g}), 15n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteGroup{g}), 31n, ok, {==}))
    case T.SetMembers{+g, +ms}:
      PGr.proj_set_members(codes, ms, xs, g, P.out_of(codes, TC.touched(T.SetMembers{g, ms}), 7n, ok, {==}), P.out_of(codes, TC.touched(T.SetMembers{g, ms}), 8n, ok, {==}))
    case T.AddMember{+g, +m}:
      PGr.proj_add_mem(codes, xs, g, m, P.out_of(codes, TC.touched(T.AddMember{g, m}), 7n, ok, {==}), P.out_of(codes, TC.touched(T.AddMember{g, m}), 8n, ok, {==}))
    case T.RemoveMember{+g, +m}:
      PGr.proj_rem_mem(codes, xs, g, m, P.out_of(codes, TC.touched(T.RemoveMember{g, m}), 7n, ok, {==}), P.out_of(codes, TC.touched(T.RemoveMember{g, m}), 8n, ok, {==}))
    case T.AppointManager{+g, +v}:
      P.proj_put_out(codes, xs, T.Fact{T.GroupManager{}, g, v, 0n}, P.out_of(codes, TC.touched(T.AppointManager{g, v}), 9n, ok, {==}))
    case T.RemoveManager{+g, +v}:
      P.proj_remove_out(codes, xs, T.Fact{T.GroupManager{}, g, v, 0n}, P.out_of(codes, TC.touched(T.RemoveManager{g, v}), 9n, ok, {==}))
    case T.EnableUser{+v}:
      PU2.proj_enable(codes, xs, actor, v, P.out_of(codes, TC.touched(T.EnableUser{v}), 1n, ok, {==}), P.out_of(codes, TC.touched(T.EnableUser{v}), 32n, ok, {==}), P.out_of(codes, TC.touched(T.EnableUser{v}), 33n, ok, {==}))
    case T.DisableUser{+v}:
      PU2.proj_disable(codes, xs, actor, v, P.out_of(codes, TC.touched(T.DisableUser{v}), 32n, ok, {==}), P.out_of(codes, TC.touched(T.DisableUser{v}), 33n, ok, {==}))
    case T.DeleteUser{+v}:
      FB.fr_deluser(codes, xs, actor, v, ok)
    case T.AddAdmin{+v}:
      P.proj_put_out(codes, xs, T.Fact{T.Admin{}, v, 0n, 0n}, P.out_of(codes, TC.touched(T.AddAdmin{v}), 2n, ok, {==}))
    case T.RemoveAdmin{+v}:
      P.proj_remove_out(codes, xs, T.Fact{T.Admin{}, v, 0n, 0n}, P.out_of(codes, TC.touched(T.RemoveAdmin{v}), 2n, ok, {==}))
    case T.GrantCreator{+g}:
      PGr.proj_creator(codes, xs, g, True{}, P.out_of(codes, TC.touched(T.GrantCreator{g}), 3n, ok, {==}), P.out_of(codes, TC.touched(T.GrantCreator{g}), 4n, ok, {==}))
    case T.RevokeCreator{+g}:
      PGr.proj_creator(codes, xs, g, False{}, P.out_of(codes, TC.touched(T.RevokeCreator{g}), 3n, ok, {==}), P.out_of(codes, TC.touched(T.RevokeCreator{g}), 4n, ok, {==}))
    case T.CreateAgent{+mx, +sc}:
      FB.fr_agent(codes, xs, actor, mx, sc, ok)
    case T.EditAgent{+a, +mx, +sc}:
      PA.proj_ceiling(codes, xs, a, mx, sc, P.out_of(codes, TC.touched(T.EditAgent{a, mx, sc}), 19n, ok, {==}), P.out_of(codes, TC.touched(T.EditAgent{a, mx, sc}), 20n, ok, {==}), P.out_of(codes, TC.touched(T.EditAgent{a, mx, sc}), 21n, ok, {==}))
    case T.RevokeAgent{+a}:
      PG.tr(P.proj(codes, F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n})), P.proj(codes, Users.drop_agent_grants(xs, a)), P.proj(codes, xs), P.proj_put_out(codes, Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}, P.out_of(codes, TC.touched(T.RevokeAgent{a}), 22n, ok, {==})), PA.proj_dag(codes, xs, a, P.out_of(codes, TC.touched(T.RevokeAgent{a}), 27n, ok, {==})))
    case T.ProvisionUser{+u, +active}:
      provision_frame(codes, xs, u, active, ok)
    case T.ConvertUser{+u}:
      P.proj_put_out(codes, xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}, P.out_of(codes, TC.touched(T.ConvertUser{u}), 30n, ok, {==}))

    case T.AdminBatch{+changes}:
      batch_frame(changes, codes, xs, ok)
