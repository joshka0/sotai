# Review 3: how to reproduce

[Review 3 index](../REVIEW-3.md)

Bend 2.0.36 rejects an import path that contains `.herdr`. Copy `authz/`
to a scratch directory, confirm the copy with `diff -r`, and run there.
Run one `bend` process at a time with `BEND_NO_TELEMETRY=1`. Bend accepts
no `--jobs` or `--threads` option. Build no native binary.

## Probes

Save each block as `authz/laws/<name>.bend` in the copy, then run
`bend authz/laws/<name>.bend`. `probe4`-`probe6` import `probe3`.

### `probe3`

```python
import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/views.bend as V
import ../kernel/space-directory.bend as Directory
import ./support.bend as S
import ./progress-cases.bend as C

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

def grants_code(+a: T.GrantAnswer) -> Nat:
  match a:
    case T.GrantResults{xs}: 1n
    case T.GrantsNotFound{}: 0n

# B1: hidden and missing scope roots
def b1() -> List<&2, Nat>:
  [b(K.check(C.restricted(), S.request(3n), T.Read{}, 2n)), code(K.apply(C.restricted(), T.Person{3n}, T.CreateAgent{95n, 1n, Some{[2n]}})), code(K.apply(C.restricted(), T.Person{3n}, T.CreateAgent{95n, 1n, Some{[3n]}})), code(K.apply(C.restricted(), T.Person{3n}, T.CreateAgent{95n, 1n, Some{[77n]}})), b(K.check(C.world(), S.request(4n), T.Read{}, 1n)), code(K.apply(C.world(), T.Person{4n}, T.CreateAgent{95n, 1n, Some{[1n]}})), code(K.apply(C.world(), T.Person{4n}, T.CreateAgent{95n, 1n, Some{[78n]}}))]

# M1: non-space-manager restrictor with an earlier direct manager grant
def m1() -> List<&2, Nat>:
  +g = {T.Event{C.world(), T.Person{2n}, T.Grant{2n, T.User{3n}, 4n}} : T.State}
  +r = {T.Event{g, T.Person{3n}, T.Restrict{2n}} : T.State}
  +u = {T.Event{r, T.Person{3n}, T.Unrestrict{2n}} : T.State}
  [b(K.reachable(u)), F.grant_value(R.snapshot(u), T.User{3n}, 2n), b(K.check(u, S.request(3n), T.Manage{}, 2n))]

# M2: directory managers for signed-in viewer and anonymous
def m2() -> List<&2, Nat>:
  +s = {T.Event{C.world(), T.Person{2n}, T.Grant{1n, T.User{4n}, 1n}} : T.State}
  +p = {T.Event{s, T.Person{2n}, T.Publish{1n}} : T.State}
  [grants_code(K.list_grants(s, S.request(4n), 1n)), b(Directory.manager_present(K.space_directory(s, S.request(4n)), 1n, T.Fact{T.GrantUser{}, 1n, 2n, 4n})), b(Directory.manager_present(K.space_directory(p, S.anon()), 1n, T.Fact{T.GrantUser{}, 1n, 2n, 4n}))]

# m1: membership by a non-manager
def gm() -> T.State:
  +a = {T.Event{T.Event{C.world(), T.Person{1n}, T.CreateGroup{40n, False{}}}, T.Person{1n}, T.CreateGroup{41n, False{}}} : T.State}
  T.Event{T.Event{a, T.Person{1n}, T.AppointManager{40n, 2n}}, T.Person{2n}, T.AddMember{40n, T.Group{41n}}}
def m1g() -> List<&2, Nat>:
  [b(K.reachable(gm())), code(K.apply(gm(), T.Person{3n}, T.AddMember{41n, T.Group{40n}})), code(K.apply(gm(), T.Person{3n}, T.AddMember{77n, T.User{4n}})), code(K.apply(gm(), T.Person{3n}, T.AddMember{40n, T.User{4n}})), code(K.apply(gm(), T.Person{3n}, T.AddMember{50n, T.User{4n}}))]

# m3: deleted user leaves no manager metadata or grant
def m3() -> List<&2, Nat>:
  +s = {T.Event{C.world(), T.Person{1n}, T.DeleteUser{2n}} : T.State}
  [b(K.reachable(s)), b(Directory.manager_present(K.space_directory(s, S.request(1n)), 1n, T.Fact{T.GrantUser{}, 1n, 2n, 4n})), F.grant_value(R.snapshot(s), T.User{2n}, 1n), code(K.apply(s, T.Person{1n}, T.Revoke{1n, T.User{2n}}))]

# m4/m5
def m45() -> List<&2, Nat>:
  +d = {T.Event{C.world(), T.Sync{}, T.DisableUser{4n}} : T.State}
  [code(K.apply(d, T.Person{1n}, T.EnableUser{4n})), code(K.apply(C.world(), T.Person{2n}, T.DeleteResource{1n}))]

# m10: admin revocation readable by owner and admin
def m10() -> List<&2, Nat>:
  +s = {T.Event{C.world(), T.Person{1n}, T.RevokeAgent{91n}} : T.State}
  [List.length(&2, T.AuditEntry, K.agent_audit(s, S.request(2n), 91n)), List.length(&2, T.AuditEntry, K.agent_audit(s, S.request(1n), 91n)), List.length(&2, T.AuditEntry, K.agent_audit(s, S.request(3n), 91n))]

def main() -> List<&2, List<&2, Nat>>:
  [b1(), m1(), m2(), m1g(), m3(), m45(), m10()]
```

