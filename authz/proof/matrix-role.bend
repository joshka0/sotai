import Base
import ../kernel/types.bend as T
import ../Kernel.bend as K
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../laws/support.bend as S
import ../laws/intent-predicates.bend as P
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./manage.bend as M
import ./grant-law.bend as G
import ./has.bend as H
import ./facts-lib.bend as FL
import ./nat.bend as N
import ../kernel/mutations.bend as Mu
import ../laws/command-progress.bend as Progress

def active_admin(+xs: List<&2, T.Fact>, +u: Nat, e: {Sub.admin(xs, u) == True{} : Bool}) -> {Sub.active(xs, u) == True{} : Bool}:
  L.and_l(Sub.active(xs, u), F.flag(xs, T.Admin{}, u), e)

def recovery(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, g: T.Subject, +a: {Sub.admin(xs, u) == True{} : Bool}, +alive: {Tree.alive(xs, r) == True{} : Bool}, +space: {Nat.is_eq(Tree.node_kind(xs, r), 2n) == True{} : Bool}, ug: {S.user_or_group(g) == True{} : Bool}) -> {D.recover(xs, u, r, g) == True{} : Bool}:
  match g:
    case T.User{v}: O.and_true(Sub.admin(xs, u) && Tree.alive(xs, r), Nat.is_eq(Tree.node_kind(xs, r), 2n), O.and_true(Sub.admin(xs, u), Tree.alive(xs, r), a, alive), space)
    case T.Group{h}: O.and_true(Sub.admin(xs, u) && Tree.alive(xs, r), Nat.is_eq(Tree.node_kind(xs, r), 2n), O.and_true(Sub.admin(xs, u), Tree.alive(xs, r), a, alive), space)
    case T.Agent{id}: L.absurd_ft({False{} == True{} : Bool}, ug)
    case T.Anonymous{}: L.absurd_ft({False{} == True{} : Bool}, ug)

def grant_ok(+s: T.State, +at: Nat, +u: Nat, +r: Nat, +g: T.Subject, +rank: Nat, +admin: {Sub.admin(R.snapshot(s), u) == True{} : Bool}, +alive: {Tree.alive(R.snapshot(s), r) == True{} : Bool}, +space: {Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 2n) == True{} : Bool}, ug: {S.user_or_group(g) == True{} : Bool}, +target: {P.grant_recipient(R.snapshot(s), u, g) == True{} : Bool}, rank_valid: {Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()) == True{} : Bool}) -> {S.succeeds(K.apply(s, T.Person{u}, T.Grant{r, g, rank}, at)) == True{} : Bool}:
  O.succeeds_of(s, T.Person{u}, T.Grant{r, g, rank}, at, O.accepted(s, T.Person{u}, T.Grant{r, g, rank}, at, Dec.gate_permit(Sub.active(R.snapshot(s), u), C.person_decision(R.snapshot(s), u, T.Grant{r, g, rank}, at), T.Forbidden{}, active_admin(R.snapshot(s), u, admin), M.g_permit(D.manages(R.snapshot(s), u, r) || D.recover(R.snapshot(s), u, r, g), D.grantee_known_to(R.snapshot(s), u, g) || (False{} && Nat.is_gt(F.grant_value(R.snapshot(s), g, r), 0n)), Tree.alive(R.snapshot(s), r) && (D.grant_target(R.snapshot(s), g) || (False{} && Nat.is_gt(F.grant_value(R.snapshot(s), g, r), 0n))) && (False{} || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()))), L.or_true_r2(D.manages(R.snapshot(s), u, r), D.recover(R.snapshot(s), u, r, g), recovery(R.snapshot(s), u, r, g, admin, alive, space, ug)), L.or_true_l(D.grantee_known_to(R.snapshot(s), u, g), False{} && Nat.is_gt(F.grant_value(R.snapshot(s), g, r), 0n), G.gk_of_rec(R.snapshot(s), u, g, target)), O.and_true(Tree.alive(R.snapshot(s), r) && (D.grant_target(R.snapshot(s), g) || (False{} && Nat.is_gt(F.grant_value(R.snapshot(s), g, r), 0n))), False{} || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager())), O.and_true(Tree.alive(R.snapshot(s), r), D.grant_target(R.snapshot(s), g) || (False{} && Nat.is_gt(F.grant_value(R.snapshot(s), g, r), 0n)), alive, L.or_true_l(D.grant_target(R.snapshot(s), g), False{} && Nat.is_gt(F.grant_value(R.snapshot(s), g, r), 0n), G.gt_of_rec(R.snapshot(s), u, g, target))), rank_valid)))))

