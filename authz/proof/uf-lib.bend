import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ../kernel/admission.bend as Adm
import ../kernel/users.bend as Users
import ../laws/lifecycle-invariants.bend as LI
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./nat.bend as N
import ./has.bend as H
import ./proj.bend as P
import ./admin-facts.bend as AF
import ./proj-grants.bend as PG
import ./uq-lib.bend as U
import ./seed-out.bend as SO
import ./inv-users-reach.bend as IUR
import ./du-frame.bend as DF

# A deleted id is never known: helpers for the per-user reachable invariant.

def atf(a: Bool, -b: Bool, ea: {a == True{} : Bool}, e: {a && b == False{} : Bool}) -> {b == False{} : Bool}:
  match a:
    case True{}:
      e
    case False{}:
      L.absurd_ft({b == False{} : Bool}, ea)

def ab2(a: Bool, b: Bool, -G: Type, ea: {a == True{} : Bool}, eb: {b == True{} : Bool}, e: {a && b == False{} : Bool}) -> G:
  match a b:
    case True{} True{}:
      L.absurd(G, e)
    case True{} False{}:
      L.absurd_ft(G, eb)
    case False{} True{}:
      L.absurd_ft(G, ea)
    case False{} False{}:
      L.absurd_ft(G, ea)

def orf_t(x: Bool, e: {x || False{} == True{} : Bool}) -> {x == True{} : Bool}:
  match x:
    case True{}:
      {==}
    case False{}:
      e

def orf2(x: Bool, y: Bool, e: {x || (y || False{}) == True{} : Bool}, ey: {y == False{} : Bool}) -> {x == True{} : Bool}:
  match x y:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} True{}:
      L.absurd({False{} == True{} : Bool}, ey)
    case False{} False{}:
      e

def s1(a: Bool, -b: Bool, -c: Bool, e: {(a && True{}) || (b && False{}) || (c && False{}) || False{} == False{} : Bool}) -> {a == False{} : Bool}:
  match a:
    case True{}:
      L.absurd({True{} == False{} : Bool}, e)
    case False{}:
      {==}

# An accepted first sign-in names an id that was never deleted.
def fd_of(+xs: List<&2, T.Fact>, actor: T.Actor, +u: Nat, +sy: Bool, +inv: Maybe<&2, T.Invitation>, -at: Nat, dec: {C.decision(xs, actor, T.FirstSignIn{u, sy, inv}, at) == T.Permit{} : T.Decision}) -> {F.flag(xs, T.UserDeleted{}, u) == False{} : Bool}:
  match actor:
    case T.SignIn{}:
      L.or_false_r(F.flag(xs, T.KnownUser{}, u), F.flag(xs, T.UserDeleted{}, u), L.not_true(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u), L.and_r(Nat.is_gt(u, 0n), Bool.not(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u)), L.and_l(Nat.is_gt(u, 0n) && Bool.not(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u)), Adm.invitation_valid(xs, inv), IUR.pick_inv(Nat.is_gt(u, 0n) && Bool.not(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u)) && Adm.invitation_valid(xs, inv), T.Invalid{}, dec)))))
    case T.Person{+p}:
      Ox.rp_absurd({F.flag(xs, T.UserDeleted{}, u) == False{} : Bool}, T.Forbidden{}, Ox.gate_inv(Sub.active(xs, p), C.person_decision(xs, p, T.FirstSignIn{u, sy, inv}, at), T.Forbidden{}, dec))
    case T.Token{+a}:
      Ox.rp_absurd({F.flag(xs, T.UserDeleted{}, u) == False{} : Bool}, T.Forbidden{}, Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.FirstSignIn{u, sy, inv}, at), T.Forbidden{}, dec))
    case T.Sync{}:
      Ox.rp_absurd({F.flag(xs, T.UserDeleted{}, u) == False{} : Bool}, T.Forbidden{}, dec)

