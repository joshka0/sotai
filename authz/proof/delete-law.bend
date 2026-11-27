import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/authority.bend as Auth
import ../kernel/views.bend as V
import ../kernel/mutations.bend as M
import ../laws/transition-effects.bend as Effects
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./facts-lib.bend as FL
import ./roles-basic.bend as RB
import ./dead.bend as Dead
import ./delete.bend as Del
import ./grant-recovery.bend as GR

def vt_inv(k: Bool, -x: T.Decision, e: {D.valid_then(k, x) == T.Permit{} : T.Decision}) -> {k == True{} : Bool}:
  match k:
    case True{}:
      {==}
    case False{}:
      O.rp_absurd({False{} == True{} : Bool}, T.Invalid{}, e)

# An accepted deletion names a live positive root.
def del_ok(+xs: List<&2, T.Fact>, actor: T.Actor, +root: Nat, -at: Nat, e: {C.decision(xs, actor, T.DeleteResource{root}, at) == T.Permit{} : T.Decision}) -> {Tree.alive(xs, root) && Nat.is_gt(root, 0n) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      vt_inv(Tree.alive(xs, root) && Nat.is_gt(root, 0n), Bool.pick(T.Decision, Nat.is_eq(Tree.node_kind(xs, root), 2n), D.require(V.admin_actor(xs, T.Person{u}) || Auth.can(xs, T.Person{u}, T.Manage{}, root)), Bool.pick(T.Decision, Auth.all_below(V.candidates(xs), xs, T.Person{u}, root, T.Read{}), D.require(Auth.all_below(V.candidates(xs), xs, T.Person{u}, root, T.Delete{})), T.Reject{T.NotFoundReason{}})), O.gate_inv(Sub.active(xs, u), Auth.delete(xs, T.Person{u}, root), T.Forbidden{}, e))
    case T.Token{+a}:
      vt_inv(Tree.alive(xs, root) && Nat.is_gt(root, 0n), Bool.pick(T.Decision, Nat.is_eq(Tree.node_kind(xs, root), 2n), D.require(V.admin_actor(xs, T.Token{a}) || Auth.can(xs, T.Token{a}, T.Manage{}, root)), Bool.pick(T.Decision, Auth.all_below(V.candidates(xs), xs, T.Token{a}, root, T.Read{}), D.require(Auth.all_below(V.candidates(xs), xs, T.Token{a}, root, T.Delete{})), T.Reject{T.NotFoundReason{}})), O.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), Auth.delete(xs, T.Token{a}, root), T.Forbidden{}, e))
    case T.Sync{}:
      O.rp_absurd({Tree.alive(xs, root) && Nat.is_gt(root, 0n) == True{} : Bool}, T.Forbidden{}, e)
    case T.SignIn{}:
      O.rp_absurd({Tree.alive(xs, root) && Nat.is_gt(root, 0n) == True{} : Bool}, T.Forbidden{}, e)

def anc0(n: Nat, -xs: List<&2, T.Fact>, root: Nat, e: {Nat.is_gt(root, 0n) == True{} : Bool}) -> {Tree.ancestor(n, xs, root, 0n) == False{} : Bool}:
  match n root:
    case 0n _:
      {==}
    case 1n+p 0n:
      L.absurd_ft({Tree.ancestor(1n+p, xs, 0n, 0n) == False{} : Bool}, e)
    case 1n+p 1n+q:
      {==}

def pf(bf: Bool, m: Maybe<&2, Nat>, -FF: Maybe<&2, Nat>, +n: Nat, -xs: List<&2, T.Fact>, +root: Nat, rp: {Nat.is_gt(root, 0n) == True{} : Bool}, anc: {Tree.ancestor(n, xs, root, F.number(Bool.pick(Maybe<&2, Nat>, bf, FF, m))) == True{} : Bool}) -> {bf || F.exists(m) == True{} : Bool}:
  match bf:
    case True{}:
      {==}
    case False{}:
      match m:
        case Some{x}:
          {==}
        case None{}:
          L.clash({False{} == True{} : Bool}, Tree.ancestor(n, xs, root, 0n), anc, anc0(n, xs, root, rp))

