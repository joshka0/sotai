import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anon
import ../kernel/views.bend as V
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./facts-lib.bend as FL
import ./ap-lib.bend as AP
import ./inv-rank.bend as IR
import ./lm-gw.bend as LG
import ./lm-dir.bend as LD
import ./lm-inh.bend as LI
import ./lm-sp.bend as LS
import ./lm-role.bend as LR

def pp_up(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +r: Nat, +frPR: {P.proj([16n, 17n], ys) == P.proj([16n, 17n], xs) : List<&2, T.Fact>}, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}, e: {Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || False{} == True{} : Bool}) -> {Anon.public_path(1n+List.length(&2, T.Fact, ys), ys, r) || False{} == True{} : Bool}:
  FL.or_elim(Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, r), False{}, {Anon.public_path(1n+List.length(&2, T.Fact, ys), ys, r) || False{} == True{} : Bool}, e, x => L.or_true_l(Anon.public_path(1n+List.length(&2, T.Fact, ys), ys, r), False{}, LS.pp_fuel(1n+List.length(&2, T.Fact, xs), 1n+List.length(&2, T.Fact, ys), ys, r, len, LI.tr_b(Anon.public_path(1n+List.length(&2, T.Fact, xs), ys, r), Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, r), LS.pp_eqF(1n+List.length(&2, T.Fact, xs), ys, xs, r, frPR, frT), x))), y => L.absurd_ft({Anon.public_path(1n+List.length(&2, T.Fact, ys), ys, r) || False{} == True{} : Bool}, y))

# Unrelated facts never lower a public role.
def pub_up(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +r: Nat, +frPR: {P.proj([16n, 17n], ys) == P.proj([16n, 17n], xs) : List<&2, T.Fact>}, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}) -> {Nat.is_ge(Anon.public_role(ys, 0n, None{}, r), Anon.public_role(xs, 0n, None{}, r)) == True{} : Bool}:
  LR.prc(Tree.alive(xs, r) && (Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || False{}), Tree.alive(ys, r) && (Anon.public_path(1n+List.length(&2, T.Fact, ys), ys, r) || False{}), 1n, 1n, +h => Ox.and_true(Tree.alive(ys, r), Anon.public_path(1n+List.length(&2, T.Fact, ys), ys, r) || False{}, LR.alive_up(xs, ys, r, frT, len, L.and_l(Tree.alive(xs, r), Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || False{}, h)), pp_up(xs, ys, r, frPR, frT, len, L.and_r(Tree.alive(xs, r), Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || False{}, h))), {==})

# Unrelated facts never lower a person's role.
def ur_up(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +r: Nat, +frG: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fr14: {P.proj([14n, 15n], ys) == P.proj([14n, 15n], xs) : List<&2, T.Fact>}, +frR: {P.proj([16n], ys) == P.proj([16n], xs) : List<&2, T.Fact>}, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}, +frPR: {P.proj([16n, 17n], ys) == P.proj([16n, 17n], xs) : List<&2, T.Fact>}, +ir: {IR.IR(ys) == True{} : Bool}) -> {Nat.is_ge(Anon.user_role(ys, u, 0n, None{}, r), Anon.user_role(xs, u, 0n, None{}, r)) == True{} : Bool}:
  LR.prc(Sub.active(xs, u), Sub.active(ys, u), Nat.max(Roles.private_role(xs, u, r), Anon.public_role(xs, 0n, None{}, r)), Nat.max(Roles.private_role(ys, u, r), Anon.public_role(ys, 0n, None{}, r)), h => LI.tr_b(Sub.active(ys, u), Sub.active(xs, u), LG.act_eq(ys, xs, u, frG), h), LD.max_mono(Roles.private_role(xs, u, r), Roles.private_role(ys, u, r), Anon.public_role(xs, 0n, None{}, r), Anon.public_role(ys, 0n, None{}, r), LR.pr_up(xs, ys, u, r, frG, fr14, frR, frT, len, ir), pub_up(xs, ys, r, frPR, frT, len)))

