import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/users.bend as Users
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/admission.bend as Adm
import ../kernel/seed.bend as Seed
import ../kernel/reachability.bend as RC
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./proj-users.bend as PU
import ./frame.bend as FR
import ./listlib.bend as LL
import ./inv-groups-del.bend as GD
import ./inv-groups-step.bend as GS
import ./inv-users.bend as U
import ./inv-users-del.bend as UD
import ./inv-users-new.bend as UN
import ./inv-users-gen.bend as UG
import ./inv-users-gen2.bend as UG2
import ./delete-law.bend as DL
import ./has.bend as H

def app_iu(A: List<&2, T.Fact>, +B: List<&2, T.Fact>, +L0: List<&2, T.Fact>, ea: {U.allu(A) && U.uex(A, L0) == True{} : Bool}, eb: {U.allu(B) && U.uex(B, L0) == True{} : Bool}) -> {U.allu(List.append(&2, T.Fact, A, B)) && U.uex(List.append(&2, T.Fact, A, B), L0) == True{} : Bool}:
  match A:
    case Nil{}:
      eb
    case +h <> +t:
      +e2 = ea
      LL.comb(U.uok(h), U.allu(List.append(&2, T.Fact, t, B)), U.uclause(h, L0), U.uex(List.append(&2, T.Fact, t, B), L0), L.and_l(U.uok(h), U.allu(t), L.and_l(U.allu(h <> t), U.uex(h <> t, L0), e2)), L.and_l(U.uclause(h, L0), U.uex(t, L0), L.and_r(U.allu(h <> t), U.uex(h <> t, L0), e2)), app_iu(t, B, L0, Ox.and_true(U.allu(t), U.uex(t, L0), L.and_r(U.uok(h), U.allu(t), L.and_l(U.allu(h <> t), U.uex(h <> t, L0), e2)), L.and_r(U.uclause(h, L0), U.uex(t, L0), L.and_r(U.allu(h <> t), U.uex(h <> t, L0), e2))), eb))

def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {U.IU(R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, P.proj(U.ucodes(), List.append(&2, T.Fact, R.directory_facts(users), seed)), List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), seed)), P.proj_append(U.ucodes(), R.directory_facts(users), seed)) : {U.iu(T.Fact{T.KnownUser{}, a, 0n, 0n} <> _) == True{} : Bool}
  LL.comb(U.uok(T.Fact{T.KnownUser{}, a, 0n, 0n}), U.allu(List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), seed))), U.uclause(T.Fact{T.KnownUser{}, a, 0n, 0n}, T.Fact{T.KnownUser{}, a, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), seed))), U.uex(List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), seed)), T.Fact{T.KnownUser{}, a, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), seed))), {==}, {==}, app_iu(P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), seed), T.Fact{T.KnownUser{}, a, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), seed)), UG.df_ok(users, T.Fact{T.KnownUser{}, a, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), seed))), UG2.gen_u(seed, seed, a, users, v)))

def pick_inv(c: Bool, -r: T.Reason, e: {Bool.pick(T.Decision, c, T.Permit{}, T.Reject{r}) == T.Permit{} : T.Decision}) -> {c == True{} : Bool}:
  match c:
    case True{}:
      {==}
    case False{}:
      Ox.rp_absurd({False{} == True{} : Bool}, r, e)

def fk_of(+xs: List<&2, T.Fact>, actor: T.Actor, +u: Nat, +sy: Bool, +inv: Maybe<&2, T.Invitation>, -at: Nat, dec: {C.decision(xs, actor, T.FirstSignIn{u, sy, inv}, at) == T.Permit{} : T.Decision}) -> {F.flag(xs, T.KnownUser{}, u) == False{} : Bool}:
  match actor:
    case T.SignIn{}:
      L.or_false_l(F.flag(xs, T.KnownUser{}, u), F.flag(xs, T.UserDeleted{}, u), L.not_true(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u), L.and_r(Nat.is_gt(u, 0n), Bool.not(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u)), L.and_l(Nat.is_gt(u, 0n) && Bool.not(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u)), Adm.invitation_valid(xs, inv), pick_inv(Nat.is_gt(u, 0n) && Bool.not(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u)) && Adm.invitation_valid(xs, inv), T.Invalid{}, dec)))))
    case T.Person{+p}:
      Ox.rp_absurd({F.flag(xs, T.KnownUser{}, u) == False{} : Bool}, T.Forbidden{}, Ox.gate_inv(Sub.active(xs, p), C.person_decision(xs, p, T.FirstSignIn{u, sy, inv}, at), T.Forbidden{}, dec))
    case T.Token{+a}:
      Ox.rp_absurd({F.flag(xs, T.KnownUser{}, u) == False{} : Bool}, T.Forbidden{}, Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.FirstSignIn{u, sy, inv}, at), T.Forbidden{}, dec))
    case T.Sync{}:
      Ox.rp_absurd({F.flag(xs, T.KnownUser{}, u) == False{} : Bool}, T.Forbidden{}, dec)

