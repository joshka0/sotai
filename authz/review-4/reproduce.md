# Review 4: how to reproduce

[Review 4 index](../REVIEW-4.md)

Bend 2.0.36 rejects an import path that contains `.herdr`. Copy `authz/`
to a scratch directory, confirm the copy with `diff -r`, and run there.
Run one `bend` process at a time with `BEND_NO_TELEMETRY=1`. Build no
native binary.

## Probes

Save each block as `authz/laws/<name>.bend` in the copy. Bend refuses to
run a file that imports open laws, so first make a law-free copy of the
move progress helpers:

```sh
awk '/^law /{skip=1} /^def /{skip=0} !skip' authz/laws/move-progress.bend > authz/laws/mpdefs.bend
```

Then run `bend authz/laws/r4probe.bend` and `bend authz/laws/r4status.bend`.

### `r4probe`

```python
import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/audits.bend as Audits
import ./support.bend as S
import ./progress-cases.bend as C
import ./intent-audits.bend as Intent
import ./mpdefs.bend as MP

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

def grants_len(+a: T.GrantAnswer) -> Nat:
  match a:
    case T.GrantResults{xs}: (10n + List.length(&2, T.Fact, xs) : Nat)
    case T.GrantsNotFound{}: 0n

def has_grant(+a: T.GrantAnswer, +f: T.Fact) -> Nat:
  match a:
    case T.GrantResults{xs}: b(F.has(xs, f))
    case T.GrantsNotFound{}: 9n

def alen(+xs: List<&2, T.AuditEntry>) -> Nat: List.length(&2, T.AuditEntry, xs)

# A: admin 1 reads space 1 silently through a local group that holds a grant.
def ga() -> T.State:
  +g = {T.Event{T.Event{T.Event{C.world(), T.Person{2n}, T.Revoke{1n, T.User{1n}}, 0n}, T.Person{1n}, T.CreateGroup{40n, False{}}, 0n}, T.Person{1n}, T.AppointManager{40n, 2n}, 0n} : T.State}
  T.Event{g, T.Person{2n}, T.Grant{1n, T.Group{40n}, 1n}, 0n}
def gb() -> T.State:
  T.Event{T.Event{ga(), T.Person{1n}, T.AppointManager{40n, 1n}, 0n}, T.Person{1n}, T.AddMember{40n, T.User{1n}}, 0n}
def pa() -> List<&2, Nat>:
  [b(K.reachable(gb())), b(K.check(ga(), S.request(1n), T.Read{}, 3n)), b(K.check(gb(), S.request(1n), T.Read{}, 3n)), alen(K.audit(ga(), S.request(2n), 1n)), alen(K.audit(gb(), S.request(2n), 1n)), alen(Intent.space_history(gb(), 1n))]

# B: second manager 4 sees but cannot revoke owner 2's agent grant.
def gc() -> T.State:
  T.Event{T.Event{C.world(), T.Person{2n}, T.Grant{1n, T.User{4n}, 4n}, 0n}, T.Person{2n}, T.Grant{3n, T.Agent{2n}, 3n}, 0n}
def pb() -> List<&2, Nat>:
  [b(K.reachable(gc())), has_grant(K.list_grants(gc(), S.request(4n), 3n), T.Fact{T.GrantAgent{}, 3n, 2n, 3n}), code(K.apply(gc(), T.Person{4n}, T.Revoke{3n, T.Agent{2n}}, 0n)), code(K.apply(gc(), T.Person{4n}, T.Revoke{3n, T.User{3n}}, 0n))]

# C: a revoked agent's grant can never be revoked and stays listed.
def gd() -> T.State: T.Event{gc(), T.Person{2n}, T.RevokeAgent{2n}, 0n}
def pc() -> List<&2, Nat>:
  [b(K.reachable(gd())), code(K.apply(gd(), T.Person{2n}, T.Revoke{3n, T.Agent{2n}}, 0n)), code(K.apply(gd(), T.Person{1n}, T.Revoke{3n, T.Agent{2n}}, 0n)), has_grant(K.list_grants(gd(), S.request(4n), 3n), T.Fact{T.GrantAgent{}, 3n, 2n, 3n})]

# D: new progress premises are satisfiable in world().
def pd() -> List<&2, Nat>:
  +xs = R.snapshot(C.world())
  [b(MP.safe_move(xs, 3n, 1n)), b(MP.delete_authority(xs, T.Person{3n}, 2n, 0n)), b(MP.delete_authority(xs, T.Person{2n}, 1n, 0n)), alen(Audits.space_events(C.world(), 1n)), alen(Intent.space_history(C.world(), 1n)), alen(Audits.agent_events(C.world(), 1n))]

def main() -> List<&2, List<&2, Nat>>:
  [pa(), pb(), pc(), pd()]
```

### `r4status`