def kshape3(a: Bool, b: Bool, c: Bool, e: {Nat.is_gt(Bool.pick(Nat, a, 2n, Bool.pick(Nat, b, 3n, Bool.pick(Nat, c, 4n, 0n))), 0n) == True{} : Bool}) -> {(a || b) || c == True{} : Bool}:
  match a b c:
    case True{} _ _:
      {==}
    case False{} True{} _:
      {==}
    case False{} False{} True{}:
      {==}
    case False{} False{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)

def or3(a: Bool, -b: Bool, -c: Bool, e: {b || c == True{} : Bool}) -> {(a || b) || c == True{} : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      e

def kind_any(+xs: List<&2, T.Fact>, root: Nat, rp: {Nat.is_gt(root, 0n) == True{} : Bool}, al: {Tree.alive(xs, root) == True{} : Bool}) -> {(F.exists(F.field(xs, T.Space{}, root)) || F.exists(F.field(xs, T.Folder{}, root))) || F.exists(F.field(xs, T.Page{}, root)) == True{} : Bool}:
  match root:
    case 0n:
      L.absurd_ft({(F.exists(F.field(xs, T.Space{}, 0n)) || F.exists(F.field(xs, T.Folder{}, 0n))) || F.exists(F.field(xs, T.Page{}, 0n)) == True{} : Bool}, rp)
    case 1n+(+q):
      kshape3(F.exists(F.field(xs, T.Space{}, 1n+q)), F.exists(F.field(xs, T.Folder{}, 1n+q)), F.exists(F.field(xs, T.Page{}, 1n+q)), GR.kind_pos(xs, 1n+q, al))

def at_root(+xs: List<&2, T.Fact>, +root: Nat, +r: Nat, rp: {Nat.is_gt(root, 0n) == True{} : Bool}, al: {Tree.alive(xs, root) == True{} : Bool}, he: {Nat.is_eq(root, r) == True{} : Bool}) -> {(F.exists(F.field(xs, T.Space{}, r)) || F.exists(F.field(xs, T.Folder{}, r))) || F.exists(F.field(xs, T.Page{}, r)) == True{} : Bool}:
  %N.eq_of_is_eq(root, r, he) : {(F.exists(F.field(xs, T.Space{}, _)) || F.exists(F.field(xs, T.Folder{}, _))) || F.exists(F.field(xs, T.Page{}, _)) == True{} : Bool}
  kind_any(xs, root, rp, al)

# Every node below a live positive root carries a tree fact.
def tree_fact(+xs: List<&2, T.Fact>, +root: Nat, r: Nat, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, al: {Tree.alive(xs, root) == True{} : Bool}, b: {Tree.beneath(xs, root, r) == True{} : Bool}) -> {(F.exists(F.field(xs, T.Space{}, r)) || F.exists(F.field(xs, T.Folder{}, r))) || F.exists(F.field(xs, T.Page{}, r)) == True{} : Bool}:
  match r:
    case 0n:
      L.clash({(F.exists(F.field(xs, T.Space{}, 0n)) || F.exists(F.field(xs, T.Folder{}, 0n))) || F.exists(F.field(xs, T.Page{}, 0n)) == True{} : Bool}, Tree.ancestor(1n+List.length(&2, T.Fact, xs), xs, root, 0n), b, anc0(1n+List.length(&2, T.Fact, xs), xs, root, rp))
    case 1n+(+q):
      FL.or_elim(Nat.is_eq(root, 1n+q), Bool.pick(Unit -> Bool, Nat.is_eq(1n+q, 0n), u => False{}, u => Tree.ancestor(List.length(&2, T.Fact, xs), xs, root, Tree.parent(xs, 1n+q)))(Unit{}), {(F.exists(F.field(xs, T.Space{}, 1n+q)) || F.exists(F.field(xs, T.Folder{}, 1n+q))) || F.exists(F.field(xs, T.Page{}, 1n+q)) == True{} : Bool}, b, he => at_root(xs, root, 1n+q, rp, al, he), hn => or3(F.exists(F.field(xs, T.Space{}, 1n+q)), F.exists(F.field(xs, T.Folder{}, 1n+q)), F.exists(F.field(xs, T.Page{}, 1n+q)), pf(F.exists(F.field(xs, T.Folder{}, 1n+q)), F.field(xs, T.Page{}, 1n+q), F.field(xs, T.Folder{}, 1n+q), List.length(&2, T.Fact, xs), xs, root, rp, hn)))

def alive_dead(+ys: List<&2, T.Fact>, +r: Nat, e: {F.has(ys, T.Fact{T.Tombstone{}, r, 0n, 0n}) == True{} : Bool}) -> {Tree.alive(ys, r) == False{} : Bool}:
  %Equal.sym(Bool, F.has(ys, T.Fact{T.Tombstone{}, r, 0n, 0n}), True{}, e) : {Bool.and(Bool.and(Nat.is_gt(Tree.node_kind(ys, r), 0n), Bool.not(_)), Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(ys, r), 2n), u => True{}, u => Tree.alive_path(List.length(&2, T.Fact, ys), ys, Tree.parent(ys, r)))(Unit{})) == False{} : Bool}
  L.and_false_l(Nat.is_gt(Tree.node_kind(ys, r), 0n) && False{}, Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(ys, r), 2n), u => True{}, u => Tree.alive_path(List.length(&2, T.Fact, ys), ys, Tree.parent(ys, r)))(Unit{}), L.and_false_r(Nat.is_gt(Tree.node_kind(ys, r), 0n), False{}, {==}))