def del_u(+xs: List<&2, T.Fact>, +v: Nat, +iv: {U.IU(xs) == True{} : Bool}) -> {U.IU(Users.delete(xs, v)) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, P.proj(U.ucodes(), Users.delete(xs, v)), P.proj(U.ucodes(), Users.reserve_agents(xs, v, Users.prune(xs, xs, v))), P.proj_put_out(U.ucodes(), Users.reserve_agents(xs, v, Users.prune(xs, xs, v)), T.Fact{T.UserDeleted{}, v, 0n, 0n}, {==})) : {U.iu(_) == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(U.ucodes(), Users.reserve_agents(xs, v, Users.prune(xs, xs, v))), P.proj(U.ucodes(), Users.prune(xs, xs, v)), PU.proj_reserve(U.ucodes(), xs, v, Users.prune(xs, xs, v), {==})) : {U.iu(_) == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(U.ucodes(), Users.prune(xs, xs, v)), GD.drop_obj(P.proj(U.ucodes(), xs), v), UD.comm_prune(xs, xs, v)) : {U.iu(_) == True{} : Bool}
  Ox.and_true(U.allu(GD.drop_obj(P.proj(U.ucodes(), xs), v)), U.uex(GD.drop_obj(P.proj(U.ucodes(), xs), v), GD.drop_obj(P.proj(U.ucodes(), xs), v)), UD.allu_drop(P.proj(U.ucodes(), xs), v, L.and_l(U.allu(P.proj(U.ucodes(), xs)), U.uex(P.proj(U.ucodes(), xs), P.proj(U.ucodes(), xs)), iv)), UD.uex_drop(P.proj(U.ucodes(), xs), P.proj(U.ucodes(), xs), v, L.and_r(U.allu(P.proj(U.ucodes(), xs)), U.uex(P.proj(U.ucodes(), xs), P.proj(U.ucodes(), xs)), iv)))

def fs(+xs: List<&2, T.Fact>, +actor: T.Actor, +cmd: T.Command, iv: {U.IU(xs) == True{} : Bool}, fr: {P.proj(U.ucodes(), R.evolve(xs, actor, cmd)) == P.proj(U.ucodes(), xs) : List<&2, T.Fact>}) -> {U.IU(R.evolve(xs, actor, cmd)) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, P.proj(U.ucodes(), R.evolve(xs, actor, cmd)), P.proj(U.ucodes(), xs), fr) : {U.iu(_) == True{} : Bool}
  iv

def provision_fresh(+xs: List<&2, T.Fact>, actor: T.Actor, +u: Nat, +active: Bool, -at: Nat, dec: {C.decision(xs, actor, T.ProvisionUser{u, active}, at) == T.Permit{} : T.Decision}) -> {F.flag(xs, T.KnownUser{}, u) == False{} : Bool}:
  match actor:
    case T.Person{+p}:
      Ox.rp_absurd({F.flag(xs, T.KnownUser{}, u) == False{} : Bool}, T.Forbidden{}, Ox.gate_inv(Sub.active(xs, p), C.person_decision(xs, p, T.ProvisionUser{u, active}, at), T.Forbidden{}, dec))
    case T.Token{+a}:
      Ox.rp_absurd({F.flag(xs, T.KnownUser{}, u) == False{} : Bool}, T.Forbidden{}, Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.ProvisionUser{u, active}, at), T.Forbidden{}, dec))
    case T.Sync{}:
      L.or_false_l(F.flag(xs, T.KnownUser{}, u), F.flag(xs, T.UserDeleted{}, u), L.not_true(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u), L.and_r(Nat.is_gt(u, 0n), Bool.not(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u)), DL.vt_inv(Nat.is_gt(u, 0n) && Bool.not(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u)), T.Permit{}, dec))))
    case T.SignIn{}:
      Ox.rp_absurd({F.flag(xs, T.KnownUser{}, u) == False{} : Bool}, T.Forbidden{}, dec)

