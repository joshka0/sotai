import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/views.bend as V
import ./support.bend as S
import ./progress-cases.bend as C
import ./round5-cases.bend as Round5

def forbidden(+out: T.Outcome) -> Bool:
  match out:
    case T.Rejected{T.Forbidden{}}: True{}
    case other: False{}

def invalid(+out: T.Outcome) -> Bool:
  match out:
    case T.Rejected{T.Invalid{}}: True{}
    case other: False{}

def marked(+answer: T.ReadAnswer) -> Bool:
  match answer:
    case T.FoundByAdminRead{}: True{}
    case other: False{}

def found(+answer: T.ReadAnswer) -> Bool:
  match answer:
    case T.Found{}: True{}
    case other: False{}

def not_found(+answer: T.ReadAnswer) -> Bool:
  match answer:
    case T.NotFound{}: True{}
    case other: False{}

def reason_code(+reason: T.Reason) -> Nat:
  match reason:
    case T.Forbidden{}: 1n
    case T.Invalid{}: 2n
    case T.NotFoundReason{}: 3n
    case other: 9n

# Each refusal as index * 10 + reason code, in list order.
def refusal_codes(+found: List<&2, T.Refusal>) -> List<&2, Nat>:
  match found:
    case Nil{}: Nil{}
    case T.Refusal{index, reason} <> rest: Nat.add(Nat.mul(index, 10n), reason_code(reason)) <> refusal_codes(rest)

def refused(+out: T.Outcome) -> List<&2, Nat>:
  match out:
    case T.Rejected{T.BatchRefused{found}}: refusal_codes(found)
    case other: Nil{}

def same_codes(+xs: List<&2, Nat>, +ys: List<&2, Nat>) -> Bool:
  match xs ys:
    case Nil{} Nil{}: True{}
    case x <> xt y <> yt: Nat.is_eq(x, y) && same_codes(xt, yt)
    case a b: False{}

def same_change(+a: T.Command, +b: T.Command) -> Bool:
  match a b:
    case T.Grant{r, T.Group{g}, v} T.Grant{p, T.Group{h}, w}: Nat.is_eq(r, p) && Nat.is_eq(g, h) && Nat.is_eq(v, w)
    case T.Revoke{r, T.User{v}} T.Revoke{p, T.User{w}}: Nat.is_eq(r, p) && Nat.is_eq(v, w)
    case x y: False{}

# An entry by admin 1 for exactly this change.
def entry_present(+entries: List<&2, T.AuditEntry>, +cmd: T.Command) -> Bool:
  match entries:
    case Nil{}: False{}
    case T.AuditEntry{T.Person{1n}, c} <> rest: same_change(c, cmd) || entry_present(rest, cmd)
    case other <> rest: entry_present(rest, cmd)

# Nobody manages space 1; user 3 edits it; folder 2 holds page 3.
def unmanaged() -> T.State: Round5.private_without_admin()

def good_batch() -> List<&2, T.SpaceChange>:
  [T.SpaceGrant{1n, T.Group{0n}, 1n}, T.SpaceRevoke{1n, T.User{3n}}, T.SpaceGrant{1n, T.User{4n}, 4n}]

def one_by_one() -> T.State:
  T.Event{T.Event{T.Event{unmanaged(), T.Person{1n}, T.Grant{1n, T.Group{0n}, 1n}, 0n}, T.Person{1n}, T.Revoke{1n, T.User{3n}}, 0n}, T.Person{1n}, T.Grant{1n, T.User{4n}, 4n}, 0n}

# R105/106/112: the admin reads restricted and unmanaged content without other rights;
# only reads without a grant are marked; the admin's agent and a disabled admin get nothing.
def admin_read_case() -> Bool:
  +s = unmanaged()
  +agent = {T.Event{s, T.Person{1n}, T.CreateAgent{3n, None{}}, 0n} : T.State}
  +second = {T.Event{C.restricted(), T.Person{1n}, T.AddAdmin{4n}, 0n} : T.State}
  +disabled = {T.Event{second, T.Person{4n}, T.DisableUser{1n}, 0n} : T.State}
  K.reachable(agent) && K.reachable(disabled) && marked(K.read_answer(s, S.request(1n), 3n)) && marked(K.read_answer(s, S.request(1n), 1n)) && Nat.is_eq(K.recheck(s, S.request(1n), 3n), 1n) && Bool.not(K.check(s, S.request(1n), T.Comment{}, 3n)) && Bool.not(K.check(s, S.request(1n), T.Edit{}, 3n)) && Bool.not(K.check(s, S.request(1n), T.Share{}, 3n)) && Bool.not(K.check(s, S.request(1n), T.Audit{}, 1n)) && found(K.read_answer(s, S.request(3n), 3n)) && not_found(K.read_answer(s, S.request(4n), 3n)) && V.listed_result(K.lookup(s, S.request(1n), T.Read{}, T.PageType{}, None{}), 3n) && Bool.not(K.check(agent, T.Request{T.Agent{3n}, 0n, None{}}, T.Read{}, 3n)) && found(K.read_answer(C.restricted(), S.request(1n), 3n)) && marked(K.read_answer(second, S.request(4n), 3n)) && not_found(K.read_answer(disabled, S.request(1n), 3n)) && not_found(K.read_answer(s, T.Request{T.Agent{1n}, 0n, None{}}, 1n))

