import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/allocation.bend as A
import ../kernel/mutations.bend as M
import ../kernel/replay.bend as R
import ../kernel/users.bend as Users
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/tree.bend as Tree
import ../kernel/reachability.bend as RC
import ./logic.bend as L
import ./frame.bend as FR
import ./proj.bend as P
import ./inv-users-reach.bend as UR
import ./inv-groups-step.bend as GS
import ./uk-lib.bend as UL
import ./uk-frame.bend as UFr
import ./uk-wg.bend as UW
import ./uk-dec.bend as UDc
import ./uk-cmd.bend as UC
import ./uk-si.bend as US
import ./uk-del.bend as UDl
import ./uk-gen.bend as UG
import ./batch-rank.bend as BR
import ./inv-rank-dec.bend as RD
import ./facts-lib.bend as FL
import ./outcomes.bend as O

def provision_uk(+xs: List<&2, T.Fact>, +u: Nat, active: Bool, +iv: {UL.UK(xs) == True{} : Bool}) -> {UL.UK(Users.provision(xs, u, active)) == True{} : Bool}:
  match active:
    case True{}:
      US.uk_si(xs, u, True{}, None{}, iv)
    case False{}:
      UL.uk_L(Users.provision(xs, u, False{}), Users.provision(xs, u, False{}), Users.provision(xs, u, True{}), P.proj_put_out([0n], Users.provision(xs, u, True{}), T.Fact{T.SyncDisabled{}, u, 0n, 0n}, {==}), UL.uk_put(Users.provision(xs, u, True{}), T.Fact{T.SyncDisabled{}, u, 0n, 0n}, Users.provision(xs, u, True{}), US.kself(True{}, xs, u), US.uk_si(xs, u, True{}, None{}, iv)))

def batch_target(+prefix: List<&2, T.Fact>, +u: Nat, +r: Nat, +g: T.Subject, +v: Nat, e: {C.change_decision(prefix, u, T.SpaceGrant{r, g, v}) == T.Permit{} : T.Decision}) -> {D.grant_target(prefix, g) == True{} : Bool}:
  +d = O.gate_inv(Nat.is_eq(Tree.node_kind(prefix, r), 2n) && C.space_grantee(g), D.grant_decision(prefix, u, r, g, v, False{}), T.Invalid{}, e)
  +valid = RD.g_valid(D.manages(prefix, u, r) || D.recover(prefix, u, r, g), D.grantee_known_to(prefix, u, g) || (False{} && Nat.is_gt(F.grant_value(prefix, g, r), 0n)), Tree.alive(prefix, r) && (D.grant_target(prefix, g) || (False{} && Nat.is_gt(F.grant_value(prefix, g, r), 0n))) && (False{} || (Nat.is_ge(v, T.viewer()) && Nat.is_le(v, T.manager()))), d)
  FL.or_elim(D.grant_target(prefix, g), False{}, {D.grant_target(prefix, g) == True{} : Bool}, L.and_r(Tree.alive(prefix, r), D.grant_target(prefix, g) || False{}, L.and_l(Tree.alive(prefix, r) && (D.grant_target(prefix, g) || False{}), Nat.is_ge(v, T.viewer()) && Nat.is_le(v, T.manager()), valid)), x => x, y => L.absurd_ft({D.grant_target(prefix, g) == True{} : Bool}, y))