def conversion_valid(+xs: List<&2, T.Fact>, actor: T.Actor, +u: Nat, -at: Nat, dec: {C.decision(xs, actor, T.ConvertUser{u}, at) == T.Permit{} : T.Decision}) -> {F.flag(xs, T.KnownUser{}, u) && Bool.not(F.flag(xs, T.SyncedUser{}, u)) == True{} : Bool}:
  match actor:
    case T.Person{+p}:
      Ox.rp_absurd({F.flag(xs, T.KnownUser{}, u) && Bool.not(F.flag(xs, T.SyncedUser{}, u)) == True{} : Bool}, T.Forbidden{}, Ox.gate_inv(Sub.active(xs, p), C.person_decision(xs, p, T.ConvertUser{u}, at), T.Forbidden{}, dec))
    case T.Token{+a}:
      Ox.rp_absurd({F.flag(xs, T.KnownUser{}, u) && Bool.not(F.flag(xs, T.SyncedUser{}, u)) == True{} : Bool}, T.Forbidden{}, Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.ConvertUser{u}, at), T.Forbidden{}, dec))
    case T.Sync{}:
      DL.vt_inv(F.flag(xs, T.KnownUser{}, u) && Bool.not(F.flag(xs, T.SyncedUser{}, u)), D.require(Bool.not(F.flag(xs, T.Admin{}, u))), dec)
    case T.SignIn{}:
      Ox.rp_absurd({F.flag(xs, T.KnownUser{}, u) && Bool.not(F.flag(xs, T.SyncedUser{}, u)) == True{} : Bool}, T.Forbidden{}, dec)

