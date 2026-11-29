import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./ni-lib.bend as NL
import ./cu-lib.bend as CL

def bstep(r: T.Relation, +o: Nat, -s: Nat, -v: Nat, +n: Nat, +L0: List<&2, Nat>, ok: {NL.ok(n, T.Fact{r, o, s, v}) == True{} : Bool}, ih: {V.listed(L0, n) == False{} : Bool}) -> {V.listed(List.filter.put(Nat, o, L0, CL.rg(r)), n) == False{} : Bool}:
  match r:
    case T.KnownUser{}:
      ih
    case T.Active{}:
      ih
    case T.Admin{}:
      ih
    case T.CreatorUser{}:
      ih
    case T.CreatorGroup{}:
      ih
    case T.LocalGroup{}:
      ih
    case T.SyncedGroup{}:
      ih
    case T.MemberUser{}:
      ih
    case T.MemberGroup{}:
      ih
    case T.GroupManager{}:
      ih
    case T.Space{}:
      Ox.or_false(Nat.is_eq(o, n), V.listed(L0, n), N.ne_of_ge_succ(o, n, ok), ih)
    case T.Folder{}:
      Ox.or_false(Nat.is_eq(o, n), V.listed(L0, n), N.ne_of_ge_succ(o, n, ok), ih)
    case T.Page{}:
      Ox.or_false(Nat.is_eq(o, n), V.listed(L0, n), N.ne_of_ge_succ(o, n, ok), ih)
    case T.Tombstone{}:
      ih
    case T.GrantUser{}:
      ih
    case T.GrantGroup{}:
      ih
    case T.Restricted{}:
      ih
    case T.Published{}:
      ih
    case T.AgentOwner{}:
      ih
    case T.AgentMaximum{}:
      ih
    case T.AgentScope{}:
      ih
    case T.AgentBounded{}:
      ih
    case T.AgentRevoked{}:
      ih
    case T.LinkTarget{}:
      ih
    case T.LinkCreator{}:
      ih
    case T.LinkExpiry{}:
      ih
    case T.LinkRevoked{}:
      ih
    case T.FolderCreator{}:
      ih
    case T.GrantAgent{}:
      ih
    case T.RestrictGrant{}:
      ih
    case T.UsedId{}:
      ih
    case T.SyncedUser{}:
      ih
    case T.GroupDeleted{}:
      ih
    case T.SyncDisabled{}:
      ih
    case T.LocalDisabled{}:
      ih
    case T.UserDeleted{}:
      ih

# The next free id is not yet a candidate.
def nl_bound(+n: Nat, xs: List<&2, T.Fact>, a: {NL.allr(n, xs) == True{} : Bool}) -> {V.listed(V.candidates(xs), n) == False{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +a2 = a
      bstep(r, o, s, v, n, V.candidates(t), L.and_l(NL.ok(n, T.Fact{r, o, s, v}), NL.allr(n, t), a2), nl_bound(n, t, L.and_r(NL.ok(n, T.Fact{r, o, s, v}), NL.allr(n, t), a2)))

def lp_true(+o: Nat, +L0: List<&2, Nat>, K: Bool, +id: Nat, ek: {K == True{} : Bool}, eo: {Nat.is_eq(o, id) == True{} : Bool}) -> {V.listed(List.filter.put(Nat, o, L0, K), id) == True{} : Bool}:
  match K:
    case True{}:
      L.or_true_l(Nat.is_eq(o, id), V.listed(L0, id), eo)
    case False{}:
      L.absurd_ft({V.listed(L0, id) == True{} : Bool}, ek)

def lp_mono(+o: Nat, +L0: List<&2, Nat>, K: Bool, +id: Nat, e: {V.listed(L0, id) == True{} : Bool}) -> {V.listed(List.filter.put(Nat, o, L0, K), id) == True{} : Bool}:
  match K:
    case True{}:
      L.or_true_r2(Nat.is_eq(o, id), V.listed(L0, id), e)
    case False{}:
      e

def rg_eq(+q: T.Relation, +rel: T.Relation, e: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) == True{} : Bool}, inr: {CL.rg(rel) == True{} : Bool}) -> {CL.rg(q) == True{} : Bool}:
  %Equal.sym(Nat, F.relation_code(q), F.relation_code(rel), N.eq_of_is_eq(F.relation_code(q), F.relation_code(rel), e)) : {Nat.is_ge(_, 10n) && Nat.is_le(_, 12n) == True{} : Bool}
  inr

def el(+q: T.Relation, +o: Nat, +s: Nat, +t: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, c: Bool, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id) == c : Bool}, e: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, rel, id))(Unit{})) == True{} : Bool}, inr: {CL.rg(rel) == True{} : Bool}, ih: {F.exists(F.field(t, rel, id)) == True{} : Bool} -> {V.listed(V.candidates(t), id) == True{} : Bool}) -> {V.listed(List.filter.put(Nat, o, V.candidates(t), CL.rg(q)), id) == True{} : Bool}:
  match c:
    case True{}:
      +ec2 = ec
      lp_true(o, V.candidates(t), CL.rg(q), id, rg_eq(q, rel, L.and_l(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o, id), ec2), inr), L.and_r(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o, id), ec2))
    case False{}:
      lp_mono(o, V.candidates(t), CL.rg(q), id, ih(e))

# A space, folder or page field makes its id a candidate.
def ex_listed(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, e: {F.exists(F.field(xs, rel, id)) == True{} : Bool}, +inr: {CL.rg(rel) == True{} : Bool}) -> {V.listed(V.candidates(xs), id) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case T.Fact{+q, +o, +s, +v} <> +t:
      el(q, o, s, t, rel, id, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), {==}, e, inr, x => ex_listed(t, rel, id, x, inr))
