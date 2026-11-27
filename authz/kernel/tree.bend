import Base
import ./types.bend as Types
import ./facts.bend as Facts

def node_kind(+xs: List<&2, Types.Fact>, +id: Nat) -> Nat:
  Bool.pick(Nat, Nat.is_eq(id, 0n), 1n,
    Bool.pick(Nat, Facts.exists(Facts.field(xs, Types.Space{}, id)), 2n,
      Bool.pick(Nat, Facts.exists(Facts.field(xs, Types.Folder{}, id)), 3n,
        Bool.pick(Nat, Facts.exists(Facts.field(xs, Types.Page{}, id)), 4n, 0n))))

def parent(+xs: List<&2, Types.Fact>, +id: Nat) -> Nat:
  Facts.number(Bool.pick(Maybe<&2, Nat>, Facts.exists(Facts.field(xs, Types.Folder{}, id)), Facts.field(xs, Types.Folder{}, id), Facts.field(xs, Types.Page{}, id)))

def alive_path(+fuel: Nat, +xs: List<&2, Types.Fact>, +id: Nat) -> Bool:
  match fuel:
    case 0n: False{}
    case 1n+p:
      Nat.is_gt(node_kind(xs, id), 0n) && Bool.not(Facts.flag(xs, Types.Tombstone{}, id)) &&
        Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || Nat.is_eq(node_kind(xs, id), 2n), u => True{}, u => alive_path(p, xs, parent(xs, id)))(Unit{})

def alive(+xs: List<&2, Types.Fact>, +id: Nat) -> Bool:
  alive_path(1n+List.length(&2, Types.Fact, xs), xs, id)

def ancestor(+fuel: Nat, +xs: List<&2, Types.Fact>, +above: Nat, +id: Nat) -> Bool:
  match fuel:
    case 0n: False{}
    case 1n+p:
      Nat.is_eq(above, id) || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n), u => False{}, u => ancestor(p, xs, above, parent(xs, id)))(Unit{})

def beneath(+xs: List<&2, Types.Fact>, +above: Nat, +id: Nat) -> Bool:
  ancestor(1n+List.length(&2, Types.Fact, xs), xs, above, id)

def space_of(+fuel: Nat, +xs: List<&2, Types.Fact>, +id: Nat) -> Nat:
  match fuel:
    case 0n: 0n
    case 1n+p:
      Bool.pick(Unit -> Nat, Nat.is_eq(node_kind(xs, id), 2n) || Nat.is_eq(id, 0n), u => id, u => space_of(p, xs, parent(xs, id)))(Unit{})

def parent_valid(+xs: List<&2, Types.Fact>, +p: Nat, +page: Bool) -> Bool:
  alive(xs, p) && (Nat.is_eq(node_kind(xs, p), 2n) || Nat.is_eq(node_kind(xs, p), 3n) || (page && Nat.is_eq(node_kind(xs, p), 4n)))

# Rule 137: a live folder or page directly below `r`, whoever can see it.
def live_child(+scan: List<&2, Types.Fact>, +xs: List<&2, Types.Fact>, +r: Nat) -> Bool:
  match scan:
    case Nil{}: False{}
    case Types.Fact{rel, o, p, v} <> rest:
      ((Nat.is_eq(Facts.relation_code(rel), Facts.relation_code(Types.Folder{})) || Nat.is_eq(Facts.relation_code(rel), Facts.relation_code(Types.Page{}))) && Nat.is_eq(p, r) && alive(xs, o)) || live_child(rest, xs, r)