### `probe4`

```python
import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ./support.bend as S
import ./progress-cases.bend as C
import ./probe3.bend as P

# n1: agent ids are caller chosen; existence of another user's agent leaks
def n1() -> List<&2, Nat>:
  [P.code(K.apply(C.world(), T.Person{3n}, T.CreateAgent{90n, 1n, None{}})), P.code(K.apply(C.world(), T.Person{3n}, T.CreateAgent{99n, 1n, None{}})), P.code(K.apply(C.world(), T.Person{3n}, T.EditAgent{90n, 1n, None{}})), P.code(K.apply(C.world(), T.Person{3n}, T.EditAgent{98n, 1n, None{}})), P.code(K.apply(C.world(), T.Person{3n}, T.RevokeAgent{90n})), P.code(K.apply(C.world(), T.Person{3n}, T.RevokeAgent{98n}))]

# n2: scoped agent 91 (folder 2) cannot read a published space that anonymous reads
def n2() -> List<&2, Nat>:
  +p = {T.Event{C.world(), T.Person{2n}, T.Publish{1n}} : T.State}
  [P.b(K.check(p, S.anon(), T.Read{}, 1n)), P.b(K.check(p, T.Request{T.Agent{91n}, 0n, None{}}, T.Read{}, 1n)), P.b(K.check(p, S.request(2n), T.Read{}, 1n))]

# n3: link-bound sessions close at expiry although the subject keeps its own access
def n3() -> List<&2, Nat>:
  [K.recheck(C.shared(), T.Request{T.User{3n}, 10n, Some{4n}}, 3n), K.recheck(C.shared(), T.Request{T.User{3n}, 10n, None{}}, 3n), P.b(K.check(C.shared(), T.Request{T.User{3n}, 10n, Some{4n}}, T.Edit{}, 3n)), K.recheck(C.shared(), T.Request{T.Agent{90n}, 10n, Some{4n}}, 3n), P.b(K.check(C.shared(), T.Request{T.Agent{90n}, 10n, Some{4n}}, T.Edit{}, 3n))]

# n4: an editor's move outcome reveals a grant that the editor cannot list
def n4() -> List<&2, Nat>:
  +base = {T.Event{C.world(), T.Person{3n}, T.CreatePage{1n}} : T.State}
  +hidden = {T.Event{T.Event{C.world(), T.Person{2n}, T.Grant{2n, T.User{4n}, 1n}}, T.Person{3n}, T.CreatePage{1n}} : T.State}
  [P.b(K.reachable(base)), P.b(K.reachable(hidden)), P.code(K.apply(base, T.Person{3n}, T.MoveResource{4n, 2n, 0n})), P.code(K.apply(hidden, T.Person{3n}, T.MoveResource{4n, 2n, 0n})), P.grants_code(K.list_grants(hidden, S.request(3n), 2n))]

# n5: the kernel lets a plain editor move and delete (progress the laws do not require)
def n5() -> List<&2, Nat>:
  [P.b(K.check(C.world(), S.request(3n), T.Manage{}, 3n)), P.code(K.apply(C.world(), T.Person{3n}, T.MoveResource{3n, 1n, 0n})), P.code(K.apply(C.world(), T.Person{3n}, T.DeleteResource{3n}))]

# n6: manager deletes space; audit readers afterwards
def n6() -> List<&2, Nat>:
  +s = {T.Event{C.world(), T.Person{2n}, T.DeleteResource{1n}} : T.State}
  [List.length(&2, T.AuditEntry, K.audit(s, S.request(1n), 1n)), List.length(&2, T.AuditEntry, K.audit(s, S.request(2n), 1n))]

def main() -> List<&2, List<&2, Nat>>:
  [n1(), n2(), n3(), n4(), n5(), n6()]
```

### `probe5`

