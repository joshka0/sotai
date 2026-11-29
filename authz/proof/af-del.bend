import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/users.bend as Users
import ./logic.bend as L
import ./nat.bend as N
import ./has.bend as H
import ./facts-lib.bend as FL

def kg(p: Bool, q: Bool, r: Bool, k: {Bool.not((p && False{}) || (q && False{}) || (r && True{}) || False{}) == True{} : Bool}) -> {r == False{} : Bool}:
  match p q r:
    case True{} True{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, k)
    case True{} False{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, k)
    case False{} True{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, k)
    case False{} False{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, k)
    case _ _ False{}:
      {==}

def ka(p: Bool, q: Bool, r: Bool, -x: Bool) -> {Bool.not((p && False{}) || (q && False{}) || (r && False{}) || (False{} && x)) == True{} : Bool}:
  match p q r:
    case True{} True{} True{}:
      {==}
    case True{} True{} False{}:
      {==}
    case True{} False{} True{}:
      {==}
    case True{} False{} False{}:
      {==}
    case False{} True{} True{}:
      {==}
    case False{} True{} False{}:
      {==}
    case False{} False{} True{}:
      {==}
    case False{} False{} False{}:
      {==}

def kb(p: Bool, q: Bool, -x: Bool) -> {Bool.not((p && False{}) || (q && False{}) || (False{} && True{}) || (False{} && x)) == True{} : Bool}:
  match p q:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} True{}:
      {==}
    case False{} False{}:
      {==}

# A revocation marker survives user deletion.
def keep_ar(+xs: List<&2, T.Fact>, +v: Nat, +o: Nat) -> {Users.keep(xs, v, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) == True{} : Bool}:
  ka(Nat.is_eq(o, v), Nat.is_eq(0n, v), Users.owned(xs, o, v), Users.owned(xs, 0n, v))

def kq(+xs: List<&2, T.Fact>, +v: Nat, +q: T.Relation, +p: Nat, +w: Nat, +val: Nat, +o: Nat, eq: {q == T.AgentOwner{} : T.Relation}, eo: {p == o : Nat}, no: {Users.owned(xs, o, v) == False{} : Bool}) -> {Users.keep(xs, v, T.Fact{q, p, w, val}) == True{} : Bool}:
  %Equal.sym(T.Relation, q, T.AgentOwner{}, eq) : {Users.keep(xs, v, T.Fact{_, p, w, val}) == True{} : Bool}
  %Equal.sym(Nat, p, o, eo) : {Users.keep(xs, v, T.Fact{T.AgentOwner{}, _, w, val}) == True{} : Bool}
  %Equal.sym(Bool, Users.owned(xs, o, v), False{}, no) : {Bool.not((Nat.is_eq(o, v) && False{}) || (Nat.is_eq(w, v) && False{}) || (_ && True{}) || (False{} && Users.owned(xs, w, v))) == True{} : Bool}
  kb(Nat.is_eq(o, v), Nat.is_eq(w, v), Users.owned(xs, w, v))

def fk(c: Bool, K: Bool, +q: T.Relation, +p: Nat, +w: Nat, +val: Nat, +D: List<&2, T.Fact>, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +v: Nat, +o: Nat, ec: {Nat.is_eq(F.relation_code(q), 18n) && Nat.is_eq(p, o) == c : Bool}, ek: {Users.keep(xs, v, T.Fact{q, p, w, val}) == K : Bool}, no: {Users.owned(xs, o, v) == False{} : Bool}, ih: {F.field(D, T.AgentOwner{}, o) == F.field(t, T.AgentOwner{}, o) : Maybe<&2, Nat>}) -> {F.field(List.filter.put(T.Fact, T.Fact{q, p, w, val}, D, K), T.AgentOwner{}, o) == F.field(T.Fact{q, p, w, val} <> t, T.AgentOwner{}, o) : Maybe<&2, Nat>}:
  match c K:
    case True{} True{}:
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(q), 18n) && Nat.is_eq(p, o), True{}, ec) : {Bool.pick(Unit -> Maybe<&2, Nat>, _, u => Some{w}, u => F.field(D, T.AgentOwner{}, o))(Unit{}) == Bool.pick(Unit -> Maybe<&2, Nat>, _, u => Some{w}, u => F.field(t, T.AgentOwner{}, o))(Unit{}) : Maybe<&2, Nat>}
      {==}
    case True{} False{}:
      +ec2 = ec
      L.clash({F.field(D, T.AgentOwner{}, o) == Bool.pick(Unit -> Maybe<&2, Nat>, Nat.is_eq(F.relation_code(q), 18n) && Nat.is_eq(p, o), u => Some{w}, u => F.field(t, T.AgentOwner{}, o))(Unit{}) : Maybe<&2, Nat>}, Users.keep(xs, v, T.Fact{q, p, w, val}), kq(xs, v, q, p, w, val, o, FL.code_inj(q, T.AgentOwner{}, N.eq_of_is_eq(F.relation_code(q), 18n, L.and_l(Nat.is_eq(F.relation_code(q), 18n), Nat.is_eq(p, o), ec2))), N.eq_of_is_eq(p, o, L.and_r(Nat.is_eq(F.relation_code(q), 18n), Nat.is_eq(p, o), ec2)), no), ek)
    case False{} True{}:
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(q), 18n) && Nat.is_eq(p, o), False{}, ec) : {Bool.pick(Unit -> Maybe<&2, Nat>, _, u => Some{w}, u => F.field(D, T.AgentOwner{}, o))(Unit{}) == Bool.pick(Unit -> Maybe<&2, Nat>, _, u => Some{w}, u => F.field(t, T.AgentOwner{}, o))(Unit{}) : Maybe<&2, Nat>}
      ih
    case False{} False{}:
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(q), 18n) && Nat.is_eq(p, o), False{}, ec) : {F.field(D, T.AgentOwner{}, o) == Bool.pick(Unit -> Maybe<&2, Nat>, _, u => Some{w}, u => F.field(t, T.AgentOwner{}, o))(Unit{}) : Maybe<&2, Nat>}
      ih

