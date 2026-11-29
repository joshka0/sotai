import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/mutations.bend as M
import ../kernel/replay.bend as R
import ../kernel/users.bend as Users
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./af-frame.bend as AFr
import ./ts-frame.bend as TF

# Every direct user membership carries value 0.
def vok(h: T.Fact) -> Bool:
  match h:
    case T.Fact{r, o, s, +v}:
      Bool.not(Nat.is_eq(F.relation_code(r), 7n)) || Nat.is_eq(v, 0n)

def allv(xs: List<&2, T.Fact>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case +h <> t:
      vok(h) && allv(t)

def vz_fp(+h: T.Fact, -D: List<&2, T.Fact>, K: Bool, eh: {vok(h) == True{} : Bool}, ed: {allv(D) == True{} : Bool}) -> {allv(List.filter.put(T.Fact, h, D, K)) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(vok(h), allv(D), eh, ed)
    case False{}:
      ed

def vz_rm(xs: List<&2, T.Fact>, +g: T.Fact, e: {allv(xs) == True{} : Bool}) -> {allv(F.remove(xs, g)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      vz_fp(h, F.remove(t, g), Bool.not(F.fact_eq(h, g)), L.and_l(vok(h), allv(t), e2), vz_rm(t, g, L.and_r(vok(h), allv(t), e2)))

def vz_put(+xs: List<&2, T.Fact>, +f: T.Fact, ef: {vok(f) == True{} : Bool}, +e: {allv(xs) == True{} : Bool}) -> {allv(F.put(xs, f)) == True{} : Bool}:
  Ox.and_true(vok(f), allv(F.remove(xs, f)), ef, vz_rm(xs, f, e))

def vz_df(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, e: {allv(xs) == True{} : Bool}) -> {allv(F.drop_field(xs, rel, id)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      vz_fp(T.Fact{r, o, s, v}, F.drop_field(t, rel, id), Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, id)), L.and_l(vok(T.Fact{r, o, s, v}), allv(t), e2), vz_df(t, rel, id, L.and_r(vok(T.Fact{r, o, s, v}), allv(t), e2)))

def vz_dg(xs: List<&2, T.Fact>, +g: Nat, e: {allv(xs) == True{} : Bool}) -> {allv(M.delete_group(xs, g)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      vz_fp(T.Fact{r, o, s, v}, M.delete_group(t, g), Bool.not(((F.same_relation(r, T.LocalGroup{}) || F.same_relation(r, T.SyncedGroup{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.CreatorGroup{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{})) && Nat.is_eq(o, g)) || ((F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.MemberGroup{})) && Nat.is_eq(s, g))), L.and_l(vok(T.Fact{r, o, s, v}), allv(t), e2), vz_dg(t, g, L.and_r(vok(T.Fact{r, o, s, v}), allv(t), e2)))

def vz_pr(xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, e: {allv(xs) == True{} : Bool}) -> {allv(Users.prune(xs, ys, u)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      vz_fp(h, Users.prune(t, ys, u), Users.keep(ys, u, h), L.and_l(vok(h), allv(t), e2), vz_pr(t, ys, u, L.and_r(vok(h), allv(t), e2)))

def vz_ao(+xs: List<&2, T.Fact>, +g: Nat, m: T.Subject, +e: {allv(xs) == True{} : Bool}) -> {allv(F.add_optional(xs, R.membership_fact(g, m))) == True{} : Bool}:
  match m:
    case T.User{+u}:
      vz_put(xs, T.Fact{T.MemberUser{}, g, u, 0n}, {==}, e)
    case T.Group{+h}:
      vz_put(xs, T.Fact{T.MemberGroup{}, g, h, 0n}, {==}, e)
    case T.Agent{a}:
      e
    case T.Anonymous{}:
      e

def vz_ro(+xs: List<&2, T.Fact>, +g: Nat, m: T.Subject, +e: {allv(xs) == True{} : Bool}) -> {allv(F.remove_optional(xs, R.membership_fact(g, m))) == True{} : Bool}:
  match m:
    case T.User{+u}:
      vz_rm(xs, T.Fact{T.MemberUser{}, g, u, 0n}, e)
    case T.Group{+h}:
      vz_rm(xs, T.Fact{T.MemberGroup{}, g, h, 0n}, e)
    case T.Agent{a}:
      e
    case T.Anonymous{}:
      e

def vz_mem(entries: List<&2, T.Subject>, +acc: List<&2, T.Fact>, +g: Nat, +e: {allv(acc) == True{} : Bool}) -> {allv(R.members(entries, acc, g)) == True{} : Bool}:
  match entries:
    case Nil{}:
      e
    case +h <> +rest:
      vz_mem(rest, F.add_optional(acc, R.membership_fact(g, h)), g, vz_ao(acc, g, h, e))

def ps_step(+cs: List<&2, Nat>, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, -PT: List<&2, T.Fact>, -t: List<&2, T.Fact>, IN: Bool, ein: {Sub.nat_member(cs, F.relation_code(r)) == IN : Bool}, ih: {allv(PT) == allv(t) : Bool}, +in7: {Sub.nat_member(cs, 7n) == True{} : Bool}) -> {allv(List.filter.put(T.Fact, T.Fact{r, o, s, v}, PT, IN)) == allv(T.Fact{r, o, s, v} <> t) : Bool}:
  match IN:
    case True{}:
      %ih : {vok(T.Fact{r, o, s, v}) && allv(PT) == vok(T.Fact{r, o, s, v}) && _ : Bool}
      {==}
    case False{}:
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 7n), False{}, TF.off_k(cs, r, 7n, Nat.is_eq(F.relation_code(r), 7n), {==}, ein, in7)) : {allv(PT) == (Bool.not(_) || Nat.is_eq(v, 0n)) && allv(t) : Bool}
      ih

def vz_projS(+cs: List<&2, Nat>, xs: List<&2, T.Fact>, +in7: {Sub.nat_member(cs, 7n) == True{} : Bool}) -> {allv(P.proj(cs, xs)) == allv(xs) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      ps_step(cs, r, o, s, v, P.proj(cs, t), t, Sub.nat_member(cs, F.relation_code(r)), {==}, vz_projS(cs, t, in7), in7)

# Lists with the same membership facts agree on the invariant.
def vz_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj([7n], ys) == P.proj([7n], xs) : List<&2, T.Fact>}, e: {allv(xs) == True{} : Bool}) -> {allv(ys) == True{} : Bool}:
  %vz_projS([7n], ys, {==}) : {_ == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj([7n], ys), P.proj([7n], xs), fr) : {allv(_) == True{} : Bool}
  %Equal.sym(Bool, allv(P.proj([7n], xs)), allv(xs), vz_projS([7n], xs, {==})) : {_ == True{} : Bool}
  e