```python
import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ./support.bend as S
import ./progress-cases.bend as C
import ./r4probe.bend as P

# mn3/rule 77: foreign agent 1 (owner 2) and missing 98, as user 3.
def n1() -> List<&2, Nat>:
  [P.code(K.apply(C.world(), T.Person{3n}, T.EditAgent{1n, 1n, None{}}, 0n)), P.code(K.apply(C.world(), T.Person{3n}, T.EditAgent{98n, 1n, None{}}, 0n)), P.code(K.apply(C.world(), T.Person{3n}, T.RevokeAgent{1n}, 0n)), P.code(K.apply(C.world(), T.Person{3n}, T.RevokeAgent{98n}, 0n)), P.code(K.apply(C.world(), T.Person{3n}, T.CreateAgent{1n, None{}}, 0n))]

# mn2/rule 76: scoped agent 2 (folder 2) on published space 1.
def n2() -> List<&2, Nat>:
  +p = {T.Event{C.world(), T.Person{2n}, T.Publish{1n}, 0n} : T.State}
  [P.b(K.check(p, S.anon(), T.Read{}, 1n)), P.b(K.check(p, T.Request{T.Agent{2n}, 0n, None{}}, T.Read{}, 1n)), P.b(K.check(C.world(), T.Request{T.Agent{2n}, 0n, None{}}, T.Read{}, 1n))]

# mn1/rule 75: link 4 expired at 10.
def n3() -> List<&2, Nat>:
  [K.recheck(C.shared(), T.Request{T.User{3n}, 10n, Some{4n}}, 3n), K.recheck(C.shared(), T.Request{T.Agent{1n}, 10n, Some{4n}}, 3n), K.recheck(C.shared(), T.Request{T.Anonymous{}, 10n, Some{4n}}, 3n)]

# mn4/rule 78: user gain still needs manager; agent-only gain does not.
def base() -> T.State: T.Event{T.Event{C.world(), T.Person{3n}, T.CreatePage{1n}, 0n}, T.Person{3n}, T.CreateFolder{1n}, 0n}
def hidden() -> T.State: T.Event{base(), T.Person{2n}, T.Grant{5n, T.User{4n}, 1n}, 0n}
def p5() -> List<&2, Nat>:
  +agentonly = {T.Event{C.world(), T.Person{3n}, T.CreatePage{1n}, 0n} : T.State}
  [P.code(K.apply(base(), T.Person{3n}, T.MoveResource{4n, 5n}, 0n)), P.code(K.apply(hidden(), T.Person{3n}, T.MoveResource{4n, 5n}, 0n)), P.code(K.apply(agentonly, T.Person{3n}, T.MoveResource{4n, 2n}, 0n))]

# mn5: one server clock; link 6 on folder 5 expires at 10.
def linked() -> T.State: T.Event{base(), T.Person{2n}, T.CreateLink{5n, Some{10n}}, 0n}
def p6() -> List<&2, Nat>:
  +moved = {T.Event{linked(), T.Person{3n}, T.MoveResource{4n, 5n}, 20n} : T.State}
  [P.code(K.apply(linked(), T.Person{3n}, T.MoveResource{4n, 5n}, 5n)), P.code(K.apply(linked(), T.Person{3n}, T.MoveResource{4n, 5n}, 20n)), P.b(K.reachable(moved)), P.b(K.check(moved, T.Request{T.Anonymous{}, 20n, Some{6n}}, T.Read{}, 4n))]

def main() -> List<&2, List<&2, Nat>>:
  [n1(), n2(), n3(), p5(), p6()]
```

## Outputs at `d8ece23`

| Probe | Output |
|---|---|
| `r4probe` | `[[1,0,1,2,2,2], [1,1,7,100], [1,2,2,1], [1,1,1,2,2,0]]` (pa, pb, pc, pd) |
| `r4status` | `[[7,7,7,7,100], [1,1,0], [3,3,0], [100,1,100], [1,100,1,0]]` (n1, n2, n3, p5, p6) |

## Mutants

Each mutant is a fresh copy of `authz/` with one edit. For each, run
`bend authz/Kernel.bend --check-only`, `bend authz/check-closed.bend`, and
`bend authz/LAWS.bend --check-only`. Every mutant type-checks (`ALL PROOFS
CHECK`) and keeps `91 TODOs found`.

| Mutant | File | Edit | Closed |
|---|---|---|---|
| `move` | `kernel/authority.bend` | `move`: `can(…, T.MoveContent{}, r)` becomes `T.Manage{}` | `False{}` |
| `delete` | `kernel/authority.bend` | `delete`: the `T.Delete{}` scan becomes `T.Manage{}` | `False{}` |
| `spaceaudit` | `kernel/audits.bend` | `space_events` filter gets `\|\| True{}` | `False{}` |
| `agentaudit` | `kernel/audits.bend` | `agent_events` last case prepends `AuditEntry{actor, cmd}` | `False{}` |
| `creatorgroup` | `kernel/commands.bend` | person `CreateSpace` also needs admin, `CreatorUser`, or `CreatorGroup{0}` | `True{}` |
| `tokenrevokelink` | `kernel/authority.bend` | `token_link_authority` token case returns `False{}` | `True{}` |
| `widencode` | `kernel/authority.bend` | widening rejection returns `Reject{Cycle}` instead of `Forbidden` | `True{}` |
| `tokenadmin` | `kernel/commands.bend` | `token_decision` sends `DisableUser`, `DeleteUser`, `RevokeAgent` to `Life.person` with the owner id | `True{}` |
| `syncadmin` | `kernel/lifecycle.bend` | `sync` permits `AddAdmin` (known user) and `DeleteUser` (via `removal`) | `True{}` |

For each surviving mutant, the finding names the open laws that touch the
changed command and explains why each stays true.
