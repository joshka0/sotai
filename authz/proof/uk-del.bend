import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/users.bend as Users
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./has.bend as H
import ./admin-del.bend as ADel
import ./af-del.bend as AD
import ./uk-lib.bend as UL
import ./uk-frame.bend as UFr

def kA(p: Bool, q: Bool, r3: Bool, -x: Bool, k: {Bool.not((p && True{}) || (q && False{}) || (r3 && False{}) || (False{} && x)) == True{} : Bool}) -> {p == False{} : Bool}:
  match p q r3:
    case True{} True{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, k)
    case True{} True{} False{}:
      L.absurd_ft({True{} == False{} : Bool}, k)
    case True{} False{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, k)
    case True{} False{} False{}:
      L.absurd_ft({True{} == False{} : Bool}, k)
    case False{} True{} True{}:
      {==}
    case False{} True{} False{}:
      {==}
    case False{} False{} True{}:
      {==}
    case False{} False{} False{}:
      {==}

def kB(p: Bool, q: Bool, r3: Bool, -x: Bool, k: {Bool.not((p && False{}) || (q && True{}) || (r3 && False{}) || (False{} && x)) == True{} : Bool}) -> {q == False{} : Bool}:
  match p q r3:
    case True{} True{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, k)
    case True{} True{} False{}:
      L.absurd_ft({True{} == False{} : Bool}, k)
    case True{} False{} True{}:
      {==}
    case True{} False{} False{}:
      {==}
    case False{} True{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, k)
    case False{} True{} False{}:
      L.absurd_ft({True{} == False{} : Bool}, k)
    case False{} False{} True{}:
      {==}
    case False{} False{} False{}:
      {==}

def kw(r: T.Relation, +o: Nat, +s: Nat, -val: Nat, +xs: List<&2, T.Fact>, +v: Nat, k: {Users.keep(xs, v, T.Fact{r, o, s, val}) == True{} : Bool}, inr: {Sub.nat_member(UL.UKC(), F.relation_code(r)) == True{} : Bool}) -> {Nat.is_eq(UL.who(r, o, s), v) == False{} : Bool}:
  match r:
    case T.KnownUser{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.KnownUser{}, o, s), v) == False{} : Bool}, inr)
    case T.Active{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.Active{}, o, s), v) == False{} : Bool}, inr)
    case T.Admin{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.Admin{}, o, s), v) == False{} : Bool}, inr)
    case T.CreatorUser{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.CreatorUser{}, o, s), v) == False{} : Bool}, inr)
    case T.CreatorGroup{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.CreatorGroup{}, o, s), v) == False{} : Bool}, inr)
    case T.LocalGroup{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.LocalGroup{}, o, s), v) == False{} : Bool}, inr)
    case T.SyncedGroup{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.SyncedGroup{}, o, s), v) == False{} : Bool}, inr)
    case T.MemberUser{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.MemberUser{}, o, s), v) == False{} : Bool}, inr)
    case T.MemberGroup{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.MemberGroup{}, o, s), v) == False{} : Bool}, inr)
    case T.GroupManager{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.GroupManager{}, o, s), v) == False{} : Bool}, inr)
    case T.Space{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.Space{}, o, s), v) == False{} : Bool}, inr)
    case T.Folder{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.Folder{}, o, s), v) == False{} : Bool}, inr)
    case T.Page{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.Page{}, o, s), v) == False{} : Bool}, inr)
    case T.Tombstone{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.Tombstone{}, o, s), v) == False{} : Bool}, inr)
    case T.GrantUser{}:
      kB(Nat.is_eq(o, v), Nat.is_eq(s, v), Users.owned(xs, o, v), Users.owned(xs, s, v), k)
    case T.GrantGroup{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.GrantGroup{}, o, s), v) == False{} : Bool}, inr)
    case T.Restricted{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.Restricted{}, o, s), v) == False{} : Bool}, inr)
    case T.Published{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.Published{}, o, s), v) == False{} : Bool}, inr)
    case T.AgentOwner{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.AgentOwner{}, o, s), v) == False{} : Bool}, inr)
    case T.AgentMaximum{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.AgentMaximum{}, o, s), v) == False{} : Bool}, inr)
    case T.AgentScope{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.AgentScope{}, o, s), v) == False{} : Bool}, inr)
    case T.AgentBounded{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.AgentBounded{}, o, s), v) == False{} : Bool}, inr)
    case T.AgentRevoked{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.AgentRevoked{}, o, s), v) == False{} : Bool}, inr)
    case T.LinkTarget{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.LinkTarget{}, o, s), v) == False{} : Bool}, inr)
    case T.LinkCreator{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.LinkCreator{}, o, s), v) == False{} : Bool}, inr)
    case T.LinkExpiry{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.LinkExpiry{}, o, s), v) == False{} : Bool}, inr)
    case T.LinkRevoked{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.LinkRevoked{}, o, s), v) == False{} : Bool}, inr)
    case T.FolderCreator{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.FolderCreator{}, o, s), v) == False{} : Bool}, inr)
    case T.GrantAgent{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.GrantAgent{}, o, s), v) == False{} : Bool}, inr)
    case T.RestrictGrant{}:
      kB(Nat.is_eq(o, v), Nat.is_eq(s, v), Users.owned(xs, o, v), Users.owned(xs, s, v), k)
    case T.UsedId{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.UsedId{}, o, s), v) == False{} : Bool}, inr)
    case T.SyncedUser{}:
      kA(Nat.is_eq(o, v), Nat.is_eq(s, v), Users.owned(xs, o, v), Users.owned(xs, s, v), k)
    case T.GroupDeleted{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.GroupDeleted{}, o, s), v) == False{} : Bool}, inr)
    case T.SyncDisabled{}:
      kA(Nat.is_eq(o, v), Nat.is_eq(s, v), Users.owned(xs, o, v), Users.owned(xs, s, v), k)
    case T.LocalDisabled{}:
      kA(Nat.is_eq(o, v), Nat.is_eq(s, v), Users.owned(xs, o, v), Users.owned(xs, s, v), k)
    case T.UserDeleted{}:
      L.absurd_ft({Nat.is_eq(UL.who(T.UserDeleted{}, o, s), v) == False{} : Bool}, inr)

