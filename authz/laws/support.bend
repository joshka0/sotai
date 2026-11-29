import Base
import ../Kernel.bend as K
import ../kernel/types.bend as Types
import ../kernel/facts.bend as Facts
import ../kernel/subjects.bend as Subjects
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/replay.bend as Replay
import ../kernel/views.bend as Views
import ../kernel/anonymous.bend as Anonymous
import ../kernel/agents.bend as Agents

def implies(+p: Bool, +q: Bool) -> Bool: Bool.not(p) || q

def request(+u: Nat) -> Types.Request: Types.Request{Types.User{u}, 0n, None{}}
def anon() -> Types.Request: Types.Request{Types.Anonymous{}, 0n, None{}}
def private(+s: Types.State, +u: Nat, +r: Nat) -> Nat: Roles.private_role(Replay.snapshot(s), u, r)
# A user's rank from grants, publication and links, without rule 105.
def user_rank(+s: Types.State, +u: Nat, +now: Nat, +link: Maybe<&2, Nat>, +r: Nat) -> Nat:
  Bool.pick(Nat, Subjects.active(Replay.snapshot(s), u), Nat.max(private(s, u, r), Anonymous.public_role(Replay.snapshot(s), now, link, r)), 0n)
def succeeds(+out: Types.Outcome) -> Bool:
  match out:
    case Types.Accepted{s}: True{}
    case Types.Rejected{r}: False{}

def no_grants(+scan: List<&2, Types.Fact>, +xs: List<&2, Types.Fact>, +u: Nat) -> Bool:
  match scan:
    case Nil{}: True{}
    case Types.Fact{r, o, t, v} <> rest:
      Bool.not((Nat.is_eq(Facts.relation_code(r), Facts.relation_code(Types.GrantUser{})) && Nat.is_eq(t, u)) ||
        (Nat.is_eq(Facts.relation_code(r), Facts.relation_code(Types.GrantGroup{})) && Subjects.member(xs, t, u))) && no_grants(rest, xs, u)

# All possible grants originating at/below a barrier and on the target's path.
def below_grants(+scan: List<&2, Types.Fact>, +xs: List<&2, Types.Fact>, +u: Nat, +barrier: Nat, +target: Nat) -> Nat:
  match scan:
    case Nil{}: 0n
    case Types.Fact{r, o, t, v} <> rest:
      Nat.max(Bool.pick(Nat, Tree.beneath(xs, barrier, o) && Tree.beneath(xs, o, target) &&
        ((Nat.is_eq(Facts.relation_code(r), Facts.relation_code(Types.GrantUser{})) && Nat.is_eq(t, u)) ||
          (Nat.is_eq(Facts.relation_code(r), Facts.relation_code(Types.GrantGroup{})) && Subjects.member(xs, t, u))), v, 0n), below_grants(rest, xs, u, barrier, target))

def has_admin(+scan: List<&2, Types.Fact>, +xs: List<&2, Types.Fact>) -> Bool:
  match scan:
    case Nil{}: False{}
    case Types.Fact{r, u, t, v} <> rest:
      (Nat.is_eq(Facts.relation_code(r), Facts.relation_code(Types.Admin{})) && Subjects.active(xs, u)) || has_admin(rest, xs)

def safe_sessions(+s: Types.State, +sessions: List<&2, Types.LiveSession>) -> Bool:
  match sessions:
    case Nil{}: True{}
    case Types.LiveSession{req, r, v} <> rest:
      implies(Nat.is_ge(v, Types.viewer()), K.check(s, req, Types.Read{}, r)) &&
      implies(Nat.is_ge(v, Types.editor()), K.check(s, req, Types.Edit{}, r)) &&
      implies(Nat.is_ge(v, Types.manager()), K.check(s, req, Types.Manage{}, r)) && safe_sessions(s, rest)

def live_safe(+out: Types.LiveOutcome) -> Bool:
  match out:
    case Types.AcceptedLive{s, sessions}: safe_sessions(s, sessions)
    case Types.RejectedLive{r, sessions}: True{}

def maybe_same(+a: Maybe<&2, Nat>, +b: Maybe<&2, Nat>) -> Bool:
  match a:
    case None{}:
      match b:
        case None{}: True{}
        case Some{x}: False{}
    case Some{x}:
      match b:
        case None{}: False{}
        case Some{y}: Nat.is_eq(x, y)

def subject_same(+a: Types.Subject, +b: Types.Subject) -> Bool:
  match a:
    case Types.User{x}:
      match b:
        case Types.User{y}: Nat.is_eq(x, y)
        case other: False{}
    case Types.Agent{x}:
      match b:
        case Types.Agent{y}: Nat.is_eq(x, y)
        case other: False{}
    case Types.Group{x}:
      match b:
        case Types.Group{y}: Nat.is_eq(x, y)
        case other: False{}
    case Types.Anonymous{}:
      match b:
        case Types.Anonymous{}: True{}
        case other: False{}