def fe_out(b: Bool, +cs: List<&2, Nat>, +h: T.Fact, +x: T.Fact, eb: {F.fact_eq(h, x) == b : Bool}, nh: {Bool.not(P.in_fact(cs, h)) == True{} : Bool}, inx: {P.in_fact(cs, x) == True{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case False{}:
      {==}
    case True{}:
      L.clash({True{} == False{} : Bool}, P.in_fact(cs, h), Equal.trans(Bool, P.in_fact(cs, h), P.in_fact(cs, x), True{}, P.same_in(h, x, cs, eb), inx), L.not_true(P.in_fact(cs, h), nh))

# A list with no fact of the listed codes holds no such fact.
def out_has(+cs: List<&2, Nat>, xs: List<&2, T.Fact>, +x: T.Fact, e: {SO.allout(cs, xs) == True{} : Bool}, +inx: {P.in_fact(cs, x) == True{} : Bool}) -> {F.has(xs, x) == False{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      Ox.or_false(F.fact_eq(h, x), F.has(t, x), fe_out(F.fact_eq(h, x), cs, h, x, {==}, L.and_l(Bool.not(P.in_fact(cs, h)), SO.allout(cs, t), e2), inx), out_has(cs, t, x, L.and_r(Bool.not(P.in_fact(cs, h)), SO.allout(cs, t), e2), inx))

# Commands that touch neither KnownUser nor UserDeleted keep the invariant.
def fr2(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, f34: {P.proj([34n], ys) == P.proj([34n], xs) : List<&2, T.Fact>}, f0: {P.proj([0n], ys) == P.proj([0n], xs) : List<&2, T.Fact>}, ih: {F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) && F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}) -> {F.has(ys, T.Fact{T.UserDeleted{}, u, 0n, 0n}) && F.has(ys, T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}:
  %Equal.sym(Bool, F.has(ys, T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), AF.has_tr([34n], xs, ys, T.Fact{T.UserDeleted{}, u, 0n, 0n}, f34, {==})) : {_ && F.has(ys, T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}
  %Equal.sym(Bool, F.has(ys, T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), AF.has_tr([0n], xs, ys, T.Fact{T.KnownUser{}, u, 0n, 0n}, f0, {==})) : {F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) && _ == False{} : Bool}
  ih

def fek(+a: Nat, +b: Nat, ne: {Nat.is_eq(a, b) == False{} : Bool}) -> {F.fact_eq(T.Fact{T.KnownUser{}, a, 0n, 0n}, T.Fact{T.KnownUser{}, b, 0n, 0n}) == False{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(a, b), False{}, ne) : {(_ && True{}) && True{} == False{} : Bool}
  {==}

def kp(+xs: List<&2, T.Fact>, +v: Nat, +u: Nat, ne: {Nat.is_eq(v, u) == False{} : Bool}, kx: {F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}) -> {F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}:
  Equal.trans(Bool, F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.KnownUser{}, u, 0n, 0n}), False{}, H.has_put_other(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}, T.Fact{T.KnownUser{}, u, 0n, 0n}, {==}, {==}), Equal.trans(Bool, F.has(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.KnownUser{}, u, 0n, 0n}), F.fact_eq(T.Fact{T.KnownUser{}, v, 0n, 0n}, T.Fact{T.KnownUser{}, u, 0n, 0n}) || (F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) && Bool.not(F.fact_eq(T.Fact{T.KnownUser{}, u, 0n, 0n}, T.Fact{T.KnownUser{}, v, 0n, 0n}))), False{}, H.has_put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}, T.Fact{T.KnownUser{}, u, 0n, 0n}), Ox.or_false(F.fact_eq(T.Fact{T.KnownUser{}, v, 0n, 0n}, T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) && Bool.not(F.fact_eq(T.Fact{T.KnownUser{}, u, 0n, 0n}, T.Fact{T.KnownUser{}, v, 0n, 0n})), fek(v, u, ne), L.and_false_l(F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), Bool.not(F.fact_eq(T.Fact{T.KnownUser{}, u, 0n, 0n}, T.Fact{T.KnownUser{}, v, 0n, 0n})), kx))))

def acc_k(sy: Bool, +xs: List<&2, T.Fact>, +v: Nat, +u: Nat, ne: {Nat.is_eq(v, u) == False{} : Bool}, kx: {F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}) -> {F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, v, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n})), T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}:
  match sy:
    case True{}:
      Equal.trans(Bool, F.has(F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, v, 0n, 0n}), T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.KnownUser{}, u, 0n, 0n}), False{}, H.has_put_other(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, v, 0n, 0n}, T.Fact{T.KnownUser{}, u, 0n, 0n}, {==}, {==}), kp(xs, v, u, ne, kx))
    case False{}:
      kp(xs, v, u, ne, kx)

def uv_flag(+xs: List<&2, T.Fact>, +v: Nat, +u: Nat, e: {v == u : Nat}, ed: {F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) == True{} : Bool}) -> {F.has(xs, T.Fact{T.UserDeleted{}, v, 0n, 0n}) == True{} : Bool}:
  %Equal.sym(Nat, v, u, e) : {F.has(xs, T.Fact{T.UserDeleted{}, _, 0n, 0n}) == True{} : Bool}
  ed