# R108/109/113: the admin grants and revokes on a manager-less space, `everyone` included,
# each change in the space audit; folder grants, restriction and publication still need manager.
def admin_space_change_case() -> Bool:
  +t = one_by_one()
  +everyone = {T.Event{unmanaged(), T.Person{1n}, T.Grant{1n, T.Group{0n}, 1n}, 0n} : T.State}
  +last = {T.Event{T.Event{C.world(), T.Person{1n}, T.Revoke{1n, T.User{1n}}, 0n}, T.Person{1n}, T.Revoke{1n, T.User{2n}}, 0n} : T.State}
  K.reachable(t) && K.reachable(last) && Bool.not(K.check(unmanaged(), S.request(4n), T.Read{}, 3n)) && K.check(everyone, S.request(4n), T.Read{}, 3n) && K.check(t, S.request(3n), T.Read{}, 3n) && Bool.not(K.check(t, S.request(3n), T.Edit{}, 3n)) && K.check(t, S.request(4n), T.Manage{}, 1n) && entry_present(K.audit(t, S.request(4n), 1n), T.Grant{1n, T.Group{0n}, 1n}) && entry_present(K.audit(t, S.request(4n), 1n), T.Revoke{1n, T.User{3n}}) && Bool.not(K.check(last, S.request(2n), T.Manage{}, 1n)) && forbidden(K.apply(unmanaged(), T.Person{1n}, T.Grant{2n, T.User{4n}, 1n}, 0n)) && forbidden(K.apply(unmanaged(), T.Person{1n}, T.Revoke{2n, T.User{3n}}, 0n)) && forbidden(K.apply(unmanaged(), T.Person{1n}, T.Restrict{2n}, 0n)) && forbidden(K.apply(unmanaged(), T.Person{1n}, T.Publish{1n}, 0n)) && forbidden(K.apply(unmanaged(), T.Person{1n}, T.Grant{1n, T.Agent{1n}, 1n}, 0n)) && forbidden(K.apply(unmanaged(), T.Person{3n}, T.Grant{1n, T.User{4n}, 1n}, 0n))

# R110/111: a valid batch equals its changes one by one; any refused change rejects the
# whole batch and each refused change is named; only an admin person submits one.
def admin_batch_case() -> Bool:
  +s = unmanaged()
  +batched = {T.Event{s, T.Person{1n}, T.AdminBatch{good_batch()}, 0n} : T.State}
  +bad = {[T.SpaceGrant{1n, T.User{4n}, 4n}, T.SpaceGrant{2n, T.User{4n}, 4n}, T.SpaceGrant{1n, T.User{4n}, 9n}, T.SpaceGrant{99n, T.User{4n}, 1n}, T.SpaceRevoke{1n, T.Agent{1n}}] : List<&2, T.SpaceChange>}
  +owned = {T.Event{s, T.Person{1n}, T.CreateAgent{3n, None{}}, 0n} : T.State}
  K.reachable(batched) && K.reachable(owned) && forbidden(K.apply(owned, T.Token{3n}, T.AdminBatch{good_batch()}, 0n)) && S.succeeds(K.apply(s, T.Person{1n}, T.AdminBatch{good_batch()}, 0n)) && Nat.is_eq(F.grant_value(R.snapshot(batched), T.Group{0n}, 1n), 1n) && Nat.is_eq(F.grant_value(R.snapshot(batched), T.User{3n}, 1n), 0n) && Nat.is_eq(F.grant_value(R.snapshot(batched), T.User{4n}, 1n), 4n) && Nat.is_eq(List.length(&2, T.AuditEntry, K.audit(batched, S.request(4n), 1n)), List.length(&2, T.AuditEntry, K.audit(one_by_one(), S.request(4n), 1n))) && entry_present(K.audit(batched, S.request(4n), 1n), T.Revoke{1n, T.User{3n}}) && same_codes(refused(K.apply(s, T.Person{1n}, T.AdminBatch{bad}, 0n)), [12n, 22n, 33n, 42n]) && invalid(K.apply(s, T.Person{1n}, T.AdminBatch{[]}, 0n)) && forbidden(K.apply(s, T.Person{3n}, T.AdminBatch{good_batch()}, 0n)) && forbidden(K.apply(C.world(), T.Person{2n}, T.AdminBatch{good_batch()}, 0n)) && forbidden(K.apply(s, T.Token{1n}, T.AdminBatch{good_batch()}, 0n)) && forbidden(K.apply(s, T.Sync{}, T.AdminBatch{good_batch()}, 0n)) && forbidden(K.apply(s, T.SignIn{}, T.AdminBatch{good_batch()}, 0n))