def revoke_ok(+s: T.State, +at: Nat, +u: Nat, +r: Nat, +g: T.Subject, +admin: {Sub.admin(R.snapshot(s), u) == True{} : Bool}, +alive: {Tree.alive(R.snapshot(s), r) == True{} : Bool}, +space: {Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 2n) == True{} : Bool}, ug: {S.user_or_group(g) == True{} : Bool}, +target: {P.grant_recipient(R.snapshot(s), u, g) == True{} : Bool}) -> {S.succeeds(K.apply(s, T.Person{u}, T.Revoke{r, g}, at)) == True{} : Bool}:
  O.succeeds_of(s, T.Person{u}, T.Revoke{r, g}, at, O.accepted(s, T.Person{u}, T.Revoke{r, g}, at, Dec.gate_permit(Sub.active(R.snapshot(s), u), C.person_decision(R.snapshot(s), u, T.Revoke{r, g}, at), T.Forbidden{}, active_admin(R.snapshot(s), u, admin), M.g_permit(D.manages(R.snapshot(s), u, r) || D.recover(R.snapshot(s), u, r, g), D.grantee_known_to(R.snapshot(s), u, g) || (True{} && Nat.is_gt(F.grant_value(R.snapshot(s), g, r), 0n)), Tree.alive(R.snapshot(s), r) && (D.grant_target(R.snapshot(s), g) || (True{} && Nat.is_gt(F.grant_value(R.snapshot(s), g, r), 0n))) && (True{} || (Nat.is_ge(0n, T.viewer()) && Nat.is_le(0n, T.manager()))), L.or_true_r2(D.manages(R.snapshot(s), u, r), D.recover(R.snapshot(s), u, r, g), recovery(R.snapshot(s), u, r, g, admin, alive, space, ug)), L.or_true_l(D.grantee_known_to(R.snapshot(s), u, g), True{} && Nat.is_gt(F.grant_value(R.snapshot(s), g, r), 0n), G.gk_of_rec(R.snapshot(s), u, g, target)), O.and_true(Tree.alive(R.snapshot(s), r) && (D.grant_target(R.snapshot(s), g) || (True{} && Nat.is_gt(F.grant_value(R.snapshot(s), g, r), 0n))), True{} || (Nat.is_ge(0n, T.viewer()) && Nat.is_le(0n, T.manager())), O.and_true(Tree.alive(R.snapshot(s), r), D.grant_target(R.snapshot(s), g) || (True{} && Nat.is_gt(F.grant_value(R.snapshot(s), g, r), 0n)), alive, L.or_true_l(D.grant_target(R.snapshot(s), g), True{} && Nat.is_gt(F.grant_value(R.snapshot(s), g, r), 0n), G.gt_of_rec(R.snapshot(s), u, g, target))), {==})))))

def keep_first(a: Bool, b: Bool, c: Bool, d: Bool, e: {a && b && (c || d) == False{} : Bool}) -> {Bool.not(c && a && b) == True{} : Bool}:
  match a b c d:
    case True{} True{} True{} True{}: L.absurd({False{} == True{} : Bool}, e)
    case True{} True{} True{} False{}: L.absurd({False{} == True{} : Bool}, e)
    case True{} True{} False{} True{}: {==}
    case True{} True{} False{} False{}: {==}
    case True{} False{} True{} True{}: {==}
    case True{} False{} True{} False{}: {==}
    case True{} False{} False{} True{}: {==}
    case True{} False{} False{} False{}: {==}
    case False{} True{} True{} True{}: {==}
    case False{} True{} True{} False{}: {==}
    case False{} True{} False{} True{}: {==}
    case False{} True{} False{} False{}: {==}
    case False{} False{} True{} True{}: {==}
    case False{} False{} True{} False{}: {==}
    case False{} False{} False{} True{}: {==}
    case False{} False{} False{} False{}: {==}