def conversion_iu(+xs: List<&2, T.Fact>, +u: Nat, +iv: {U.IU(xs) == True{} : Bool}, +known: {F.flag(xs, T.KnownUser{}, u) == True{} : Bool}, +fresh: {F.flag(xs, T.SyncedUser{}, u) == False{} : Bool}) -> {U.IU(F.put(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n})) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, F.remove(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}), xs, H.remove_absent(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}, fresh)) : {U.iu(T.Fact{T.SyncedUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), _)) == True{} : Bool}
  Ox.and_true(U.allu(T.Fact{T.SyncedUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), U.uex(T.Fact{T.SyncedUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs), T.Fact{T.SyncedUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), L.and_l(U.allu(P.proj(U.ucodes(), xs)), U.uex(P.proj(U.ucodes(), xs), P.proj(U.ucodes(), xs)), iv), Ox.and_true(U.uclause(T.Fact{T.SyncedUser{}, u, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), U.uex(P.proj(U.ucodes(), xs), T.Fact{T.SyncedUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), L.or_true_r2(F.fact_eq(T.Fact{T.SyncedUser{}, u, 0n, 0n}, T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(P.proj(U.ucodes(), xs), T.Fact{T.KnownUser{}, u, 0n, 0n}), U.in_u(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, known, {==})), UN.uex_cons(P.proj(U.ucodes(), xs), P.proj(U.ucodes(), xs), T.Fact{T.SyncedUser{}, u, 0n, 0n}, L.and_r(U.allu(P.proj(U.ucodes(), xs)), U.uex(P.proj(U.ucodes(), xs), P.proj(U.ucodes(), xs)), iv))))

def provision_iu(+xs: List<&2, T.Fact>, +u: Nat, active: Bool, +iv: {U.IU(xs) == True{} : Bool}, +fresh: {F.flag(xs, T.KnownUser{}, u) == False{} : Bool}) -> {U.IU(Users.provision(xs, u, active)) == True{} : Bool}:
  match active:
    case True{}:
      UN.admit_u(xs, u, True{}, None{}, iv, fresh)
    case False{}:
      %Equal.sym(List<&2, T.Fact>, P.proj(U.ucodes(), Users.provision(xs, u, False{})), P.proj(U.ucodes(), Users.provision(xs, u, True{})), P.proj_put_out(U.ucodes(), Users.provision(xs, u, True{}), T.Fact{T.SyncDisabled{}, u, 0n, 0n}, {==})) : {U.iu(_) == True{} : Bool}
      UN.admit_u(xs, u, True{}, None{}, iv, fresh)

def step(+xs: List<&2, T.Fact>, +actor: T.Actor, cmd: T.Command, +at: Nat, +iv: {U.IU(xs) == True{} : Bool}, perm: {RC.permitted(C.decision(xs, actor, cmd, at)) == True{} : Bool}) -> {U.IU(R.evolve(xs, actor, cmd)) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      UN.admit_u(xs, nu, sy, invt, iv, fk_of(xs, actor, nu, sy, invt, at, GS.perm_eq(C.decision(xs, actor, T.FirstSignIn{nu, sy, invt}, at), perm)))
    case T.Grant{+r, +g, +v}:
      fs(xs, actor, T.Grant{r, g, v}, iv, FR.frame(U.ucodes(), xs, actor, T.Grant{r, g, v}, {==}))
    case T.Revoke{+r, +g}:
      fs(xs, actor, T.Revoke{r, g}, iv, FR.frame(U.ucodes(), xs, actor, T.Revoke{r, g}, {==}))
    case T.Restrict{+r}:
      fs(xs, actor, T.Restrict{r}, iv, FR.frame(U.ucodes(), xs, actor, T.Restrict{r}, {==}))
    case T.Unrestrict{+r}:
      fs(xs, actor, T.Unrestrict{r}, iv, FR.frame(U.ucodes(), xs, actor, T.Unrestrict{r}, {==}))
    case T.Publish{+r}:
      fs(xs, actor, T.Publish{r}, iv, FR.frame(U.ucodes(), xs, actor, T.Publish{r}, {==}))
    case T.Unpublish{+r}:
      fs(xs, actor, T.Unpublish{r}, iv, FR.frame(U.ucodes(), xs, actor, T.Unpublish{r}, {==}))
    case T.CreateLink{+r, +e}:
      fs(xs, actor, T.CreateLink{r, e}, iv, FR.frame(U.ucodes(), xs, actor, T.CreateLink{r, e}, {==}))
    case T.RevokeLink{+l}:
      fs(xs, actor, T.RevokeLink{l}, iv, FR.frame(U.ucodes(), xs, actor, T.RevokeLink{l}, {==}))
    case T.CreateSpace{}:
      fs(xs, actor, T.CreateSpace{}, iv, FR.frame(U.ucodes(), xs, actor, T.CreateSpace{}, {==}))
    case T.CreateFolder{+p}:
      fs(xs, actor, T.CreateFolder{p}, iv, FR.frame(U.ucodes(), xs, actor, T.CreateFolder{p}, {==}))
    case T.CreatePage{+p}:
      fs(xs, actor, T.CreatePage{p}, iv, FR.frame(U.ucodes(), xs, actor, T.CreatePage{p}, {==}))
    case T.DeleteResource{+r}:
      fs(xs, actor, T.DeleteResource{r}, iv, FR.frame(U.ucodes(), xs, actor, T.DeleteResource{r}, {==}))
    case T.MoveResource{+r, +d}:
      fs(xs, actor, T.MoveResource{r, d}, iv, FR.frame(U.ucodes(), xs, actor, T.MoveResource{r, d}, {==}))
    case T.CreateGroup{+g, +sy}:
      fs(xs, actor, T.CreateGroup{g, sy}, iv, FR.frame(U.ucodes(), xs, actor, T.CreateGroup{g, sy}, {==}))
    case T.RenameGroup{+g, +name}:
      fs(xs, actor, T.RenameGroup{g, name}, iv, FR.frame(U.ucodes(), xs, actor, T.RenameGroup{g, name}, {==}))
    case T.DeleteGroup{+g}:
      fs(xs, actor, T.DeleteGroup{g}, iv, FR.frame(U.ucodes(), xs, actor, T.DeleteGroup{g}, {==}))
    case T.SetMembers{+g, +ms}:
      fs(xs, actor, T.SetMembers{g, ms}, iv, FR.frame(U.ucodes(), xs, actor, T.SetMembers{g, ms}, {==}))
    case T.AddMember{+g, +m}:
      fs(xs, actor, T.AddMember{g, m}, iv, FR.frame(U.ucodes(), xs, actor, T.AddMember{g, m}, {==}))
    case T.RemoveMember{+g, +m}:
      fs(xs, actor, T.RemoveMember{g, m}, iv, FR.frame(U.ucodes(), xs, actor, T.RemoveMember{g, m}, {==}))
    case T.AppointManager{+g, +v}:
      fs(xs, actor, T.AppointManager{g, v}, iv, FR.frame(U.ucodes(), xs, actor, T.AppointManager{g, v}, {==}))
    case T.RemoveManager{+g, +v}:
      fs(xs, actor, T.RemoveManager{g, v}, iv, FR.frame(U.ucodes(), xs, actor, T.RemoveManager{g, v}, {==}))
    case T.EnableUser{+v}:
      fs(xs, actor, T.EnableUser{v}, iv, FR.frame(U.ucodes(), xs, actor, T.EnableUser{v}, {==}))
    case T.DisableUser{+v}:
      fs(xs, actor, T.DisableUser{v}, iv, FR.frame(U.ucodes(), xs, actor, T.DisableUser{v}, {==}))
    case T.DeleteUser{+v}:
      del_u(xs, v, iv)
    case T.AddAdmin{+v}:
      fs(xs, actor, T.AddAdmin{v}, iv, FR.frame(U.ucodes(), xs, actor, T.AddAdmin{v}, {==}))
    case T.RemoveAdmin{+v}:
      fs(xs, actor, T.RemoveAdmin{v}, iv, FR.frame(U.ucodes(), xs, actor, T.RemoveAdmin{v}, {==}))
    case T.GrantCreator{+g}:
      fs(xs, actor, T.GrantCreator{g}, iv, FR.frame(U.ucodes(), xs, actor, T.GrantCreator{g}, {==}))
    case T.RevokeCreator{+g}:
      fs(xs, actor, T.RevokeCreator{g}, iv, FR.frame(U.ucodes(), xs, actor, T.RevokeCreator{g}, {==}))
    case T.CreateAgent{+mx, +sc}:
      fs(xs, actor, T.CreateAgent{mx, sc}, iv, FR.frame(U.ucodes(), xs, actor, T.CreateAgent{mx, sc}, {==}))
    case T.EditAgent{+ag, +mx, +sc}:
      fs(xs, actor, T.EditAgent{ag, mx, sc}, iv, FR.frame(U.ucodes(), xs, actor, T.EditAgent{ag, mx, sc}, {==}))
    case T.RevokeAgent{+ag}:
      fs(xs, actor, T.RevokeAgent{ag}, iv, FR.frame(U.ucodes(), xs, actor, T.RevokeAgent{ag}, {==}))
    case T.ProvisionUser{+u, +active}:
      provision_iu(xs, u, active, iv, provision_fresh(xs, actor, u, active, at, GS.perm_eq(C.decision(xs, actor, T.ProvisionUser{u, active}, at), perm)))
    case T.ConvertUser{+u}:
      +cv = conversion_valid(xs, actor, u, at, GS.perm_eq(C.decision(xs, actor, T.ConvertUser{u}, at), perm))
      conversion_iu(xs, u, iv, L.and_l(F.flag(xs, T.KnownUser{}, u), Bool.not(F.flag(xs, T.SyncedUser{}, u)), cv), L.not_true(F.flag(xs, T.SyncedUser{}, u), L.and_r(F.flag(xs, T.KnownUser{}, u), Bool.not(F.flag(xs, T.SyncedUser{}, u)), cv)))

    case T.AdminBatch{+changes}:
      fs(xs, actor, T.AdminBatch{changes}, iv, FR.frame(U.ucodes(), xs, actor, T.AdminBatch{changes}, {==}))

# Every reachable state keeps synced users known.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {U.IU(R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      step(R.snapshot(before), actor, cmd, at, reach(before, L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
