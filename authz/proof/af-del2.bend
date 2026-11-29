import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/users.bend as Users
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./has.bend as H
import ./facts-lib.bend as FL
import ./admin-del.bend as ADel
import ./af-lib.bend as AL
import ./af-cmd2.bend as AC2
import ./af-del.bend as AD

def regd_k(r: T.Relation, +o: Nat, +w: Nat, -val: Nat, +xs: List<&2, T.Fact>, +v: Nat, k: {Users.keep(xs, v, T.Fact{r, o, w, val}) == True{} : Bool}, inr: {Sub.nat_member(AL.AFC(), F.relation_code(r)) == True{} : Bool}) -> {Users.owned(xs, o, v) == False{} : Bool}:
  match r:
    case T.KnownUser{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.Active{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.Admin{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.CreatorUser{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.CreatorGroup{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.LocalGroup{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.SyncedGroup{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.MemberUser{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.MemberGroup{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.GroupManager{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.Space{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.Folder{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.Page{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.Tombstone{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.GrantUser{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.GrantGroup{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.Restricted{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.Published{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.AgentOwner{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.AgentMaximum{}:
      AD.kg(Nat.is_eq(o, v), Nat.is_eq(w, v), Users.owned(xs, o, v), k)
    case T.AgentScope{}:
      AD.kg(Nat.is_eq(o, v), Nat.is_eq(w, v), Users.owned(xs, o, v), k)
    case T.AgentBounded{}:
      AD.kg(Nat.is_eq(o, v), Nat.is_eq(w, v), Users.owned(xs, o, v), k)
    case T.AgentRevoked{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.LinkTarget{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.LinkCreator{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.LinkExpiry{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.LinkRevoked{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.FolderCreator{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.GrantAgent{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.RestrictGrant{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.UsedId{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.SyncedUser{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.GroupDeleted{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.SyncDisabled{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.LocalDisabled{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)
    case T.UserDeleted{}:
      L.absurd_ft({Users.owned(xs, o, v) == False{} : Bool}, inr)

# Deleting a user keeps the registration of every agent it does not own.
def reg_dl(+xs: List<&2, T.Fact>, +v: Nat, +o: Nat, +no: {Users.owned(xs, o, v) == False{} : Bool}, e: {AL.reg(xs, o) == True{} : Bool}) -> {AL.reg(Users.delete(xs, v), o) == True{} : Bool}:
  FL.or_elim(F.exists(F.field(xs, T.AgentOwner{}, o)), F.flag(xs, T.AgentRevoked{}, o), {AL.reg(Users.delete(xs, v), o) == True{} : Bool}, e, x => L.or_true_l(F.exists(F.field(Users.delete(xs, v), T.AgentOwner{}, o)), F.flag(Users.delete(xs, v), T.AgentRevoked{}, o), AC2.tr_ex(F.field(xs, T.AgentOwner{}, o), F.field(Users.delete(xs, v), T.AgentOwner{}, o), Equal.sym(Maybe<&2, Nat>, F.field(Users.delete(xs, v), T.AgentOwner{}, o), F.field(xs, T.AgentOwner{}, o), AD.tr_mm(F.field(Users.delete(xs, v), T.AgentOwner{}, o), F.field(Users.prune(xs, xs, v), T.AgentOwner{}, o), F.field(xs, T.AgentOwner{}, o), AC2.fd_eq([18n], Users.delete(xs, v), Users.prune(xs, xs, v), o, {==}, ADel.fr_del([18n], xs, v, {==}, {==})), AD.fpr(xs, xs, v, o, no))), x)), y => L.or_true_r2(F.exists(F.field(Users.delete(xs, v), T.AgentOwner{}, o)), F.flag(Users.delete(xs, v), T.AgentRevoked{}, o), H.put_mono(Users.reserve_agents(xs, v, Users.prune(xs, xs, v)), T.Fact{T.UserDeleted{}, v, 0n, 0n}, T.Fact{T.AgentRevoked{}, o, 0n, 0n}, AD.rs_mono(xs, v, Users.prune(xs, xs, v), T.Fact{T.AgentRevoked{}, o, 0n, 0n}, ADel.pr_t(xs, v, T.Fact{T.AgentRevoked{}, o, 0n, 0n}, y, AD.keep_ar(xs, v, o))))))

def dh(IN: Bool, +r: T.Relation, +o: Nat, +w: Nat, +val: Nat, +xs: List<&2, T.Fact>, +v: Nat, ein: {Sub.nat_member(AL.AFC(), F.relation_code(r)) == IN : Bool}, k: {Users.keep(xs, v, T.Fact{r, o, w, val}) == True{} : Bool}, e: {Bool.not(IN) || AL.reg(xs, o) == True{} : Bool}) -> {Bool.not(IN) || AL.reg(Users.delete(xs, v), o) == True{} : Bool}:
  match IN:
    case True{}:
      reg_dl(xs, v, o, regd_k(r, o, w, val, xs, v, k, ein), e)
    case False{}:
      {==}

def pk2(K: Bool, +r: T.Relation, +o: Nat, +w: Nat, +val: Nat, +D: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +v: Nat, ek: {Users.keep(xs, v, T.Fact{r, o, w, val}) == K : Bool}, eh: {AL.afok(xs, T.Fact{r, o, w, val}) == True{} : Bool}, ih: {AL.af(D, Users.delete(xs, v)) == True{} : Bool}) -> {AL.af(List.filter.put(T.Fact, T.Fact{r, o, w, val}, D, K), Users.delete(xs, v)) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(AL.afok(Users.delete(xs, v), T.Fact{r, o, w, val}), AL.af(D, Users.delete(xs, v)), dh(Sub.nat_member(AL.AFC(), F.relation_code(r)), r, o, w, val, xs, v, {==}, ek, eh), ih)
    case False{}:
      ih

def pu(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +v: Nat, e: {AL.af(scan, xs) == True{} : Bool}) -> {AL.af(Users.prune(scan, xs, v), Users.delete(xs, v)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +w, +val} <> +t:
      +e2 = e
      pk2(Users.keep(xs, v, T.Fact{r, o, w, val}), r, o, w, val, Users.prune(t, xs, v), xs, v, {==}, L.and_l(AL.afok(xs, T.Fact{r, o, w, val}), AL.af(t, xs), e2), pu(t, xs, v, L.and_r(AL.afok(xs, T.Fact{r, o, w, val}), AL.af(t, xs), e2)))

# Deleting a user keeps the invariant.
def af_del(+xs: List<&2, T.Fact>, +v: Nat, e: {AL.AF(xs) == True{} : Bool}) -> {AL.AF(Users.delete(xs, v)) == True{} : Bool}:
  AC2.af_via(Users.prune(xs, xs, v), Users.delete(xs, v), ADel.fr_del(AL.AFC(), xs, v, {==}, {==}), pu(xs, xs, v, e))
