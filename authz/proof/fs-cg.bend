import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anon
import ../kernel/views.bend as V
import ../kernel/admission.bend as Adm
import ../laws/intent-admission.bend as IA
import ./logic.bend as L
import ./inv-rank.bend as IR
import ./inv-rank-use.bend as IRU
import ./nat.bend as N

def allt(pr4: Bool, ad: Bool, k2: Bool, g1: Bool) -> {pr4 || (ad && (k2 || g1)) == pr4 || (ad && (True{} && (g1 || (k2 && ad)))) : Bool}:
  match ad k2 g1:
    case True{} True{} True{}:
      {==}
    case True{} True{} False{}:
      {==}
    case True{} False{} True{}:
      {==}
    case True{} False{} False{}:
      {==}
    case False{} True{} True{}:
      {==}
    case False{} True{} False{}:
      {==}
    case False{} False{} True{}:
      {==}
    case False{} False{} False{}:
      {==}

def cgb(a: Bool, al: Bool, k2p: Bool, r1: Bool, r4: Bool, pr4: Bool, ad: Bool, k2: Bool, g1: Bool, g4: Bool, rel: {a == True{} : Bool} -> {g4 == pr4 : Bool}) -> {((((a && al) && k2p) && r1) && r4) && (pr4 || (ad && (k2 || g1))) == ((((a && r1) && r4) && al) && k2p) && (g4 || (ad && (al && (g1 || (k2 && ad))))) : Bool}:
  match a al k2p r1 r4:
    case True{} True{} True{} True{} True{}:
      %Equal.sym(Bool, g4, pr4, rel({==})) : {pr4 || (ad && (k2 || g1)) == _ || (ad && (True{} && (g1 || (k2 && ad)))) : Bool}
      allt(pr4, ad, k2, g1)
    case True{} True{} True{} True{} False{}:
      {==}
    case True{} True{} True{} False{} True{}:
      {==}
    case True{} True{} True{} False{} False{}:
      {==}
    case True{} True{} False{} True{} True{}:
      {==}
    case True{} True{} False{} True{} False{}:
      {==}
    case True{} True{} False{} False{} True{}:
      {==}
    case True{} True{} False{} False{} False{}:
      {==}
    case True{} False{} True{} True{} True{}:
      {==}
    case True{} False{} True{} True{} False{}:
      {==}
    case True{} False{} True{} False{} True{}:
      {==}
    case True{} False{} True{} False{} False{}:
      {==}
    case True{} False{} False{} True{} True{}:
      {==}
    case True{} False{} False{} True{} False{}:
      {==}
    case True{} False{} False{} False{} True{}:
      {==}
    case True{} False{} False{} False{} False{}:
      {==}
    case False{} True{} True{} True{} True{}:
      {==}
    case False{} True{} True{} True{} False{}:
      {==}
    case False{} True{} True{} False{} True{}:
      {==}
    case False{} True{} True{} False{} False{}:
      {==}
    case False{} True{} False{} True{} True{}:
      {==}
    case False{} True{} False{} True{} False{}:
      {==}
    case False{} True{} False{} False{} True{}:
      {==}
    case False{} True{} False{} False{} False{}:
      {==}
    case False{} False{} True{} True{} True{}:
      {==}
    case False{} False{} True{} True{} False{}:
      {==}
    case False{} False{} True{} False{} True{}:
      {==}
    case False{} False{} True{} False{} False{}:
      {==}
    case False{} False{} False{} True{} True{}:
      {==}
    case False{} False{} False{} True{} False{}:
      {==}
    case False{} False{} False{} False{} True{}:
      {==}
    case False{} False{} False{} False{} False{}:
      {==}

def geq(x: Nat, n: Nat, le: {Nat.is_le(x, n) == True{} : Bool}) -> {Nat.is_ge(x, n) == Nat.is_eq(x, n) : Bool}:
  match x n:
    case 0n 0n:
      {==}
    case 0n 1n+m:
      {==}
    case 1n+a 0n:
      L.absurd_ft({True{} == False{} : Bool}, le)
    case 1n+a 1n+m:
      geq(a, m, le)

def max0(x: Nat) -> {Nat.max(x, 0n) == x : Nat}:
  match x:
    case 0n:
      {==}
    case 1n+p:
      {==}

def m4(pub: Nat, pr: Nat, le4: {Nat.is_le(pr, 4n) == True{} : Bool}, le1: {Nat.is_le(pub, 1n) == True{} : Bool}) -> {Nat.is_ge(Nat.max(pr, pub), 4n) == Nat.is_eq(pr, 4n) : Bool}:
  match pub pr:
    case 0n +x:
      %Equal.sym(Nat, Nat.max(x, 0n), x, max0(x)) : {Nat.is_ge(_, 4n) == Nat.is_eq(x, 4n) : Bool}
      geq(x, 4n, le4)
    case 1n+0n 0n:
      {==}
    case 1n+0n 1n+(+a):
      %Equal.sym(Nat, Nat.max(a, 0n), a, max0(a)) : {Nat.is_ge(1n+_, 4n) == Nat.is_eq(1n+a, 4n) : Bool}
      geq(1n+a, 4n, le4)
    case 1n+(1n+q) _:
      L.absurd_ft({Nat.is_ge(Nat.max(pr, 1n+(1n+q)), 4n) == Nat.is_eq(pr, 4n) : Bool}, le1)

def pub_le(c: Bool) -> {Nat.is_le(Bool.pick(Nat, c, 1n, 0n), 1n) == True{} : Bool}:
  match c:
    case True{}:
      {==}
    case False{}:
      {==}