def keep_second(a: Bool, b: Bool, c: Bool, d: Bool, e: {a && b && (c || d) == False{} : Bool}) -> {Bool.not(d && a && b) == True{} : Bool}:
  match a b c d:
    case True{} True{} True{} True{}: L.absurd({False{} == True{} : Bool}, e)
    case True{} True{} True{} False{}: {==}
    case True{} True{} False{} True{}: L.absurd({False{} == True{} : Bool}, e)
    case True{} True{} False{} False{}: {==}
    case True{} False{} True{} True{}: {==}
    case True{} False{} True{} False{}: {==}
    case True{} False{} False{} True{}: {==}
    case True{} False{} False{} False{}: {==}
    case False{} True{} True{} True{}: {==}
    case False{} True{} True{} False{}: {==}
    case False{} True{} False{} True{}: {==}
    case False{} True{} False{} False{}: {==}
    case False{} False{} True{} True{}: {==}
    case False{} False{} True{} False{}: {==}
    case False{} False{} False{} True{}: {==}
    case False{} False{} False{} False{}: {==}

def key_self(key: T.Fact) -> {H.keep_dk(key, key) == False{} : Bool}:
  match key:
    case T.Fact{+rel, +o, +u, +v}:
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(rel), F.relation_code(rel)), True{}, N.is_eq_refl(F.relation_code(rel))) : {Bool.not(_ && Nat.is_eq(o, o) && Nat.is_eq(u, u)) == False{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(o, o), True{}, N.is_eq_refl(o)) : {Bool.not(True{} && _ && Nat.is_eq(u, u)) == False{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(u, u), True{}, N.is_eq_refl(u)) : {Bool.not(True{} && True{} && _) == False{} : Bool}
      {==}

def fact_diff(b: Bool, +key: T.Fact, +fact: T.Fact, eq: {F.fact_eq(key, fact) == b : Bool}, kept: {H.keep_dk(key, fact) == True{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case False{}: {==}
    case True{}:
      L.clash({True{} == False{} : Bool}, H.keep_dk(key, fact), kept, Equal.trans(Bool, H.keep_dk(key, fact), H.keep_dk(key, key), False{}, Equal.sym(Bool, H.keep_dk(key, key), H.keep_dk(key, fact), H.same_dk(key, fact, key, eq)), key_self(key)))

def drop_keep(+xs: List<&2, T.Fact>, +key: T.Fact, +fact: T.Fact, keep: {H.keep_dk(key, fact) == True{} : Bool}) -> {F.has(F.drop_key(xs, key), fact) == F.has(xs, fact) : Bool}:
  %Equal.sym(Bool, F.has(F.drop_key(xs, key), fact), F.has(xs, fact) && H.keep_dk(key, fact), H.has_drop_key(xs, key, fact)) : {_ == F.has(xs, fact) : Bool}
  %Equal.sym(Bool, H.keep_dk(key, fact), True{}, keep) : {F.has(xs, fact) && _ == F.has(xs, fact) : Bool}
  H.andt(F.has(xs, fact))

def put_keep(+xs: List<&2, T.Fact>, +key: T.Fact, +fact: T.Fact, +keep: {H.keep_dk(key, fact) == True{} : Bool}) -> {F.has(F.put(xs, key), fact) == F.has(xs, fact) : Bool}:
  +neq = fact_diff(F.fact_eq(key, fact), key, fact, {==}, keep)
  H.has_put_other(xs, key, fact, neq, Equal.trans(Bool, F.fact_eq(fact, key), F.fact_eq(key, fact), False{}, FL.fact_eq_sym(fact, key), neq))

def user_keep(+fa: T.Relation, +fb: Nat, +fc: Nat, +fd: Nat, +u: Nat, +r: Nat, +rank: Nat, e: {Progress.role_change_key(T.Fact{fa, fb, fc, fd}, T.User{u}, r) == False{} : Bool}) -> {H.keep_dk(T.Fact{T.GrantUser{}, r, u, rank}, T.Fact{fa, fb, fc, fd}) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(14n, F.relation_code(fa)), Nat.is_eq(F.relation_code(fa), 14n), N.is_eq_sym(14n, F.relation_code(fa))) : {Bool.not(_ && Nat.is_eq(r, fb) && Nat.is_eq(u, fc)) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(r, fb), Nat.is_eq(fb, r), N.is_eq_sym(r, fb)) : {Bool.not(Nat.is_eq(F.relation_code(fa), 14n) && _ && Nat.is_eq(u, fc)) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(u, fc), Nat.is_eq(fc, u), N.is_eq_sym(u, fc)) : {Bool.not(Nat.is_eq(F.relation_code(fa), 14n) && Nat.is_eq(fb, r) && _) == True{} : Bool}
  keep_first(Nat.is_eq(fb, r), Nat.is_eq(fc, u), F.same_relation(fa, T.GrantUser{}), F.same_relation(fa, T.RestrictGrant{}), e)

def origin_keep(+fa: T.Relation, +fb: Nat, +fc: Nat, +fd: Nat, +u: Nat, +r: Nat, e: {Progress.role_change_key(T.Fact{fa, fb, fc, fd}, T.User{u}, r) == False{} : Bool}) -> {H.keep_dk(T.Fact{T.RestrictGrant{}, r, u, 0n}, T.Fact{fa, fb, fc, fd}) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(28n, F.relation_code(fa)), Nat.is_eq(F.relation_code(fa), 28n), N.is_eq_sym(28n, F.relation_code(fa))) : {Bool.not(_ && Nat.is_eq(r, fb) && Nat.is_eq(u, fc)) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(r, fb), Nat.is_eq(fb, r), N.is_eq_sym(r, fb)) : {Bool.not(Nat.is_eq(F.relation_code(fa), 28n) && _ && Nat.is_eq(u, fc)) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(u, fc), Nat.is_eq(fc, u), N.is_eq_sym(u, fc)) : {Bool.not(Nat.is_eq(F.relation_code(fa), 28n) && Nat.is_eq(fb, r) && _) == True{} : Bool}
  keep_second(Nat.is_eq(fb, r), Nat.is_eq(fc, u), F.same_relation(fa, T.GrantUser{}), F.same_relation(fa, T.RestrictGrant{}), e)

def keep_group(a: Bool, b: Bool, c: Bool, e: {a && b && c == False{} : Bool}) -> {Bool.not(c && a && b) == True{} : Bool}:
  match a b c:
    case True{} True{} True{}: L.absurd({False{} == True{} : Bool}, e)
    case True{} True{} False{}: {==}
    case True{} False{} True{}: {==}
    case True{} False{} False{}: {==}
    case False{} True{} True{}: {==}
    case False{} True{} False{}: {==}
    case False{} False{} True{}: {==}
    case False{} False{} False{}: {==}

def group_keep(+fa: T.Relation, +fb: Nat, +fc: Nat, +fd: Nat, +g: Nat, +r: Nat, +rank: Nat, e: {Progress.role_change_key(T.Fact{fa, fb, fc, fd}, T.Group{g}, r) == False{} : Bool}) -> {H.keep_dk(T.Fact{T.GrantGroup{}, r, g, rank}, T.Fact{fa, fb, fc, fd}) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(15n, F.relation_code(fa)), Nat.is_eq(F.relation_code(fa), 15n), N.is_eq_sym(15n, F.relation_code(fa))) : {Bool.not(_ && Nat.is_eq(r, fb) && Nat.is_eq(g, fc)) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(r, fb), Nat.is_eq(fb, r), N.is_eq_sym(r, fb)) : {Bool.not(Nat.is_eq(F.relation_code(fa), 15n) && _ && Nat.is_eq(g, fc)) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(g, fc), Nat.is_eq(fc, g), N.is_eq_sym(g, fc)) : {Bool.not(Nat.is_eq(F.relation_code(fa), 15n) && Nat.is_eq(fb, r) && _) == True{} : Bool}
  keep_group(Nat.is_eq(fb, r), Nat.is_eq(fc, g), F.same_relation(fa, T.GrantGroup{}), e)

def wg_user(rank: Nat, +xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +fa: T.Relation, +fb: Nat, +fc: Nat, +fd: Nat, +e: {Progress.role_change_key(T.Fact{fa, fb, fc, fd}, T.User{u}, r) == False{} : Bool}) -> {F.has(Mu.write_grant(xs, T.User{u}, r, rank), T.Fact{fa, fb, fc, fd}) == F.has(xs, T.Fact{fa, fb, fc, fd}) : Bool}:
  match rank:
    case 0n:
      Equal.trans(Bool, F.has(F.drop_key(F.drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 0n}), T.Fact{fa, fb, fc, fd}), F.has(F.drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{fa, fb, fc, fd}), F.has(xs, T.Fact{fa, fb, fc, fd}), drop_keep(F.drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 0n}, T.Fact{fa, fb, fc, fd}, user_keep(fa, fb, fc, fd, u, r, 0n, e)), drop_keep(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}, T.Fact{fa, fb, fc, fd}, origin_keep(fa, fb, fc, fd, u, r, e)))
    case 1n+(+p):
      +base = F.drop_key(F.drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 1n+p})
      +fact : T.Fact = T.Fact{fa, fb, fc, fd}
      Equal.trans(Bool, F.has(F.put(base, T.Fact{T.GrantUser{}, r, u, 1n+p}), fact), F.has(base, fact), F.has(xs, fact), put_keep(base, T.Fact{T.GrantUser{}, r, u, 1n+p}, fact, user_keep(fa, fb, fc, fd, u, r, 1n+p, e)), Equal.trans(Bool, F.has(base, fact), F.has(F.drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}), fact), F.has(xs, fact), drop_keep(F.drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 1n+p}, fact, user_keep(fa, fb, fc, fd, u, r, 1n+p, e)), drop_keep(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}, fact, origin_keep(fa, fb, fc, fd, u, r, e))))

