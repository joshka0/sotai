import Base
import ./types.bend as Types
import ./facts.bend as Facts
import ./subjects.bend as Subjects
import ./tree.bend as Tree
import ./anonymous.bend as Anonymous
import ./agents.bend as Agents
import ./replay.bend as Replay
import ./allocation.bend as Allocation

def granted_role(+xs: List<&2, Types.Fact>, +req: Types.Request, +id: Nat) -> Nat:
  match req:
    case Types.Request{Types.User{u}, now, link}: Anonymous.user_role(xs, u, now, link, id)
    case Types.Request{Types.Agent{a}, now, link}: Agents.agent_role(xs, a, now, link, id)
    case Types.Request{Types.Anonymous{}, now, link}: Anonymous.public_role(xs, now, link, id)
    case Types.Request{Types.Group{g}, now, link}: 0n

# Rules 105-106: an active instance admin person reads every live resource.
def admin_read(+xs: List<&2, Types.Fact>, +req: Types.Request, +id: Nat) -> Bool:
  match req:
    case Types.Request{Types.User{u}, now, link}: Subjects.admin(xs, u) && Tree.alive(xs, id)
    case other: False{}

def role(+xs: List<&2, Types.Fact>, +req: Types.Request, +id: Nat) -> Nat:
  Nat.max(granted_role(xs, req, id), Bool.pick(Nat, admin_read(xs, req, id), Types.viewer(), 0n))

def needed(+action: Types.Action) -> Nat:
  match action:
    case Types.Read{}: Types.viewer()
    case Types.Comment{}: Types.commenter()
    case Types.Create{}: Types.editor()
    case Types.Edit{}: Types.editor()
    case Types.MoveContent{}: Types.editor()
    case Types.Delete{}: Types.editor()
    case Types.Share{}: Types.editor()
    case Types.Manage{}: Types.manager()
    case Types.Audit{}: Types.manager()

def can(+xs: List<&2, Types.Fact>, +req: Types.Request, +action: Types.Action, +id: Nat) -> Bool:
  match action:
    case Types.Audit{}:
      Nat.is_eq(Tree.node_kind(xs, id), 2n) && Nat.is_eq(role(xs, req, id), Types.manager())
    case Types.Share{}: Nat.is_ge(Tree.node_kind(xs, id), 3n) && Nat.is_ge(role(xs, req, id), Types.editor())
    case +other:
      Nat.is_ge(role(xs, req, id), needed(other))

def check(+state: Types.State, +req: Types.Request, +action: Types.Action, +resource: Nat) -> Bool:
  can(Replay.snapshot(state), req, action, resource)

def visible(+xs: List<&2, Types.Fact>, +req: Types.Request, +id: Nat) -> Bool:
  can(xs, req, Types.Read{}, id)

def type_code(+t: Types.ResourceType) -> Nat:
  match t:
    case Types.InstanceType{}: 1n
    case Types.SpaceType{}: 2n
    case Types.FolderType{}: 3n
    case Types.PageType{}: 4n

def candidates(+scan: List<&2, Types.Fact>) -> List<&2, Nat>:
  match scan:
    case Nil{}: Nil{}
    case Types.Fact{r, o, s, v} <> t:
      List.filter.put(Nat, o, candidates(t), Nat.is_ge(Facts.relation_code(r), Facts.relation_code(Types.Space{})) && Nat.is_le(Facts.relation_code(r), Facts.relation_code(Types.Page{})))

def within_scope(+xs: List<&2, Types.Fact>, +within: Maybe<&2, Nat>, +id: Nat) -> Bool:
  match within:
    case None{}: True{}
    case Some{root}: Tree.beneath(xs, root, id)

def scope_readable(+xs: List<&2, Types.Fact>, +req: Types.Request, +within: Maybe<&2, Nat>) -> Bool:
  match within:
    case None{}: True{}
    case Some{root}: can(xs, req, Types.Read{}, root)

def lookup_scan(+ids: List<&2, Nat>, +xs: List<&2, Types.Fact>, +req: Types.Request, +action: Types.Action, +kind: Types.ResourceType, +within: Maybe<&2, Nat>) -> List<&2, Nat>:
  match ids:
    case Nil{}: Nil{}
    case id <> rest:
      List.filter.put(Nat, id, lookup_scan(rest, xs, req, action, kind, within), within_scope(xs, within, id) && Nat.is_eq(Tree.node_kind(xs, id), type_code(kind)) && can(xs, req, action, id))

def lookup(+state: Types.State, +req: Types.Request, +action: Types.Action, +kind: Types.ResourceType, +within: Maybe<&2, Nat>) -> Types.LookupAnswer:
  +xs = Replay.snapshot(state)
  Bool.pick(Types.LookupAnswer, scope_readable(xs, req, within), Types.Results{lookup_scan(0n <> candidates(xs), xs, req, action, kind, within)}, Types.LookupNotFound{})

def read_answer(+state: Types.State, +req: Types.Request, +resource: Nat) -> Types.ReadAnswer:
  +xs = Replay.snapshot(state)
  Bool.pick(Types.ReadAnswer, Nat.is_ge(granted_role(xs, req, resource), Types.viewer()), Types.Found{},
    Bool.pick(Types.ReadAnswer, admin_read(xs, req, resource), Types.FoundByAdminRead{}, Types.NotFound{}))

def listed(+ids: List<&2, Nat>, +id: Nat) -> Bool:
  match ids:
    case Nil{}: False{}
    case h <> rest: Nat.is_eq(h, id) || listed(rest, id)

def listed_result(+answer: Types.LookupAnswer, +id: Nat) -> Bool:
  match answer:
    case Types.Results{ids}: listed(ids, id)
    case Types.LookupNotFound{}: False{}

# Rule 75 retains independent rights when a link stops contributing.
def recheck(+state: Types.State, +req: Types.Request, +resource: Nat) -> Nat:
  role(Replay.snapshot(state), req, resource)

def admin_actor(+xs: List<&2, Types.Fact>, +actor: Types.Actor) -> Bool:
  match actor:
    case Types.Person{u}: Subjects.admin(xs, u)
    case other: False{}

# Anonymous readers do not receive space manager identities (rule 68).
def signed_in(+xs: List<&2, Types.Fact>, +req: Types.Request) -> Bool:
  match req:
    case Types.Request{Types.User{u}, now, link}: Subjects.active(xs, u)
    case Types.Request{Types.Agent{a}, now, link}: Agents.live(xs, a) && Subjects.active(xs, Facts.number(Facts.field(xs, Types.AgentOwner{}, a)))
    case other: False{}
