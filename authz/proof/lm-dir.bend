import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/roles.bend as Roles
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./lm-gw.bend as LG

def max_lub(n: Nat, a: Nat, b: Nat, ea: {Nat.is_ge(n, a) == True{} : Bool}, eb: {Nat.is_ge(n, b) == True{} : Bool}) -> {Nat.is_ge(n, Nat.max(a, b)) == True{} : Bool}:
  match n a b:
    case _ 0n _:
      eb
    case _ 1n+ap 0n:
      ea
    case 0n 1n+ap 1n+bp:
      L.absurd_ft({False{} == True{} : Bool}, ea)
    case 1n+np 1n+ap 1n+bp:
      max_lub(np, ap, bp, ea, eb)

def max_mono(+a1: Nat, +a2: Nat, +b1: Nat, +b2: Nat, ea: {Nat.is_ge(a2, a1) == True{} : Bool}, eb: {Nat.is_ge(b2, b1) == True{} : Bool}) -> {Nat.is_ge(Nat.max(a2, b2), Nat.max(a1, b1)) == True{} : Bool}:
  max_lub(Nat.max(a2, b2), a1, b1, N.ge_trans(Nat.max(a2, b2), a2, a1, Nat.max_ge_l(a2, b2), ea), N.ge_trans(Nat.max(a2, b2), b2, b1, Nat.max_ge_r(a2, b2), eb))

def pk_mono(m1: Bool, m2: Bool, x: Bool, y: Bool, z: Bool, +v: Nat, f: {m1 == True{} : Bool} -> {m2 == True{} : Bool}) -> {Nat.is_ge(Bool.pick(Nat, x && (y || (z && m2)), v, 0n), Bool.pick(Nat, x && (y || (z && m1)), v, 0n)) == True{} : Bool}:
  match m1:
    case True{}:
      %Equal.sym(Bool, m2, True{}, f({==})) : {Nat.is_ge(Bool.pick(Nat, x && (y || (z && _)), v, 0n), Bool.pick(Nat, x && (y || (z && True{})), v, 0n)) == True{} : Bool}
      Nat.ge_refl(Bool.pick(Nat, x && (y || (z && True{})), v, 0n))
    case False{}:
      match x y z:
        case False{} _ _:
          {==}
        case True{} True{} _:
          Nat.ge_refl(v)
        case True{} False{} False{}:
          {==}
        case True{} False{} True{}:
          N.ge_zero(Bool.pick(Nat, m2, v, 0n))

# More group members never lower a direct grant.
def d_up(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +id: Nat, +fr: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}) -> {Nat.is_ge(Roles.direct(scan, ys, u, id), Roles.direct(scan, xs, u, id)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      max_mono(Bool.pick(Nat, Nat.is_eq(o, id) && ((Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(xs, s, u))), v, 0n), Bool.pick(Nat, Nat.is_eq(o, id) && ((Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(ys, s, u))), v, 0n), Roles.direct(t, xs, u, id), Roles.direct(t, ys, u, id), pk_mono(Sub.member(xs, s, u), Sub.member(ys, s, u), Nat.is_eq(o, id), Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u), Nat.is_eq(F.relation_code(r), 15n), v, x => LG.mem_up(xs, ys, s, u, fr, len, x)), d_up(t, xs, ys, u, id, fr, len))

def mz(b: Bool, -y: Bool, -w: Bool, -v: Nat, -d: Nat) -> {Nat.max(Bool.pick(Nat, b && ((False{} && y) || (False{} && w)), v, 0n), d) == d : Nat}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}

def dp(IN: Bool, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +PT: List<&2, T.Fact>, -t: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +u: Nat, +id: Nat, ein: {Sub.nat_member([14n, 15n], F.relation_code(r)) == IN : Bool}, ih: {Roles.direct(PT, L0, u, id) == Roles.direct(t, L0, u, id) : Nat}) -> {Roles.direct(List.filter.put(T.Fact, T.Fact{r, o, s, v}, PT, IN), L0, u, id) == Roles.direct(T.Fact{r, o, s, v} <> t, L0, u, id) : Nat}:
  match IN:
    case True{}:
      %ih : {Nat.max(Bool.pick(Nat, Nat.is_eq(o, id) && ((Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(L0, s, u))), v, 0n), Roles.direct(PT, L0, u, id)) == Nat.max(Bool.pick(Nat, Nat.is_eq(o, id) && ((Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(L0, s, u))), v, 0n), _) : Nat}
      {==}
    case False{}:
      +ein2 = ein
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 14n), False{}, TF.off_k([14n, 15n], r, 14n, Nat.is_eq(F.relation_code(r), 14n), {==}, ein2, {==})) : {Roles.direct(PT, L0, u, id) == Nat.max(Bool.pick(Nat, Nat.is_eq(o, id) && ((_ && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(L0, s, u))), v, 0n), Roles.direct(t, L0, u, id)) : Nat}
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 15n), False{}, TF.off_k([14n, 15n], r, 15n, Nat.is_eq(F.relation_code(r), 15n), {==}, ein2, {==})) : {Roles.direct(PT, L0, u, id) == Nat.max(Bool.pick(Nat, Nat.is_eq(o, id) && ((False{} && Nat.is_eq(s, u)) || (_ && Sub.member(L0, s, u))), v, 0n), Roles.direct(t, L0, u, id)) : Nat}
      %Equal.sym(Nat, Nat.max(Bool.pick(Nat, Nat.is_eq(o, id) && ((False{} && Nat.is_eq(s, u)) || (False{} && Sub.member(L0, s, u))), v, 0n), Roles.direct(t, L0, u, id)), Roles.direct(t, L0, u, id), mz(Nat.is_eq(o, id), Nat.is_eq(s, u), Sub.member(L0, s, u), v, Roles.direct(t, L0, u, id))) : {Roles.direct(PT, L0, u, id) == _ : Nat}
      ih

def d_pj(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +u: Nat, +id: Nat) -> {Roles.direct(P.proj([14n, 15n], scan), L0, u, id) == Roles.direct(scan, L0, u, id) : Nat}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      dp(Sub.nat_member([14n, 15n], F.relation_code(r)), r, o, s, v, P.proj([14n, 15n], t), t, L0, u, id, {==}, d_pj(t, L0, u, id))

# Direct grants read only grant facts of the scanned list.
def d_eq(+S1: List<&2, T.Fact>, +S2: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +u: Nat, +id: Nat, fr: {P.proj([14n, 15n], S1) == P.proj([14n, 15n], S2) : List<&2, T.Fact>}) -> {Roles.direct(S1, L0, u, id) == Roles.direct(S2, L0, u, id) : Nat}:
  %d_pj(S1, L0, u, id) : {_ == Roles.direct(S2, L0, u, id) : Nat}
  %Equal.sym(List<&2, T.Fact>, P.proj([14n, 15n], S1), P.proj([14n, 15n], S2), fr) : {Roles.direct(_, L0, u, id) == Roles.direct(S2, L0, u, id) : Nat}
  d_pj(S2, L0, u, id)
