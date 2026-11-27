import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ap-lib.bend as AP
import ./ap-lib2.bend as AP2
import ./outcomes.bend as Ox
import ./inv-rank.bend as IR
import ./inv-rank-use.bend as IRU
import ./lm-gw.bend as LG
import ./lm-dir.bend as LD
import ./lm-inh.bend as LI
import ./lm-sp.bend as LS

def eqn(x: Nat, n: Nat, ge: {Nat.is_ge(x, n) == True{} : Bool}, le: {Nat.is_le(x, n) == True{} : Bool}) -> {Nat.is_eq(x, n) == True{} : Bool}:
  match x n:
    case 0n 0n:
      {==}
    case 0n 1n+m:
      L.absurd_ft({False{} == True{} : Bool}, ge)
    case 1n+a 0n:
      L.absurd_ft({False{} == True{} : Bool}, le)
    case 1n+a 1n+m:
      eqn(a, m, ge, le)

def inh_yx(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +id: Nat, +frG: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fr14: {P.proj([14n, 15n], ys) == P.proj([14n, 15n], xs) : List<&2, T.Fact>}, +frR: {P.proj([16n], ys) == P.proj([16n], xs) : List<&2, T.Fact>}, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}) -> {Nat.is_ge(Roles.inherited(1n+List.length(&2, T.Fact, ys), ys, u, id), Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, id)) == True{} : Bool}:
  N.ge_trans(Roles.inherited(1n+List.length(&2, T.Fact, ys), ys, u, id), Roles.inherited(1n+List.length(&2, T.Fact, ys), xs, u, id), Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, id), LI.inh_up(1n+List.length(&2, T.Fact, ys), xs, ys, u, id, frG, fr14, frR, frT, len), LI.inh_fuel(1n+List.length(&2, T.Fact, xs), 1n+List.length(&2, T.Fact, ys), xs, u, id, len))

def sp_yx(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +r: Nat, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}, nz: {Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n) == True{} : Bool}) -> {Tree.space_of(1n+List.length(&2, T.Fact, ys), ys, r) == Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r) : Nat}:
  %Equal.sym(Nat, Tree.space_of(1n+List.length(&2, T.Fact, ys), ys, r), Tree.space_of(1n+List.length(&2, T.Fact, ys), xs, r), LS.so_eqF(1n+List.length(&2, T.Fact, ys), ys, xs, r, frT)) : {_ == Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r) : Nat}
  LS.so_fuel(1n+List.length(&2, T.Fact, xs), 1n+List.length(&2, T.Fact, ys), xs, r, len, nz)

def mg4(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +sp: Nat, +frG: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fr14: {P.proj([14n, 15n], ys) == P.proj([14n, 15n], xs) : List<&2, T.Fact>}, +frR: {P.proj([16n], ys) == P.proj([16n], xs) : List<&2, T.Fact>}, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}, ir: {IR.IR(ys) == True{} : Bool}, e4: {Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, sp), 4n) == True{} : Bool}) -> {Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, ys), ys, u, sp), 4n) == True{} : Bool}:
  eqn(Roles.inherited(1n+List.length(&2, T.Fact, ys), ys, u, sp), 4n, N.ge_trans(Roles.inherited(1n+List.length(&2, T.Fact, ys), ys, u, sp), Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, sp), 4n, inh_yx(xs, ys, u, sp, frG, fr14, frR, frT, len), LI.tr_ge(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, sp), 4n, 4n, N.eq_of_is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, sp), 4n, e4), {==})), IRU.inh_le(1n+List.length(&2, T.Fact, ys), ys, u, sp, ir))

