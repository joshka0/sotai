# Review 5: probe source and outputs

[Review 5 index](../REVIEW-5.md) · [Mutants](mutants.md)

Bend 2.0.36 rejects an import path that contains `.herdr`. Copy `authz/`
to a scratch directory, confirm the copy with `diff -r`, and run there.
Run one `bend` process at a time with `BEND_NO_TELEMETRY=1`. Bend 2.0.36
accepts no `--jobs` or `--threads` option. Build no native binary.

```sh
cp -R authz "$SCRATCH/w/" && diff -r authz "$SCRATCH/w/authz"
cd "$SCRATCH/w"
bend authz/Kernel.bend --check-only    # exit 0, ALL PROOFS CHECK
bend authz/check-closed.bend           # exit 0, True{} (57 cases)
bend authz/LAWS.bend --check-only      # exit 1, 93 TODOs found
# save the block below as authz/laws/r5probe.bend
bend authz/laws/r5probe.bend
```

## Output at `4d52d42`

```text
[[1, 0, 1, 2, 4, 4], [1, 1, 100, 1, 0, 2], [2, 100, 2], [1, 1], [1, 1, 1, 1], [1, 1, 1, 1, 0, 2], [1, 0, 1, 2, 2, 1]]
```

Order: `mb1`, `mn12`, `mn3`, `mn4`, `mb2`, `esc`, `sleeper`. Codes: `100`
accepted, `1` `Forbidden`, `2` `Invalid`, `4` `Cycle`, `7` `NotFound`.
For a `Bool`, `1` is true. `world()` comes from `laws/progress-cases.bend`:
admin 1; space 1 with managers 1 and 2; folder 2; page 3; editor 3 on
space 1; user 4 with no grants (synced); synced group 50; agents 1 and 2
owned by user 2.

## `r5probe.bend`