# Current role retains independent access after a link expires or is revoked.
def policy_rank(+s: Types.State, +req: Types.Request, +r: Nat) -> Nat:
  Views.role(Replay.snapshot(s), req, r)

# Exact pairing excludes dropped, reordered, or unnecessarily closed sessions.
def exact_sessions(+s: Types.State, +now: Nat, +before: List<&2, Types.LiveSession>, +after: List<&2, Types.LiveSession>) -> Bool:
  match before:
    case Nil{}:
      match after:
        case Nil{}: True{}
        case h <> rest: False{}
    case Types.LiveSession{Types.Request{who, old, link}, r, oldrank} <> rest:
      match after:
        case Nil{}: False{}
        case Types.LiveSession{req, target, rank} <> tail:
          Types.Request{newwho, newnow, newlink} = req
          subject_same(who, newwho) && maybe_same(link, newlink) && Nat.is_eq(newnow, now) && Nat.is_eq(target, r) && Nat.is_eq(rank, policy_rank(s, Types.Request{who, now, link}, r)) && exact_sessions(s, now, rest, tail)

def accepted_live_exact(+s: Types.State, +actor: Types.Actor, +cmd: Types.Command, +now: Nat, +before: List<&2, Types.LiveSession>, +out: Types.LiveOutcome) -> Bool:
  match out:
    case Types.AcceptedLive{next, after}: exact_sessions(Types.Event{s, actor, cmd, now}, now, before, after)
    case Types.RejectedLive{reason, after}: False{}

def unique_ids(+ids: List<&2, Nat>) -> Bool:
  match ids:
    case Nil{}: True{}
    case h <> rest: Bool.not(Views.listed(rest, h)) && unique_ids(rest)

def unique_result(+out: Types.LookupAnswer) -> Bool:
  match out:
    case Types.Results{ids}: unique_ids(ids)
    case Types.LookupNotFound{}: True{}

# Compare projections to state idempotence without equating event logs.
def same_facts(+a: List<&2, Types.Fact>, +b: List<&2, Types.Fact>) -> Bool:
  match a:
    case Nil{}:
      match b:
        case Nil{}: True{}
        case h <> rest: False{}
    case h <> rest:
      match b:
        case Nil{}: False{}
        case k <> tail: Facts.fact_eq(h, k) && same_facts(rest, tail)

# Metadata must expose only actual direct user/group manager assignments.
def manager_assignment(+xs: List<&2, Types.Fact>, +space: Nat, +fact: Types.Fact) -> Bool:
  match fact:
    case Types.Fact{rel, r, who, rank}:
      Nat.is_eq(r, space) && Nat.is_eq(rank, Types.manager()) && (Facts.same_relation(rel, Types.GrantUser{}) || Facts.same_relation(rel, Types.GrantGroup{})) && Facts.has(xs, fact) && (Bool.pick(Bool, Facts.same_relation(rel, Types.GrantUser{}), Subjects.active(xs, who), Subjects.group_exists(xs, who)))

def manager_assignments_valid(+scan: List<&2, Types.Fact>, +xs: List<&2, Types.Fact>, +space: Nat) -> Bool:
  match scan:
    case Nil{}: True{}
    case h <> rest: manager_assignment(xs, space, h) && manager_assignments_valid(rest, xs, space)

def metadata_valid(+entries: List<&2, Types.SpaceInfo>, +xs: List<&2, Types.Fact>) -> Bool:
  match entries:
    case Nil{}: True{}
    case Types.SpaceInfo{r, managers} <> rest: manager_assignments_valid(managers, xs, r) && metadata_valid(rest, xs)

# Signed-in metadata policy is independent of the directory implementation.
def signed_in(+xs: List<&2, Types.Fact>, +q: Types.Request) -> Bool:
  match q:
    case Types.Request{Types.User{u}, now, link}: Subjects.active(xs, u)
    case Types.Request{Types.Agent{a}, now, link}: Agents.live(xs, a) && Subjects.active(xs, Facts.number(Facts.field(xs, Types.AgentOwner{}, a)))
    case other: False{}

def no_manager_metadata(+entries: List<&2, Types.SpaceInfo>) -> Bool:
  match entries:
    case Nil{}: True{}
    case Types.SpaceInfo{r, managers} <> rest: Nat.is_eq(List.length(&2, Types.Fact, managers), 0n) && no_manager_metadata(rest)

def bool_same(+a: Bool, +b: Bool) -> Bool: (a && b) || (Bool.not(a) && Bool.not(b))

def user_or_group(+who: Types.Subject) -> Bool:
  match who:
    case Types.User{u}: True{}
    case Types.Group{g}: True{}
    case other: False{}

def human_or_anonymous(+who: Types.Subject) -> Bool:
  match who:
    case Types.User{u}: True{}
    case Types.Anonymous{}: True{}
    case other: False{}

def not_found(+out: Types.Outcome) -> Bool:
  match out:
    case Types.Rejected{Types.NotFoundReason{}}: True{}
    case other: False{}
