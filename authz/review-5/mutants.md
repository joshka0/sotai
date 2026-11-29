# Review 5: mutants

[Review 5 index](../REVIEW-5.md) · [Probe](reproduce.md)

Each mutant is a fresh copy of the scratch `authz/` (with `r5probe.bend`
in `laws/`) with exact string edits. For each, the harness runs
`Kernel.bend --check-only`, `check-closed.bend`, `LAWS.bend --check-only`
and `r5probe.bend`, one process at a time. Run it with
`python3 -I mutants.py "$SCRATCH"`.

## Results

Every mutant prints `ALL PROOFS CHECK` and `93 TODOs found`. "Law
instance" is a law body that the probe evaluates at a concrete state.

| Mutant | Closed | Probe change | Caught by | Finding |
|---|---|---|---|---|
| `creatorgroup` | `False{}` | none | `group_creator_case` | REVIEW-4 mn5 fixed |
| `tokenrevokelink` | `False{}` | none | `token_link_revoke_case` | REVIEW-4 mn5 fixed |
| `widencode` | `True{}` | `mn4` = `[4, 0]` | move law instance | REVIEW-4 mn4 fixed |
| `tokenadmin` | `True{}` | `mb2` = `[1, 1, 0, 1]` | `agent_cannot_administer` instance | REVIEW-4 MB2 fixed |
| `syncadmin` | `False{}` | `mb2` = `[1, 1, 1, 0]` | `actor_scope_case`, scope law instance | REVIEW-4 MB2 fixed |
| `personaddadmin` | `True{}` | `esc[0]` = `100` | nothing | MC1 |
| `persondelete` | `True{}` | `esc[1]` = `100` | nothing | MC1 |
| `personcreator` | `True{}` | `esc[2]` = `100` | nothing | MC1 |
| `personenable` | `True{}` | `esc[3]` = `100` | nothing | MC1 |
| `personremovemanager` | `True{}` | none (not probed) | nothing | MC1 |
| `signinadmin` | `True{}` | `esc[4]` = `1` | nothing | MC3 |
| `syncdisablelocal` | `True{}` | `esc[5]` = `100` | nothing | mn1 |
| `syncsetlocal` | `True{}` | none (not probed) | nothing | mn1 |

"Nothing" means that no closed case fails and that, by the argument in
the finding, no open law becomes false.

## `mutants.py`