```python
import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/subjects.bend as Subjects
import ../kernel/tree.bend as Tree
import ../kernel/audits.bend as Audits
import ./support.bend as S
import ./progress-cases.bend as C
import ./intent-audits.bend as Intent
import ./intent-predicates.bend as P
import ./actor-scope.bend as Scope
import ./intent-admission.bend as IA

def code(+out: T.Outcome) -> Nat:
  match out:
    case T.Accepted{s}: 100n
    case T.Rejected{T.Forbidden{}}: 1n
    case T.Rejected{T.Invalid{}}: 2n
    case T.Rejected{T.LastAdmin{}}: 3n
    case T.Rejected{T.Cycle{}}: 4n
    case T.Rejected{T.SystemGroup{}}: 5n
    case T.Rejected{T.SyncOnly{}}: 6n
    case T.Rejected{T.NotFoundReason{}}: 7n

def b(+x: Bool) -> Nat: Bool.pick(Nat, x, 1n, 0n)

def has_grant(+a: T.GrantAnswer, +f: T.Fact) -> Nat:
  match a:
    case T.GrantResults{xs}: b(F.has(xs, f))
    case T.GrantsNotFound{}: 9n

def alen(+xs: List<&2, T.AuditEntry>) -> Nat: List.length(&2, T.AuditEntry, xs)

def forbidden(+out: T.Outcome) -> Bool:
  match out:
    case T.Rejected{T.Forbidden{}}: True{}
    case other: False{}

# MB1 recheck: REVIEW-4 probe pa.
def ga() -> T.State:
  +g = {T.Event{T.Event{T.Event{C.world(), T.Person{2n}, T.Revoke{1n, T.User{1n}}, 0n}, T.Person{1n}, T.CreateGroup{40n, False{}}, 0n}, T.Person{1n}, T.AppointManager{40n, 2n}, 0n} : T.State}
  T.Event{g, T.Person{2n}, T.Grant{1n, T.Group{40n}, 1n}, 0n}
def gb() -> T.State:
  T.Event{T.Event{ga(), T.Person{1n}, T.AppointManager{40n, 1n}, 0n}, T.Person{1n}, T.AddMember{40n, T.User{1n}}, 0n}
def mb1() -> List<&2, Nat>:
  [b(K.reachable(gb())), b(K.check(ga(), S.request(1n), T.Read{}, 3n)), b(K.check(gb(), S.request(1n), T.Read{}, 3n)), alen(K.audit(ga(), S.request(2n), 1n)), alen(K.audit(gb(), S.request(2n), 1n)), alen(Intent.space_history(gb(), 1n))]

# mn1 and mn2 rechecks: REVIEW-4 probes pb and pc.
def gc() -> T.State:
  T.Event{T.Event{C.world(), T.Person{2n}, T.Grant{1n, T.User{4n}, 4n}, 0n}, T.Person{2n}, T.Grant{3n, T.Agent{2n}, 3n}, 0n}
def gd() -> T.State: T.Event{gc(), T.Person{2n}, T.RevokeAgent{2n}, 0n}
def mn12() -> List<&2, Nat>:
  [b(K.reachable(gc())), has_grant(K.list_grants(gc(), S.request(4n), 3n), T.Fact{T.GrantAgent{}, 3n, 2n, 3n}), code(K.apply(gc(), T.Person{4n}, T.Revoke{3n, T.Agent{2n}}, 0n)), b(K.reachable(gd())), has_grant(K.list_grants(gd(), S.request(4n), 3n), T.Fact{T.GrantAgent{}, 3n, 2n, 3n}), code(K.apply(gd(), T.Person{2n}, T.Revoke{3n, T.Agent{2n}}, 0n))]

# mn3: sync cannot name a user before first sign-in; it can after.
def joined() -> T.State: T.Event{C.world(), T.SignIn{}, T.FirstSignIn{6n, True{}, None{}}, 0n}
def mn3() -> List<&2, Nat>:
  [code(K.apply(C.world(), T.Sync{}, T.SetMembers{50n, [T.User{4n}, T.User{6n}]}, 0n)), code(K.apply(joined(), T.Sync{}, T.SetMembers{50n, [T.User{4n}, T.User{6n}]}, 0n)), code(K.apply(C.world(), T.Sync{}, T.AddMember{50n, T.User{6n}}, 0n))]

# mn4: widening move by editor 3 (REVIEW-4 r4status p5), and the new law conjunct.
def base() -> T.State: T.Event{T.Event{C.world(), T.Person{3n}, T.CreatePage{1n}, 0n}, T.Person{3n}, T.CreateFolder{1n}, 0n}
def hidden() -> T.State: T.Event{base(), T.Person{2n}, T.Grant{5n, T.User{4n}, 1n}, 0n}
def move_shape(+xs: List<&2, T.Fact>, +root: Nat, +destination: Nat) -> Bool:
  Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, destination, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, destination))
def move_law2(+s: T.State, +actor: T.Actor, +root: Nat, +destination: Nat) -> Bool:
  S.implies(P.active_actor(R.snapshot(s), actor) && move_shape(R.snapshot(s), root, destination) && K.check(s, P.actor_request(actor, 0n), T.Edit{}, root) && K.check(s, P.actor_request(actor, 0n), T.Create{}, destination) && Bool.not(S.succeeds(K.apply(s, actor, T.MoveResource{root, destination}, 0n))), forbidden(K.apply(s, actor, T.MoveResource{root, destination}, 0n)))
def mn4() -> List<&2, Nat>:
  [code(K.apply(hidden(), T.Person{3n}, T.MoveResource{4n, 5n}, 0n)), b(move_law2(hidden(), T.Person{3n}, 4n, 5n))]

# MB2: token and sync scope law body at world(), for each out-of-scope command.
def scope_law(+s: T.State, +cmd: T.Command) -> Bool:
  S.implies(Bool.not(Scope.token_allowed(cmd)), Bool.not(S.succeeds(K.apply(s, T.Token{1n}, cmd, 0n)))) && S.implies(Bool.not(Scope.sync_allowed(cmd)), Bool.not(S.succeeds(K.apply(s, T.Sync{}, cmd, 0n))))
def mb2() -> List<&2, Nat>:
  [b(scope_law(C.world(), T.DeleteUser{4n})), b(scope_law(C.world(), T.DisableUser{4n})), b(scope_law(C.world(), T.RevokeAgent{2n})), b(scope_law(C.world(), T.AddAdmin{4n}))]

# New: escalation and sign-in side effects, against the reviewed kernel.
def admitted() -> T.State: T.Event{C.world(), T.SignIn{}, T.FirstSignIn{6n, False{}, None{}}, 0n}
def esc() -> List<&2, Nat>:
  [code(K.apply(C.world(), T.Person{4n}, T.AddAdmin{4n}, 0n)), code(K.apply(C.world(), T.Person{3n}, T.DeleteUser{4n}, 0n)), code(K.apply(C.world(), T.Person{3n}, T.GrantCreator{T.User{3n}}, 0n)), code(K.apply(C.world(), T.Person{3n}, T.EnableUser{4n}, 0n)), b(Subjects.admin(R.snapshot(admitted()), 6n)), code(K.apply(C.world(), T.Sync{}, T.DisableUser{3n}, 0n))]

# New: sleeper membership. Admin 1 joins local group 40 while it holds no grant.
# Group 40 has another manager 2; user 3 manages space 1 and later grants group 40.
def sl0() -> T.State:
  +a = {T.Event{T.Event{C.world(), T.Person{2n}, T.Revoke{1n, T.User{1n}}, 0n}, T.Person{1n}, T.CreateGroup{40n, False{}}, 0n} : T.State}
  T.Event{T.Event{a, T.Person{1n}, T.AppointManager{40n, 1n}, 0n}, T.Person{1n}, T.AddMember{40n, T.User{1n}}, 0n}
def sl1() -> T.State:
  T.Event{T.Event{T.Event{sl0(), T.Person{1n}, T.RemoveManager{40n, 1n}, 0n}, T.Person{2n}, T.Grant{1n, T.User{3n}, 4n}, 0n}, T.Person{3n}, T.Grant{1n, T.Group{40n}, 1n}, 0n}
def sleeper() -> List<&2, Nat>:
  [b(K.reachable(sl1())), b(K.check(sl0(), S.request(1n), T.Read{}, 3n)), b(K.check(sl1(), S.request(1n), T.Read{}, 3n)), alen(K.audit(C.world(), S.request(2n), 1n)), alen(K.audit(sl1(), S.request(3n), 1n)), b(Subjects.member(R.snapshot(sl1()), 40n, 1n))]

def main() -> List<&2, List<&2, Nat>>:
  [mb1(), mn12(), mn3(), mn4(), mb2(), esc(), sleeper()]
```
