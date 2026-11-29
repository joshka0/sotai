import Base
import ./types.bend as Types
import ./facts.bend as Facts
import ./subjects.bend as Subjects
import ./tree.bend as Tree

def direct(+scan: List<&2, Types.Fact>, +xs: List<&2, Types.Fact>, +u: Nat, +id: Nat) -> Nat:
  match scan:
    case Nil{}: 0n
    case Types.Fact{r, o, s, v} <> t:
      Nat.max(Bool.pick(Nat,
        Nat.is_eq(o, id) && ((Nat.is_eq(Facts.relation_code(r), Facts.relation_code(Types.GrantUser{})) && Nat.is_eq(s, u)) ||
          (Nat.is_eq(Facts.relation_code(r), Facts.relation_code(Types.GrantGroup{})) && Subjects.member(xs, s, u))), v, 0n), direct(t, xs, u, id))

def inherited(+fuel: Nat, +xs: List<&2, Types.Fact>, +u: Nat, +id: Nat) -> Nat:
  match fuel:
    case 0n: 0n
    case 1n+p:
      Nat.max(direct(xs, xs, u, id), Bool.pick(Unit -> Nat,
        Nat.is_eq(id, 0n) || Facts.flag(xs, Types.Restricted{}, id), x => 0n, x => inherited(p, xs, u, Tree.parent(xs, id)))(Unit{}))

def private_role(+xs: List<&2, Types.Fact>, +u: Nat, +id: Nat) -> Nat:
  +fuel = {1n+List.length(&2, Types.Fact, xs) : Nat}
  +sp = Tree.space_of(fuel, xs, id)
  Bool.pick(Nat, Subjects.active(xs, u) && Tree.alive(xs, id),
    Nat.max(inherited(fuel, xs, u, id), Bool.pick(Nat,
      Nat.is_gt(sp, 0n) && Nat.is_eq(inherited(fuel, xs, u, sp), Types.manager()), Types.manager(), 0n)), 0n)