```python
import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ./support.bend as S
import ./progress-cases.bend as C
import ./probe3.bend as P

# Editor 3 creates page 4 and folder 5 in space 1. In "hidden", manager 2
# grants user 4 viewer on folder 5. Editor 3 cannot list that grant.
def base() -> T.State:
  T.Event{T.Event{C.world(), T.Person{3n}, T.CreatePage{1n}}, T.Person{3n}, T.CreateFolder{1n}}
def hidden() -> T.State: T.Event{base(), T.Person{2n}, T.Grant{5n, T.User{4n}, 1n}}
def link() -> T.State: T.Event{base(), T.Person{2n}, T.CreateLink{5n, None{}}}

def main() -> List<&2, Nat>:
  [P.b(K.reachable(hidden())), P.b(K.reachable(link())), P.code(K.apply(base(), T.Person{3n}, T.MoveResource{4n, 5n, 0n})), P.code(K.apply(hidden(), T.Person{3n}, T.MoveResource{4n, 5n, 0n})), P.code(K.apply(link(), T.Person{3n}, T.MoveResource{4n, 5n, 0n})), P.grants_code(K.list_grants(hidden(), S.request(3n), 5n))]
```

### `probe6`

```python
import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ./support.bend as S
import ./progress-cases.bend as C
import ./probe3.bend as P

# Without agent 91 (scoped to folder 2), editor 3 may move page 4 into folder 2.
def noagent() -> T.State: T.Event{C.world_tree(), T.Person{3n}, T.CreatePage{1n}}
def withagent() -> T.State: T.Event{C.world(), T.Person{3n}, T.CreatePage{1n}}

# Link 6 on folder 5 expires at 10. The move carries a stale clock 20.
def linked() -> T.State:
  T.Event{T.Event{T.Event{C.world(), T.Person{3n}, T.CreatePage{1n}}, T.Person{3n}, T.CreateFolder{1n}}, T.Person{2n}, T.CreateLink{5n, Some{10n}}}
def moved() -> T.State: T.Event{linked(), T.Person{3n}, T.MoveResource{4n, 5n, 20n}}

def main() -> List<&2, Nat>:
  [P.code(K.apply(noagent(), T.Person{3n}, T.MoveResource{4n, 2n, 0n})), P.code(K.apply(withagent(), T.Person{3n}, T.MoveResource{4n, 2n, 0n})), P.code(K.apply(linked(), T.Person{3n}, T.MoveResource{4n, 5n, 5n})), P.code(K.apply(linked(), T.Person{3n}, T.MoveResource{4n, 5n, 20n})), P.b(K.reachable(moved())), P.b(K.check(linked(), T.Request{T.Anonymous{}, 5n, Some{6n}}, T.Read{}, 4n)), P.b(K.check(moved(), T.Request{T.Anonymous{}, 5n, Some{6n}}, T.Read{}, 4n))]
```

Outputs at `c65e7db`:

| Probe | Output |
|---|---|
| `probe3` | `[[0,7,7,7,0,7,7], [1,4,1], [0,1,0], [1,1,1,1,1], [1,0,0,2], [1,100], [1,1,0]]` (b1, m1, m2, m1g, m3, m45, m10) |
| `probe4` | `[[2,100,1,2,1,2], [1,0,1], [0,3,1,0,1], [1,1,1,1,0], [0,100,100], [3,0]]` (n1-n6) |
| `probe5` | `[1,1,100,1,1,0]` |
| `probe6` | `[100,1,1,100,1,0,1]` |

In `probe4`, `n4` shows a rejection in both states. The agent 91 scope
causes the first one; `probe5` repeats the test with a folder outside any
agent scope.

## Mutants

Each mutant is a fresh copy of `authz/` with one edit. For each, run
`bend authz/Kernel.bend --check-only`, `bend authz/check-closed.bend`, and
`bend authz/LAWS.bend --check-only`.

| Mutant | Edit | Kernel | Closed | Laws |
|---|---|---|---|---|
| `move` | `authority.bend` `move`: `MoveContent` becomes `Manage` | checks | `True{}` | 87 TODOs |
| `delete` | `authority.bend` `delete`: second `all_below(…, T.Delete{})` becomes `T.Manage{}` | checks | `True{}` | 87 TODOs |
| `spaceaudit` | `audits.bend` `space_events`: filter is `space_entry(…) \|\| True{}` | checks | `True{}` | 87 TODOs |
| `agentaudit` | `audits.bend` `agent_events`: the last case prepends `AuditEntry{actor, cmd}` | checks | `True{}` | 87 TODOs |
| `r2audit` | `audits.bend` `audit` returns `space_events(state, space)` | checks | `False{}` | 87 TODOs |
| `r2grants` | `grants-view.bend` `list_grants` returns `GrantsNotFound{}` | checks | `False{}` | 87 TODOs |
| `r2recheck` | `views.bend` `recheck` without a link returns `0` when `now > 0` | checks | `False{}` | 87 TODOs |

"87 TODOs" means that the laws still parse and type-check. Open laws do
not execute. For the four surviving mutants, the major findings explain
by reading why every open law stays true.
