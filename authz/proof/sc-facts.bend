import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./has.bend as H
import ./proj.bend as P
import ./frame.bend as FR
import ./inv-users-new.bend as UN
import ./admin-facts.bend as AF
import ./ni-lib.bend as NL
import ./ni-lib3.bend as NL3

def Y(+xs: List<&2, T.Fact>, +u: Nat) -> List<&2, T.Fact>:
  T.Fact{T.GrantUser{}, A.next_id(xs), u, 4n} <> F.remove(F.drop_key(F.drop_key(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Fact{T.RestrictGrant{}, A.next_id(xs), u, 0n}), T.Fact{T.GrantUser{}, A.next_id(xs), u, 4n}), T.Fact{T.GrantUser{}, A.next_id(xs), u, 4n})

# With an active creator, the new space carries exactly the creator's manager grant.
def ys_eq(+xs: List<&2, T.Fact>, +u: Nat, ea: {Sub.active(xs, u) == True{} : Bool}) -> {R.evolve(xs, T.Person{u}, T.CreateSpace{}) == Y(xs, u) : List<&2, T.Fact>}:
  %Equal.sym(Bool, Sub.active(xs, u), True{}, ea) : {M.manager_grant(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), Bool.pick(Maybe<&2, Nat>, _, Some{u}, None{}), A.next_id(xs), False{}) == Y(xs, u) : List<&2, T.Fact>}
  {==}

def y_g(+xs: List<&2, T.Fact>, +u: Nat) -> {F.has(Y(xs, u), T.Fact{T.GrantUser{}, A.next_id(xs), u, 4n}) == True{} : Bool}:
  UN.has_head(T.Fact{T.GrantUser{}, A.next_id(xs), u, 4n}, F.remove(F.drop_key(F.drop_key(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Fact{T.RestrictGrant{}, A.next_id(xs), u, 0n}), T.Fact{T.GrantUser{}, A.next_id(xs), u, 4n}), T.Fact{T.GrantUser{}, A.next_id(xs), u, 4n}))

def y_sp(+xs: List<&2, T.Fact>, +u: Nat) -> {F.has(Y(xs, u), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}) == True{} : Bool}:
  AF.rm_keep(F.drop_key(F.drop_key(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Fact{T.RestrictGrant{}, A.next_id(xs), u, 0n}), T.Fact{T.GrantUser{}, A.next_id(xs), u, 4n}), T.Fact{T.GrantUser{}, A.next_id(xs), u, 4n}, T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, H.dk_keep(F.drop_key(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Fact{T.RestrictGrant{}, A.next_id(xs), u, 0n}), T.Fact{T.GrantUser{}, A.next_id(xs), u, 4n}, T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, H.dk_keep(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Fact{T.RestrictGrant{}, A.next_id(xs), u, 0n}, T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, H.put_self(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), {==}), {==}), {==})

def dk_down(+xs: List<&2, T.Fact>, +key: T.Fact, +x: T.Fact, e: {F.has(xs, x) == False{} : Bool}) -> {F.has(F.drop_key(xs, key), x) == False{} : Bool}:
  %Equal.sym(Bool, F.has(F.drop_key(xs, key), x), F.has(xs, x) && H.keep_dk(key, x), H.has_drop_key(xs, key, x)) : {_ == False{} : Bool}
  %Equal.sym(Bool, F.has(xs, x), False{}, e) : {_ && H.keep_dk(key, x) == False{} : Bool}
  {==}

