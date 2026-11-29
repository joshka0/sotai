import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/users.bend as Users
import ../kernel/mutations.bend as M
import ../kernel/delegation.bend as D
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./uk-lib.bend as UL
import ./uk-wg.bend as UW

def og(g: T.Subject, +xs: List<&2, T.Fact>, +r: Nat, +v: Nat, gt: {D.grant_target(xs, g) == True{} : Bool}) -> {UL.uok(xs, F.numbered_grant(g, r, v)) == True{} : Bool}:
  match g:
    case T.User{+u}:
      gt
    case T.Group{h}:
      {==}
    case T.Agent{a}:
      {==}
    case T.Anonymous{}:
      L.absurd_ft({UL.uok(xs, T.Fact{T.GrantUser{}, r, 0n, v}) == True{} : Bool}, gt)

def rs_b(b: Bool, +xs: List<&2, T.Fact>, +r: Nat, owner: Maybe<&2, Nat>, ko: {UW.okm(xs, owner) == True{} : Bool}, +e: {UL.uk(xs, xs) == True{} : Bool}) -> {UL.uk(Bool.pick(List<&2, T.Fact>, b, xs, M.manager_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), owner, r, True{})), xs) == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      UW.uk_mg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), owner, r, True{}, xs, ko, UL.uk_put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}, xs, {==}, e))

def rk_g(+k: Nat, +o: Nat, +s: Nat, +L0: List<&2, T.Fact>, ek: {k == 28n : Nat}) -> {Bool.not(Sub.nat_member(UL.UKC(), k)) || F.flag(L0, T.KnownUser{}, Bool.pick(Nat, Nat.is_eq(k, 14n) || Nat.is_eq(k, 28n), s, o)) == F.flag(L0, T.KnownUser{}, s) : Bool}:
  %Equal.sym(Nat, k, 28n, ek) : {Bool.not(Sub.nat_member(UL.UKC(), _)) || F.flag(L0, T.KnownUser{}, Bool.pick(Nat, Nat.is_eq(_, 14n) || Nat.is_eq(_, 28n), s, o)) == F.flag(L0, T.KnownUser{}, s) : Bool}
  {==}

def trb(-a: Bool, -b: Bool, eq: {a == b : Bool}, e: {a == True{} : Bool}) -> {b == True{} : Bool}:
  %eq : {_ == True{} : Bool}
  e

def rk_c(c: Bool, +q: T.Relation, +o: Nat, +s: Nat, +v: Nat, -t: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +r: Nat, ec: {Nat.is_eq(F.relation_code(q), 28n) && Nat.is_eq(o, r) == c : Bool}, ok: {UL.uok(L0, T.Fact{q, o, s, v}) == True{} : Bool}, ih: {UW.okm(L0, F.field(t, T.RestrictGrant{}, r)) == True{} : Bool}) -> {UW.okm(L0, Bool.pick(Unit -> Maybe<&2, Nat>, c, z => Some{s}, z => F.field(t, T.RestrictGrant{}, r))(Unit{})) == True{} : Bool}:
  match c:
    case True{}:
      +ec2 = ec
      trb(UL.uok(L0, T.Fact{q, o, s, v}), F.flag(L0, T.KnownUser{}, s), rk_g(F.relation_code(q), o, s, L0, N.eq_of_is_eq(F.relation_code(q), 28n, L.and_l(Nat.is_eq(F.relation_code(q), 28n), Nat.is_eq(o, r), ec2))), ok)
    case False{}:
      ih