def kad(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +r: Nat, +frG: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +frA: {P.proj([2n], ys) == P.proj([2n], xs) : List<&2, T.Fact>}, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}) -> {Nat.is_eq(Tree.node_kind(ys, r), 2n) && Sub.admin(ys, u) == Nat.is_eq(Tree.node_kind(xs, r), 2n) && Sub.admin(xs, u) : Bool}:
  %Equal.sym(Nat, Tree.node_kind(ys, r), Tree.node_kind(xs, r), AP.kd_eq(ys, xs, r, frT)) : {Nat.is_eq(_, 2n) && Sub.admin(ys, u) == Nat.is_eq(Tree.node_kind(xs, r), 2n) && Sub.admin(xs, u) : Bool}
  %Equal.sym(Bool, Sub.active(ys, u), Sub.active(xs, u), LG.act_eq(ys, xs, u, frG)) : {Nat.is_eq(Tree.node_kind(xs, r), 2n) && (_ && F.has(ys, T.Fact{T.Admin{}, u, 0n, 0n})) == Nat.is_eq(Tree.node_kind(xs, r), 2n) && Sub.admin(xs, u) : Bool}
  %Equal.sym(Bool, F.has(ys, T.Fact{T.Admin{}, u, 0n, 0n}), F.has(xs, T.Fact{T.Admin{}, u, 0n, 0n}), LG.has_eq([2n], ys, xs, T.Fact{T.Admin{}, u, 0n, 0n}, {==}, frA)) : {Nat.is_eq(Tree.node_kind(xs, r), 2n) && (Sub.active(xs, u) && _) == Nat.is_eq(Tree.node_kind(xs, r), 2n) && Sub.admin(xs, u) : Bool}
  {==}

def vh(ax: Bool, +ay: Bool, +cx: Bool, +cy: Bool, +dx: Bool, +dy: Bool, ia: {ax == True{} : Bool} -> {ay == True{} : Bool}, ic: {cx == True{} : Bool} -> {cy == True{} : Bool}, id: {dx == True{} : Bool} -> {dy == True{} : Bool}, e: {ax && (cx || dx) == True{} : Bool}) -> {ay && (cy || dy) == True{} : Bool}:
  match ax:
    case True{}:
      Ox.and_true(ay, cy || dy, ia({==}), FL.or_elim(cx, dx, {cy || dy == True{} : Bool}, e, x => L.or_true_l(cy, dy, ic(x)), y => L.or_true_r2(cy, dy, id(y))))
    case False{}:
      L.absurd_ft({ay && (cy || dy) == True{} : Bool}, e)

def admin_eq(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +frG: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +frA: {P.proj([2n], ys) == P.proj([2n], xs) : List<&2, T.Fact>}) -> {Sub.admin(ys, u) == Sub.admin(xs, u) : Bool}:
  %Equal.sym(Bool, Sub.active(ys, u), Sub.active(xs, u), LG.act_eq(ys, xs, u, frG)) : {(_ && F.has(ys, T.Fact{T.Admin{}, u, 0n, 0n})) == Sub.admin(xs, u) : Bool}
  %Equal.sym(Bool, F.has(ys, T.Fact{T.Admin{}, u, 0n, 0n}), F.has(xs, T.Fact{T.Admin{}, u, 0n, 0n}), LG.has_eq([2n], ys, xs, T.Fact{T.Admin{}, u, 0n, 0n}, {==}, frA)) : {(Sub.active(xs, u) && _) == Sub.admin(xs, u) : Bool}
  {==}

# Unrelated facts never hide a resource from a person.
def vis_up(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +r: Nat, +frG: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fr14: {P.proj([14n, 15n], ys) == P.proj([14n, 15n], xs) : List<&2, T.Fact>}, +frR: {P.proj([16n], ys) == P.proj([16n], xs) : List<&2, T.Fact>}, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}, +frPR: {P.proj([16n, 17n], ys) == P.proj([16n, 17n], xs) : List<&2, T.Fact>}, +frA: {P.proj([2n], ys) == P.proj([2n], xs) : List<&2, T.Fact>}, +ir: {IR.IR(ys) == True{} : Bool}, e: {V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r) == True{} : Bool}) -> {V.visible(ys, T.Request{T.User{u}, 0n, None{}}, r) == True{} : Bool}:
  N.ge_trans(V.role(ys, T.Request{T.User{u}, 0n, None{}}, r), V.role(xs, T.Request{T.User{u}, 0n, None{}}, r), 1n, LD.max_mono(Anon.user_role(xs, u, 0n, None{}, r), Anon.user_role(ys, u, 0n, None{}, r), Bool.pick(Nat, Sub.admin(xs, u) && Tree.alive(xs, r), 1n, 0n), Bool.pick(Nat, Sub.admin(ys, u) && Tree.alive(ys, r), 1n, 0n), ur_up(xs, ys, u, r, frG, fr14, frR, frT, len, frPR, ir), LR.prc(Sub.admin(xs, u) && Tree.alive(xs, r), Sub.admin(ys, u) && Tree.alive(ys, r), 1n, 1n, +h => Ox.and_true(Sub.admin(ys, u), Tree.alive(ys, r), LI.tr_b(Sub.admin(ys, u), Sub.admin(xs, u), admin_eq(xs, ys, u, frG, frA), L.and_l(Sub.admin(xs, u), Tree.alive(xs, r), h)), LR.alive_up(xs, ys, r, frT, len, L.and_r(Sub.admin(xs, u), Tree.alive(xs, r), h))), {==})), e)
