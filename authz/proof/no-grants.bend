import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../laws/support.bend as S
import ./logic.bend as L

def zstep(c: Bool, ne: Bool, +w: Nat, -D: Nat, e1: {Bool.not(c) == True{} : Bool}, e2: {D == 0n : Nat}) -> {Nat.max(Bool.pick(Nat, ne && c, w, 0n), D) == 0n : Nat}:
  match c ne:
    case True{} _:
      L.absurd_ft({Nat.max(Bool.pick(Nat, ne && True{}, w, 0n), D) == 0n : Nat}, e1)
    case False{} True{}:
      e2
    case False{} False{}:
      e2

# Without user or group grants the direct role is zero everywhere.
def direct_zero(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, e: {S.no_grants(scan, xs, u) == True{} : Bool}) -> {Roles.direct(scan, xs, u, id) == 0n : Nat}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +t, +w} <> +rest:
      +h = e
      zstep((Nat.is_eq(F.relation_code(r), F.relation_code(T.GrantUser{})) && Nat.is_eq(t, u)) || (Nat.is_eq(F.relation_code(r), F.relation_code(T.GrantGroup{})) && Sub.member(xs, t, u)), Nat.is_eq(o, id), w, Roles.direct(rest, xs, u, id), L.and_l(Bool.not((Nat.is_eq(F.relation_code(r), F.relation_code(T.GrantUser{})) && Nat.is_eq(t, u)) || (Nat.is_eq(F.relation_code(r), F.relation_code(T.GrantGroup{})) && Sub.member(xs, t, u))), S.no_grants(rest, xs, u), h), direct_zero(rest, xs, u, id, L.and_r(Bool.not((Nat.is_eq(F.relation_code(r), F.relation_code(T.GrantUser{})) && Nat.is_eq(t, u)) || (Nat.is_eq(F.relation_code(r), F.relation_code(T.GrantGroup{})) && Sub.member(xs, t, u))), S.no_grants(rest, xs, u), h)))

def izstep(C: Bool, -D: Nat, -IR: Nat, e1: {D == 0n : Nat}, e2: {IR == 0n : Nat}) -> {Nat.max(D, Bool.pick(Unit -> Nat, C, x => 0n, x => IR)(Unit{})) == 0n : Nat}:
  match C:
    case True{}:
      %Equal.sym(Nat, D, 0n, e1) : {Nat.max(_, 0n) == 0n : Nat}
      {==}
    case False{}:
      %Equal.sym(Nat, D, 0n, e1) : {Nat.max(_, IR) == 0n : Nat}
      e2

def inherited_zero(fuel: Nat, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, +e: {S.no_grants(xs, xs, u) == True{} : Bool}) -> {Roles.inherited(fuel, xs, u, id) == 0n : Nat}:
  match fuel:
    case 0n:
      {==}
    case 1n+(+p):
      izstep(Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), Roles.direct(xs, xs, u, id), Roles.inherited(p, xs, u, Tree.parent(xs, id)), direct_zero(xs, xs, u, id, e), inherited_zero(p, xs, u, Tree.parent(xs, id), e))

def pz(A: Bool, B: Bool, -I1: Nat, -I2: Nat, e1: {I1 == 0n : Nat}, e2: {I2 == 0n : Nat}) -> {Bool.pick(Nat, A, Nat.max(I1, Bool.pick(Nat, B && Nat.is_eq(I2, 4n), 4n, 0n)), 0n) == 0n : Nat}:
  match A B:
    case True{} True{}:
      %Equal.sym(Nat, I1, 0n, e1) : {Nat.max(_, Bool.pick(Nat, Nat.is_eq(I2, 4n), 4n, 0n)) == 0n : Nat}
      %Equal.sym(Nat, I2, 0n, e2) : {Nat.max(0n, Bool.pick(Nat, Nat.is_eq(_, 4n), 4n, 0n)) == 0n : Nat}
      {==}
    case True{} False{}:
      %Equal.sym(Nat, I1, 0n, e1) : {Nat.max(_, 0n) == 0n : Nat}
      {==}
    case False{} _:
      {==}

# Without grants a user's private role is zero.
def private_zero(+xs: List<&2, T.Fact>, +u: Nat, +id: Nat, +e: {S.no_grants(xs, xs, u) == True{} : Bool}) -> {Roles.private_role(xs, u, id) == 0n : Nat}:
  pz(Sub.active(xs, u) && Tree.alive(xs, id), Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, id), 0n), Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, id), Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, id)), inherited_zero(1n+List.length(&2, T.Fact, xs), xs, u, id, e), inherited_zero(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, id), e))
