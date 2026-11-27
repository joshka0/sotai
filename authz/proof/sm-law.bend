import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/replay.bend as Replay
import ../laws/support.bend as S
import ../laws/tree-restrictions.bend as TreeLaws
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./space-creator.bend as SC
import ./ts-lib.bend as TS
import ./ts-reach.bend as TR
import ./sm-walk.bend as SW

def z4(-G: Type, e: {0n == 4n : Nat}) -> G:
  L.absurd(G, Equal.cong(Nat, Bool, x => Nat.is_eq(x, 0n), 0n, 4n, e))

def max_z(a: Nat) -> {Nat.max(a, 0n) == a : Nat}:
  match a:
    case 0n:
      {==}
    case 1n+p:
      {==}

def a4(+a: Nat, m: {Nat.max(a, 0n) == 4n : Nat}) -> {Nat.is_eq(a, 4n) == True{} : Bool}:
  %max_z(a) : {Nat.is_eq(_, 4n) == True{} : Bool}
  %Equal.sym(Nat, Nat.max(a, 0n), 4n, m) : {Nat.is_eq(_, 4n) == True{} : Bool}
  {==}

def m4b(c: Bool, +a: Nat, b: Bool, ec: {Nat.is_eq(a, 4n) == c : Bool}, m: {Nat.max(a, Bool.pick(Nat, b && c, 4n, 0n)) == 4n : Nat}) -> {Nat.is_eq(a, 4n) == True{} : Bool}:
  match c b:
    case True{} _:
      ec
    case False{} True{}:
      L.clash({Nat.is_eq(a, 4n) == True{} : Bool}, Nat.is_eq(a, 4n), a4(a, m), ec)
    case False{} False{}:
      L.clash({Nat.is_eq(a, 4n) == True{} : Bool}, Nat.is_eq(a, 4n), a4(a, m), ec)

def tr_m(+xs: List<&2, T.Fact>, +u: Nat, +space: Nat, so: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, space) == space : Nat}, m: {Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, space), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, space), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, space)), 4n), 4n, 0n)) == 4n : Nat}) -> {Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, space), Bool.pick(Nat, Nat.is_gt(space, 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, space), 4n), 4n, 0n)) == 4n : Nat}:
  %so : {Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, space), Bool.pick(Nat, Nat.is_gt(_, 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, _), 4n), 4n, 0n)) == 4n : Nat}
  m

def mgr(c: Bool, +xs: List<&2, T.Fact>, +u: Nat, +space: Nat, ec: {Sub.active(xs, u) && Tree.alive(xs, space) == c : Bool}, m: {Bool.pick(Nat, c, Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, space), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, space), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, space)), 4n), 4n, 0n)), 0n) == 4n : Nat}, so: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, space) == space : Nat}) -> {Sub.active(xs, u) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, space), 4n) == True{} : Bool}:
  match c:
    case True{}:
      Ox.and_true(Sub.active(xs, u), Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, space), 4n), L.and_l(Sub.active(xs, u), Tree.alive(xs, space), ec), m4b(Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, space), 4n), Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, space), Nat.is_gt(space, 0n), {==}, tr_m(xs, u, space, so, m)))
    case False{}:
      z4({Sub.active(xs, u) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, space), 4n) == True{} : Bool}, m)

def ep(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +space: Nat, act: {Sub.active(xs, u) == True{} : Bool}, al: {Tree.alive(xs, r) == True{} : Bool}, sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r) == space : Nat}, gz: {Nat.is_gt(space, 0n) == True{} : Bool}, i4: {Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, space), 4n) == True{} : Bool}) -> {Nat.is_ge(Roles.private_role(xs, u, r), 4n) == True{} : Bool}:
  %Equal.sym(Bool, Sub.active(xs, u), True{}, act) : {Nat.is_ge(Bool.pick(Nat, _ && Tree.alive(xs, r), Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), 4n, 0n)), 0n), 4n) == True{} : Bool}
  %Equal.sym(Bool, Tree.alive(xs, r), True{}, al) : {Nat.is_ge(Bool.pick(Nat, True{} && _, Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), 4n, 0n)), 0n), 4n) == True{} : Bool}
  %Equal.sym(Nat, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space, sr) : {Nat.is_ge(Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), Bool.pick(Nat, Nat.is_gt(_, 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, _), 4n), 4n, 0n)), 4n) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_gt(space, 0n), True{}, gz) : {Nat.is_ge(Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), Bool.pick(Nat, _ && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, space), 4n), 4n, 0n)), 4n) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, space), 4n), True{}, i4) : {Nat.is_ge(Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), Bool.pick(Nat, True{} && _, 4n, 0n)), 4n) == True{} : Bool}
  N.ge_max_r(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), 4n, 4n, {==})

def k2_of(+xs: List<&2, T.Fact>, +space: Nat, e: {Tree.node_kind(xs, space) == 2n : Nat}) -> {Nat.is_eq(Tree.node_kind(xs, space), 2n) == True{} : Bool}:
  %Equal.sym(Nat, Tree.node_kind(xs, space), 2n, e) : {Nat.is_eq(_, 2n) == True{} : Bool}
  {==}

def gz_of(+xs: List<&2, T.Fact>, space: Nat, e: {Nat.is_eq(Tree.node_kind(xs, space), 2n) == True{} : Bool}) -> {Nat.is_gt(space, 0n) == True{} : Bool}:
  match space:
    case 0n:
      L.absurd_ft({Nat.is_gt(0n, 0n) == True{} : Bool}, e)
    case 1n+k:
      {==}

def TreeLaws.space_manager_crosses_restriction(s, valid, u, space, r, space_kind, manager, below, alive):
  +sk = k2_of(Replay.snapshot(s), space, space_kind)
  +mg = mgr(Sub.active(Replay.snapshot(s), u) && Tree.alive(Replay.snapshot(s), space), Replay.snapshot(s), u, space, {==}, manager, SW.so_self(List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), space, sk))
  +act = L.and_l(Sub.active(Replay.snapshot(s), u), Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), u, space), 4n), mg)
  +gz = gz_of(Replay.snapshot(s), space, sk)
  SC.can_ge(Replay.snapshot(s), u, r, act, ep(Replay.snapshot(s), u, r, space, act, alive, SW.so_eq(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), space, r, below, sk, gz, TR.reach(s, valid)), gz, L.and_r(Sub.active(Replay.snapshot(s), u), Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), u, space), 4n), mg)))
