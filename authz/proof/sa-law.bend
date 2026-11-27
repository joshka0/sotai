import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/admission.bend as Adm
import ../kernel/admission-audit.bend as AA
import ../kernel/audits.bend as AK
import ../kernel/reachability.bend as RC
import ../laws/intent-admission.bend as IA
import ../laws/intent-audits.bend as IAu
import ../laws/audits.bend as Au
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./ts-lib.bend as TS
import ./pz-lib.bend as Z
import ./inv-rank.bend as IR
import ./ep-lib.bend as EL
import ./inv-groups-step.bend as GS
import ./inv-users-reach.bend as IUR
import ./inv-rank-step.bend as IRS
import ./ts-reach.bend as TSR
import ./pz-reach.bend as PZR
import ./ep-reach.bend as EPR
import ./sa-del.bend as SD
import ./sa-inv.bend as SI
import ./sa-mv.bend as SM

def gq1(+xs: List<&2, T.Fact>, +actor: T.Actor, -Y: Bool) -> {V.admin_actor(xs, actor) && Y == IAu.actor_admin(xs, actor) && Y : Bool}:
  %SD.aa(xs, actor) : {V.admin_actor(xs, actor) && Y == _ && Y : Bool}
  {==}

def gq2(+xs: List<&2, T.Fact>, +actor: T.Actor, -Y: Bool, -Z0: Bool) -> {V.admin_actor(xs, actor) && Y && Z0 == IAu.actor_admin(xs, actor) && Y && Z0 : Bool}:
  %SD.aa(xs, actor) : {V.admin_actor(xs, actor) && Y && Z0 == _ && Y && Z0 : Bool}
  {==}

def rca(+xs: List<&2, T.Fact>, actor: T.Actor) -> {AK.role_change_actor(xs, actor) == IAu.role_change_actor(xs, actor) : Bool}:
  match actor:
    case T.Person{+u}:
      {==}
    case T.Token{+a}:
      {==}
    case T.Sync{}:
      {==}
    case T.SignIn{}:
      {==}

def gq2r(+xs: List<&2, T.Fact>, +actor: T.Actor, -Y: Bool, -Z0: Bool) -> {AK.role_change_actor(xs, actor) && Y && Z0 == IAu.role_change_actor(xs, actor) && Y && Z0 : Bool}:
  %rca(xs, actor) : {AK.role_change_actor(xs, actor) && Y && Z0 == _ && Y && Z0 : Bool}
  {==}

def meq(+xs: List<&2, T.Fact>, +actor: T.Actor, +r: Nat) -> {T.MovedAdminGrants{actor, r, AK.moved_admin_grants(xs, xs, r)} == T.MovedAdminGrants{actor, r, IAu.subtree_admin_grants(xs, xs, r)} : T.AuditEntry}:
  %Equal.sym(List<&2, T.Fact>, AK.moved_admin_grants(xs, xs, r), IAu.subtree_admin_grants(xs, xs, r), SM.mgs(xs, xs, r)) : {T.MovedAdminGrants{actor, r, _} == T.MovedAdminGrants{actor, r, IAu.subtree_admin_grants(xs, xs, r)} : T.AuditEntry}
  {==}

def ivd(+xs: List<&2, T.Fact>, actor: T.Actor, +u: Nat, +sy: Bool, +inv: Maybe<&2, T.Invitation>, -at: Nat, dec: {C.decision(xs, actor, T.FirstSignIn{u, sy, inv}, at) == T.Permit{} : T.Decision}) -> {Adm.invitation_valid(xs, inv) == True{} : Bool}:
  match actor:
    case T.SignIn{}:
      L.and_r(Nat.is_gt(u, 0n) && Bool.not(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u)), Adm.invitation_valid(xs, inv), IUR.pick_inv(Nat.is_gt(u, 0n) && Bool.not(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u)) && Adm.invitation_valid(xs, inv), T.Invalid{}, dec))
    case T.Person{+p}:
      Ox.rp_absurd({Adm.invitation_valid(xs, inv) == True{} : Bool}, T.Forbidden{}, Ox.gate_inv(Sub.active(xs, p), C.person_decision(xs, p, T.FirstSignIn{u, sy, inv}, at), T.Forbidden{}, dec))
    case T.Token{+a}:
      Ox.rp_absurd({Adm.invitation_valid(xs, inv) == True{} : Bool}, T.Forbidden{}, Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.FirstSignIn{u, sy, inv}, at), T.Forbidden{}, dec))
    case T.Sync{}:
      Ox.rp_absurd({Adm.invitation_valid(xs, inv) == True{} : Bool}, T.Forbidden{}, dec)

