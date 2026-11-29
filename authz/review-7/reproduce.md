# Review 7: probe and mutants

[Review 7 index](../REVIEW-7.md)

Bend 2.0.36 rejects an import path that contains `.herdr`. Copy `authz/`
to a scratch directory, confirm the copy with `diff -r`, and run there.
Run one `bend` process at a time with `BEND_NO_TELEMETRY=1`. Build no
native binary.

```sh
mkdir -p "$SCRATCH/w" && cp -R authz "$SCRATCH/w/" && diff -r authz "$SCRATCH/w/authz"
cd "$SCRATCH/w"
bend authz/Kernel.bend --check-only         # ALL PROOFS CHECK
bend authz/check-closed.bend                # True{} (70 cases)
bend authz/laws/admin-log-cases.bend        # True{}
bend authz/LAWS.bend --check-only           # 83 TODOs found
# save the block below as authz/laws/r7probe.bend
bend authz/laws/r7probe.bend                # about 10 s
```

## Output at `7ddec3f`

```text
[[1, 0, 0, 9999, 1, 4],
 [1, 1, 1, 0, 0, 1, 1, 0, 0, 8888, 1, 50, 0, 1, 0, 0, 7777, 1, 50, 0, 1, 0, 0],
 [1, 2, 2, 0, 0, 2, 2, 0, 0, 8888, 1, 40, 1, 0, 0, 0, 1, 40, 0, 1, 0, 0, 7777, 1, 40, 1, 0, 0, 0, 1, 40, 0, 1, 0, 0],
 [1, 4, 4, 0, 0, 4, 4, 0, 0, 8888, 4, 0, 1, 0, 0, 0, 4, 50, 1, 0, 0, 0, 4, 50, 0, 1, 0, 0, 1004, 0, 1, 0, 7777, 4, 0, 1, 0, 0, 0, 4, 50, 1, 0, 0, 0, 4, 50, 0, 1, 0, 0, 1004, 0, 1, 0],
 [1, 0, 0, 0, 0, 0, 0, 0, 0, 8888, 7777],
 [1, 3, 3, 0, 3, 3, 3, 0, 3, 8888, 4, 0, 0, 1, 0, 0, 4, 0, 1, 0, 0, 0, 1004, 0, 1, 0, 7777, 4, 0, 0, 1, 0, 0, 4, 0, 1, 0, 0, 0, 1004, 0, 1, 0],
 [0, 2, 2, 0, 0, 2, 2, 0, 0, 8888, 1, 41, 0, 1, 0, 0, 1, 40, 0, 1, 0, 0, 7777, 1, 41, 0, 1, 0, 0, 1, 40, 0, 1, 0, 0],
 [1, 2, 2, 0, 2, 2, 2, 0, 2, 8888, 1001, 0, 1, 0, 1004, 0, 1, 0, 7777, 1001, 0, 1, 0, 1004, 0, 1, 0]]
```

Bend prints `1n`; the `n` suffixes are removed here. Rows in order:
`leak_out`, then `diff` of `leak`, `dg`, `du`, `dsp`, `en`, `nest`,
`demote`.

- `leak_out`: reachable (1); user 2 is an admin (0, no);
  `group_info(2, 50)` returns details (0, no: `GroupNotFound`); `9999`;
  then the subjects named in the commands of the entries that user 2
  reads (`1` and `4`).
- `diff`: reachable, kernel view length for users 1-4, intent view length
  for users 1-4, `8888`, kernel raw log, `7777`, intent raw log.
- Entry codes, newest first: a change is `[admin, group, was_member,
  member, was_manager, manager]`; a promotion is `1000 + admin` followed
  by `group, member, manager` for each listed group.
- `world()` comes from `laws/progress-cases.bend`: admin 1; space 1 with
  managers 1 and 2; folder 2; page 3; editor 3; user 4 (synced, no
  grants); synced group 50; agents 1 and 2 owned by user 2.
- `nest` is not reachable (adding `everyone` as a member is rejected).

## Mutants

Each mutant replaces one exact string in a copy of a kernel file, runs
`bend authz/check-closed.bend`, and restores the file.

| Mutant | File | Edit | `check-closed` |
|---|---|---|---|
| `D1_reject_all` | `reachability.bend` | `reachable(before) && permitted(` to `False{} && permitted(` | `False{}` |
| `D2_grant_all` | `views.bend` | `can` ordinary branch to `True{}` | `False{}` |
| `D3_grant_nothing` | `views.bend` | `can` ordinary branch to `False{}` | `False{}` |
| `M1_groups_next_only` | `admin-membership-audit.bend` | `group_ids` reads `Groups.candidates(next)` only | `True{}` (survives) |
| `M2_admins_next_only` | `admin-membership-audit.bend` | `events` reads `flag_ids(next, T.Admin{})` only | `True{}` (survives) |
| `M3_active_members` | `admin-membership-audit.bend` | `belongs` requires `S.active(xs, u)` instead of `KnownUser` | `False{}` |

The probe under M1 gives row `dg` as kernel `[1, 40, 0, 1, 0, 0]`
against intent `[1, 40, 1, 0, 0, 0, 1, 40, 0, 1, 0, 0]`. Under M2, row
`du` gives kernel `[4, 50, 0, 1, 0, 0, 1004, 0, 1, 0]` against the full
intent log above. So only the open law separates them (mn1).