# R83/109: an admin inviter gives space grants, but a folder grant needs manager and is dropped.
def admin_invitation_case() -> Bool:
  +invite = {T.Invitation{1n, [T.InvitationGrant{2n, 3n}, T.InvitationGrant{1n, 1n}]} : T.Invitation}
  +s = {T.Event{unmanaged(), T.SignIn{}, T.FirstSignIn{8n, False{}, Some{invite}}, 0n} : T.State}
  K.reachable(s) && Nat.is_eq(F.grant_value(R.snapshot(s), T.User{8n}, 1n), 1n) && Nat.is_eq(F.grant_value(R.snapshot(s), T.User{8n}, 2n), 0n) && Bool.not(K.check(s, S.request(8n), T.Edit{}, 3n))

# R108/113/118: on a fresh space it does not manage, admin 1 grants then revokes `everyone`;
# the grant gives exactly viewer, the revoke removes it, and other grants stay.
def admin_group_role_case() -> Bool:
  +created = {T.Event{C.world(), T.Person{1n}, T.CreateSpace{}, 0n} : T.State}
  +bare = {T.Event{created, T.Person{1n}, T.Revoke{4n, T.User{1n}}, 0n} : T.State}
  +granted = {T.Event{bare, T.Person{1n}, T.Grant{4n, T.Group{0n}, 1n}, 0n} : T.State}
  +revoked = {T.Event{granted, T.Person{1n}, T.Revoke{4n, T.Group{0n}}, 0n} : T.State}
  K.reachable(revoked) && Bool.not(K.check(bare, S.request(1n), T.Manage{}, 4n)) && Bool.not(K.check(bare, S.request(2n), T.Read{}, 4n)) && K.check(granted, S.request(2n), T.Read{}, 4n) && Bool.not(K.check(granted, S.request(2n), T.Comment{}, 4n)) && Nat.is_eq(F.grant_value(R.snapshot(granted), T.Group{0n}, 4n), 1n) && Nat.is_eq(F.grant_value(R.snapshot(revoked), T.Group{0n}, 4n), 0n) && Bool.not(K.check(revoked, S.request(2n), T.Read{}, 4n)) && Nat.is_eq(F.grant_value(R.snapshot(revoked), T.User{2n}, 1n), 4n) && Nat.is_eq(F.grant_value(R.snapshot(revoked), T.User{3n}, 1n), 3n)

# R42/105: after Sync removes users from group 50, the space-1 reader through it loses read,
# and admin 1, with no grant left, still reads (prover finding on spec-frozen-5).
def membership_removal_admin_case() -> Bool:
  +bare = {T.Event{T.Event{C.initial(), T.Person{1n}, T.CreateSpace{}, 0n}, T.Person{1n}, T.Revoke{1n, T.User{1n}}, 0n} : T.State}
  +grouped = {T.Event{T.Event{bare, T.Sync{}, T.AddMember{50n, T.User{4n}}, 0n}, T.Person{1n}, T.Grant{1n, T.Group{50n}, 1n}, 0n} : T.State}
  +removed = {T.Event{T.Event{grouped, T.Sync{}, T.RemoveMember{50n, T.User{4n}}, 0n}, T.Sync{}, T.RemoveMember{50n, T.User{1n}}, 0n} : T.State}
  K.reachable(removed) && K.check(grouped, S.request(4n), T.Read{}, 1n) && Bool.not(K.check(removed, S.request(4n), T.Read{}, 1n)) && K.check(removed, S.request(1n), T.Read{}, 1n) && marked(K.read_answer(removed, S.request(1n), 1n))

def main() -> Bool:
  admin_read_case() && admin_space_change_case() && admin_batch_case() && admin_invitation_case() && admin_group_role_case() && membership_removal_admin_case()