def batch_uk(changes: List<&2, T.SpaceChange>, +prefix: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +u: Nat, +index: Nat, iv: {UL.uk(acc, prefix) == True{} : Bool}, e: {C.batch_verdict(C.refusals(changes, prefix, u, index)) == T.Permit{} : T.Decision}) -> {UL.uk(R.change_grants(changes, acc), prefix) == True{} : Bool}:
  match changes:
    case Nil{}: iv
    case T.SpaceGrant{+r, +g, +v} <> +rest:
      +c : T.SpaceChange = T.SpaceGrant{r, g, v}
      +d = C.masked(prefix, T.Person{u}, R.change_command(c), C.change_decision(prefix, u, c))
      +rs = C.refusals(rest, prefix, u, 1n+index)
      +proof = e
      batch_uk(rest, prefix, M.write_grant(acc, g, r, v), u, 1n+index, UW.uk_wg(acc, g, r, v, prefix, UC.og(g, prefix, r, v, batch_target(prefix, u, r, g, v, BR.unmask(prefix, u, c, C.change_decision(prefix, u, c), BR.refused_head(index, d, rs, proof)))), iv), BR.refused_tail(index, d, rs, proof))
    case T.SpaceRevoke{+r, +g} <> +rest:
      +c : T.SpaceChange = T.SpaceRevoke{r, g}
      +d = C.masked(prefix, T.Person{u}, R.change_command(c), C.change_decision(prefix, u, c))
      batch_uk(rest, prefix, M.write_grant(acc, g, r, 0n), u, 1n+index, UL.uk_dk(M.clear_origin(acc, g, r), F.numbered_grant(g, r, 0n), prefix, UW.uk_co(acc, g, r, prefix, iv)), BR.refused_tail(index, d, C.refusals(rest, prefix, u, 1n+index), e))