def wg_group(rank: Nat, +xs: List<&2, T.Fact>, +g: Nat, +r: Nat, +fa: T.Relation, +fb: Nat, +fc: Nat, +fd: Nat, +e: {Progress.role_change_key(T.Fact{fa, fb, fc, fd}, T.Group{g}, r) == False{} : Bool}) -> {F.has(Mu.write_grant(xs, T.Group{g}, r, rank), T.Fact{fa, fb, fc, fd}) == F.has(xs, T.Fact{fa, fb, fc, fd}) : Bool}:
  match rank:
    case 0n:
      drop_keep(xs, T.Fact{T.GrantGroup{}, r, g, 0n}, T.Fact{fa, fb, fc, fd}, group_keep(fa, fb, fc, fd, g, r, 0n, e))
    case 1n+(+p):
      +key : T.Fact = T.Fact{T.GrantGroup{}, r, g, 1n+p}
      +fact : T.Fact = T.Fact{fa, fb, fc, fd}
      Equal.trans(Bool, F.has(F.put(F.drop_key(xs, key), key), fact), F.has(F.drop_key(xs, key), fact), F.has(xs, fact), put_keep(F.drop_key(xs, key), key, fact, group_keep(fa, fb, fc, fd, g, r, 1n+p, e)), drop_keep(xs, key, fact, group_keep(fa, fb, fc, fd, g, r, 1n+p, e)))