def rl(+xs: List<&2, T.Fact>, +inv: Nat, +r: Nat, +ir: {IR.IR(xs) == True{} : Bool}, ea: {Sub.active(xs, inv) == True{} : Bool}) -> {Nat.is_ge(Anon.user_role(xs, inv, 0n, None{}, r), 4n) == Nat.is_eq(Roles.private_role(xs, inv, r), 4n) : Bool}:
  %Equal.sym(Bool, Sub.active(xs, inv), True{}, ea) : {Nat.is_ge(Bool.pick(Nat, _, Nat.max(Roles.private_role(xs, inv, r), Anon.public_role(xs, 0n, None{}, r)), 0n), 4n) == Nat.is_eq(Roles.private_role(xs, inv, r), 4n) : Bool}
  m4(Anon.public_role(xs, 0n, None{}, r), Roles.private_role(xs, inv, r), IRU.priv_le(xs, inv, r, ir), pub_le(Tree.alive(xs, r) && (Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || False{})))

def eq_iff(a: Bool, b: Bool, ab: {a == True{} : Bool} -> {b == True{} : Bool}, ba: {b == True{} : Bool} -> {a == True{} : Bool}) -> {a == b : Bool}:
  match a b:
    case True{} True{}: {==}
    case True{} False{}: L.absurd_ft({True{} == False{} : Bool}, ab({==}))
    case False{} True{}: L.absurd_ft({False{} == True{} : Bool}, ba({==}))
    case False{} False{}: {==}

def floor_ge4(+p: Nat, +b: Bool) -> {Nat.is_ge(Nat.max(p, Bool.pick(Nat, b, 1n, 0n)), 4n) == Nat.is_ge(p, 4n) : Bool}:
  eq_iff(Nat.is_ge(Nat.max(p, Bool.pick(Nat, b, 1n, 0n)), 4n), Nat.is_ge(p, 4n), h => IRU.ge4_max(p, b, h), h => N.ge_max_l(p, Bool.pick(Nat, b, 1n, 0n), 4n, h))

def compare(a: Bool, al: Bool, k: Bool, r1: Bool, r4: Bool, +pr: Bool, +admin: Bool, +space: Bool, +mg: Bool, eq: {a == True{} : Bool} -> {mg == pr : Bool}) -> {a && al && k && r1 && r4 && (pr || (admin && space)) == a && r1 && r4 && al && k && (mg || (admin && space)) : Bool}:
  match a al k r1 r4:
    case True{} True{} True{} True{} True{}:
      %Equal.sym(Bool, mg, pr, eq({==})) : {pr || (admin && space) == _ || (admin && space) : Bool}
      {==}
    case True{} True{} True{} True{} False{}: {==}
    case True{} True{} True{} False{} True{}: {==}
    case True{} True{} True{} False{} False{}: {==}
    case True{} True{} False{} True{} True{}: {==}
    case True{} True{} False{} True{} False{}: {==}
    case True{} True{} False{} False{} True{}: {==}
    case True{} True{} False{} False{} False{}: {==}
    case True{} False{} True{} True{} True{}: {==}
    case True{} False{} True{} True{} False{}: {==}
    case True{} False{} True{} False{} True{}: {==}
    case True{} False{} True{} False{} False{}: {==}
    case True{} False{} False{} True{} True{}: {==}
    case True{} False{} False{} True{} False{}: {==}
    case True{} False{} False{} False{} True{}: {==}
    case True{} False{} False{} False{} False{}: {==}
    case False{} True{} True{} True{} True{}: {==}
    case False{} True{} True{} True{} False{}: {==}
    case False{} True{} True{} False{} True{}: {==}
    case False{} True{} True{} False{} False{}: {==}
    case False{} True{} False{} True{} True{}: {==}
    case False{} True{} False{} True{} False{}: {==}
    case False{} True{} False{} False{} True{}: {==}
    case False{} True{} False{} False{} False{}: {==}
    case False{} False{} True{} True{} True{}: {==}
    case False{} False{} True{} True{} False{}: {==}
    case False{} False{} True{} False{} True{}: {==}
    case False{} False{} True{} False{} False{}: {==}
    case False{} False{} False{} True{} True{}: {==}
    case False{} False{} False{} True{} False{}: {==}
    case False{} False{} False{} False{} True{}: {==}
    case False{} False{} False{} False{} False{}: {==}

# The kernel's invitation authority is the intended one.
def cg_eq(+xs: List<&2, T.Fact>, +inv: Nat, +r: Nat, +rank: Nat, +ir: {IR.IR(xs) == True{} : Bool}) -> {Adm.can_give(xs, inv, r, rank) == IA.grant_allowed(xs, inv, r, rank) : Bool}:
  compare(Sub.active(xs, inv), Tree.alive(xs, r), Nat.is_ge(Tree.node_kind(xs, r), 2n), Nat.is_ge(rank, 1n), Nat.is_le(rank, 4n), Nat.is_eq(Roles.private_role(xs, inv, r), 4n), Sub.admin(xs, inv), Nat.is_eq(Tree.node_kind(xs, r), 2n), V.can(xs, T.Request{T.User{inv}, 0n, None{}}, T.Manage{}, r), x => Equal.trans(Bool, V.can(xs, T.Request{T.User{inv}, 0n, None{}}, T.Manage{}, r), Nat.is_ge(Anon.user_role(xs, inv, 0n, None{}, r), 4n), Nat.is_eq(Roles.private_role(xs, inv, r), 4n), floor_ge4(Anon.user_role(xs, inv, 0n, None{}, r), Sub.admin(xs, inv) && Tree.alive(xs, r)), rl(xs, inv, r, ir, x)))