def batch_uk_step(+xs: List<&2, T.Fact>, actor: T.Actor, +changes: List<&2, T.SpaceChange>, +at: Nat, iv: {UL.UK(xs) == True{} : Bool}, e: {C.decision(xs, actor, T.AdminBatch{changes}, at) == T.Permit{} : T.Decision}) -> {UL.UK(R.change_grants(changes, xs)) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      UL.uk_L(R.change_grants(changes, xs), R.change_grants(changes, xs), xs, FR.batch_frame(changes, [0n], xs, {==}), batch_uk(changes, xs, xs, u, 0n, iv, BR.batch_permit(xs, u, changes, at, e)))
    case T.Token{+a}: O.rp_absurd({UL.UK(R.change_grants(changes, xs)) == True{} : Bool}, T.Forbidden{}, O.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.AdminBatch{changes}, at), T.Forbidden{}, e))
    case T.Sync{}: O.rp_absurd({UL.UK(R.change_grants(changes, xs)) == True{} : Bool}, T.Forbidden{}, e)
    case T.SignIn{}: O.rp_absurd({UL.UK(R.change_grants(changes, xs)) == True{} : Bool}, T.Forbidden{}, e)

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, iv: {UL.UK(xs) == True{} : Bool}, perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {UL.UK(R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      US.uk_si(xs, nu, sy, invt, iv)
    case T.Grant{+r, +g, +v}:
      UL.uk_L(R.evolve(xs, actor, T.Grant{r, g, v}), R.evolve(xs, actor, T.Grant{r, g, v}), xs, FR.frame([0n], xs, actor, T.Grant{r, g, v}, {==}), UW.uk_wg(xs, g, r, v, xs, UC.og(g, xs, r, v, UDc.gt_of(actor, xs, r, g, v, at, perm)), iv))
    case T.Revoke{+r, +g}:
      UL.uk_L(R.evolve(xs, actor, T.Revoke{r, g}), R.evolve(xs, actor, T.Revoke{r, g}), xs, FR.frame([0n], xs, actor, T.Revoke{r, g}, {==}), UL.uk_dk(M.clear_origin(xs, g, r), F.numbered_grant(g, r, 0n), xs, UW.uk_co(xs, g, r, xs, iv)))
    case T.Restrict{+r}:
      UL.uk_L(R.evolve(xs, actor, T.Restrict{r}), R.evolve(xs, actor, T.Restrict{r}), xs, FR.frame([0n], xs, actor, T.Restrict{r}, {==}), UC.rs_b(F.flag(xs, T.Restricted{}, r), xs, r, R.actor_user(xs, actor), UDc.au_ku(actor, xs), iv))
    case T.Unrestrict{+r}:
      UL.uk_L(R.evolve(xs, actor, T.Unrestrict{r}), R.evolve(xs, actor, T.Unrestrict{r}), xs, FR.frame([0n], xs, actor, T.Unrestrict{r}, {==}), UC.ur_b(F.flag(xs, T.Restricted{}, r), xs, r, iv))
    case T.Publish{+r}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.Publish{r}), FR.frame(UFr.UKA(), xs, actor, T.Publish{r}, {==}), FR.frame([0n], xs, actor, T.Publish{r}, {==}), iv)
    case T.Unpublish{+r}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.Unpublish{r}), FR.frame(UFr.UKA(), xs, actor, T.Unpublish{r}, {==}), FR.frame([0n], xs, actor, T.Unpublish{r}, {==}), iv)
    case T.CreateLink{+r, +e}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.CreateLink{r, e}), FR.frame(UFr.UKA(), xs, actor, T.CreateLink{r, e}, {==}), FR.frame([0n], xs, actor, T.CreateLink{r, e}, {==}), iv)
    case T.RevokeLink{+l}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.RevokeLink{l}), FR.frame(UFr.UKA(), xs, actor, T.RevokeLink{l}, {==}), FR.frame([0n], xs, actor, T.RevokeLink{l}, {==}), iv)
    case T.CreateSpace{}:
      UL.uk_L(R.evolve(xs, actor, T.CreateSpace{}), R.evolve(xs, actor, T.CreateSpace{}), xs, FR.frame([0n], xs, actor, T.CreateSpace{}, {==}), UW.uk_mg(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), R.actor_user(xs, actor), A.next_id(xs), False{}, xs, UDc.au_ku(actor, xs), UL.uk_put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, xs, {==}, UL.uk_put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, xs, {==}, iv))))
    case T.CreateFolder{+p}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.CreateFolder{p}), FR.frame(UFr.UKA(), xs, actor, T.CreateFolder{p}, {==}), FR.frame([0n], xs, actor, T.CreateFolder{p}, {==}), iv)
    case T.CreatePage{+p}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.CreatePage{p}), FR.frame(UFr.UKA(), xs, actor, T.CreatePage{p}, {==}), FR.frame([0n], xs, actor, T.CreatePage{p}, {==}), iv)
    case T.DeleteResource{+r}:
      UL.uk_L(R.evolve(xs, actor, T.DeleteResource{r}), R.evolve(xs, actor, T.DeleteResource{r}), xs, FR.frame([0n], xs, actor, T.DeleteResource{r}, {==}), UC.uk_tb(xs, xs, r, M.prune_subtree(xs, xs, r), xs, UL.uk_pt(xs, xs, r, xs, iv)))
    case T.MoveResource{+r, +d}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.MoveResource{r, d}), FR.frame(UFr.UKA(), xs, actor, T.MoveResource{r, d}, {==}), FR.frame([0n], xs, actor, T.MoveResource{r, d}, {==}), iv)
    case T.CreateGroup{+g, +sy}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), FR.frame(UFr.UKA(), xs, actor, T.CreateGroup{g, sy}, {==}), FR.frame([0n], xs, actor, T.CreateGroup{g, sy}, {==}), iv)
    case T.RenameGroup{+g, +name}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), FR.frame(UFr.UKA(), xs, actor, T.RenameGroup{g, name}, {==}), FR.frame([0n], xs, actor, T.RenameGroup{g, name}, {==}), iv)
    case T.DeleteGroup{+g}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.DeleteGroup{g}), FR.frame(UFr.UKA(), xs, actor, T.DeleteGroup{g}, {==}), FR.frame([0n], xs, actor, T.DeleteGroup{g}, {==}), iv)
    case T.SetMembers{+g, +ms}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), FR.frame(UFr.UKA(), xs, actor, T.SetMembers{g, ms}, {==}), FR.frame([0n], xs, actor, T.SetMembers{g, ms}, {==}), iv)
    case T.AddMember{+g, +m}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.AddMember{g, m}), FR.frame(UFr.UKA(), xs, actor, T.AddMember{g, m}, {==}), FR.frame([0n], xs, actor, T.AddMember{g, m}, {==}), iv)
    case T.RemoveMember{+g, +m}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), FR.frame(UFr.UKA(), xs, actor, T.RemoveMember{g, m}, {==}), FR.frame([0n], xs, actor, T.RemoveMember{g, m}, {==}), iv)
    case T.AppointManager{+g, +v}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.AppointManager{g, v}), FR.frame(UFr.UKA(), xs, actor, T.AppointManager{g, v}, {==}), FR.frame([0n], xs, actor, T.AppointManager{g, v}, {==}), iv)
    case T.RemoveManager{+g, +v}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), FR.frame(UFr.UKA(), xs, actor, T.RemoveManager{g, v}, {==}), FR.frame([0n], xs, actor, T.RemoveManager{g, v}, {==}), iv)
    case T.EnableUser{+v}:
      UL.uk_L(R.evolve(xs, actor, T.EnableUser{v}), R.evolve(xs, actor, T.EnableUser{v}), xs, FR.frame([0n], xs, actor, T.EnableUser{v}, {==}), UC.uk_en(actor, xs, v, iv))
    case T.DisableUser{+v}:
      UL.uk_L(R.evolve(xs, actor, T.DisableUser{v}), R.evolve(xs, actor, T.DisableUser{v}), xs, FR.frame([0n], xs, actor, T.DisableUser{v}, {==}), UC.uk_dis(actor, xs, v, UDc.dis_ku(actor, xs, v, at, perm), iv))
    case T.DeleteUser{+v}:
      UDl.uk_del(xs, v, iv)
    case T.AddAdmin{+v}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.AddAdmin{v}), FR.frame(UFr.UKA(), xs, actor, T.AddAdmin{v}, {==}), FR.frame([0n], xs, actor, T.AddAdmin{v}, {==}), iv)
    case T.RemoveAdmin{+v}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.RemoveAdmin{v}), FR.frame(UFr.UKA(), xs, actor, T.RemoveAdmin{v}, {==}), FR.frame([0n], xs, actor, T.RemoveAdmin{v}, {==}), iv)
    case T.GrantCreator{+g}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.GrantCreator{g}), FR.frame(UFr.UKA(), xs, actor, T.GrantCreator{g}, {==}), FR.frame([0n], xs, actor, T.GrantCreator{g}, {==}), iv)
    case T.RevokeCreator{+g}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.RevokeCreator{g}), FR.frame(UFr.UKA(), xs, actor, T.RevokeCreator{g}, {==}), FR.frame([0n], xs, actor, T.RevokeCreator{g}, {==}), iv)
    case T.CreateAgent{+mx, +sc}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), FR.frame(UFr.UKA(), xs, actor, T.CreateAgent{mx, sc}, {==}), FR.frame([0n], xs, actor, T.CreateAgent{mx, sc}, {==}), iv)
    case T.EditAgent{+ag, +mx, +sc}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), FR.frame(UFr.UKA(), xs, actor, T.EditAgent{ag, mx, sc}, {==}), FR.frame([0n], xs, actor, T.EditAgent{ag, mx, sc}, {==}), iv)
    case T.RevokeAgent{+ag}:
      UFr.uk_frame(xs, R.evolve(xs, actor, T.RevokeAgent{ag}), FR.frame(UFr.UKA(), xs, actor, T.RevokeAgent{ag}, {==}), FR.frame([0n], xs, actor, T.RevokeAgent{ag}, {==}), iv)

    case T.ProvisionUser{+nu, +active}:
      provision_uk(xs, nu, active, iv)
    case T.ConvertUser{+nu}:
      +v = UR.conversion_valid(xs, actor, nu, at, GS.perm_eq(C.decision(xs, actor, T.ConvertUser{nu}, at), perm))
      UL.uk_L(R.evolve(xs, actor, T.ConvertUser{nu}), R.evolve(xs, actor, T.ConvertUser{nu}), xs, FR.frame([0n], xs, actor, T.ConvertUser{nu}, {==}), UL.uk_put(xs, T.Fact{T.SyncedUser{}, nu, 0n, 0n}, xs, L.and_l(F.flag(xs, T.KnownUser{}, nu), Bool.not(F.flag(xs, T.SyncedUser{}, nu)), v), iv))
# Every grant, origin and user flag of a reachable state names a known user.
    case T.AdminBatch{+changes}:
      batch_uk_step(xs, actor, changes, at, iv, GS.perm_eq(C.decision(xs, actor, T.AdminBatch{changes}, at), perm))

def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {UL.UK(R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      UG.genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      step(R.snapshot(before), actor, cmd, at, reach(before, L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
