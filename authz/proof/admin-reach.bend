import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/users.bend as Users
import ../kernel/admission.bend as Adm
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ./proj.bend as P
import ./logic.bend as L
import ./nat.bend as N
import ./inv-users-reach.bend as UR
import ./frame.bend as FR
import ./inv-groups-step.bend as GS
import ./inv-admin.bend as IA
import ./inv-admin2.bend as IA2
import ./inv-admin-rm.bend as RM
import ./admin-facts.bend as AF
import ./admin-cmd.bend as CM
import ./admin-signin.bend as SI
import ./admin-del.bend as DL
import ./admin-zero.bend as Z
import ./admin-step.bend as ST

def si_w(+xs: List<&2, T.Fact>, +nu: Nat, +sy: Bool, +invt: Maybe<&2, T.Invitation>, z: {IA.alla(P.proj(IA.zcodes(), Adm.admit(xs, nu, sy, invt))) == True{} : Bool}, w: IA2.AX(xs)) -> {IA.IA(Adm.admit(xs, nu, sy, invt)) == True{} : Bool}:
  match w:
    case (+o, e):
      ST.ia_mk(Adm.admit(xs, nu, sy, invt), o, SI.si_adm(xs, nu, sy, invt, o, e), z)

def en_w(+xs: List<&2, T.Fact>, +actor: T.Actor, +v: Nat, z: {IA.alla(P.proj(IA.zcodes(), Users.enable(xs, actor, v))) == True{} : Bool}, w: IA2.AX(xs)) -> {IA.IA(Users.enable(xs, actor, v)) == True{} : Bool}:
  match w:
    case (+o, e):
      ST.ia_mk(Users.enable(xs, actor, v), o, CM.en_adm(xs, actor, v, o, e), z)

def aa_w(+xs: List<&2, T.Fact>, +v: Nat, z: {IA.alla(P.proj(IA.zcodes(), F.put(xs, T.Fact{T.Admin{}, v, 0n, 0n}))) == True{} : Bool}, w: IA2.AX(xs)) -> {IA.IA(F.put(xs, T.Fact{T.Admin{}, v, 0n, 0n})) == True{} : Bool}:
  match w:
    case (+o, e):
      ST.ia_mk(F.put(xs, T.Fact{T.Admin{}, v, 0n, 0n}), o, CM.put_adm(xs, T.Fact{T.Admin{}, v, 0n, 0n}, o, e, {==}, {==}), z)

def known_same(+xs: List<&2, T.Fact>, +v: Nat, +o: Nat, known: {F.flag(xs, T.KnownUser{}, o) == True{} : Bool}, same: {Nat.is_eq(v, o) == True{} : Bool}) -> {F.flag(xs, T.KnownUser{}, v) == True{} : Bool}:
  %Equal.sym(Nat, v, o, N.eq_of_is_eq(v, o, same)) : {F.flag(xs, T.KnownUser{}, _) == True{} : Bool}
  known

def fresh_conflict(+xs: List<&2, T.Fact>, +v: Nat, +o: Nat, fresh: {F.flag(xs, T.KnownUser{}, v) == False{} : Bool}, known: {F.flag(xs, T.KnownUser{}, o) == True{} : Bool}, same: {Nat.is_eq(v, o) == True{} : Bool}) -> {Nat.is_eq(v, o) == False{} : Bool}:
  L.clash({Nat.is_eq(v, o) == False{} : Bool}, F.flag(xs, T.KnownUser{}, v), known_same(xs, v, o, known, same), fresh)

def fresh_neq(+xs: List<&2, T.Fact>, +v: Nat, +o: Nat, +fresh: {F.flag(xs, T.KnownUser{}, v) == False{} : Bool}, +known: {F.flag(xs, T.KnownUser{}, o) == True{} : Bool}) -> {Nat.is_eq(v, o) == False{} : Bool}:
  P.bcase(Nat.is_eq(v, o), {Nat.is_eq(v, o) == False{} : Bool}, e => fresh_conflict(xs, v, o, fresh, known, e), e => e)

def provision_admin(+xs: List<&2, T.Fact>, +v: Nat, active: Bool, +o: Nat, +e: {Sub.admin(xs, o) == True{} : Bool}, +fresh: {F.flag(xs, T.KnownUser{}, v) == False{} : Bool}) -> {Sub.admin(Users.provision(xs, v, active), o) == True{} : Bool}:
  match active:
    case True{}:
      SI.si_adm(xs, v, True{}, None{}, o, e)
    case False{}:
      CM.put_adm(Users.provision(xs, v, True{}), T.Fact{T.SyncDisabled{}, v, 0n, 0n}, o, SI.si_adm(xs, v, True{}, None{}, o, e), AF.fe_ne(T.SyncDisabled{}, v, o, fresh_neq(xs, v, o, fresh, AF.p_k(xs, o, e))), {==})