def pca(actor: T.Actor) -> {AK.person_actor(actor) == IAu.actor_person(actor) : Bool}:
  match actor:
    case T.Person{u}: {==}
    case T.Token{a}: {==}
    case T.Sync{}: {==}
    case T.SignIn{}: {==}

def content_bool(p: Bool, b: Bool, c: Bool, k: Bool) -> {p && b && c && k == p && (k && b && c) : Bool}:
  match p b c k:
    case False{} False{} False{} False{}: {==}
    case False{} False{} False{} True{}: {==}
    case False{} False{} True{} False{}: {==}
    case False{} False{} True{} True{}: {==}
    case False{} True{} False{} False{}: {==}
    case False{} True{} False{} True{}: {==}
    case False{} True{} True{} False{}: {==}
    case False{} True{} True{} True{}: {==}
    case True{} False{} False{} False{}: {==}
    case True{} False{} False{} True{}: {==}
    case True{} False{} True{} False{}: {==}
    case True{} False{} True{} True{}: {==}
    case True{} True{} False{} False{}: {==}
    case True{} True{} False{} True{}: {==}
    case True{} True{} True{} False{}: {==}
    case True{} True{} True{} True{}: {==}

def entry_bool(a: Bool, p: Bool, b: Bool, c: Bool, k: Bool) -> {(a && b && c) || (p && b && c && k) == (p && (k && b && c)) || (a && b && c) : Bool}:
  match a p b c k:
    case False{} False{} False{} False{} False{}: {==}
    case False{} False{} False{} False{} True{}: {==}
    case False{} False{} False{} True{} False{}: {==}
    case False{} False{} False{} True{} True{}: {==}
    case False{} False{} True{} False{} False{}: {==}
    case False{} False{} True{} False{} True{}: {==}
    case False{} False{} True{} True{} False{}: {==}
    case False{} False{} True{} True{} True{}: {==}
    case False{} True{} False{} False{} False{}: {==}
    case False{} True{} False{} False{} True{}: {==}
    case False{} True{} False{} True{} False{}: {==}
    case False{} True{} False{} True{} True{}: {==}
    case False{} True{} True{} False{} False{}: {==}
    case False{} True{} True{} False{} True{}: {==}
    case False{} True{} True{} True{} False{}: {==}
    case False{} True{} True{} True{} True{}: {==}
    case True{} False{} False{} False{} False{}: {==}
    case True{} False{} False{} False{} True{}: {==}
    case True{} False{} False{} True{} False{}: {==}
    case True{} False{} False{} True{} True{}: {==}
    case True{} False{} True{} False{} False{}: {==}
    case True{} False{} True{} False{} True{}: {==}
    case True{} False{} True{} True{} False{}: {==}
    case True{} False{} True{} True{} True{}: {==}
    case True{} True{} False{} False{} False{}: {==}
    case True{} True{} False{} False{} True{}: {==}
    case True{} True{} False{} True{} False{}: {==}
    case True{} True{} False{} True{} True{}: {==}
    case True{} True{} True{} False{} False{}: {==}
    case True{} True{} True{} False{} True{}: {==}
    case True{} True{} True{} True{} False{}: {==}
    case True{} True{} True{} True{} True{}: {==}

def content_eq(+xs: List<&2, T.Fact>, +actor: T.Actor, +space: Nat, +r: Nat) -> {AK.content_change(xs, actor, space, r) == IAu.actor_person(actor) && IAu.content_target(xs, space, r) : Bool}:
  %pca(actor) : {AK.person_actor(actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n) == _ && IAu.content_target(xs, space, r) : Bool}
  content_bool(AK.person_actor(actor), Nat.is_eq(Tree.node_kind(xs, space), 2n), Tree.beneath(xs, space, r), Nat.is_ge(Tree.node_kind(xs, r), 3n))

def entry_eq(+xs: List<&2, T.Fact>, +actor: T.Actor, +space: Nat, +r: Nat) -> {(AK.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)) || AK.content_change(xs, actor, space, r) == (IAu.actor_person(actor) && IAu.content_target(xs, space, r)) || (IAu.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)) : Bool}:
  %rca(xs, actor) : {(AK.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)) || AK.content_change(xs, actor, space, r) == (IAu.actor_person(actor) && IAu.content_target(xs, space, r)) || (_ && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)) : Bool}
  %pca(actor) : {(AK.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)) || AK.content_change(xs, actor, space, r) == (_ && IAu.content_target(xs, space, r)) || (AK.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)) : Bool}
  entry_bool(AK.role_change_actor(xs, actor), AK.person_actor(actor), Nat.is_eq(Tree.node_kind(xs, space), 2n), Tree.beneath(xs, space, r), Nat.is_ge(Tree.node_kind(xs, r), 3n))

