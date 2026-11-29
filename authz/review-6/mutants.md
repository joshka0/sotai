# Review 6: mutants

[Review 6 index](../REVIEW-6.md) · [Probe](reproduce.md)

Each mutant is a fresh copy of the scratch `authz/` (with `r6probe.bend`
in `laws/`) with exact string edits. For each, the harness runs
`Kernel.bend --check-only`, `check-closed.bend`, `LAWS.bend --check-only`
and `r6probe.bend`, one process at a time. Run it with
`python3 -I mutants.py "$SCRATCH"`.

## Results

Every mutant prints `ALL PROOFS CHECK` and `93 TODOs found`.

| Mutant | Closed | Probe change | Caught by | Finding |
|---|---|---|---|---|
| `personaddadmin` | `False{}` | `esc[0]` = `100` | `non_admin_commands_rejected_case` | REVIEW-5 MC1 fixed |
| `persondelete` | `False{}` | `esc[1]` = `100` | same | REVIEW-5 MC1 fixed |
| `personcreator` | `False{}` | `esc[2]` = `100` | same | REVIEW-5 MC1 fixed |
| `personenable` | `False{}` | `esc[3]` = `100` | same | REVIEW-5 MC1 fixed |
| `personremovemanager` | `False{}` | none (not probed) | same | REVIEW-5 MC1 fixed |
| `signinadmin` | `False{}` | `esc[4]` = `1` | `sign_in_has_no_extra_authority_case` | REVIEW-5 MC3 fixed |
| `syncdisablelocal` | `False{}` | `esc[5]` = `100` | `sync_local_targets_rejected_case` | REVIEW-5 mn1 fixed |
| `syncsetlocal` | `False{}` | none (not probed) | same | REVIEW-5 mn1 fixed |
| `geoff` | `False{}` | rule-84 entries gone (`sleeper[3]` = `2`) | `late_group_grant_audit_case` | none |
| `geanyjoin` | `True{}` | none | open exact-content law only | none (see below) |
| `genoappoint` | `True{}` | `appoint_path` = `[1, 1, 2, 1]` | open exact-content law only | mn2 |

`geanyjoin` marks every acting user as joined. The mark names the actor,
not the added user, so it changes routing only when that actor later
becomes a member of the group. The probe histories do not reach that
case. I report no finding for it: the exact-content law separates it, and
the reviewed kernel does not have it.

## `mutants.py`

```python
import sys, shutil, subprocess, os
S = sys.argv[1]
src = os.path.join(S, 'w', 'authz')
MUT = {
 'personaddadmin': [('kernel/lifecycle.bend', "case T.AddAdmin{v}: D.valid_then(F.flag(xs, T.KnownUser{}, v), D.require(S.admin(xs, u)))", "case T.AddAdmin{v}: D.valid_then(F.flag(xs, T.KnownUser{}, v), D.require(True{}))")],
 'persondelete': [('kernel/lifecycle.bend', "case T.DeleteUser{v}: Bool.pick(T.Decision, S.admin(xs, u),", "case T.DeleteUser{v}: Bool.pick(T.Decision, True{},")],
 'personcreator': [('kernel/lifecycle.bend', "case T.GrantCreator{g}: Bool.pick(T.Decision, S.admin(xs, u),", "case T.GrantCreator{g}: Bool.pick(T.Decision, True{},")],
 'personenable': [('kernel/lifecycle.bend', "D.require(S.admin(xs, u) && Bool.not(F.flag(xs, T.SyncDisabled{}, v)))", "D.require(Bool.not(F.flag(xs, T.SyncDisabled{}, v)))")],
 'personremovemanager': [('kernel/lifecycle.bend', "case T.RemoveManager{g, v}: manager_change(xs, u, g, v)", "case T.RemoveManager{g, v}: D.valid_then(S.group_exists(xs, g) && F.flag(xs, T.KnownUser{}, v), T.Permit{})")],
 'signinadmin': [('kernel/admission.bend', "  redeem(xs, Bool.pick(", "  F.put(redeem(xs, Bool.pick("), ('kernel/admission.bend', ")), u, invite)\n", ")), u, invite), T.Fact{T.Admin{}, u, 0n, 0n})\n")],
 'syncdisablelocal': [('kernel/lifecycle.bend', "case T.DisableUser{u}: D.valid_then(F.flag(xs, T.SyncedUser{}, u), D.removal(xs, u))", "case T.DisableUser{u}: D.removal(xs, u)")],
 'syncsetlocal': [('kernel/lifecycle.bend', "F.flag(xs, T.SyncedGroup{}, g) && D.members_valid(xs, g, members)", "(F.flag(xs, T.SyncedGroup{}, g) || F.flag(xs, T.LocalGroup{}, g)) && D.members_valid(xs, g, members)")],
 'geoff': [('kernel/audits.bend', " || GroupExposure.required(before, actor, cmd, space))", ")")],
 'geanyjoin': [('kernel/group-exposure-audit.bend', "includes_self(xs, who, u) && (S.admin(xs, u) || self_appointed(before, u, g))", "True{}")],
 'genoappoint': [('kernel/group-exposure-audit.bend', "(S.admin(xs, u) || self_appointed(before, u, g))", "S.admin(xs, u)")],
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
    print(' probe  ', run(root, ['authz/laws/r6probe.bend']), flush=True)
    shutil.rmtree(root)
```