# Deletion keeps the owner of an agent the deleted user does not own.
def fpr(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +v: Nat, +o: Nat, +no: {Users.owned(xs, o, v) == False{} : Bool}) -> {F.field(Users.prune(scan, xs, v), T.AgentOwner{}, o) == F.field(scan, T.AgentOwner{}, o) : Maybe<&2, Nat>}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+q, +p, +w, +val} <> +t:
      fk(Nat.is_eq(F.relation_code(q), 18n) && Nat.is_eq(p, o), Users.keep(xs, v, T.Fact{q, p, w, val}), q, p, w, val, Users.prune(t, xs, v), t, xs, v, o, {==}, {==}, no, fpr(t, xs, v, o, no))

def pk(b: Bool, +acc: List<&2, T.Fact>, +o: Nat, +f: T.Fact, e: {F.has(acc, f) == True{} : Bool}) -> {F.has(Bool.pick(List<&2, T.Fact>, b, F.put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), acc), f) == True{} : Bool}:
  match b:
    case True{}:
      H.put_mono(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}, f, e)
    case False{}:
      e

def rsm(r: T.Relation, +o: Nat, +w: Nat, -val: Nat, -t: List<&2, T.Fact>, +v: Nat, +acc: List<&2, T.Fact>, +f: T.Fact, e: {F.has(acc, f) == True{} : Bool}, ih: @acc2: List<&2, T.Fact> -> {F.has(acc2, f) == True{} : Bool} -> {F.has(Users.reserve_agents(t, v, acc2), f) == True{} : Bool}) -> {F.has(Users.reserve_agents(T.Fact{r, o, w, val} <> t, v, acc), f) == True{} : Bool}:
  match r:
    case T.KnownUser{}:
      ih(acc, e)
    case T.Active{}:
      ih(acc, e)
    case T.Admin{}:
      ih(acc, e)
    case T.CreatorUser{}:
      ih(acc, e)
    case T.CreatorGroup{}:
      ih(acc, e)
    case T.LocalGroup{}:
      ih(acc, e)
    case T.SyncedGroup{}:
      ih(acc, e)
    case T.MemberUser{}:
      ih(acc, e)
    case T.MemberGroup{}:
      ih(acc, e)
    case T.GroupManager{}:
      ih(acc, e)
    case T.Space{}:
      ih(acc, e)
    case T.Folder{}:
      ih(acc, e)
    case T.Page{}:
      ih(acc, e)
    case T.Tombstone{}:
      ih(acc, e)
    case T.GrantUser{}:
      ih(acc, e)
    case T.GrantGroup{}:
      ih(acc, e)
    case T.Restricted{}:
      ih(acc, e)
    case T.Published{}:
      ih(acc, e)
    case T.AgentOwner{}:
      ih(Bool.pick(List<&2, T.Fact>, Nat.is_eq(w, v), F.put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), acc), pk(Nat.is_eq(w, v), acc, o, f, e))
    case T.AgentMaximum{}:
      ih(acc, e)
    case T.AgentScope{}:
      ih(acc, e)
    case T.AgentBounded{}:
      ih(acc, e)
    case T.AgentRevoked{}:
      ih(acc, e)
    case T.LinkTarget{}:
      ih(acc, e)
    case T.LinkCreator{}:
      ih(acc, e)
    case T.LinkExpiry{}:
      ih(acc, e)
    case T.LinkRevoked{}:
      ih(acc, e)
    case T.FolderCreator{}:
      ih(acc, e)
    case T.GrantAgent{}:
      ih(acc, e)
    case T.RestrictGrant{}:
      ih(acc, e)
    case T.UsedId{}:
      ih(acc, e)
    case T.SyncedUser{}:
      ih(acc, e)
    case T.GroupDeleted{}:
      ih(acc, e)
    case T.SyncDisabled{}:
      ih(acc, e)
    case T.LocalDisabled{}:
      ih(acc, e)
    case T.UserDeleted{}:
      ih(acc, e)

# Reserving agents only adds facts.
def rs_mono(scan: List<&2, T.Fact>, +v: Nat, +acc: List<&2, T.Fact>, +f: T.Fact, e: {F.has(acc, f) == True{} : Bool}) -> {F.has(Users.reserve_agents(scan, v, acc), f) == True{} : Bool}:
  match scan:
    case Nil{}:
      e
    case T.Fact{+r, +o, +w, +val} <> +t:
      rsm(r, o, w, val, t, v, acc, f, e, a2 => x => rs_mono(t, v, a2, f, x))

def tr_mm(-a: Maybe<&2, Nat>, -b: Maybe<&2, Nat>, -c: Maybe<&2, Nat>, e1: {a == b : Maybe<&2, Nat>}, e2: {b == c : Maybe<&2, Nat>}) -> {a == c : Maybe<&2, Nat>}:
  %e2 : {a == _ : Maybe<&2, Nat>}
  e1
