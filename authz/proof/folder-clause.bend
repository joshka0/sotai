import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/authority.bend as Auth
import ../laws/intent-folder-creator.bend as Creator
import ../laws/folder-creator.bend as Laws
import ../laws/support.bend as S
import ./folder-exact.bend as FE
import ./logic.bend as L

# The independent scans differ only in conjunction order.
def commute(a: Bool, b: Bool, c: Bool) -> {a && b && c == b && a && c : Bool}:
  match a b:
    case True{} True{}: {==}
    case True{} False{}: {==}
    case False{} True{}: {==}
    case False{} False{}: {==}

def child(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +r: Nat) -> {Tree.live_child(scan, xs, r) == Creator.has_child(scan, xs, r) : Bool}:
  match scan:
    case Nil{}: {==}
    case T.Fact{+rel, +o, +p, +v} <> +rest:
      %commute(Nat.is_eq(p, r), F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{}), Tree.alive(xs, o)) : {_ || Tree.live_child(rest, xs, r) == (Nat.is_eq(p, r) && (F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.alive(xs, o)) || Creator.has_child(rest, xs, r) : Bool}
      %child(rest, xs, r) : {(Nat.is_eq(p, r) && (F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.alive(xs, o)) || Tree.live_child(rest, xs, r) == (Nat.is_eq(p, r) && (F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.alive(xs, o)) || _ : Bool}
      {==}

def owner(x: Maybe<&2, Nat>, +u: Nat) -> {F.exists(x) && Nat.is_eq(F.number(x), u) == S.maybe_same(x, Some{u}) : Bool}:
  match x:
    case None{}: {==}
    case Some{v}: {==}

def reassoc(a: Bool, b: Bool, c: Bool, d: Bool, e: Bool, f: Bool) -> {a && (b && c) && d && e && f == a && b && c && d && e && f : Bool}:
  match a b c:
    case True{} True{} True{}: {==}
    case True{} True{} False{}: {==}
    case True{} False{} _: {==}
    case False{} _ _: {==}

def clause(+s: T.State, +valid: {K.reachable(s) == True{} : Bool}, +u: Nat, +r: Nat) -> {C.creator_restricts(R.snapshot(s), u, r) == Creator.may_restrict(s, u, r) : Bool}:
  %reassoc(Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 3n), F.exists(F.field(R.snapshot(s), T.FolderCreator{}, r)), Nat.is_eq(F.number(F.field(R.snapshot(s), T.FolderCreator{}, r)), u), Bool.not(F.flag(R.snapshot(s), T.Restricted{}, r)), Bool.not(Tree.live_child(R.snapshot(s), R.snapshot(s), r)), Auth.can(R.snapshot(s), T.Person{u}, T.Create{}, Tree.parent(R.snapshot(s), r))) : {_ == Creator.may_restrict(s, u, r) : Bool}
  %Equal.sym(Bool, F.exists(F.field(R.snapshot(s), T.FolderCreator{}, r)) && Nat.is_eq(F.number(F.field(R.snapshot(s), T.FolderCreator{}, r)), u), S.maybe_same(F.field(R.snapshot(s), T.FolderCreator{}, r), Some{u}), owner(F.field(R.snapshot(s), T.FolderCreator{}, r), u)) : {Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 3n) && _ && Bool.not(F.flag(R.snapshot(s), T.Restricted{}, r)) && Bool.not(Tree.live_child(R.snapshot(s), R.snapshot(s), r)) && Auth.can(R.snapshot(s), T.Person{u}, T.Create{}, Tree.parent(R.snapshot(s), r)) == Creator.may_restrict(s, u, r) : Bool}
  %Equal.sym(Maybe<&2, Nat>, F.field(R.snapshot(s), T.FolderCreator{}, r), Creator.creator(s, r), Laws.folder_creator_exact(s, valid, r)) : {Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 3n) && S.maybe_same(_, Some{u}) && Bool.not(F.flag(R.snapshot(s), T.Restricted{}, r)) && Bool.not(Tree.live_child(R.snapshot(s), R.snapshot(s), r)) && Auth.can(R.snapshot(s), T.Person{u}, T.Create{}, Tree.parent(R.snapshot(s), r)) == Creator.may_restrict(s, u, r) : Bool}
  %Equal.sym(Bool, Tree.live_child(R.snapshot(s), R.snapshot(s), r), Creator.has_child(R.snapshot(s), R.snapshot(s), r), child(R.snapshot(s), R.snapshot(s), r)) : {Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 3n) && S.maybe_same(Creator.creator(s, r), Some{u}) && Bool.not(F.flag(R.snapshot(s), T.Restricted{}, r)) && Bool.not(_) && Auth.can(R.snapshot(s), T.Person{u}, T.Create{}, Tree.parent(R.snapshot(s), r)) == Creator.may_restrict(s, u, r) : Bool}
  {==}