def provision_w(+xs: List<&2, T.Fact>, +v: Nat, +active: Bool, +fresh: {F.flag(xs, T.KnownUser{}, v) == False{} : Bool}, z: {IA.alla(P.proj(IA.zcodes(), Users.provision(xs, v, active))) == True{} : Bool}, w: IA2.AX(xs)) -> {IA.IA(Users.provision(xs, v, active)) == True{} : Bool}:
  match w:
    case (+o, e):
      ST.ia_mk(Users.provision(xs, v, active), o, provision_admin(xs, v, active, o, e, fresh), z)

# Every permitted command keeps an active admin with field-free admin facts.
def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, +iv: {IA.IA(xs) == True{} : Bool}, perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {IA.IA(R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      si_w(xs, nu, sy, invt, ST.zfr(xs, R.evolve(xs, actor, T.FirstSignIn{nu, sy, invt}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.FirstSignIn{nu, sy, invt}, {==})), IA2.ax_of(xs, iv))
    case T.Grant{+r, +g, +v}:
      ST.fs_w(xs, R.evolve(xs, actor, T.Grant{r, g, v}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.Grant{r, g, v}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.Grant{r, g, v}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.Grant{r, g, v}, {==})))
    case T.Revoke{+r, +g}:
      ST.fs_w(xs, R.evolve(xs, actor, T.Revoke{r, g}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.Revoke{r, g}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.Revoke{r, g}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.Revoke{r, g}, {==})))
    case T.Restrict{+r}:
      ST.fs_w(xs, R.evolve(xs, actor, T.Restrict{r}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.Restrict{r}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.Restrict{r}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.Restrict{r}, {==})))
    case T.Unrestrict{+r}:
      ST.fs_w(xs, R.evolve(xs, actor, T.Unrestrict{r}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.Unrestrict{r}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.Unrestrict{r}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.Unrestrict{r}, {==})))
    case T.Publish{+r}:
      ST.fs_w(xs, R.evolve(xs, actor, T.Publish{r}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.Publish{r}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.Publish{r}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.Publish{r}, {==})))
    case T.Unpublish{+r}:
      ST.fs_w(xs, R.evolve(xs, actor, T.Unpublish{r}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.Unpublish{r}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.Unpublish{r}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.Unpublish{r}, {==})))
    case T.CreateLink{+r, +e}:
      ST.fs_w(xs, R.evolve(xs, actor, T.CreateLink{r, e}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.CreateLink{r, e}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.CreateLink{r, e}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.CreateLink{r, e}, {==})))
    case T.RevokeLink{+l}:
      ST.fs_w(xs, R.evolve(xs, actor, T.RevokeLink{l}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.RevokeLink{l}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.RevokeLink{l}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.RevokeLink{l}, {==})))
    case T.CreateSpace{}:
      ST.fs_w(xs, R.evolve(xs, actor, T.CreateSpace{}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.CreateSpace{}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.CreateSpace{}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.CreateSpace{}, {==})))
    case T.CreateFolder{+p}:
      ST.fs_w(xs, R.evolve(xs, actor, T.CreateFolder{p}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.CreateFolder{p}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.CreateFolder{p}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.CreateFolder{p}, {==})))
    case T.CreatePage{+p}:
      ST.fs_w(xs, R.evolve(xs, actor, T.CreatePage{p}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.CreatePage{p}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.CreatePage{p}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.CreatePage{p}, {==})))
    case T.DeleteResource{+r}:
      ST.fs_w(xs, R.evolve(xs, actor, T.DeleteResource{r}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.DeleteResource{r}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.DeleteResource{r}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.DeleteResource{r}, {==})))
    case T.MoveResource{+r, +d}:
      ST.fs_w(xs, R.evolve(xs, actor, T.MoveResource{r, d}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.MoveResource{r, d}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.MoveResource{r, d}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.MoveResource{r, d}, {==})))
    case T.CreateGroup{+g, +sy}:
      ST.fs_w(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.CreateGroup{g, sy}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.CreateGroup{g, sy}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.CreateGroup{g, sy}, {==})))
    case T.RenameGroup{+g, +name}:
      ST.fs_w(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.RenameGroup{g, name}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.RenameGroup{g, name}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.RenameGroup{g, name}, {==})))
    case T.DeleteGroup{+g}:
      ST.fs_w(xs, R.evolve(xs, actor, T.DeleteGroup{g}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.DeleteGroup{g}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.DeleteGroup{g}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.DeleteGroup{g}, {==})))
    case T.SetMembers{+g, +ms}:
      ST.fs_w(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.SetMembers{g, ms}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.SetMembers{g, ms}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.SetMembers{g, ms}, {==})))
    case T.AddMember{+g, +m}:
      ST.fs_w(xs, R.evolve(xs, actor, T.AddMember{g, m}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.AddMember{g, m}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.AddMember{g, m}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.AddMember{g, m}, {==})))
    case T.RemoveMember{+g, +m}:
      ST.fs_w(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.RemoveMember{g, m}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.RemoveMember{g, m}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.RemoveMember{g, m}, {==})))
    case T.AppointManager{+g, +v}:
      ST.fs_w(xs, R.evolve(xs, actor, T.AppointManager{g, v}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.AppointManager{g, v}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.AppointManager{g, v}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.AppointManager{g, v}, {==})))
    case T.RemoveManager{+g, +v}:
      ST.fs_w(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.RemoveManager{g, v}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.RemoveManager{g, v}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.RemoveManager{g, v}, {==})))
    case T.EnableUser{+v}:
      en_w(xs, actor, v, ST.zfr(xs, R.evolve(xs, actor, T.EnableUser{v}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.EnableUser{v}, {==})), IA2.ax_of(xs, iv))
    case T.DisableUser{+v}:
      ST.dis_w(xs, actor, v, ST.zfr(xs, R.evolve(xs, actor, T.DisableUser{v}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.DisableUser{v}, {==})), RM.rw_of(xs, v, iv, RM.la_of(xs, v, ST.rem_dis(xs, actor, v, at, GS.perm_eq(C.decision(xs, actor, T.DisableUser{v}, at), perm)))))
    case T.DeleteUser{+v}:
      ST.del_w(xs, v, ST.zfr(Users.prune(xs, xs, v), Users.delete(xs, v), Z.z_pr(IA.zcodes(), xs, xs, v, ST.zof(xs, iv)), DL.fr_del(IA.zcodes(), xs, v, {==}, {==})), RM.rw_of(xs, v, iv, RM.la_of(xs, v, ST.rem_del(xs, actor, v, at, GS.perm_eq(C.decision(xs, actor, T.DeleteUser{v}, at), perm)))))
    case T.AddAdmin{+v}:
      aa_w(xs, v, Z.z_rm(IA.zcodes(), xs, T.Fact{T.Admin{}, v, 0n, 0n}, ST.zof(xs, iv)), IA2.ax_of(xs, iv))
    case T.RemoveAdmin{+v}:
      ST.ra_w(xs, v, Z.z_rm(IA.zcodes(), xs, T.Fact{T.Admin{}, v, 0n, 0n}, ST.zof(xs, iv)), RM.rw_of(xs, v, iv, RM.la_of(xs, v, ST.rem_ra(xs, actor, v, at, GS.perm_eq(C.decision(xs, actor, T.RemoveAdmin{v}, at), perm)))))
    case T.GrantCreator{+g}:
      ST.fs_w(xs, R.evolve(xs, actor, T.GrantCreator{g}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.GrantCreator{g}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.GrantCreator{g}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.GrantCreator{g}, {==})))
    case T.RevokeCreator{+g}:
      ST.fs_w(xs, R.evolve(xs, actor, T.RevokeCreator{g}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.RevokeCreator{g}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.RevokeCreator{g}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.RevokeCreator{g}, {==})))
    case T.CreateAgent{+mx, +sc}:
      ST.fs_w(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.CreateAgent{mx, sc}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.CreateAgent{mx, sc}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.CreateAgent{mx, sc}, {==})))
    case T.EditAgent{+ag, +mx, +sc}:
      ST.fs_w(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.EditAgent{ag, mx, sc}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.EditAgent{ag, mx, sc}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.EditAgent{ag, mx, sc}, {==})))
    case T.RevokeAgent{+ag}:
      ST.fs_w(xs, R.evolve(xs, actor, T.RevokeAgent{ag}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.RevokeAgent{ag}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.RevokeAgent{ag}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.RevokeAgent{ag}, {==})))
    case T.ProvisionUser{+u, +active}:
      provision_w(xs, u, active, UR.provision_fresh(xs, actor, u, active, at, GS.perm_eq(C.decision(xs, actor, T.ProvisionUser{u, active}, at), perm)), ST.zfr(xs, R.evolve(xs, actor, T.ProvisionUser{u, active}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.ProvisionUser{u, active}, {==})), IA2.ax_of(xs, iv))
    case T.ConvertUser{+u}:
      ST.fs_w(xs, R.evolve(xs, actor, T.ConvertUser{u}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.ConvertUser{u}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.ConvertUser{u}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.ConvertUser{u}, {==})))
    case T.AdminBatch{+changes}:
      ST.fs_w(xs, R.evolve(xs, actor, T.AdminBatch{changes}), IA2.ax_of(xs, iv), FR.frame(AF.AC(), xs, actor, T.AdminBatch{changes}, {==}), ST.zfr(xs, R.evolve(xs, actor, T.AdminBatch{changes}), ST.zof(xs, iv), FR.frame(IA.zcodes(), xs, actor, T.AdminBatch{changes}, {==})))