def batch_hist(changes: List<&2, T.SpaceChange>, +xs: List<&2, T.Fact>, +actor: T.Actor, +space: Nat, +ke: List<&2, T.AuditEntry>, +il: List<&2, T.AuditEntry>, eq: {ke == il : List<&2, T.AuditEntry>}) -> {AK.change_entries(changes, xs, actor, space, ke) == IAu.batch_history(changes, xs, actor, space, il) : List<&2, T.AuditEntry>}:
  match changes:
    case Nil{}: eq
    case T.SpaceGrant{+r, +g, +v} <> rest:
      batch_hist(rest, xs, actor, space, List.filter.put(T.AuditEntry, T.AuditEntry{actor, T.Grant{r, g, v}}, ke, AK.space_entry(xs, actor, T.Grant{r, g, v}, space)), Bool.pick(List<&2, T.AuditEntry>, IAu.required_entry(xs, actor, T.Grant{r, g, v}, space), T.AuditEntry{actor, T.Grant{r, g, v}} <> il, il), SI.fpp((AK.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)) || AK.content_change(xs, actor, space, r), (IAu.actor_person(actor) && IAu.content_target(xs, space, r)) || (IAu.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)), T.AuditEntry{actor, T.Grant{r, g, v}}, T.AuditEntry{actor, T.Grant{r, g, v}}, ke, il, entry_eq(xs, actor, space, r), {==}, eq))
    case T.SpaceRevoke{+r, +g} <> rest:
      batch_hist(rest, xs, actor, space, List.filter.put(T.AuditEntry, T.AuditEntry{actor, T.Revoke{r, g}}, ke, AK.space_entry(xs, actor, T.Revoke{r, g}, space)), Bool.pick(List<&2, T.AuditEntry>, IAu.required_entry(xs, actor, T.Revoke{r, g}, space), T.AuditEntry{actor, T.Revoke{r, g}} <> il, il), SI.fpp((AK.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)) || AK.content_change(xs, actor, space, r), (IAu.actor_person(actor) && IAu.content_target(xs, space, r)) || (IAu.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)), T.AuditEntry{actor, T.Revoke{r, g}}, T.AuditEntry{actor, T.Revoke{r, g}}, ke, il, entry_eq(xs, actor, space, r), {==}, eq))

