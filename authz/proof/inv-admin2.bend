import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/delegation.bend as D
import ../kernel/commands.bend as C
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./has.bend as H
import ./proj.bend as P
import ./inv-admin.bend as IA

# A named admin: an active user holding the admin flag.
def AX(+xs: List<&2, T.Fact>) -> Type:
  &o: Nat -> {Sub.admin(xs, o) == True{} : Bool}

def ax_fact(+xs: List<&2, T.Fact>, z: {IA.alla(P.proj(IA.zcodes(), xs)) == True{} : Bool}, h: T.Fact, m: {F.has(xs, h) == True{} : Bool}, a: {IA.isadm(h) && Sub.active(xs, IA.aobj(h)) == True{} : Bool}) -> AX(xs):
  match h:
    case T.Fact{+r, +o, +s, +v}:
      +a2 = a
      (o, Ox.and_true(Sub.active(xs, o), F.flag(xs, T.Admin{}, o), L.and_r(F.same_relation(r, T.Admin{}), Sub.active(xs, o), a2), IA.adm_zero(xs, r, o, s, v, z, m, L.and_l(F.same_relation(r, T.Admin{}), Sub.active(xs, o), a2))))

def ax_aw(+xs: List<&2, T.Fact>, z: {IA.alla(P.proj(IA.zcodes(), xs)) == True{} : Bool}, w: IA.AW(xs, xs)) -> AX(xs):
  match w:
    case (+h, p):
      match p:
        case (m, a):
          ax_fact(xs, z, h, m, a)

def ax_of(+xs: List<&2, T.Fact>, +iv: {IA.IA(xs) == True{} : Bool}) -> AX(xs):
  ax_aw(xs, L.and_r(S.has_admin(xs, xs), IA.alla(P.proj(IA.zcodes(), xs)), iv), IA.ha_wit(xs, xs, L.and_l(S.has_admin(xs, xs), IA.alla(P.proj(IA.zcodes(), xs)), iv)))

def ax_ha(+ys: List<&2, T.Fact>, w: AX(ys)) -> {S.has_admin(ys, ys) == True{} : Bool}:
  match w:
    case (+o, e):
      +e2 : {Sub.admin(ys, o) == True{} : Bool} = e
      IA.ha_intro(ys, ys, o, L.and_r(Sub.active(ys, o), F.flag(ys, T.Admin{}, o), e2), L.and_l(Sub.active(ys, o), F.flag(ys, T.Admin{}, o), e2))