def ne_of(b: Bool, +xs: List<&2, T.Fact>, +v: Nat, +u: Nat, eb: {Nat.is_eq(v, u) == b : Bool}, ed: {F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) == True{} : Bool}, nd: {F.has(xs, T.Fact{T.UserDeleted{}, v, 0n, 0n}) == False{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case False{}:
      {==}
    case True{}:
      L.clash({True{} == False{} : Bool}, F.has(xs, T.Fact{T.UserDeleted{}, v, 0n, 0n}), uv_flag(xs, v, u, N.eq_of_is_eq(v, u, eb), ed), nd)

# First sign-in adds only the new, never deleted id to the known users.
def si_b(d: Bool, +xs: List<&2, T.Fact>, +v: Nat, +sy: Bool, +inv: Maybe<&2, T.Invitation>, +u: Nat, +ed: {F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) == d : Bool}, ih: {F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) && F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}, nd: {F.has(xs, T.Fact{T.UserDeleted{}, v, 0n, 0n}) == False{} : Bool}) -> {d && F.has(Adm.admit(xs, v, sy, inv), T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}:
  match d:
    case False{}:
      {==}
    case True{}:
      Equal.trans(Bool, F.has(Adm.admit(xs, v, sy, inv), T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, v, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n})), T.Fact{T.KnownUser{}, u, 0n, 0n}), False{}, AF.has_tr([0n], Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, v, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n})), Adm.admit(xs, v, sy, inv), T.Fact{T.KnownUser{}, u, 0n, 0n}, PG.proj_redeem([0n], xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n}), T.Fact{T.SyncedUser{}, v, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, v, 0n, 0n}), T.Fact{T.Active{}, v, 0n, 0n})), v, inv, {==}, {==}, {==}, {==}), {==}), acc_k(sy, xs, v, u, ne_of(Nat.is_eq(v, u), xs, v, u, {==}, ed, nd), atf(F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), ed, ih)))

def dl_d(d: Bool, +xs: List<&2, T.Fact>, +v: Nat, +u: Nat, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, +ed: {F.has(Users.delete(xs, v), T.Fact{T.UserDeleted{}, u, 0n, 0n}) == d : Bool}, hk: {F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) == True{} : Bool}, ne: {Nat.is_eq(u, v) == False{} : Bool}, ih: {F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) && F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}) -> {d && True{} == False{} : Bool}:
  match d:
    case False{}:
      {==}
    case True{}:
      ab2(F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), {True{} && True{} == False{} : Bool}, orf2(F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}), Nat.is_eq(u, v), L.and_r(Bool.not(LI.stale_user_fact(xs, v, T.Fact{T.UserDeleted{}, u, 0n, 0n})), F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) || LI.deletion_added_fact(xs, v, T.Fact{T.UserDeleted{}, u, 0n, 0n}), DF.part_a(xs, v, T.Fact{T.UserDeleted{}, u, 0n, 0n}, ao, ed)), ne), hk, ih)

# Deleting any user removes a deleted id's KnownUser fact or keeps it absent.
def dl_b(c: Bool, +xs: List<&2, T.Fact>, +v: Nat, +u: Nat, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, ec: {F.has(Users.delete(xs, v), T.Fact{T.KnownUser{}, u, 0n, 0n}) == c : Bool}, ih: {F.has(xs, T.Fact{T.UserDeleted{}, u, 0n, 0n}) && F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) == False{} : Bool}) -> {F.has(Users.delete(xs, v), T.Fact{T.UserDeleted{}, u, 0n, 0n}) && c == False{} : Bool}:
  match c:
    case False{}:
      L.and_false_r(F.has(Users.delete(xs, v), T.Fact{T.UserDeleted{}, u, 0n, 0n}), False{}, {==})
    case True{}:
      +a1 = DF.part_a(xs, v, T.Fact{T.KnownUser{}, u, 0n, 0n}, ao, ec)
      dl_d(F.has(Users.delete(xs, v), T.Fact{T.UserDeleted{}, u, 0n, 0n}), xs, v, u, ao, {==}, orf_t(F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), L.and_r(Bool.not(LI.stale_user_fact(xs, v, T.Fact{T.KnownUser{}, u, 0n, 0n})), F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) || LI.deletion_added_fact(xs, v, T.Fact{T.KnownUser{}, u, 0n, 0n}), a1)), s1(Nat.is_eq(u, v), Nat.is_eq(0n, v), LI.owned(xs, u, v), L.not_true(LI.stale_user_fact(xs, v, T.Fact{T.KnownUser{}, u, 0n, 0n}), L.and_l(Bool.not(LI.stale_user_fact(xs, v, T.Fact{T.KnownUser{}, u, 0n, 0n})), F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) || LI.deletion_added_fact(xs, v, T.Fact{T.KnownUser{}, u, 0n, 0n}), a1))), ih)