def stp(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, +space: Nat, +KE: List<&2, T.AuditEntry>, +IL: List<&2, T.AuditEntry>, ih: {KE == IL : List<&2, T.AuditEntry>}, +iv: {Z.allz(xs) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +e: {EL.EP(xs) == True{} : Bool}, +ir: {IR.IR(xs) == True{} : Bool}, perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {List.filter.put(T.AuditEntry, T.AuditEntry{actor, cmd}, AK.batch_entries(xs, actor, cmd, space, AK.move_entries(xs, actor, cmd, space, AK.invitation_entries(xs, cmd, space, KE))), AK.space_entry(xs, actor, cmd, space)) == Bool.pick(List<&2, T.AuditEntry>, IAu.required_entry(xs, actor, cmd, space), T.AuditEntry{actor, cmd} <> IAu.expected_batch(xs, actor, cmd, space, IAu.expected_move(xs, actor, cmd, space, IAu.expected_invitation(xs, cmd, space, IL))), IAu.expected_batch(xs, actor, cmd, space, IAu.expected_move(xs, actor, cmd, space, IAu.expected_invitation(xs, cmd, space, IL)))) : List<&2, T.AuditEntry>}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      %Equal.sym(List<&2, T.AuditEntry>, KE, IL, ih) : {AA.history(xs, nu, invt, space, _) == IA.audit_history(xs, invt, nu, space, IL) : List<&2, T.AuditEntry>}
      SI.hist_eq(invt, xs, nu, space, IL, iv, ts, e, ir, ivd(xs, actor, nu, sy, invt, at, GS.perm_eq(C.decision(xs, actor, T.FirstSignIn{nu, sy, invt}, at), perm)))
    case T.Grant{+r, +g, +v}:
      SI.fpp((AK.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)) || AK.content_change(xs, actor, space, r), (IAu.actor_person(actor) && IAu.content_target(xs, space, r)) || (IAu.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)), T.AuditEntry{actor, T.Grant{r, g, v}}, T.AuditEntry{actor, T.Grant{r, g, v}}, KE, IL, entry_eq(xs, actor, space, r), {==}, ih)
    case T.Revoke{+r, +g}:
      SI.fpp((AK.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)) || AK.content_change(xs, actor, space, r), (IAu.actor_person(actor) && IAu.content_target(xs, space, r)) || (IAu.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)), T.AuditEntry{actor, T.Revoke{r, g}}, T.AuditEntry{actor, T.Revoke{r, g}}, KE, IL, entry_eq(xs, actor, space, r), {==}, ih)
    case T.Restrict{+r}:
      SI.fpp(AK.content_change(xs, actor, space, r), IAu.actor_person(actor) && IAu.content_target(xs, space, r), T.AuditEntry{actor, T.Restrict{r}}, T.AuditEntry{actor, T.Restrict{r}}, KE, IL, content_eq(xs, actor, space, r), {==}, ih)
    case T.Unrestrict{+r}:
      SI.fpp(AK.content_change(xs, actor, space, r), IAu.actor_person(actor) && IAu.content_target(xs, space, r), T.AuditEntry{actor, T.Unrestrict{r}}, T.AuditEntry{actor, T.Unrestrict{r}}, KE, IL, content_eq(xs, actor, space, r), {==}, ih)
    case T.Publish{+r}:
      ih
    case T.Unpublish{+r}:
      ih
    case T.CreateLink{+r, +e}:
      ih
    case T.RevokeLink{+l}:
      ih
    case T.CreateSpace{}:
      SI.fpp(V.admin_actor(xs, actor) && Nat.is_eq(A.next_id(xs), space), IAu.actor_admin(xs, actor) && Nat.is_eq(A.next_id(xs), space), T.AuditEntry{actor, T.CreateSpace{}}, T.AuditEntry{actor, T.CreateSpace{}}, KE, IL, gq1(xs, actor, Nat.is_eq(A.next_id(xs), space)), {==}, ih)
    case T.CreateFolder{+p}:
      ih
    case T.CreatePage{+p}:
      ih
    case T.DeleteResource{+r}:
      SI.fpp((V.admin_actor(xs, actor) || Nat.is_eq(Tree.node_kind(xs, r), 2n)) && Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space), (Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r)) && (IAu.actor_admin(xs, actor) || Nat.is_eq(r, space)), T.AuditEntry{actor, T.DeleteResource{r}}, T.AuditEntry{actor, T.DeleteResource{r}}, KE, IL, SD.dlq(xs, actor, r, space, iv, ts, SD.dl_dec(xs, actor, r, at, GS.perm_eq(C.decision(xs, actor, T.DeleteResource{r}, at), perm))), {==}, ih)
    case T.MoveResource{+r, +d}:
      SI.fpp(Bool.not(Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d))) && Nat.is_eq(space, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d)), Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d), space) && Bool.not(Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space)), T.MovedAdminGrants{actor, r, AK.moved_admin_grants(xs, xs, r)}, T.MovedAdminGrants{actor, r, IAu.subtree_admin_grants(xs, xs, r)}, KE, IL, SM.mc(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d), space), meq(xs, actor, r), ih)
    case T.CreateGroup{+g, +sy}:
      ih
    case T.RenameGroup{+g, +name}:
      ih
    case T.DeleteGroup{+g}:
      ih
    case T.SetMembers{+g, +ms}:
      ih
    case T.AddMember{+g, +m}:
      ih
    case T.RemoveMember{+g, +m}:
      ih
    case T.AppointManager{+g, +v}:
      ih
    case T.RemoveManager{+g, +v}:
      ih
    case T.EnableUser{+v}:
      ih
    case T.DisableUser{+v}:
      ih
    case T.DeleteUser{+v}:
      ih
    case T.AddAdmin{+v}:
      ih
    case T.RemoveAdmin{+v}:
      ih
    case T.GrantCreator{+g}:
      ih
    case T.RevokeCreator{+g}:
      ih
    case T.CreateAgent{+mx, +sc}:
      ih
    case T.EditAgent{+ag, +mx, +sc}:
      ih
    case T.RevokeAgent{+ag}:
      ih

    case T.ProvisionUser{+nu, +active}:
      ih
    case T.ConvertUser{+nu}:
      ih
    case T.AdminBatch{+changes}:
      batch_hist(changes, xs, actor, space, KE, IL, ih)

def sal(s: T.State, valid: {RC.reachable(s) == True{} : Bool}, +space: Nat) -> {AK.space_events(s, space) == IAu.space_history(s, space) : List<&2, T.AuditEntry>}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      {==}
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      +vb = L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)
      stp(R.snapshot(before), actor, cmd, at, space, AK.space_events(before, space), IAu.space_history(before, space), sal(before, vb, space), PZR.reach(before, vb), TSR.reach(before, vb), EPR.reach(before, vb), IRS.reach(before, vb), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))

def Au.space_audit_contents_are_exact(s, valid, space):
  sal(s, valid, space)
