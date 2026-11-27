import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/replay.bend as R
import ../kernel/delegation.bend as D
import ../kernel/authority.bend as Auth
import ../kernel/exposure.bend as Ex
import ../kernel/commands.bend as C
import ../laws/support.bend as S
import ../laws/intent-predicates.bend as P
import ../laws/moves.bend as Mv
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./editor-create.bend as EC
import ./decisions.bend as Dec2

def gate_t(b: Bool, -x: T.Decision, -r: T.Reason, e: {b == True{} : Bool}) -> {Bool.pick(T.Decision, b, x, T.Reject{r}) == x : T.Decision}:
  match b:
    case True{}:
      {==}
    case False{}:
      L.absurd_ft({T.Reject{r} == x : T.Decision}, e)

def req_f(b: Bool, e: {b == False{} : Bool}) -> {D.require(b) == T.Reject{T.Forbidden{}} : T.Decision}:
  match b:
    case True{}:
      L.absurd({T.Permit{} == T.Reject{T.Forbidden{}} : T.Decision}, e)
    case False{}:
      {==}

def x3(a: Bool, b: Bool, c: Bool, ea: {a == True{} : Bool}, eb: {b == True{} : Bool}, ec: {c == False{} : Bool}) -> {a && b && c == False{} : Bool}:
  match a b c:
    case True{} True{} False{}:
      {==}
    case True{} True{} True{}:
      L.absurd({True{} == False{} : Bool}, ec)
    case True{} False{} _:
      L.absurd_ft({False{} == False{} : Bool}, eb)
    case False{} _ _:
      L.absurd_ft({False{} == False{} : Bool}, ea)

def dtr(-a: T.Decision, -b: T.Decision, -c: T.Decision, e1: {a == b : T.Decision}, e2: {b == c : T.Decision}) -> {a == c : T.Decision}:
  %e2 : {a == _ : T.Decision}
  e1

# A shaped move by an editor with create rights is rejected only as forbidden.
def mv_rej(+xs: List<&2, T.Fact>, +actor: T.Actor, +root: Nat, +d: Nat, +at: Nat, +sh: {Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, d)) == True{} : Bool}, +ce: {Auth.can(xs, actor, T.MoveContent{}, root) == True{} : Bool}, +cc: {Auth.can(xs, actor, T.Create{}, d) == True{} : Bool}, +wf: {Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, actor, T.Manage{}, root) == False{} : Bool}) -> {Auth.move(xs, actor, root, d, at) == T.Reject{T.Forbidden{}} : T.Decision}:
  dtr(Auth.move(xs, actor, root, d, at), D.require(Auth.can(xs, actor, T.MoveContent{}, root) && Auth.can(xs, actor, T.Create{}, d) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, actor, T.Manage{}, root))), T.Reject{T.Forbidden{}}, gate_t(Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, d)), D.require(Auth.can(xs, actor, T.MoveContent{}, root) && Auth.can(xs, actor, T.Create{}, d) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, actor, T.Manage{}, root))), T.Invalid{}, sh), req_f(Auth.can(xs, actor, T.MoveContent{}, root) && Auth.can(xs, actor, T.Create{}, d) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, actor, T.Manage{}, root)), x3(Auth.can(xs, actor, T.MoveContent{}, root), Auth.can(xs, actor, T.Create{}, d), Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, actor, T.Manage{}, root), ce, cc, wf)))

def x3t(a: Bool, b: Bool, c: Bool, ea: {a == True{} : Bool}, eb: {b == True{} : Bool}, ec: {c == True{} : Bool}) -> {a && b && c == True{} : Bool}:
  Ox.and_true(a && b, c, Ox.and_true(a, b, ea, eb), ec)

def mv_perm(+xs: List<&2, T.Fact>, +actor: T.Actor, +root: Nat, +d: Nat, +at: Nat, +sh: {Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, d)) == True{} : Bool}, +ce: {Auth.can(xs, actor, T.MoveContent{}, root) == True{} : Bool}, +cc: {Auth.can(xs, actor, T.Create{}, d) == True{} : Bool}, +wt: {Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, actor, T.Manage{}, root) == True{} : Bool}) -> {Auth.move(xs, actor, root, d, at) == T.Permit{} : T.Decision}:
  dtr(Auth.move(xs, actor, root, d, at), D.require(Auth.can(xs, actor, T.MoveContent{}, root) && Auth.can(xs, actor, T.Create{}, d) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, actor, T.Manage{}, root))), T.Permit{}, gate_t(Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, d)), D.require(Auth.can(xs, actor, T.MoveContent{}, root) && Auth.can(xs, actor, T.Create{}, d) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, actor, T.Manage{}, root))), T.Invalid{}, sh), Dec2.gate_permit(Auth.can(xs, actor, T.MoveContent{}, root) && Auth.can(xs, actor, T.Create{}, d) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, actor, T.Manage{}, root)), T.Permit{}, T.Forbidden{}, x3t(Auth.can(xs, actor, T.MoveContent{}, root), Auth.can(xs, actor, T.Create{}, d), Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, actor, T.Manage{}, root), ce, cc, wt), {==}))
