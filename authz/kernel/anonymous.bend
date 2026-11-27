import Base
import ./types.bend as Types
import ./facts.bend as Facts
import ./subjects.bend as Subjects
import ./tree.bend as Tree
import ./roles.bend as Roles

def public_path(+fuel: Nat, +xs: List<&2, Types.Fact>, +id: Nat) -> Bool:
  match fuel:
    case 0n: False{}
    case 1n+p:
      Facts.flag(xs, Types.Published{}, id) || Bool.pick(Unit -> Bool,
        Nat.is_eq(id, 0n) || Facts.flag(xs, Types.Restricted{}, id), u => False{}, u => public_path(p, xs, Tree.parent(xs, id)))(Unit{})

# A restriction on the share target does not block the link; one below it does.
def link_path(+fuel: Nat, +xs: List<&2, Types.Fact>, +target: Nat, +id: Nat) -> Bool:
  match fuel:
    case 0n: False{}
    case 1n+p:
      Nat.is_eq(target, id) || Bool.pick(Unit -> Bool,
        Nat.is_eq(id, 0n) || Facts.flag(xs, Types.Restricted{}, id), u => False{}, u => link_path(p, xs, target, Tree.parent(xs, id)))(Unit{})

def unexpired(+deadline: Maybe<&2, Nat>, +now: Nat) -> Bool:
  match deadline:
    case None{}: True{}
    case Some{d}: Nat.is_lt(now, d)

def link_creator_role(+xs: List<&2, Types.Fact>, +l: Nat, +target: Nat) -> Nat:
  Roles.private_role(xs, Facts.number(Facts.field(xs, Types.LinkCreator{}, l)), target)

def link_access(+xs: List<&2, Types.Fact>, +now: Nat, +link: Maybe<&2, Nat>, +id: Nat) -> Bool:
  match link:
    case None{}: False{}
    case Some{+l}:
      +target = Facts.number(Facts.field(xs, Types.LinkTarget{}, l))
      Facts.exists(Facts.field(xs, Types.LinkTarget{}, l)) && Bool.not(Facts.flag(xs, Types.LinkRevoked{}, l)) &&
        Nat.is_ge(link_creator_role(xs, l, target), Types.editor()) &&
        unexpired(Facts.field(xs, Types.LinkExpiry{}, l), now) && link_path(1n+List.length(&2, Types.Fact, xs), xs, target, id)

def public_role(+xs: List<&2, Types.Fact>, +now: Nat, +link: Maybe<&2, Nat>, +id: Nat) -> Nat:
  Bool.pick(Nat, Tree.alive(xs, id) && (public_path(1n+List.length(&2, Types.Fact, xs), xs, id) || link_access(xs, now, link, id)), Types.viewer(), 0n)

def user_role(+xs: List<&2, Types.Fact>, +u: Nat, +now: Nat, +link: Maybe<&2, Nat>, +id: Nat) -> Nat:
  Bool.pick(Nat, Subjects.active(xs, u), Nat.max(Roles.private_role(xs, u, id), public_role(xs, now, link, id)), 0n)
