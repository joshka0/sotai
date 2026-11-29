# Review 8: reproduce

[Review 8 index](../REVIEW-8.md)

## Setup

Bend rejects an import path that contains `.herdr`. Copy the spec to a
scratch folder and run one `bend` process at a time:

```sh
export BEND_NO_TELEMETRY=1
mkdir -p "$SCRATCH/r8"
cp -R authz/Kernel.bend authz/kernel authz/LAWS.bend authz/laws authz/check-closed.bend "$SCRATCH/r8/"
cd "$SCRATCH/r8"
bend Kernel.bend --check-only     # ALL PROOFS CHECK
bend check-closed.bend            # True{}
bend LAWS.bend --check-only       # SOME PROOFS FAIL, 83 TODOs found
```

## New-case runner (`round8.bend`)

```python
import Base
import ./laws/admin-log-cases.bend as L

def main() -> List<&2, Bool>:
  [L.member_list_is_private_case(), L.group_deletion_logs_removal_case(), L.admin_deletion_logs_removals_case()]
```

Output on `bfea2df`: `[True{}, True{}, True{}]`.

## Mutants

Each mutant is one exact text replacement in a fresh copy. Then run
`bend check-closed.bend` (and `bend round8.bend` for M1 and M2).

| Mutant | File | Replace | With | Closed gate |
|---|---|---|---|---|
| reject_all | `kernel/commands.bend` | body of `apply` | `T.Rejected{T.Forbidden{}}` | `False{}` |
| accept_all | `kernel/commands.bend` | `case T.Reject{reason}: T.Rejected{reason}` in `commit_decision` | `case T.Reject{reason}: T.Accepted{T.Event{state, actor, cmd, now}}` | `False{}` |
| deny_all | `kernel/views.bend` | `case +other:` body of `can` | `False{}` | `False{}` |
| grant_all | `kernel/views.bend` | `case +other:` body of `can` | `True{}` | `False{}` |
| no_progress | `kernel/replay.bend` | `evolve(snapshot(before), actor, cmd)` | `snapshot(before)` | `False{}` |
| empty_log | `kernel/admin-membership-audit.bend` | body of `audit` | `Nil{}` | `False{}` |
| M1_groups_next_only | `kernel/admin-membership-audit.bend` | `S.fresh_ids(0n <> List.append(&2, Nat, Groups.candidates(old), Groups.candidates(next)), [])` | `S.fresh_ids(0n <> Groups.candidates(next), [])` | `False{}`; runner `[True, False, True]` |
| M2_admins_next_only | `kernel/admin-membership-audit.bend` | `S.fresh_ids(List.append(&2, Nat, flag_ids(old, T.Admin{}), flag_ids(next, T.Admin{})), [])` | `S.fresh_ids(flag_ids(next, T.Admin{}), [])` | `False{}`; runner `[True, True, False]` |

## Probe (`probe8.bend`)

Put the file in the copy root and run `bend probe8.bend`.

