import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ../kernel/allocation.bend as A
import ./support.bend as S

# This intent projection never reads the kernel's creator fact and never calls
# its creator clause, its creator writer or its child scan.
def person_of(+actor: T.Actor) -> Maybe<&2, Nat>:
  match actor:
    case T.Person{u}: Some{u}
    case other: None{}

# R138: one event's effect on the creator of folder `f`, on the snapshot before it.
def creator_after(+xs: List<&2, T.Fact>, +actor: T.Actor, +cmd: T.Command, +f: Nat, +previous: Maybe<&2, Nat>) -> Maybe<&2, Nat>:
  match cmd:
    case T.CreateFolder{p}: Bool.pick(Maybe<&2, Nat>, Nat.is_eq(A.next_id(xs), f), person_of(actor), previous)
    case T.DeleteUser{u}: Bool.pick(Maybe<&2, Nat>, S.maybe_same(previous, Some{u}), None{}, previous)
    case T.DeleteResource{r}: Bool.pick(Maybe<&2, Nat>, Tree.beneath(xs, r, f), None{}, previous)
    case other: previous

# R138: the creator of `f` read from the log: the person whose accepted
# CreateFolder allocated it, until the folder or that person is deleted.
def creator(+state: T.State, +f: Nat) -> Maybe<&2, Nat>:
  match state:
    case T.Genesis{a, users, seed}: None{}
    case T.Event{before, actor, cmd, +at}: creator_after(R.snapshot(before), actor, cmd, f, creator(before, f))

# R137: a live folder or page whose parent is `r`; visibility plays no part.
def has_child(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +r: Nat) -> Bool:
  match scan:
    case Nil{}: False{}
    case T.Fact{rel, o, p, v} <> rest:
      (Nat.is_eq(p, r) && (F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.alive(xs, o)) || has_child(rest, xs, r)

# R137: the creator clause, in full.
def may_restrict(+s: T.State, +u: Nat, +r: Nat) -> Bool:
  Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 3n) && S.maybe_same(creator(s, r), Some{u}) && Bool.not(F.flag(R.snapshot(s), T.Restricted{}, r)) &&
    Bool.not(has_child(R.snapshot(s), R.snapshot(s), r)) && K.check(s, S.request(u), T.Create{}, Tree.parent(R.snapshot(s), r))

# R138: the snapshot without any creator record.
def erase(+xs: List<&2, T.Fact>) -> List<&2, T.Fact>:
  match xs:
    case Nil{}: Nil{}
    case T.Fact{rel, o, u, v} <> rest:
      List.filter.put(T.Fact, T.Fact{rel, o, u, v}, erase(rest), Bool.not(F.same_relation(rel, T.FolderCreator{})))
