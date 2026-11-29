import Base
import ./types.bend as Types

def relation_code(+r: Types.Relation) -> Nat:
  match r:
    case Types.KnownUser{}: 0n
    case Types.Active{}: 1n
    case Types.Admin{}: 2n
    case Types.CreatorUser{}: 3n
    case Types.CreatorGroup{}: 4n
    case Types.LocalGroup{}: 5n
    case Types.SyncedGroup{}: 6n
    case Types.MemberUser{}: 7n
    case Types.MemberGroup{}: 8n
    case Types.GroupManager{}: 9n
    case Types.Space{}: 10n
    case Types.Folder{}: 11n
    case Types.Page{}: 12n
    case Types.Tombstone{}: 13n
    case Types.GrantUser{}: 14n
    case Types.GrantGroup{}: 15n
    case Types.Restricted{}: 16n
    case Types.Published{}: 17n
    case Types.AgentOwner{}: 18n
    case Types.AgentMaximum{}: 19n
    case Types.AgentScope{}: 20n
    case Types.AgentBounded{}: 21n
    case Types.AgentRevoked{}: 22n
    case Types.LinkTarget{}: 23n
    case Types.LinkCreator{}: 24n
    case Types.LinkExpiry{}: 25n
    case Types.LinkRevoked{}: 26n
    case Types.GrantAgent{}: 27n
    case Types.RestrictGrant{}: 28n
    case Types.UsedId{}: 29n
    case Types.SyncedUser{}: 30n
    case Types.GroupDeleted{}: 31n
    case Types.SyncDisabled{}: 32n
    case Types.LocalDisabled{}: 33n
    case Types.UserDeleted{}: 34n
    case Types.FolderCreator{}: 35n

def fact_eq(+a: Types.Fact, +b: Types.Fact) -> Bool:
  match a b:
    case Types.Fact{r, o, s, v} Types.Fact{t, p, u, w}:
      Nat.is_eq(relation_code(r), relation_code(t)) && Nat.is_eq(o, p) && Nat.is_eq(s, u) && Nat.is_eq(v, w)

def has(+xs: List<&2, Types.Fact>, +f: Types.Fact) -> Bool:
  match xs:
    case Nil{}: False{}
    case h <> t: fact_eq(h, f) || has(t, f)

def remove(+xs: List<&2, Types.Fact>, +f: Types.Fact) -> List<&2, Types.Fact>:
  match xs:
    case Nil{}: Nil{}
    case +h <> t: List.filter.put(Types.Fact, h, remove(t, f), Bool.not(fact_eq(h, f)))

def put(+xs: List<&2, Types.Fact>, +f: Types.Fact) -> List<&2, Types.Fact>:
  f <> remove(xs, f)

def flag(+xs: List<&2, Types.Fact>, +r: Types.Relation, +id: Nat) -> Bool:
  has(xs, Types.Fact{r, id, 0n, 0n})

def field(+xs: List<&2, Types.Fact>, +r: Types.Relation, +id: Nat) -> Maybe<&2, Nat>:
  match xs:
    case Nil{}: None{}
    case Types.Fact{q, o, s, v} <> t:
      Bool.pick(Unit -> Maybe<&2, Nat>, Nat.is_eq(relation_code(q), relation_code(r)) && Nat.is_eq(o, id), u => Some{s}, u => field(t, r, id))(Unit{})

def number(+x: Maybe<&2, Nat>) -> Nat:
  match x:
    case None{}: 0n
    case Some{n}: n

def exists(+x: Maybe<&2, Nat>) -> Bool:
  match x:
    case None{}: False{}
    case Some{n}: True{}

def grant_fact(+grantee: Types.Subject, +resource: Nat, +rank: Nat) -> Maybe<&2, Types.Fact>:
  match grantee:
    case Types.User{u}: Some{Types.Fact{Types.GrantUser{}, resource, u, rank}}
    case Types.Group{g}: Some{Types.Fact{Types.GrantGroup{}, resource, g, rank}}
    case Types.Agent{a}: Some{Types.Fact{Types.GrantAgent{}, resource, a, rank}}
    case Types.Anonymous{}: None{}

def add_optional(+xs: List<&2, Types.Fact>, +f: Maybe<&2, Types.Fact>) -> List<&2, Types.Fact>:
  match f:
    case None{}: xs
    case Some{v}: put(xs, v)

def remove_optional(+xs: List<&2, Types.Fact>, +f: Maybe<&2, Types.Fact>) -> List<&2, Types.Fact>:
  match f:
    case None{}: xs
    case Some{v}: remove(xs, v)

# A field replaces every old value for its object; a grant key also has a subject.
def same_relation(+a: Types.Relation, +b: Types.Relation) -> Bool:
  Nat.is_eq(relation_code(a), relation_code(b))

def drop_field(+xs: List<&2, Types.Fact>, +rel: Types.Relation, +object: Nat) -> List<&2, Types.Fact>:
  match xs:
    case Nil{}: Nil{}
    case +h <> t:
      Types.Fact{r, o, u, v} = h
      List.filter.put(Types.Fact, h, drop_field(t, rel, object), Bool.not(same_relation(r, rel) && Nat.is_eq(o, object)))

def set_field(+xs: List<&2, Types.Fact>, +rel: Types.Relation, +object: Nat, +subject: Nat, +value: Nat) -> List<&2, Types.Fact>:
  Types.Fact{rel, object, subject, value} <> drop_field(xs, rel, object)

def drop_key(+xs: List<&2, Types.Fact>, +key: Types.Fact) -> List<&2, Types.Fact>:
  match xs key:
    case Nil{} _: Nil{}
    case Types.Fact{a, b, c, d} <> t Types.Fact{r, o, u, v}:
      List.filter.put(Types.Fact, Types.Fact{a, b, c, d}, drop_key(t, key), Bool.not(same_relation(r, a) && Nat.is_eq(o, b) && Nat.is_eq(u, c)))

def numbered_grant(+g: Types.Subject, +object: Nat, +rank: Nat) -> Types.Fact:
  match g:
    case Types.User{u}: Types.Fact{Types.GrantUser{}, object, u, rank}
    case Types.Group{h}: Types.Fact{Types.GrantGroup{}, object, h, rank}
    case Types.Agent{a}: Types.Fact{Types.GrantAgent{}, object, a, rank}
    case Types.Anonymous{}: Types.Fact{Types.GrantUser{}, object, 0n, rank}
def grant_value(+xs: List<&2, Types.Fact>, +g: Types.Subject, +object: Nat) -> Nat:
  match xs:
    case Nil{}: 0n
    case Types.Fact{r, o, u, v} <> rest:
      Bool.pick(Nat, has([Types.Fact{r, o, u, v}], numbered_grant(g, object, v)), v, grant_value(rest, g, object))
