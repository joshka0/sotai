import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/delegation.bend as D
import ../kernel/commands.bend as C
import ../kernel/users.bend as Users
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./inv-admin.bend as IA
import ./inv-admin2.bend as IA2
import ./inv-admin-rm.bend as RM
import ./admin-facts.bend as AF
import ./admin-cmd.bend as CM
import ./admin-del.bend as DL
import ./admin-zero.bend as Z

def rem_dis(+xs: List<&2, T.Fact>, actor: T.Actor, +v: Nat, -at: Nat, dec: {C.decision(xs, actor, T.DisableUser{v}, at) == T.Permit{} : T.Decision}) -> {D.removal(xs, v) == T.Permit{} : T.Decision}:
  match actor:
    case T.Person{+p}:
      Ox.gate_inv(Sub.admin(xs, p), D.removal(xs, v), T.Forbidden{}, Ox.gate_inv(Sub.active(xs, p), C.person_decision(xs, p, T.DisableUser{v}, at), T.Forbidden{}, dec))
    case T.Token{+a}:
      Ox.rp_absurd({D.removal(xs, v) == T.Permit{} : T.Decision}, T.Forbidden{}, Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.DisableUser{v}, at), T.Forbidden{}, dec))
    case T.Sync{}:
      Ox.gate_inv(F.flag(xs, T.SyncedUser{}, v), D.removal(xs, v), T.Invalid{}, dec)
    case T.SignIn{}:
      Ox.rp_absurd({D.removal(xs, v) == T.Permit{} : T.Decision}, T.Forbidden{}, dec)

def rem_del(+xs: List<&2, T.Fact>, actor: T.Actor, +v: Nat, -at: Nat, dec: {C.decision(xs, actor, T.DeleteUser{v}, at) == T.Permit{} : T.Decision}) -> {D.removal(xs, v) == T.Permit{} : T.Decision}:
  match actor:
    case T.Person{+p}:
      Ox.gate_inv(Sub.admin(xs, p), D.removal(xs, v), T.Forbidden{}, Ox.gate_inv(Sub.active(xs, p), C.person_decision(xs, p, T.DeleteUser{v}, at), T.Forbidden{}, dec))
    case T.Token{+a}:
      Ox.rp_absurd({D.removal(xs, v) == T.Permit{} : T.Decision}, T.Forbidden{}, Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.DeleteUser{v}, at), T.Forbidden{}, dec))
    case T.Sync{}:
      Ox.gate_inv(F.flag(xs, T.SyncedUser{}, v), D.removal(xs, v), T.Invalid{}, dec)
    case T.SignIn{}:
      Ox.rp_absurd({D.removal(xs, v) == T.Permit{} : T.Decision}, T.Forbidden{}, dec)

def rem_ra(+xs: List<&2, T.Fact>, actor: T.Actor, +v: Nat, -at: Nat, dec: {C.decision(xs, actor, T.RemoveAdmin{v}, at) == T.Permit{} : T.Decision}) -> {D.removal(xs, v) == T.Permit{} : T.Decision}:
  match actor:
    case T.Person{+p}:
      Ox.gate_inv(Sub.admin(xs, p), D.removal(xs, v), T.Forbidden{}, Ox.gate_inv(Sub.active(xs, p), C.person_decision(xs, p, T.RemoveAdmin{v}, at), T.Forbidden{}, dec))
    case T.Token{+a}:
      Ox.rp_absurd({D.removal(xs, v) == T.Permit{} : T.Decision}, T.Forbidden{}, Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.RemoveAdmin{v}, at), T.Forbidden{}, dec))
    case T.Sync{}:
      Ox.rp_absurd({D.removal(xs, v) == T.Permit{} : T.Decision}, T.Forbidden{}, dec)
    case T.SignIn{}:
      Ox.rp_absurd({D.removal(xs, v) == T.Permit{} : T.Decision}, T.Forbidden{}, dec)

def ia_mk(+ys: List<&2, T.Fact>, +o: Nat, e: {Sub.admin(ys, o) == True{} : Bool}, z: {IA.alla(P.proj(IA.zcodes(), ys)) == True{} : Bool}) -> {IA.IA(ys) == True{} : Bool}:
  Ox.and_true(S.has_admin(ys, ys), IA.alla(P.proj(IA.zcodes(), ys)), IA2.ax_ha(ys, (o, e)), z)