```python
import Base
import ./Kernel.bend as K
import ./kernel/types.bend as T
import ./kernel/facts.bend as F
import ./kernel/replay.bend as R
import ./kernel/subjects.bend as Sub
import ./kernel/tree.bend as Tree
import ./laws/progress-cases.bend as C
import ./laws/support.bend as S

def ev(+s: T.State, +u: Nat, +cmd: T.Command) -> T.State: T.Event{s, T.Person{u}, cmd, 0n}
def sy(+s: T.State, +cmd: T.Command) -> T.State: T.Event{s, T.Sync{}, cmd, 0n}
def b(+x: Bool) -> Nat: Bool.pick(Nat, x, 1n, 0n)
def ok(+o: T.Outcome) -> Nat: b(S.succeeds(o))

# P1: sync nests a local group in synced group 50; the local manager then changes 50's members.
def local40() -> T.State: ev(ev(C.world(), 1n, T.CreateGroup{40n, False{}}), 1n, T.AppointManager{40n, 2n})
def nested() -> T.State: sy(local40(), T.AddMember{50n, T.Group{40n}})
def grown() -> T.State: ev(nested(), 2n, T.AddMember{40n, T.User{3n}})
def everyone_in_50() -> T.State: sy(C.world(), T.AddMember{50n, T.Group{0n}})

def p1() -> List<&2, Nat>:
  [ok(K.apply(local40(), T.Sync{}, T.AddMember{50n, T.Group{40n}}, 0n)), b(K.reachable(grown())), b(Sub.member(R.snapshot(nested()), 50n, 3n)), b(Sub.member(R.snapshot(grown()), 50n, 3n)), ok(K.apply(nested(), T.Person{2n}, T.AddMember{50n, T.User{3n}}, 0n)), b(K.reachable(everyone_in_50())), b(Sub.member(R.snapshot(everyone_in_50()), 50n, 3n))]

# P2: an admin's audited folder grant moves to a space whose audit never names it.
def creator() -> T.State: ev(ev(C.world(), 1n, T.GrantCreator{T.User{3n}}), 3n, T.CreateSpace{})
def self_grant() -> T.State: ev(creator(), 1n, T.Grant{2n, T.User{1n}, 1n})
def dropped() -> T.State: ev(self_grant(), 1n, T.Revoke{1n, T.User{1n}})
def moved() -> T.State: ev(dropped(), 3n, T.MoveResource{2n, 4n})

def len(+xs: List<&2, T.AuditEntry>) -> Nat: List.length(&2, T.AuditEntry, xs)

def grant_count(+xs: List<&2, T.Fact>) -> Nat: List.length(&2, T.Fact, xs)
def listed(+a: T.GrantAnswer) -> Nat:
  match a:
    case T.GrantResults{gs}: grant_count(gs)
    case T.GrantsNotFound{}: 99n

def p2() -> List<&2, Nat>:
  [b(K.reachable(moved())), b(K.check(dropped(), S.request(1n), T.Read{}, 2n)), b(K.check(dropped(), S.request(1n), T.Read{}, 1n)), b(K.check(moved(), S.request(1n), T.Read{}, 3n)), Tree.space_of(99n, R.snapshot(moved()), 2n), len(K.audit(moved(), S.request(3n), 4n)), len(K.audit(moved(), S.request(2n), 1n)), listed(K.list_grants(moved(), S.request(3n), 2n))]

# P3: a manager-only appointment held at promotion is absent from the snapshot.
def appointed() -> T.State: ev(ev(C.world(), 1n, T.CreateGroup{40n, False{}}), 1n, T.AppointManager{40n, 4n})
def promoted() -> T.State: ev(appointed(), 1n, T.AddAdmin{4n})
def unappointed() -> T.State: ev(promoted(), 1n, T.RemoveManager{40n, 4n})

def code(+g: Nat, +m: Bool, +mg: Bool) -> Nat: Nat.add(Nat.mul(g, 10n), Nat.add(Nat.mul(b(m), 2n), b(mg)))

def snap(+gs: List<&2, T.AdminGroupState>) -> List<&2, Nat>:
  match gs:
    case Nil{}: Nil{}
    case T.AdminGroupState{g, m, mg} <> rest: code(g, m, mg) <> snap(rest)

# Promotion snapshot codes are g*10+member*2+manager; change codes add 1000 and use manager before/after.
def groups_of(+es: List<&2, T.AdminMembershipEntry>) -> List<&2, Nat>:
  match es:
    case Nil{}: Nil{}
    case T.AdminPromoted{a, gs, actor} <> rest: List.append(&2, Nat, snap(gs), groups_of(rest))
    case T.AdminGroupChanged{a, g, wm, m, wg, mg, actor} <> rest: Nat.add(1000n, code(g, wg, mg)) <> groups_of(rest)

def p3() -> List<&2, Nat>:
  Nat.add(7000n, b(K.reachable(unappointed()))) <> groups_of(K.admin_membership_audit(unappointed(), S.request(2n)))

def main() -> List<&2, List<&2, Nat>>:
  [p1(), p2(), p3()]
```

Output on `bfea2df`:

```text
[[1n, 1n, 0n, 1n, 0n, 1n, 1n], [1n, 1n, 0n, 1n, 4n, 0n, 3n, 1n], [7001n, 1402n, 2n]]
```

- `p1` (mn1): sync nests local group 40 in synced group 50 (accepted);
  reachable; user 3 not in 50; user 3 in 50 after manager 2 adds them to
  40; direct add to 50 by user 2 rejected; nesting `everyone` reachable;
  user 3 in 50 through `everyone`.
- `p2` (mn2): reachable; admin reads folder 2; admin cannot read space 1;
  admin reads page 3 after the move; folder 2 is in space 4; space 4
  audit has 0 entries; space 1 audit has 3; the grant list of folder 2
  has 1 grant.
- `p3` (mn3): `7001` is the reachability marker (1 = reachable). `1402`
  is the change entry for group 40, manager `True` then `False`. `2` is
  the promotion snapshot: only group 0, member, not manager.