def mgc(bX: Bool, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +r: Nat, +frG: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fr14: {P.proj([14n, 15n], ys) == P.proj([14n, 15n], xs) : List<&2, T.Fact>}, +frR: {P.proj([16n], ys) == P.proj([16n], xs) : List<&2, T.Fact>}, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}, ir: {IR.IR(ys) == True{} : Bool}, ebX: {Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n) == bX : Bool}) -> {Nat.is_ge(Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, ys), ys, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, ys), ys, u, Tree.space_of(1n+List.length(&2, T.Fact, ys), ys, r)), 4n), 4n, 0n), Bool.pick(Nat, bX, 4n, 0n)) == True{} : Bool}:
  match bX:
    case True{}:
      +eb = ebX
      %Equal.sym(Nat, Tree.space_of(1n+List.length(&2, T.Fact, ys), ys, r), Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), sp_yx(xs, ys, r, frT, len, L.and_l(Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n), Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), eb))) : {Nat.is_ge(Bool.pick(Nat, Nat.is_gt(_, 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, ys), ys, u, _), 4n), 4n, 0n), 4n) == True{} : Bool}
      %Equal.sym(Bool, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n), True{}, L.and_l(Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n), Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), eb)) : {Nat.is_ge(Bool.pick(Nat, _ && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, ys), ys, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), 4n, 0n), 4n) == True{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, ys), ys, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), True{}, mg4(xs, ys, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), frG, fr14, frR, frT, len, ir, L.and_r(Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n), Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), eb))) : {Nat.is_ge(Bool.pick(Nat, True{} && _, 4n, 0n), 4n) == True{} : Bool}
      {==}
    case False{}:
      N.ge_zero(Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, ys), ys, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, ys), ys, u, Tree.space_of(1n+List.length(&2, T.Fact, ys), ys, r)), 4n), 4n, 0n))

def prc(bx: Bool, by: Bool, +MX: Nat, +MY: Nat, imp: {bx == True{} : Bool} -> {by == True{} : Bool}, mm: {Nat.is_ge(MY, MX) == True{} : Bool}) -> {Nat.is_ge(Bool.pick(Nat, by, MY, 0n), Bool.pick(Nat, bx, MX, 0n)) == True{} : Bool}:
  match bx by:
    case False{} _:
      N.ge_zero(Bool.pick(Nat, by, MY, 0n))
    case True{} True{}:
      mm
    case True{} False{}:
      L.absurd_ft({Nat.is_ge(0n, MX) == True{} : Bool}, imp({==}))

def alive_up(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +r: Nat, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}, e: {Tree.alive(xs, r) == True{} : Bool}) -> {Tree.alive(ys, r) == True{} : Bool}:
  AP2.ap_mono(1n+List.length(&2, T.Fact, xs), 1n+List.length(&2, T.Fact, ys), ys, r, len, LI.tr_b(Tree.alive_path(1n+List.length(&2, T.Fact, xs), ys, r), Tree.alive_path(1n+List.length(&2, T.Fact, xs), xs, r), AP2.ap_eq(1n+List.length(&2, T.Fact, xs), ys, xs, r, frT), e))

# Unrelated facts never lower a private role.
def pr_up(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +r: Nat, +frG: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fr14: {P.proj([14n, 15n], ys) == P.proj([14n, 15n], xs) : List<&2, T.Fact>}, +frR: {P.proj([16n], ys) == P.proj([16n], xs) : List<&2, T.Fact>}, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}, +ir: {IR.IR(ys) == True{} : Bool}) -> {Nat.is_ge(Roles.private_role(ys, u, r), Roles.private_role(xs, u, r)) == True{} : Bool}:
  prc(Sub.active(xs, u) && Tree.alive(xs, r), Sub.active(ys, u) && Tree.alive(ys, r), Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), 4n, 0n)), Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, ys), ys, u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, ys), ys, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, ys), ys, u, Tree.space_of(1n+List.length(&2, T.Fact, ys), ys, r)), 4n), 4n, 0n)), +h => Ox.and_true(Sub.active(ys, u), Tree.alive(ys, r), LI.tr_b(Sub.active(ys, u), Sub.active(xs, u), LG.act_eq(ys, xs, u, frG), L.and_l(Sub.active(xs, u), Tree.alive(xs, r), h)), alive_up(xs, ys, r, frT, len, L.and_r(Sub.active(xs, u), Tree.alive(xs, r), h))), LD.max_mono(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), Roles.inherited(1n+List.length(&2, T.Fact, ys), ys, u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), 4n, 0n), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, ys), ys, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, ys), ys, u, Tree.space_of(1n+List.length(&2, T.Fact, ys), ys, r)), 4n), 4n, 0n), inh_yx(xs, ys, u, r, frG, fr14, frR, frT, len), mgc(Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), xs, ys, u, r, frG, fr14, frR, frT, len, ir, {==})))