def wg_frame(+xs: List<&2, T.Fact>, g: T.Subject, +r: Nat, +rank: Nat, fact: T.Fact, +ug: {S.user_or_group(g) == True{} : Bool}, e: {Progress.role_change_key(fact, g, r) == False{} : Bool}) -> {F.has(Mu.write_grant(xs, g, r, rank), fact) == F.has(xs, fact) : Bool}:
  match g fact:
    case T.User{+u} T.Fact{+fa, +fb, +fc, +fd}: wg_user(rank, xs, u, r, fa, fb, fc, fd, e)
    case T.Group{+h} T.Fact{+fa, +fb, +fc, +fd}: wg_group(rank, xs, h, r, fa, fb, fc, fd, e)
    case T.Agent{a} _: L.absurd_ft({F.has(Mu.write_grant(xs, T.Agent{a}, r, rank), fact) == F.has(xs, fact) : Bool}, ug)
    case T.Anonymous{} _: L.absurd_ft({F.has(Mu.write_grant(xs, T.Anonymous{}, r, rank), fact) == F.has(xs, fact) : Bool}, ug)

def kept_eq(before: Bool, after: Bool, e: {after == before : Bool}) -> {Bool.pick(Bool, before, after, Bool.not(after)) == True{} : Bool}:
  match before after:
    case True{} True{}: {==}
    case True{} False{}: L.absurd_ft({False{} == True{} : Bool}, e)
    case False{} True{}: L.absurd({False{} == True{} : Bool}, e)
    case False{} False{}: {==}