# The user an origin names is known.
def rg_ku(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +r: Nat, e: {UL.uk(scan, L0) == True{} : Bool}) -> {UW.okm(L0, F.field(scan, T.RestrictGrant{}, r)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      +e2 = e
      rk_c(Nat.is_eq(F.relation_code(q), 28n) && Nat.is_eq(o, r), q, o, s, v, t, L0, r, {==}, L.and_l(UL.uok(L0, T.Fact{q, o, s, v}), UL.uk(t, L0), e2), rg_ku(t, L0, r, L.and_r(UL.uok(L0, T.Fact{q, o, s, v}), UL.uk(t, L0), e2)))

def uk_ro(+xs: List<&2, T.Fact>, +r: Nat, owner: Maybe<&2, Nat>, +L0: List<&2, T.Fact>, ko: {UW.okm(L0, owner) == True{} : Bool}, +e: {UL.uk(xs, L0) == True{} : Bool}) -> {UL.uk(M.restore_origin(xs, r, owner), L0) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      UW.uk_wg(xs, T.User{u}, r, M.previous_role(xs, r, u), L0, ko, e)

def ur_b(b: Bool, +xs: List<&2, T.Fact>, +r: Nat, +e: {UL.uk(xs, xs) == True{} : Bool}) -> {UL.uk(Bool.pick(List<&2, T.Fact>, b, M.unrestrict(xs, r), xs), xs) == True{} : Bool}:
  match b:
    case True{}:
      UL.uk_rm(M.restore_origin(xs, r, F.field(xs, T.RestrictGrant{}, r)), T.Fact{T.Restricted{}, r, 0n, 0n}, xs, uk_ro(xs, r, F.field(xs, T.RestrictGrant{}, r), xs, rg_ku(xs, xs, r, e), e))
    case False{}:
      e

def tb_p(b: Bool, +acc: List<&2, T.Fact>, +o: Nat, +L0: List<&2, T.Fact>, +e: {UL.uk(acc, L0) == True{} : Bool}) -> {UL.uk(Bool.pick(List<&2, T.Fact>, b, F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc), L0) == True{} : Bool}:
  match b:
    case True{}:
      UL.uk_put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}, L0, {==}, e)
    case False{}:
      e

def uk_tb(scan: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +root: Nat, +acc: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +e: {UL.uk(acc, L0) == True{} : Bool}) -> {UL.uk(M.tombstones(scan, ys, root, acc), L0) == True{} : Bool}:
  match scan:
    case Nil{}:
      e
    case T.Fact{+rel, +o, +u, +v} <> +t:
      uk_tb(t, ys, root, Bool.pick(List<&2, T.Fact>, (F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(ys, root, o), F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc), L0, tb_p((F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(ys, root, o), acc, o, L0, e))

def uk_en(actor: T.Actor, +xs: List<&2, T.Fact>, +v: Nat, +e: {UL.uk(xs, xs) == True{} : Bool}) -> {UL.uk(Users.enable(xs, actor, v), xs) == True{} : Bool}:
  match actor:
    case T.Sync{}:
      UL.uk_put(F.remove(xs, T.Fact{T.SyncDisabled{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}, xs, {==}, UL.uk_rm(xs, T.Fact{T.SyncDisabled{}, v, 0n, 0n}, xs, e))
    case T.Person{u}:
      UL.uk_put(F.remove(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}, xs, {==}, UL.uk_rm(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}, xs, e))
    case T.Token{a}:
      UL.uk_put(F.remove(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}, xs, {==}, UL.uk_rm(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}, xs, e))
    case T.SignIn{}:
      UL.uk_put(F.remove(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}, xs, {==}, UL.uk_rm(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}, xs, e))

def uk_dis(actor: T.Actor, +xs: List<&2, T.Fact>, +v: Nat, +ku: {F.flag(xs, T.KnownUser{}, v) == True{} : Bool}, +e: {UL.uk(xs, xs) == True{} : Bool}) -> {UL.uk(Users.disable(xs, actor, v), xs) == True{} : Bool}:
  match actor:
    case T.Sync{}:
      UL.uk_put(xs, T.Fact{T.SyncDisabled{}, v, 0n, 0n}, xs, ku, e)
    case T.Person{u}:
      UL.uk_put(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}, xs, ku, e)
    case T.Token{a}:
      UL.uk_put(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}, xs, ku, e)
    case T.SignIn{}:
      UL.uk_put(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}, xs, ku, e)
