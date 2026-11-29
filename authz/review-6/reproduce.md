# Review 6: probe source and outputs

[Review 6 index](../REVIEW-6.md) · [Mutants](mutants.md)

Bend 2.0.36 rejects an import path that contains `.herdr`. Copy `authz/`
to a scratch directory, confirm the copy with `diff -r`, and run there.
Run one `bend` process at a time with `BEND_NO_TELEMETRY=1`. Bend 2.0.36
accepts no `--jobs` or `--threads` option. Build no native binary.

```sh
mkdir -p "$SCRATCH/w" && cp -R authz "$SCRATCH/w/" && diff -r authz "$SCRATCH/w/authz"
cd "$SCRATCH/w"
bend authz/Kernel.bend --check-only    # exit 0, ALL PROOFS CHECK
bend authz/check-closed.bend           # exit 0, True{} (64 cases)
bend authz/LAWS.bend --check-only      # exit 1, 93 TODOs found
# save the block below as authz/laws/r6probe.bend
bend authz/laws/r6probe.bend           # about 10 s
```

## Output at `b7d18de`

```text
[[1, 1, 1, 1, 0, 2], [1, 1, 2, 3, 0], [3, 1, 1], [1, 2, 2, 2, 1, 1, 0], [1, 2, 1, 0], [1, 3, 5, 0], [1, 0, 1, 4, 0], [1, 1, 3, 0], [1, 1, 1, 2, 2, 0], [1, 1, 1, 2, 0], [1, 1, 3, 0]]
```

Order: `esc`, `sleeper`, `payload`, `shadow`, `shadow_direct`, `noise`,
`restrict_cycle`, `token_join`, `collusion`, `demote`, `appoint_path`.
Codes: `100` accepted, `1` `Forbidden`, `2` `Invalid`. For a `Bool`, `1`
is true. An audit length is a count. `payload` lists entry actors, newest
first (`3` is `Person{3}`). `mismatches` counts events where the kernel
routing (`space_entry || KGE.required`) and the intent routing
(`required_entry || IGE.required`) disagree for space 1. `world()` comes
from `laws/progress-cases.bend`: admin 1; space 1 with managers 1 and 2;
folder 2; page 3; editor 3 on space 1; user 4 (synced, no grants); synced
group 50; agents 1 and 2 owned by user 2.

## `r6probe.bend`