def Progress.admin_space_role_change_succeeds(s, valid, at, u, r, g, rank, administrator, space, alive, user_or_group, target, rank_valid, fact):
  +admin = administrator
  +sp = space
  +al = alive
  +ug = user_or_group
  +t = target
  +rv = rank_valid
  O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.Grant{r, g, rank}, at)) && Nat.is_eq(F.grant_value(R.snapshot(T.Event{s, T.Person{u}, T.Grant{r, g, rank}, at}), g, r), rank) && S.succeeds(K.apply(s, T.Person{u}, T.Revoke{r, g}, at)) && Nat.is_eq(F.grant_value(R.snapshot(T.Event{s, T.Person{u}, T.Revoke{r, g}, at}), g, r), 0n), S.implies(Bool.not(Progress.role_change_key(fact, g, r)), Progress.kept(R.snapshot(s), R.snapshot(T.Event{s, T.Person{u}, T.Grant{r, g, rank}, at}), fact) && Progress.kept(R.snapshot(s), R.snapshot(T.Event{s, T.Person{u}, T.Revoke{r, g}, at}), fact)), O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.Grant{r, g, rank}, at)) && Nat.is_eq(F.grant_value(R.snapshot(T.Event{s, T.Person{u}, T.Grant{r, g, rank}, at}), g, r), rank) && S.succeeds(K.apply(s, T.Person{u}, T.Revoke{r, g}, at)), Nat.is_eq(F.grant_value(R.snapshot(T.Event{s, T.Person{u}, T.Revoke{r, g}, at}), g, r), 0n), O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.Grant{r, g, rank}, at)) && Nat.is_eq(F.grant_value(R.snapshot(T.Event{s, T.Person{u}, T.Grant{r, g, rank}, at}), g, r), rank), S.succeeds(K.apply(s, T.Person{u}, T.Revoke{r, g}, at)), O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.Grant{r, g, rank}, at)), Nat.is_eq(F.grant_value(R.snapshot(T.Event{s, T.Person{u}, T.Grant{r, g, rank}, at}), g, r), rank), grant_ok(s, at, u, r, g, rank, admin, al, sp, ug, t, rv), G.gv_grant(R.snapshot(s), r, rank, g, L.and_l(Nat.is_ge(rank, T.viewer()), Nat.is_le(rank, T.manager()), rv))), revoke_ok(s, at, u, r, g, admin, al, sp, ug, t)), G.gv_revoke(R.snapshot(s), g, r)), L.impl_intro(Bool.not(Progress.role_change_key(fact, g, r)), Progress.kept(R.snapshot(s), R.snapshot(T.Event{s, T.Person{u}, T.Grant{r, g, rank}, at}), fact) && Progress.kept(R.snapshot(s), R.snapshot(T.Event{s, T.Person{u}, T.Revoke{r, g}, at}), fact), +h => O.and_true(Progress.kept(R.snapshot(s), R.snapshot(T.Event{s, T.Person{u}, T.Grant{r, g, rank}, at}), fact), Progress.kept(R.snapshot(s), R.snapshot(T.Event{s, T.Person{u}, T.Revoke{r, g}, at}), fact), kept_eq(F.has(R.snapshot(s), fact), F.has(R.snapshot(T.Event{s, T.Person{u}, T.Grant{r, g, rank}, at}), fact), wg_frame(R.snapshot(s), g, r, rank, fact, ug, L.not_true(Progress.role_change_key(fact, g, r), h))), kept_eq(F.has(R.snapshot(s), fact), F.has(R.snapshot(T.Event{s, T.Person{u}, T.Revoke{r, g}, at}), fact), wg_frame(R.snapshot(s), g, r, 0n, fact, ug, L.not_true(Progress.role_change_key(fact, g, r), h))))))