def kC(q: Bool, r3: Bool, -x: Bool) -> {Bool.not((False{} && True{}) || (q && False{}) || (r3 && False{}) || (False{} && x)) == True{} : Bool}:
  match q r3:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} True{}:
      {==}
    case False{} False{}:
      {==}

def kkw(+xs: List<&2, T.Fact>, +v: Nat, +w: Nat, ne: {Nat.is_eq(w, v) == False{} : Bool}) -> {Users.keep(xs, v, T.Fact{T.KnownUser{}, w, 0n, 0n}) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(w, v), False{}, ne) : {Bool.not((_ && True{}) || (Nat.is_eq(0n, v) && False{}) || (Users.owned(xs, w, v) && False{}) || (False{} && Users.owned(xs, 0n, v))) == True{} : Bool}
  kC(Nat.is_eq(0n, v), Users.owned(xs, w, v), Users.owned(xs, 0n, v))

# Other users stay known after a user is deleted.
def ku_kept(+xs: List<&2, T.Fact>, +v: Nat, +w: Nat, ne: {Nat.is_eq(w, v) == False{} : Bool}, e: {F.has(xs, T.Fact{T.KnownUser{}, w, 0n, 0n}) == True{} : Bool}) -> {F.has(Users.delete(xs, v), T.Fact{T.KnownUser{}, w, 0n, 0n}) == True{} : Bool}:
  H.put_mono(Users.reserve_agents(xs, v, Users.prune(xs, xs, v)), T.Fact{T.UserDeleted{}, v, 0n, 0n}, T.Fact{T.KnownUser{}, w, 0n, 0n}, AD.rs_mono(xs, v, Users.prune(xs, xs, v), T.Fact{T.KnownUser{}, w, 0n, 0n}, ADel.pr_t(xs, v, T.Fact{T.KnownUser{}, w, 0n, 0n}, e, kkw(xs, v, w, ne))))

def dh(IN: Bool, +r: T.Relation, +o: Nat, +s: Nat, +val: Nat, +xs: List<&2, T.Fact>, +v: Nat, ein: {Sub.nat_member(UL.UKC(), F.relation_code(r)) == IN : Bool}, k: {Users.keep(xs, v, T.Fact{r, o, s, val}) == True{} : Bool}, e: {Bool.not(IN) || F.flag(xs, T.KnownUser{}, UL.who(r, o, s)) == True{} : Bool}) -> {Bool.not(IN) || F.flag(Users.delete(xs, v), T.KnownUser{}, UL.who(r, o, s)) == True{} : Bool}:
  match IN:
    case True{}:
      ku_kept(xs, v, UL.who(r, o, s), kw(r, o, s, val, xs, v, k, ein), e)
    case False{}:
      {==}

def pk2(K: Bool, +r: T.Relation, +o: Nat, +s: Nat, +val: Nat, +D: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +v: Nat, ek: {Users.keep(xs, v, T.Fact{r, o, s, val}) == K : Bool}, eh: {UL.uok(xs, T.Fact{r, o, s, val}) == True{} : Bool}, ih: {UL.uk(D, Users.delete(xs, v)) == True{} : Bool}) -> {UL.uk(List.filter.put(T.Fact, T.Fact{r, o, s, val}, D, K), Users.delete(xs, v)) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(UL.uok(Users.delete(xs, v), T.Fact{r, o, s, val}), UL.uk(D, Users.delete(xs, v)), dh(Sub.nat_member(UL.UKC(), F.relation_code(r)), r, o, s, val, xs, v, {==}, ek, eh), ih)
    case False{}:
      ih

def pu(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +v: Nat, e: {UL.uk(scan, xs) == True{} : Bool}) -> {UL.uk(Users.prune(scan, xs, v), Users.delete(xs, v)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +val} <> +t:
      +e2 = e
      pk2(Users.keep(xs, v, T.Fact{r, o, s, val}), r, o, s, val, Users.prune(t, xs, v), xs, v, {==}, L.and_l(UL.uok(xs, T.Fact{r, o, s, val}), UL.uk(t, xs), e2), pu(t, xs, v, L.and_r(UL.uok(xs, T.Fact{r, o, s, val}), UL.uk(t, xs), e2)))

# Deleting a user removes every fact naming it.
def uk_del(+xs: List<&2, T.Fact>, +v: Nat, e: {UL.UK(xs) == True{} : Bool}) -> {UL.UK(Users.delete(xs, v)) == True{} : Bool}:
  UFr.uk_via(UL.UKC(), Users.prune(xs, xs, v), Users.delete(xs, v), {==}, ADel.fr_del(UL.UKC(), xs, v, {==}, {==}), pu(xs, xs, v, e))