```python
import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/subjects.bend as Subjects
import ../kernel/audits.bend as Audits
import ../kernel/group-exposure-audit.bend as KGE
import ./support.bend as S
import ./progress-cases.bend as C
import ./intent-audits.bend as Intent
import ./intent-group-exposure.bend as IGE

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
def alen(+xs: List<&2, T.AuditEntry>) -> Nat: List.length(&2, T.AuditEntry, xs)

def actor_code(+a: T.Actor) -> Nat:
  match a:
    case T.Person{n}: n
    case T.Token{n}: 100n+n
    case T.Sync{}: 200n
    case T.SignIn{}: 300n

# Actor of each entry, newest first; 900 marks an invitation drop.
def actors(+xs: List<&2, T.AuditEntry>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case T.AuditEntry{a, c} <> rest: actor_code(a) <> actors(rest)
    case T.InvitationGrantDropped{i, u, r, k} <> rest: 900n <> actors(rest)

# Count events where kernel and intent rule-84 routing disagree, or the full routing disagrees.
def mismatches(+s: T.State, +space: Nat) -> Nat:
  match s:
    case T.Genesis{a, u, seed}: 0n
    case T.Event{before, actor, cmd, at}:
      +k = {Audits.space_entry(R.snapshot(before), actor, cmd, space) || KGE.required(before, actor, cmd, space) : Bool}
      +i = {Intent.required_entry(R.snapshot(before), actor, cmd, space) || IGE.required(before, actor, cmd, space) : Bool}
      (Bool.pick(Nat, S.bool_same(k, i), 0n, 1n) + mismatches(before, space) : Nat)

def ev(+s: T.State, +a: Nat, +c: T.Command) -> T.State: T.Event{s, T.Person{a}, c, 0n}

# REVIEW-5 rechecks against this commit.
def admitted() -> T.State: T.Event{C.world(), T.SignIn{}, T.FirstSignIn{6n, False{}, None{}}, 0n}
def esc() -> List<&2, Nat>:
  [code(K.apply(C.world(), T.Person{4n}, T.AddAdmin{4n}, 0n)), code(K.apply(C.world(), T.Person{3n}, T.DeleteUser{4n}, 0n)), code(K.apply(C.world(), T.Person{3n}, T.GrantCreator{T.User{3n}}, 0n)), code(K.apply(C.world(), T.Person{3n}, T.EnableUser{4n}, 0n)), b(Subjects.admin(R.snapshot(admitted()), 6n)), code(K.apply(C.world(), T.Sync{}, T.DisableUser{3n}, 0n))]

def sl0() -> T.State:
  ev(ev(ev(ev(C.world(), 2n, T.Revoke{1n, T.User{1n}}), 1n, T.CreateGroup{40n, False{}}), 1n, T.AppointManager{40n, 1n}), 1n, T.AddMember{40n, T.User{1n}})
def sl1() -> T.State:
  ev(ev(ev(sl0(), 1n, T.RemoveManager{40n, 1n}), 2n, T.Grant{1n, T.User{3n}, 4n}), 3n, T.Grant{1n, T.Group{40n}, 1n})
def sleeper() -> List<&2, Nat>:
  [b(K.reachable(sl1())), b(K.check(sl1(), S.request(1n), T.Read{}, 3n)), alen(K.audit(C.world(), S.request(2n), 1n)), alen(K.audit(sl1(), S.request(3n), 1n)), mismatches(sl1(), 1n)]

# Payload: actors of space 1 audit after the late grant; admin 1 is never named.
def payload() -> List<&2, Nat>: actors(K.audit(sl1(), S.request(3n), 1n))

# Shadow: everyone holds viewer when group 40 gets viewer; then everyone is revoked.
def sh0() -> T.State:
  ev(ev(ev(ev(ev(C.world(), 2n, T.Revoke{1n, T.User{1n}}), 2n, T.Grant{1n, T.Group{0n}, 1n}), 1n, T.CreateGroup{40n, False{}}), 1n, T.AppointManager{40n, 1n}), 1n, T.AddMember{40n, T.User{1n}})
def sh1() -> T.State: ev(sh0(), 2n, T.Grant{1n, T.Group{40n}, 1n})
def sh2() -> T.State: ev(sh1(), 2n, T.Revoke{1n, T.Group{0n}})
def shadow() -> List<&2, Nat>:
  [b(K.reachable(sh2())), alen(K.audit(sh0(), S.request(2n), 1n)), alen(K.audit(sh1(), S.request(2n), 1n)), alen(K.audit(sh2(), S.request(2n), 1n)), b(K.check(sh2(), S.request(1n), T.Read{}, 3n)), b(Subjects.member(R.snapshot(sh2()), 40n, 1n)), mismatches(sh2(), 1n)]

# Shadow by an ordinary direct grant to the admin.
def sd2() -> T.State:
  +a = {ev(ev(ev(ev(C.world(), 2n, T.Grant{1n, T.User{1n}, 1n}), 1n, T.CreateGroup{40n, False{}}), 1n, T.AppointManager{40n, 1n}), 1n, T.AddMember{40n, T.User{1n}}) : T.State}
  ev(ev(a, 2n, T.Grant{1n, T.Group{40n}, 1n}), 2n, T.Revoke{1n, T.User{1n}})
def shadow_direct() -> List<&2, Nat>:
  [b(K.reachable(sd2())), alen(K.audit(sd2(), S.request(2n), 1n)), b(K.check(sd2(), S.request(1n), T.Read{}, 3n)), mismatches(sd2(), 1n)]

# Noise: after the late grant, ordinary content creation by editor 3 and manager 2.
def nz() -> T.State: ev(ev(sl1(), 3n, T.CreatePage{2n}), 3n, T.CreateFolder{1n})
def noise() -> List<&2, Nat>:
  [b(K.reachable(nz())), alen(K.audit(sl1(), S.request(3n), 1n)), alen(K.audit(nz(), S.request(3n), 1n)), mismatches(nz(), 1n)]

# Restriction: manager 2 restricts and unrestricts page 3 after the late grant.
def rs() -> T.State: ev(ev(sl1(), 2n, T.Restrict{3n}), 2n, T.Unrestrict{3n})
def restrict_cycle() -> List<&2, Nat>:
  [b(K.reachable(rs())), b(K.check(ev(sl1(), 2n, T.Restrict{3n}), S.request(1n), T.Read{}, 3n)), b(K.check(rs(), S.request(1n), T.Read{}, 3n)), alen(K.audit(rs(), S.request(2n), 1n)), mismatches(rs(), 1n)]

# Token self-join: admin 1's whole-instance editor agent 3 adds admin 1 to group 40.
def tk() -> T.State:
  +a = {ev(ev(ev(ev(C.world(), 2n, T.Revoke{1n, T.User{1n}}), 1n, T.CreateAgent{3n, None{}}), 1n, T.CreateGroup{40n, False{}}), 1n, T.AppointManager{40n, 1n}) : T.State}
  ev(T.Event{a, T.Token{3n}, T.AddMember{40n, T.User{1n}}, 0n}, 2n, T.Grant{1n, T.Group{40n}, 1n})
def token_join() -> List<&2, Nat>:
  [b(K.reachable(tk())), b(K.check(tk(), S.request(1n), T.Read{}, 3n)), alen(K.audit(tk(), S.request(2n), 1n)), mismatches(tk(), 1n)]

# Another admin adds admin 4 to the ungranted group; later grant.
def co() -> T.State:
  +a = {ev(ev(ev(ev(ev(C.world(), 2n, T.Revoke{1n, T.User{1n}}), 1n, T.AddAdmin{4n}), 1n, T.CreateGroup{40n, False{}}), 1n, T.AppointManager{40n, 1n}), 1n, T.AddMember{40n, T.User{4n}}) : T.State}
  ev(ev(a, 1n, T.RemoveManager{40n, 1n}), 2n, T.Grant{1n, T.Group{40n}, 1n})
def collusion() -> List<&2, Nat>:
  [b(K.reachable(co())), b(Subjects.admin(R.snapshot(co()), 4n)), b(K.check(co(), S.request(4n), T.Read{}, 3n)), alen(K.audit(C.world(), S.request(2n), 1n)), alen(K.audit(co(), S.request(2n), 1n)), mismatches(co(), 1n)]

# Admin 1 self-joins, is demoted by admin 4, group is granted, admin 1 is restored.
def dr() -> T.State:
  +a = {ev(ev(ev(ev(ev(C.world(), 2n, T.Revoke{1n, T.User{1n}}), 1n, T.AddAdmin{4n}), 1n, T.CreateGroup{40n, False{}}), 1n, T.AppointManager{40n, 1n}), 1n, T.AddMember{40n, T.User{1n}}) : T.State}
  ev(ev(ev(a, 4n, T.RemoveAdmin{1n}), 2n, T.Grant{1n, T.Group{40n}, 1n}), 4n, T.AddAdmin{1n})
def demote() -> List<&2, Nat>:
  [b(K.reachable(dr())), b(Subjects.admin(R.snapshot(dr()), 1n)), b(K.check(dr(), S.request(1n), T.Read{}, 3n)), alen(K.audit(dr(), S.request(2n), 1n)), mismatches(dr(), 1n)]

# Appointed path: admin 1 self-appoints, is demoted, joins as a non-admin, is restored; then a later grant.
def ap() -> T.State:
  +a = {ev(ev(ev(ev(ev(C.world(), 2n, T.Revoke{1n, T.User{1n}}), 1n, T.AddAdmin{4n}), 1n, T.CreateGroup{40n, False{}}), 1n, T.AppointManager{40n, 1n}), 4n, T.RemoveAdmin{1n}) : T.State}
  ev(ev(ev(a, 1n, T.AddMember{40n, T.User{1n}}), 4n, T.AddAdmin{1n}), 2n, T.Grant{1n, T.Group{40n}, 1n})
def appoint_path() -> List<&2, Nat>:
  [b(K.reachable(ap())), b(K.check(ap(), S.request(1n), T.Read{}, 3n)), alen(K.audit(ap(), S.request(2n), 1n)), mismatches(ap(), 1n)]

def main() -> List<&2, List<&2, Nat>>:
  [esc(), sleeper(), payload(), shadow(), shadow_direct(), noise(), restrict_cycle(), token_join(), collusion(), demote(), appoint_path()]
```