# The fresh space carries no tombstone.
def y_tomb(+xs: List<&2, T.Fact>, +u: Nat, a: {NL.NI(xs) == True{} : Bool}) -> {F.has(Y(xs, u), T.Fact{T.Tombstone{}, A.next_id(xs), 0n, 0n}) == False{} : Bool}:
  AF.rm_down(F.drop_key(F.drop_key(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Fact{T.RestrictGrant{}, A.next_id(xs), u, 0n}), T.Fact{T.GrantUser{}, A.next_id(xs), u, 4n}), T.Fact{T.GrantUser{}, A.next_id(xs), u, 4n}, T.Fact{T.Tombstone{}, A.next_id(xs), 0n, 0n}, dk_down(F.drop_key(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Fact{T.RestrictGrant{}, A.next_id(xs), u, 0n}), T.Fact{T.GrantUser{}, A.next_id(xs), u, 4n}, T.Fact{T.Tombstone{}, A.next_id(xs), 0n, 0n}, dk_down(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Fact{T.RestrictGrant{}, A.next_id(xs), u, 0n}, T.Fact{T.Tombstone{}, A.next_id(xs), 0n, 0n}, AF.put_down(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, T.Fact{T.Tombstone{}, A.next_id(xs), 0n, 0n}, AF.put_down(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, T.Fact{T.Tombstone{}, A.next_id(xs), 0n, 0n}, NL3.tomb_fresh(xs, a), {==}), {==}))))

def act_tr(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +fr: {P.proj(AF.AC(), ys) == P.proj(AF.AC(), xs) : List<&2, T.Fact>}, +e: {Sub.active(xs, u) == True{} : Bool}) -> {Sub.active(ys, u) == True{} : Bool}:
  +ka = L.and_l(F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) && F.has(xs, T.Fact{T.Active{}, u, 0n, 0n}), Bool.not(F.has(xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n}) || F.has(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n})), e)
  +d = L.not_true(F.has(xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n}) || F.has(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}), L.and_r(F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) && F.has(xs, T.Fact{T.Active{}, u, 0n, 0n}), Bool.not(F.has(xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n}) || F.has(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n})), e))
  AF.act4(F.has(ys, T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(ys, T.Fact{T.Active{}, u, 0n, 0n}), F.has(ys, T.Fact{T.SyncDisabled{}, u, 0n, 0n}), F.has(ys, T.Fact{T.LocalDisabled{}, u, 0n, 0n}), AF.tt(ys, xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, True{}, AF.has_tr(AF.AC(), xs, ys, T.Fact{T.KnownUser{}, u, 0n, 0n}, fr, {==}), L.and_l(F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(xs, T.Fact{T.Active{}, u, 0n, 0n}), ka)), AF.tt(ys, xs, T.Fact{T.Active{}, u, 0n, 0n}, True{}, AF.has_tr(AF.AC(), xs, ys, T.Fact{T.Active{}, u, 0n, 0n}, fr, {==}), L.and_r(F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(xs, T.Fact{T.Active{}, u, 0n, 0n}), ka)), AF.tt(ys, xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n}, False{}, AF.has_tr(AF.AC(), xs, ys, T.Fact{T.SyncDisabled{}, u, 0n, 0n}, fr, {==}), L.or_false_l(F.has(xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n}), F.has(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}), d)), AF.tt(ys, xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}, False{}, AF.has_tr(AF.AC(), xs, ys, T.Fact{T.LocalDisabled{}, u, 0n, 0n}, fr, {==}), L.or_false_r(F.has(xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n}), F.has(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}), d)))

def fr_y(+xs: List<&2, T.Fact>, +u: Nat, ea: {Sub.active(xs, u) == True{} : Bool}) -> {P.proj(AF.AC(), Y(xs, u)) == P.proj(AF.AC(), xs) : List<&2, T.Fact>}:
  %ys_eq(xs, u, ea) : {P.proj(AF.AC(), _) == P.proj(AF.AC(), xs) : List<&2, T.Fact>}
  FR.frame(AF.AC(), xs, T.Person{u}, T.CreateSpace{}, {==})

def y_act(+xs: List<&2, T.Fact>, +u: Nat, +ea: {Sub.active(xs, u) == True{} : Bool}) -> {Sub.active(Y(xs, u), u) == True{} : Bool}:
  act_tr(xs, Y(xs, u), u, fr_y(xs, u, ea), ea)
