import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ../kernel/audits.bend as Audits
import ../laws/folder-creator.bend as Laws
import ./logic.bend as L
import ./outcomes.bend as O
import ./nat.bend as N

def route(+s: T.State, +u: Nat, +r: Nat, +space: Nat, kind: {Tree.node_kind(R.snapshot(s), space) == 2n : Nat}, below: {Tree.beneath(R.snapshot(s), space, r) == True{} : Bool}, content: {Nat.is_ge(Tree.node_kind(R.snapshot(s), r), 3n) == True{} : Bool}) -> {Audits.content_change(R.snapshot(s), T.Person{u}, space, r) == True{} : Bool}:
  %Equal.sym(Nat, Tree.node_kind(R.snapshot(s), space), 2n, kind) : {Nat.is_eq(_, 2n) && Tree.beneath(R.snapshot(s), space, r) && Nat.is_ge(Tree.node_kind(R.snapshot(s), r), 3n) == True{} : Bool}
  O.and_true(Tree.beneath(R.snapshot(s), space, r), Nat.is_ge(Tree.node_kind(R.snapshot(s), r), 3n), below, content)

def entry(+xs: List<&2, T.Fact>, +u: Nat, op: Laws.Change, +r: Nat, +space: Nat, routing: {Audits.content_change(xs, T.Person{u}, space, r) == True{} : Bool}) -> {Audits.space_entry(xs, T.Person{u}, Laws.change_at(op, r), space) == True{} : Bool}:
  match op:
    case Laws.ChangeGrant{who, rank}: L.or_true_r2(Audits.role_change_actor(xs, T.Person{u}) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r), Audits.content_change(xs, T.Person{u}, space, r), routing)
    case Laws.ChangeRevoke{who}: L.or_true_r2(Audits.role_change_actor(xs, T.Person{u}) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, r), Audits.content_change(xs, T.Person{u}, space, r), routing)
    case Laws.ChangeRestrict{}: routing
    case Laws.ChangeUnrestrict{}: routing

def cons(+s: T.State, +u: Nat, op: Laws.Change, +r: Nat, +at: Nat, +space: Nat, entry: {Audits.space_entry(R.snapshot(s), T.Person{u}, Laws.change_at(op, r), space) == True{} : Bool}) -> {Audits.space_events(T.Event{s, T.Person{u}, Laws.change_at(op, r), at}, space) == T.AuditEntry{T.Person{u}, Laws.change_at(op, r)} <> Audits.space_events(s, space) : List<&2, T.AuditEntry>}:
  match op:
    case Laws.ChangeGrant{+who, +rank}:
      %Equal.sym(Bool, Audits.space_entry(R.snapshot(s), T.Person{u}, T.Grant{r, who, rank}, space), True{}, entry) : {List.filter.put(T.AuditEntry, T.AuditEntry{T.Person{u}, T.Grant{r, who, rank}}, Audits.space_events(s, space), _) == T.AuditEntry{T.Person{u}, T.Grant{r, who, rank}} <> Audits.space_events(s, space) : List<&2, T.AuditEntry>}
      {==}
    case Laws.ChangeRevoke{+who}:
      %Equal.sym(Bool, Audits.space_entry(R.snapshot(s), T.Person{u}, T.Revoke{r, who}, space), True{}, entry) : {List.filter.put(T.AuditEntry, T.AuditEntry{T.Person{u}, T.Revoke{r, who}}, Audits.space_events(s, space), _) == T.AuditEntry{T.Person{u}, T.Revoke{r, who}} <> Audits.space_events(s, space) : List<&2, T.AuditEntry>}
      {==}
    case Laws.ChangeRestrict{}:
      %Equal.sym(Bool, Audits.space_entry(R.snapshot(s), T.Person{u}, T.Restrict{r}, space), True{}, entry) : {List.filter.put(T.AuditEntry, T.AuditEntry{T.Person{u}, T.Restrict{r}}, Audits.space_events(s, space), _) == T.AuditEntry{T.Person{u}, T.Restrict{r}} <> Audits.space_events(s, space) : List<&2, T.AuditEntry>}
      {==}
    case Laws.ChangeUnrestrict{}:
      %Equal.sym(Bool, Audits.space_entry(R.snapshot(s), T.Person{u}, T.Unrestrict{r}, space), True{}, entry) : {List.filter.put(T.AuditEntry, T.AuditEntry{T.Person{u}, T.Unrestrict{r}}, Audits.space_events(s, space), _) == T.AuditEntry{T.Person{u}, T.Unrestrict{r}} <> Audits.space_events(s, space) : List<&2, T.AuditEntry>}
      {==}

def Laws.person_access_change_is_audited(s, valid, at, u, op, r, space, space_kind, below, content, accepted):
  cons(s, u, op, r, at, space, entry(R.snapshot(s), u, op, r, space, route(s, u, r, space, space_kind, below, content)))