```python
import sys, shutil, subprocess, os
S = sys.argv[1]
src = os.path.join(S, 'w', 'authz')
MOVE_OLD = "D.require(can(xs, actor, T.MoveContent{}, r) && can(xs, actor, T.Create{}, d) && (Bool.not(Exposure.widens(xs, r, d, now)) || can(xs, actor, T.Manage{}, r)))"
MUT = {
 'creatorgroup': [('kernel/commands.bend', "case T.CreateSpace{}: D.require(D.creates_space(xs, u))", "case T.CreateSpace{}: D.require(S.active(xs, u) && (S.admin(xs, u) || F.flag(xs, T.CreatorUser{}, u) || F.flag(xs, T.CreatorGroup{}, 0n)))")],
 'tokenrevokelink': [('kernel/authority.bend', "case T.Token{a}: can(xs, actor, T.Share{}, r)", "case T.Token{a}: False{}")],
 'widencode': [('kernel/authority.bend', MOVE_OLD, "Bool.pick(T.Decision, can(xs, actor, T.MoveContent{}, r) && can(xs, actor, T.Create{}, d) && Exposure.widens(xs, r, d, now) && Bool.not(can(xs, actor, T.Manage{}, r)), T.Reject{T.Cycle{}}, " + MOVE_OLD + ")")],
 'tokenadmin': [('kernel/commands.bend', "    case T.RemoveMember{g, m}: token_membership(xs, a, g, m, False{})\n", "    case T.RemoveMember{g, m}: token_membership(xs, a, g, m, False{})\n    case T.DeleteUser{v}: Life.person(xs, F.number(F.field(xs, T.AgentOwner{}, a)), cmd)\n    case T.RevokeAgent{v}: Life.person(xs, F.number(F.field(xs, T.AgentOwner{}, a)), cmd)\n")],
 'syncadmin': [('kernel/lifecycle.bend', "    case T.DisableUser{u}: D.valid_then(F.flag(xs, T.SyncedUser{}, u), D.removal(xs, u))\n", "    case T.DisableUser{u}: D.valid_then(F.flag(xs, T.SyncedUser{}, u), D.removal(xs, u))\n    case T.AddAdmin{u}: D.valid_then(F.flag(xs, T.KnownUser{}, u), T.Permit{})\n")],
 'personaddadmin': [('kernel/lifecycle.bend', "case T.AddAdmin{v}: D.valid_then(F.flag(xs, T.KnownUser{}, v), D.require(S.admin(xs, u)))", "case T.AddAdmin{v}: D.valid_then(F.flag(xs, T.KnownUser{}, v), D.require(True{}))")],
 'persondelete': [('kernel/lifecycle.bend', "case T.DeleteUser{v}: Bool.pick(T.Decision, S.admin(xs, u),", "case T.DeleteUser{v}: Bool.pick(T.Decision, True{},")],
 'personcreator': [('kernel/lifecycle.bend', "case T.GrantCreator{g}: Bool.pick(T.Decision, S.admin(xs, u),", "case T.GrantCreator{g}: Bool.pick(T.Decision, True{},")],
 'personenable': [('kernel/lifecycle.bend', "D.require(S.admin(xs, u) && Bool.not(F.flag(xs, T.SyncDisabled{}, v)))", "D.require(Bool.not(F.flag(xs, T.SyncDisabled{}, v)))")],
 'personremovemanager': [('kernel/lifecycle.bend', "case T.RemoveManager{g, v}: manager_change(xs, u, g, v)", "case T.RemoveManager{g, v}: D.valid_then(S.group_exists(xs, g) && F.flag(xs, T.KnownUser{}, v), T.Permit{})")],
 'signinadmin': [('kernel/admission.bend', "  redeem(xs, Bool.pick(", "  F.put(redeem(xs, Bool.pick("), ('kernel/admission.bend', ")), u, invite)\n", ")), u, invite), T.Fact{T.Admin{}, u, 0n, 0n})\n")],
 'syncdisablelocal': [('kernel/lifecycle.bend', "case T.DisableUser{u}: D.valid_then(F.flag(xs, T.SyncedUser{}, u), D.removal(xs, u))", "case T.DisableUser{u}: D.removal(xs, u)")],
 'syncsetlocal': [('kernel/lifecycle.bend', "F.flag(xs, T.SyncedGroup{}, g) && D.members_valid(xs, g, members)", "(F.flag(xs, T.SyncedGroup{}, g) || F.flag(xs, T.LocalGroup{}, g)) && D.members_valid(xs, g, members)")],
}
env = dict(os.environ, BEND_NO_TELEMETRY='1')
def run(root, args):
    p = subprocess.run(['bend'] + args, cwd=root, env=env, capture_output=True, text=True, timeout=900)
    out = (p.stdout + p.stderr).strip().splitlines()
    return f"exit {p.returncode}: " + ' | '.join(l for l in out[-3:] if l)
names = sys.argv[2:] or list(MUT)
for name in names:
    root = os.path.join(S, 'm', name)
    if os.path.exists(root): shutil.rmtree(root)
    shutil.copytree(src, os.path.join(root, 'authz'))
    for f, old, new in MUT[name]:
        p = os.path.join(root, 'authz', f)
        t = open(p).read()
        assert t.count(old) == 1, (name, f, t.count(old))
        open(p, 'w').write(t.replace(old, new))
    print('==', name, flush=True)
    print(' kernel ', run(root, ['authz/Kernel.bend', '--check-only']), flush=True)
    print(' closed ', run(root, ['authz/check-closed.bend']), flush=True)
    print(' laws   ', run(root, ['authz/LAWS.bend', '--check-only']), flush=True)
    print(' probe  ', run(root, ['authz/laws/r5probe.bend']), flush=True)
    shutil.rmtree(root)
```