def zof(+xs: List<&2, T.Fact>, iv: {IA.IA(xs) == True{} : Bool}) -> {IA.alla(P.proj(IA.zcodes(), xs)) == True{} : Bool}:
  L.and_r(S.has_admin(xs, xs), IA.alla(P.proj(IA.zcodes(), xs)), iv)

def zfr(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, z: {IA.alla(P.proj(IA.zcodes(), xs)) == True{} : Bool}, fr: {P.proj(IA.zcodes(), ys) == P.proj(IA.zcodes(), xs) : List<&2, T.Fact>}) -> {IA.alla(P.proj(IA.zcodes(), ys)) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, P.proj(IA.zcodes(), ys), P.proj(IA.zcodes(), xs), fr) : {IA.alla(_) == True{} : Bool}
  z

def noe(+xs: List<&2, T.Fact>, +o: Nat, +v: Nat, e: {Sub.admin(xs, o) && Nat.is_ne(o, v) == True{} : Bool}) -> {Nat.is_eq(o, v) == False{} : Bool}:
  L.not_true(Nat.is_eq(o, v), L.and_r(Sub.admin(xs, o), Nat.is_ne(o, v), e))

def nev(+xs: List<&2, T.Fact>, +o: Nat, +v: Nat, e: {Sub.admin(xs, o) && Nat.is_ne(o, v) == True{} : Bool}) -> {Nat.is_eq(v, o) == False{} : Bool}:
  %N.is_eq_sym(o, v) : {_ == False{} : Bool}
  noe(xs, o, v, e)

def adm(+xs: List<&2, T.Fact>, +o: Nat, +v: Nat, e: {Sub.admin(xs, o) && Nat.is_ne(o, v) == True{} : Bool}) -> {Sub.admin(xs, o) == True{} : Bool}:
  L.and_l(Sub.admin(xs, o), Nat.is_ne(o, v), e)

def fs_w(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, w: IA2.AX(xs), fa: {P.proj(AF.AC(), ys) == P.proj(AF.AC(), xs) : List<&2, T.Fact>}, z: {IA.alla(P.proj(IA.zcodes(), ys)) == True{} : Bool}) -> {IA.IA(ys) == True{} : Bool}:
  match w:
    case (+o, e):
      ia_mk(ys, o, CM.fr_adm(xs, ys, o, e, fa), z)

def dis_w(+xs: List<&2, T.Fact>, +actor: T.Actor, +v: Nat, z: {IA.alla(P.proj(IA.zcodes(), Users.disable(xs, actor, v))) == True{} : Bool}, w: RM.RW(xs, v)) -> {IA.IA(Users.disable(xs, actor, v)) == True{} : Bool}:
  match w:
    case (+o, e):
      +e2 : {Sub.admin(xs, o) && Nat.is_ne(o, v) == True{} : Bool} = e
      ia_mk(Users.disable(xs, actor, v), o, CM.dis_adm(xs, actor, v, o, adm(xs, o, v, e2), nev(xs, o, v, e2)), z)

def del_w(+xs: List<&2, T.Fact>, +v: Nat, z: {IA.alla(P.proj(IA.zcodes(), Users.delete(xs, v))) == True{} : Bool}, w: RM.RW(xs, v)) -> {IA.IA(Users.delete(xs, v)) == True{} : Bool}:
  match w:
    case (+o, e):
      +e2 : {Sub.admin(xs, o) && Nat.is_ne(o, v) == True{} : Bool} = e
      ia_mk(Users.delete(xs, v), o, DL.del_adm(xs, v, o, adm(xs, o, v, e2), noe(xs, o, v, e2)), z)

def ra_w(+xs: List<&2, T.Fact>, +v: Nat, z: {IA.alla(P.proj(IA.zcodes(), F.remove(xs, T.Fact{T.Admin{}, v, 0n, 0n}))) == True{} : Bool}, w: RM.RW(xs, v)) -> {IA.IA(F.remove(xs, T.Fact{T.Admin{}, v, 0n, 0n})) == True{} : Bool}:
  match w:
    case (+o, e):
      +e2 : {Sub.admin(xs, o) && Nat.is_ne(o, v) == True{} : Bool} = e
      ia_mk(F.remove(xs, T.Fact{T.Admin{}, v, 0n, 0n}), o, CM.rm_adm(xs, v, o, adm(xs, o, v, e2), noe(xs, o, v, e2)), z)