## `r7probe.bend`

```python
import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/replay.bend as R
import ../kernel/subjects.bend as Subjects
import ../kernel/admin-membership-audit.bend as KA
import ./support.bend as S
import ./progress-cases.bend as C
import ./round6-cases.bend as R6
import ./intent-admin-membership.bend as IA

def b(+x: Bool) -> Nat: Bool.pick(Nat, x, 1n, 0n)

def subj(+x: T.Subject) -> Nat:
  match x:
    case T.User{u}: u
    case T.Group{g}: 500n+g
    case T.Agent{a}: 700n+a
    case T.Anonymous{}: 999n

def subjs(+xs: List<&2, T.Subject>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case h <> t: subj(h) <> subjs(t)

def cmd_subjects(+c: T.Command) -> List<&2, Nat>:
  match c:
    case T.SetMembers{g, ms}: subjs(ms)
    case T.AddMember{g, m}: [subj(m)]
    case T.RemoveMember{g, m}: [subj(m)]
    case other: Nil{}

# Subjects named in each entry's command, newest first, flattened.
def payloads(+xs: List<&2, T.AdminMembershipEntry>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case T.AdminGroupChanged{u, g, a, c, d, e, actor, cmd} <> rest: List.append(&2, Nat, cmd_subjects(cmd), payloads(rest))
    case T.AdminPromoted{u, gs, actor, cmd} <> rest: List.append(&2, Nat, cmd_subjects(cmd), payloads(rest))

def gstates(+xs: List<&2, T.AdminGroupState>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case T.AdminGroupState{g, m, k} <> rest: g <> b(m) <> b(k) <> gstates(rest)

def enc(+xs: List<&2, T.AdminMembershipEntry>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case T.AdminGroupChanged{u, g, a, c, d, e, actor, cmd} <> rest: List.append(&2, Nat, [u, g, b(a), b(c), b(d), b(e)], enc(rest))
    case T.AdminPromoted{u, gs, actor, cmd} <> rest: List.append(&2, Nat, Nat.add(1000n, u) <> gstates(gs), enc(rest))

def groupinfo(+g: T.GroupAnswer) -> Nat:
  match g:
    case T.GroupDetails{m, s}: 1n
    case T.GroupNotFound{}: 0n

def ev(+s: T.State, +a: Nat, +c: T.Command) -> T.State: T.Event{s, T.Person{a}, c, 0n}
def sy(+s: T.State, +c: T.Command) -> T.State: T.Event{s, T.Sync{}, c, 0n}

def vlen(+s: T.State, +u: Nat) -> Nat: List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(s, S.request(u)))
def ilen(+s: T.State, +u: Nat) -> Nat: Bool.pick(Nat, IA.reader(R.snapshot(s), S.request(u)), List.length(&2, T.AdminMembershipEntry, IA.history(s)), 0n)

# [reachable, kernel view len users 1..4, intent view len users 1..4, 8888, kernel raw, 7777, intent raw]
def diff(+s: T.State) -> List<&2, Nat>:
  List.append(&2, Nat, [b(K.reachable(s)), vlen(s, 1n), vlen(s, 2n), vlen(s, 3n), vlen(s, 4n), ilen(s, 1n), ilen(s, 2n), ilen(s, 3n), ilen(s, 4n), 8888n], List.append(&2, Nat, enc(KA.events(s)), 7777n <> enc(IA.history(s))))

# Leak: sync sets group 50 members to admin 1 and ordinary user 4.
def leak() -> T.State: sy(C.world(), T.SetMembers{50n, [T.User{1n}, T.User{4n}]})
def leak_out() -> List<&2, Nat>:
  List.append(&2, Nat, [b(K.reachable(leak())), b(Subjects.admin(R.snapshot(leak()), 2n)), groupinfo(K.group_info(leak(), 2n, 50n)), 9999n], payloads(K.admin_membership_audit(leak(), S.request(2n))))

def joined() -> T.State: ev(R6.local_group(), 2n, T.AddMember{40n, T.User{1n}})
def dg() -> T.State: ev(joined(), 1n, T.DeleteGroup{40n})
def du() -> T.State: ev(sy(ev(C.world(), 1n, T.AddAdmin{4n}), T.AddMember{50n, T.User{4n}}), 1n, T.DeleteUser{4n})
def dsp() -> T.State: ev(C.world(), 2n, T.DeleteResource{1n})
def en() -> T.State: ev(ev(ev(C.world(), 1n, T.AddAdmin{4n}), 1n, T.DisableUser{4n}), 1n, T.EnableUser{4n})
def nest() -> T.State: ev(ev(ev(joined(), 1n, T.CreateGroup{41n, False{}}), 1n, T.AddMember{41n, T.Group{0n}}), 1n, T.AddMember{40n, T.Group{41n}})
def demote() -> T.State: ev(ev(ev(C.world(), 1n, T.AddAdmin{4n}), 4n, T.RemoveAdmin{1n}), 4n, T.AddAdmin{1n})

def main() -> List<&2, List<&2, Nat>>:
  [leak_out(), diff(leak()), diff(dg()), diff(du()), diff(dsp()), diff(en()), diff(nest()), diff(demote())]
```
