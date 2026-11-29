import Base
import ./types.bend as T
import ./facts.bend as F
import ./tree.bend as Tree
import ./views.bend as V
import ./mutations.bend as M

# Rules 66/78 compare users and anonymous, at the server decision time.
def gains_nodes(+ids: List<&2, Nat>, +before: List<&2, T.Fact>, +after: List<&2, T.Fact>, +q: T.Request, +root: Nat) -> Bool:
  match ids:
    case Nil{}: False{}
    case r <> rest:
      (Tree.alive(before, r) && Tree.beneath(before, root, r) && Bool.not(V.can(before, q, T.Read{}, r)) && V.can(after, q, T.Read{}, r)) || gains_nodes(rest, before, after, q, root)

# Credentials are finite: no link, or a link recorded in this log projection.
def gains_links(+scan: List<&2, T.Fact>, +before: List<&2, T.Fact>, +after: List<&2, T.Fact>, +who: T.Subject, +now: Nat, +root: Nat) -> Bool:
  match scan:
    case Nil{}: False{}
    case T.Fact{T.LinkTarget{}, l, target, value} <> rest:
      gains_nodes(V.candidates(before), before, after, T.Request{who, now, Some{l}}, root) || gains_links(rest, before, after, who, now, root)
    case h <> rest: gains_links(rest, before, after, who, now, root)

def gains_subject(+before: List<&2, T.Fact>, +after: List<&2, T.Fact>, +who: T.Subject, +now: Nat, +root: Nat) -> Bool:
  gains_nodes(V.candidates(before), before, after, T.Request{who, now, None{}}, root) || gains_links(before, before, after, who, now, root)

def gains_subjects(+scan: List<&2, T.Fact>, +before: List<&2, T.Fact>, +after: List<&2, T.Fact>, +now: Nat, +root: Nat) -> Bool:
  match scan:
    case Nil{}: False{}
    case T.Fact{T.KnownUser{}, u, z, v} <> rest:
      gains_subject(before, after, T.User{u}, now, root) || gains_subjects(rest, before, after, now, root)
    case h <> rest: gains_subjects(rest, before, after, now, root)

def widens(+xs: List<&2, T.Fact>, +root: Nat, +destination: Nat, +now: Nat) -> Bool:
  +after = M.move(xs, root, destination)
  gains_subject(xs, after, T.Anonymous{}, now, root) || gains_subjects(xs, xs, after, now, root)
