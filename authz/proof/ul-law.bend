import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/mutations.bend as M
import ../kernel/replay.bend as R
import ../laws/support.bend as S
import ../laws/transition-effects.bend as Effects
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./rr-norg.bend as NG
import ./rr-norg2.bend as N2
import ./rr-reach.bend as RRR
import ./ul-gv2.bend as G2
import ./ul-a.bend as UA
import ./ul-a3.bend as UA3
import ./ul-b.bend as UB
import ./ul-dec.bend as UD

def pa_b(b: Bool, +xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +unr: T.Actor, nx: {NG.norg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r) == True{} : Bool}) -> {Nat.is_eq(F.grant_value(R.evolve(Bool.pick(List<&2, T.Fact>, b, F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)), unr, T.Unrestrict{r}), T.User{u}, r), F.grant_value(xs, T.User{u}, r)) == True{} : Bool}:
  match b:
    case True{}:
      UA.a_open(xs, u, r, nx)
    case False{}:
      UA3.a_restr(xs, u, r)

def pa(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +unr: T.Actor, op: {F.flag(xs, T.Restricted{}, r) == False{} : Bool}, act: {Sub.active(xs, u) == True{} : Bool}, nx: {NG.norg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r) == True{} : Bool}) -> {Nat.is_eq(F.grant_value(R.evolve(R.evolve(xs, T.Person{u}, T.Restrict{r}), unr, T.Unrestrict{r}), T.User{u}, r), F.grant_value(xs, T.User{u}, r)) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, R.evolve(xs, T.Person{u}, T.Restrict{r}), Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)), UA.y1_eq(xs, u, r, op, act)) : {Nat.is_eq(F.grant_value(R.evolve(_, unr, T.Unrestrict{r}), T.User{u}, r), F.grant_value(xs, T.User{u}, r)) == True{} : Bool}
  pa_b(Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), xs, u, r, unr, nx)

def pb_b(b: Bool, +xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +rank: Nat, +unr: T.Actor, nx: {NG.norg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r) == True{} : Bool}, nz: {Nat.is_eq(rank, 0n) == False{} : Bool}) -> {Nat.is_eq(F.grant_value(R.evolve(M.write_grant(Bool.pick(List<&2, T.Fact>, b, F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)), T.User{u}, r, rank), unr, T.Unrestrict{r}), T.User{u}, r), rank) == True{} : Bool}:
  match b:
    case True{}:
      UB.fin(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), u, r, rank, unr, N2.ng_wg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, rank, r, nx), nz)
    case False{}:
      UB.fin(T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r), u, r, rank, unr, N2.wg_pick(Nat.is_eq(rank, 0n), F.drop_key(M.clear_origin(T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r), T.User{u}, r), T.Fact{T.GrantUser{}, r, u, rank}), T.User{u}, r, rank, r, N2.ng_dk(M.clear_origin(T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r), T.User{u}, r), T.Fact{T.GrantUser{}, r, u, rank}, r, G2.cl_norg(F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r), r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), G2.ng_dfself(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), r)))), nz)

def pb(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +rank: Nat, +unr: T.Actor, op: {F.flag(xs, T.Restricted{}, r) == False{} : Bool}, act: {Sub.active(xs, u) == True{} : Bool}, nx: {NG.norg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r) == True{} : Bool}, nz: {Nat.is_eq(rank, 0n) == False{} : Bool}) -> {Nat.is_eq(F.grant_value(R.evolve(M.write_grant(R.evolve(xs, T.Person{u}, T.Restrict{r}), T.User{u}, r, rank), unr, T.Unrestrict{r}), T.User{u}, r), rank) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, R.evolve(xs, T.Person{u}, T.Restrict{r}), Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)), UA.y1_eq(xs, u, r, op, act)) : {Nat.is_eq(F.grant_value(R.evolve(M.write_grant(_, T.User{u}, r, rank), unr, T.Unrestrict{r}), T.User{u}, r), rank) == True{} : Bool}
  pb_b(Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), xs, u, r, rank, unr, nx, nz)

def ib(a: Bool, +b: Bool, +c: Bool, pc: {a == True{} : Bool} -> {c == True{} : Bool}) -> {S.implies(a && b, c) == True{} : Bool}:
  match a:
    case True{}:
      L.or_true_r2(Bool.not(True{} && b), c, pc({==}))
    case False{}:
      {==}

def Effects.unrestrict_restores_prior_grant(s, valid, at, u, r, rank, grantor, unrestrictor, open, restrict, unrestrict):
  +op : {F.flag(R.snapshot(s), T.Restricted{}, r) == False{} : Bool} = open
  +act = UD.act_r(s, u, r, at, restrict)
  +nx = N2.ng_put(R.snapshot(s), T.Fact{T.Restricted{}, r, 0n, 0n}, r, {==}, UB.norg_rr(R.snapshot(s), R.snapshot(s), r, RRR.reach(s, valid), op))
  Ox.and_true(Nat.is_eq(F.grant_value(R.snapshot(T.Event{T.Event{s, T.Person{u}, T.Restrict{r}, at}, unrestrictor, T.Unrestrict{r}, at}), T.User{u}, r), F.grant_value(R.snapshot(s), T.User{u}, r)), S.implies(S.succeeds(K.apply(T.Event{s, T.Person{u}, T.Restrict{r}, at}, grantor, T.Grant{r, T.User{u}, rank}, at)) && S.succeeds(K.apply(T.Event{T.Event{s, T.Person{u}, T.Restrict{r}, at}, grantor, T.Grant{r, T.User{u}, rank}, at}, unrestrictor, T.Unrestrict{r}, at)), Nat.is_eq(F.grant_value(R.snapshot(T.Event{T.Event{T.Event{s, T.Person{u}, T.Restrict{r}, at}, grantor, T.Grant{r, T.User{u}, rank}, at}, unrestrictor, T.Unrestrict{r}, at}), T.User{u}, r), rank)), pa(R.snapshot(s), u, r, unrestrictor, op, act, nx), ib(S.succeeds(K.apply(T.Event{s, T.Person{u}, T.Restrict{r}, at}, grantor, T.Grant{r, T.User{u}, rank}, at)), S.succeeds(K.apply(T.Event{T.Event{s, T.Person{u}, T.Restrict{r}, at}, grantor, T.Grant{r, T.User{u}, rank}, at}, unrestrictor, T.Unrestrict{r}, at)), Nat.is_eq(F.grant_value(R.snapshot(T.Event{T.Event{T.Event{s, T.Person{u}, T.Restrict{r}, at}, grantor, T.Grant{r, T.User{u}, rank}, at}, unrestrictor, T.Unrestrict{r}, at}), T.User{u}, r), rank), h => pb(R.snapshot(s), u, r, rank, unrestrictor, op, act, nx, UD.rk_g(T.Event{s, T.Person{u}, T.Restrict{r}, at}, grantor, r, u, rank, at, h))))