def Effects.deleted_subtree_is_unreadable(s, valid, at, actor, root, r, q, below, accepted):
  +ok = del_ok(Replay.snapshot(s), actor, root, at, O.dec_of_succ(s, actor, T.DeleteResource{root}, at, accepted))
  +bl = below
  RB.can_zero(Replay.snapshot(T.Event{s, actor, T.DeleteResource{root}, at}), q, T.Read{}, r, Dead.role_dead(Replay.snapshot(T.Event{s, actor, T.DeleteResource{root}, at}), q, r, alive_dead(Replay.snapshot(T.Event{s, actor, T.DeleteResource{root}, at}), r, FL.or_elim(F.exists(F.field(Replay.snapshot(s), T.Space{}, r)) || F.exists(F.field(Replay.snapshot(s), T.Folder{}, r)), F.exists(F.field(Replay.snapshot(s), T.Page{}, r)), {F.has(Replay.snapshot(T.Event{s, actor, T.DeleteResource{root}, at}), T.Fact{T.Tombstone{}, r, 0n, 0n}) == True{} : Bool}, tree_fact(Replay.snapshot(s), root, r, L.and_r(Tree.alive(Replay.snapshot(s), root), Nat.is_gt(root, 0n), ok), L.and_l(Tree.alive(Replay.snapshot(s), root), Nat.is_gt(root, 0n), ok), bl), h1 => FL.or_elim(F.exists(F.field(Replay.snapshot(s), T.Space{}, r)), F.exists(F.field(Replay.snapshot(s), T.Folder{}, r)), {F.has(Replay.snapshot(T.Event{s, actor, T.DeleteResource{root}, at}), T.Fact{T.Tombstone{}, r, 0n, 0n}) == True{} : Bool}, h1, hs => Del.tomb_hit(Replay.snapshot(s), Replay.snapshot(s), root, M.prune_subtree(Replay.snapshot(s), Replay.snapshot(s), root), T.Space{}, r, {==}, bl, hs), hf => Del.tomb_hit(Replay.snapshot(s), Replay.snapshot(s), root, M.prune_subtree(Replay.snapshot(s), Replay.snapshot(s), root), T.Folder{}, r, {==}, bl, hf)), hp => Del.tomb_hit(Replay.snapshot(s), Replay.snapshot(s), root, M.prune_subtree(Replay.snapshot(s), Replay.snapshot(s), root), T.Page{}, r, {==}, bl, hp)))))
