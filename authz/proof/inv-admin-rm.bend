import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/delegation.bend as D
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./inv-admin.bend as IA
import ./inv-admin2.bend as IA2

# An admin other than the user a removal names.
def RW(+xs: List<&2, T.Fact>, +v: Nat) -> Type:
  &o: Nat -> {Sub.admin(xs, o) && Nat.is_ne(o, v) == True{} : Bool}

def adm_at(+xs: List<&2, T.Fact>, -a: Nat, -b: Nat, e: {a == b : Nat}, h: {Sub.admin(xs, b) == True{} : Bool}) -> {Sub.admin(xs, a) == True{} : Bool}:
  %Equal.sym(Nat, a, b, e) : {Sub.admin(xs, _) == True{} : Bool}
  h

def ne_adm(+xs: List<&2, T.Fact>, +v: Nat, +o: Nat, b: Bool, eb: {Nat.is_eq(o, v) == b : Bool}, na: {Sub.admin(xs, v) == False{} : Bool}, ao: {Sub.admin(xs, o) == True{} : Bool}) -> {Nat.is_eq(o, v) == False{} : Bool}:
  match b:
    case True{}:
      L.clash({Nat.is_eq(o, v) == False{} : Bool}, Sub.admin(xs, v), adm_at(xs, v, o, Equal.sym(Nat, o, v, N.eq_of_is_eq(o, v, eb)), ao), na)
    case False{}:
      eb

def rw_none(+xs: List<&2, T.Fact>, +v: Nat, w: IA2.AX(xs), +na: {Sub.admin(xs, v) == False{} : Bool}) -> RW(xs, v):
  match w:
    case (+o, e):
      +e2 : {Sub.admin(xs, o) == True{} : Bool} = e
      (o, Ox.and_true(Sub.admin(xs, o), Nat.is_ne(o, v), e2, L.not_false(Nat.is_eq(o, v), ne_adm(xs, v, o, Nat.is_eq(o, v), {==}, na, e2))))

def rw_fact(+xs: List<&2, T.Fact>, +v: Nat, z: {IA.alla(P.proj(IA.zcodes(), xs)) == True{} : Bool}, h: T.Fact, m: {F.has(xs, h) == True{} : Bool}, a: {IA.isadm(h) && Nat.is_ne(IA.aobj(h), v) && Sub.active(xs, IA.aobj(h)) == True{} : Bool}) -> RW(xs, v):
  match h:
    case T.Fact{+r, +o, +s, +w}:
      +a2 = a
      +sn = L.and_l(F.same_relation(r, T.Admin{}) && Nat.is_ne(o, v), Sub.active(xs, o), a2)
      (o, Ox.and_true(Sub.admin(xs, o), Nat.is_ne(o, v), Ox.and_true(Sub.active(xs, o), F.flag(xs, T.Admin{}, o), L.and_r(F.same_relation(r, T.Admin{}) && Nat.is_ne(o, v), Sub.active(xs, o), a2), IA.adm_zero(xs, r, o, s, w, z, m, L.and_l(F.same_relation(r, T.Admin{}), Nat.is_ne(o, v), sn))), L.and_r(F.same_relation(r, T.Admin{}), Nat.is_ne(o, v), sn)))

def rw_ow(+xs: List<&2, T.Fact>, +v: Nat, z: {IA.alla(P.proj(IA.zcodes(), xs)) == True{} : Bool}, w: IA.OW(xs, xs, v)) -> RW(xs, v):
  match w:
    case (+h, p):
      match p:
        case (m, a):
          rw_fact(xs, v, z, h, m, a)

def af(b: Bool, e: {b && True{} == False{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      {==}

def rw_case(+xs: List<&2, T.Fact>, +v: Nat, z: {IA.alla(P.proj(IA.zcodes(), xs)) == True{} : Bool}, w: IA2.AX(xs), oa: Bool, eo: {D.other_admin(xs, xs, v) == oa : Bool}, nl: {Sub.admin(xs, v) && Bool.not(oa) == False{} : Bool}) -> RW(xs, v):
  match oa:
    case True{}:
      rw_ow(xs, v, z, IA.oa_wit(xs, xs, v, eo))
    case False{}:
      rw_none(xs, v, w, af(Sub.admin(xs, v), nl))

# A permitted removal leaves another admin.
def rw_of(+xs: List<&2, T.Fact>, +v: Nat, +iv: {IA.IA(xs) == True{} : Bool}, nl: {D.last_admin(xs, v) == False{} : Bool}) -> RW(xs, v):
  rw_case(xs, v, L.and_r(S.has_admin(xs, xs), IA.alla(P.proj(IA.zcodes(), xs)), iv), IA2.ax_of(xs, iv), D.other_admin(xs, xs, v), {==}, nl)

def la_pick(b: Bool, e: {Bool.pick(T.Decision, b, T.Reject{T.LastAdmin{}}, T.Permit{}) == T.Permit{} : T.Decision}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      Ox.rp_absurd({True{} == False{} : Bool}, T.LastAdmin{}, e)
    case False{}:
      {==}

def la_of(+xs: List<&2, T.Fact>, +v: Nat, e: {D.removal(xs, v) == T.Permit{} : T.Decision}) -> {D.last_admin(xs, v) == False{} : Bool}:
  la_pick(D.last_admin(xs, v), Ox.gate_inv(F.flag(xs, T.KnownUser{}, v), Bool.pick(T.Decision, D.last_admin(xs, v), T.Reject{T.LastAdmin{}}, T.Permit{}), T.Invalid{}, e))
