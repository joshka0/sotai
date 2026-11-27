import Base
import ./types.bend as Types
import ./facts.bend as Facts

def active(+xs: List<&2, Types.Fact>, +u: Nat) -> Bool:
  Facts.flag(xs, Types.KnownUser{}, u) && Facts.flag(xs, Types.Active{}, u) && Bool.not(Facts.flag(xs, Types.SyncDisabled{}, u) || Facts.flag(xs, Types.LocalDisabled{}, u))

def admin(+xs: List<&2, Types.Fact>, +u: Nat) -> Bool:
  active(xs, u) && Facts.flag(xs, Types.Admin{}, u)

def group_exists(+xs: List<&2, Types.Fact>, +g: Nat) -> Bool:
  Nat.is_eq(g, 0n) || Facts.flag(xs, Types.LocalGroup{}, g) || Facts.flag(xs, Types.SyncedGroup{}, g)

def member_edges(+xs: List<&2, Types.Fact>, +g: Nat) -> List<&2, Types.Fact>:
  match xs:
    case Nil{}: Nil{}
    case +h <> t:
      Types.Fact{r, o, s, v} = h
      List.filter.put(Types.Fact, h, member_edges(t, g), Nat.is_eq(Facts.relation_code(r), Facts.relation_code(Types.MemberGroup{})) && Nat.is_eq(o, g))

def group_children(+xs: List<&2, Types.Fact>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case Types.Fact{r, o, s, v} <> t: s <> group_children(t)

def nat_member(+xs: List<&2, Nat>, +n: Nat) -> Bool:
  match xs:
    case Nil{}: False{}
    case h <> t: Nat.is_eq(h, n) || nat_member(t, n)

def fresh_ids(+ids: List<&2, Nat>, +seen: List<&2, Nat>) -> List<&2, Nat>:
  match ids:
    case Nil{}: Nil{}
    case +h <> t: List.filter.put(Nat, h, fresh_ids(t, h <> seen), Bool.not(nat_member(seen, h)))

def group_hit(+xs: List<&2, Types.Fact>, +g: Nat, +target: Nat, +users: Bool) -> Bool:
  match users:
    case True{}: active(xs, target) && (Nat.is_eq(g, 0n) || Facts.has(xs, Types.Fact{Types.MemberUser{}, g, target, 0n}))
    case False{}: Nat.is_eq(g, target)

# Each step visits a new group. The finite relation list bounds the search.
def group_walk(+fuel: Nat, +xs: List<&2, Types.Fact>, +frontier: List<&2, Nat>, +seen: List<&2, Nat>, +target: Nat, +users: Bool) -> Bool:
  match fuel frontier:
    case 0n _: False{}
    case 1n+p Nil{}: False{}
    case 1n+p +g <> rest:
      group_hit(xs, g, target, users) || group_walk(p, xs,
        fresh_ids(List.append(&2, Nat, rest, group_children(member_edges(xs, g))), g <> seen), g <> seen, target, users)

def member(+xs: List<&2, Types.Fact>, +g: Nat, +u: Nat) -> Bool:
  group_walk(1n+List.length(&2, Types.Fact, xs), xs, [g], [], u, True{})

def contains_group(+xs: List<&2, Types.Fact>, +g: Nat, +child: Nat) -> Bool:
  group_walk(1n+List.length(&2, Types.Fact, xs), xs, [g], [], child, False{})

# Identity resolution never uses a numeric sentinel for a missing person.
def actor_owner(+xs: List<&2, Types.Fact>, +actor: Types.Actor) -> Maybe<&2, Nat>:
  match actor:
    case Types.Person{u}: Bool.pick(Maybe<&2, Nat>, active(xs, u), Some{u}, None{})
    case Types.Token{a}:
      Bool.pick(Maybe<&2, Nat>, Facts.exists(Facts.field(xs, Types.AgentOwner{}, a)) && Bool.not(Facts.flag(xs, Types.AgentRevoked{}, a)) && active(xs, Facts.number(Facts.field(xs, Types.AgentOwner{}, a))), Facts.field(xs, Types.AgentOwner{}, a), None{})
    case Types.Sync{}: None{}
    case Types.SignIn{}: None{}
