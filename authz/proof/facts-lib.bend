import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./nat.bend as N

def rel_of_code(+n: Nat) -> T.Relation:
  Bool.pick(T.Relation, Nat.is_eq(n, 0n), T.KnownUser{}, Bool.pick(T.Relation, Nat.is_eq(n, 1n), T.Active{}, Bool.pick(T.Relation, Nat.is_eq(n, 2n), T.Admin{}, Bool.pick(T.Relation, Nat.is_eq(n, 3n), T.CreatorUser{}, Bool.pick(T.Relation, Nat.is_eq(n, 4n), T.CreatorGroup{}, Bool.pick(T.Relation, Nat.is_eq(n, 5n), T.LocalGroup{}, Bool.pick(T.Relation, Nat.is_eq(n, 6n), T.SyncedGroup{}, Bool.pick(T.Relation, Nat.is_eq(n, 7n), T.MemberUser{}, Bool.pick(T.Relation, Nat.is_eq(n, 8n), T.MemberGroup{}, Bool.pick(T.Relation, Nat.is_eq(n, 9n), T.GroupManager{}, Bool.pick(T.Relation, Nat.is_eq(n, 10n), T.Space{}, Bool.pick(T.Relation, Nat.is_eq(n, 11n), T.Folder{}, Bool.pick(T.Relation, Nat.is_eq(n, 12n), T.Page{}, Bool.pick(T.Relation, Nat.is_eq(n, 13n), T.Tombstone{}, Bool.pick(T.Relation, Nat.is_eq(n, 14n), T.GrantUser{}, Bool.pick(T.Relation, Nat.is_eq(n, 15n), T.GrantGroup{}, Bool.pick(T.Relation, Nat.is_eq(n, 16n), T.Restricted{}, Bool.pick(T.Relation, Nat.is_eq(n, 17n), T.Published{}, Bool.pick(T.Relation, Nat.is_eq(n, 18n), T.AgentOwner{}, Bool.pick(T.Relation, Nat.is_eq(n, 19n), T.AgentMaximum{}, Bool.pick(T.Relation, Nat.is_eq(n, 20n), T.AgentScope{}, Bool.pick(T.Relation, Nat.is_eq(n, 21n), T.AgentBounded{}, Bool.pick(T.Relation, Nat.is_eq(n, 22n), T.AgentRevoked{}, Bool.pick(T.Relation, Nat.is_eq(n, 23n), T.LinkTarget{}, Bool.pick(T.Relation, Nat.is_eq(n, 24n), T.LinkCreator{}, Bool.pick(T.Relation, Nat.is_eq(n, 25n), T.LinkExpiry{}, Bool.pick(T.Relation, Nat.is_eq(n, 26n), T.LinkRevoked{}, Bool.pick(T.Relation, Nat.is_eq(n, 27n), T.GrantAgent{}, Bool.pick(T.Relation, Nat.is_eq(n, 28n), T.RestrictGrant{}, Bool.pick(T.Relation, Nat.is_eq(n, 29n), T.UsedId{}, Bool.pick(T.Relation, Nat.is_eq(n, 30n), T.SyncedUser{}, Bool.pick(T.Relation, Nat.is_eq(n, 31n), T.GroupDeleted{}, Bool.pick(T.Relation, Nat.is_eq(n, 32n), T.SyncDisabled{}, Bool.pick(T.Relation, Nat.is_eq(n, 33n), T.LocalDisabled{}, Bool.pick(T.Relation, Nat.is_eq(n, 34n), T.UserDeleted{}, T.FolderCreator{})))))))))))))))))))))))))))))))))))

def rel_code_inv(r: T.Relation) -> {rel_of_code(F.relation_code(r)) == r : T.Relation}:
  match r:
    case T.KnownUser{}:
      {==}
    case T.Active{}:
      {==}
    case T.Admin{}:
      {==}
    case T.CreatorUser{}:
      {==}
    case T.CreatorGroup{}:
      {==}
    case T.LocalGroup{}:
      {==}
    case T.SyncedGroup{}:
      {==}
    case T.MemberUser{}:
      {==}
    case T.MemberGroup{}:
      {==}
    case T.GroupManager{}:
      {==}
    case T.Space{}:
      {==}
    case T.Folder{}:
      {==}
    case T.Page{}:
      {==}
    case T.Tombstone{}:
      {==}
    case T.GrantUser{}:
      {==}
    case T.GrantGroup{}:
      {==}
    case T.Restricted{}:
      {==}
    case T.Published{}:
      {==}
    case T.AgentOwner{}:
      {==}
    case T.AgentMaximum{}:
      {==}
    case T.AgentScope{}:
      {==}
    case T.AgentBounded{}:
      {==}
    case T.AgentRevoked{}:
      {==}
    case T.LinkTarget{}:
      {==}
    case T.LinkCreator{}:
      {==}
    case T.LinkExpiry{}:
      {==}
    case T.LinkRevoked{}:
      {==}
    case T.FolderCreator{}:
      {==}
    case T.GrantAgent{}:
      {==}
    case T.RestrictGrant{}:
      {==}
    case T.UsedId{}:
      {==}
    case T.SyncedUser{}:
      {==}
    case T.GroupDeleted{}:
      {==}
    case T.SyncDisabled{}:
      {==}
    case T.LocalDisabled{}:
      {==}
    case T.UserDeleted{}:
      {==}

# relation_code is injective.
def code_inj(+a: T.Relation, +b: T.Relation, e: {F.relation_code(a) == F.relation_code(b) : Nat}) -> {a == b : T.Relation}:
  %rel_code_inv(a) : {_ == b : T.Relation}
  %Equal.sym(Nat, F.relation_code(a), F.relation_code(b), e) : {rel_of_code(_) == b : T.Relation}
  rel_code_inv(b)

def or_elim(a: Bool, -b: Bool, -G: Type, e: {a || b == True{} : Bool}, fa: {a == True{} : Bool} -> G, fb: {b == True{} : Bool} -> G) -> G:
  match a:
    case True{}:
      fa({==})
    case False{}:
      fb(e)

def and4(a: Bool, b: Bool, c: Bool, -d: Bool, e: {a && b && c && d == True{} : Bool}) -> {a == True{} : Bool} & {b == True{} : Bool} & {c == True{} : Bool} & {d == True{} : Bool}:
  match a b c:
    case True{} True{} True{}:
      ({==}, {==}, {==}, e)
    case True{} True{} False{}:
      L.absurd_ft({True{} == True{} : Bool} & {True{} == True{} : Bool} & {False{} == True{} : Bool} & {d == True{} : Bool}, e)
    case True{} False{} _:
      L.absurd_ft({True{} == True{} : Bool} & {False{} == True{} : Bool} & {c == True{} : Bool} & {d == True{} : Bool}, e)
    case False{} _ _:
      L.absurd_ft({False{} == True{} : Bool} & {b == True{} : Bool} & {c == True{} : Bool} & {d == True{} : Bool}, e)

def fact_eq_parts(+r: T.Relation, +o: Nat, +s: Nat, +w: Nat, +t: T.Relation, +p: Nat, +q: Nat, +x: Nat, parts: {Nat.is_eq(F.relation_code(r), F.relation_code(t)) == True{} : Bool} & {Nat.is_eq(o, p) == True{} : Bool} & {Nat.is_eq(s, q) == True{} : Bool} & {Nat.is_eq(w, x) == True{} : Bool}) -> {T.Fact{r, o, s, w} == T.Fact{t, p, q, x} : T.Fact}:
  match parts:
    case (e1, e2, e3, e4):
      %code_inj(r, t, N.eq_of_is_eq(F.relation_code(r), F.relation_code(t), e1)) : {T.Fact{r, o, s, w} == T.Fact{_, p, q, x} : T.Fact}
      %N.eq_of_is_eq(o, p, e2) : {T.Fact{r, o, s, w} == T.Fact{r, _, q, x} : T.Fact}
      %N.eq_of_is_eq(s, q, e3) : {T.Fact{r, o, s, w} == T.Fact{r, o, _, x} : T.Fact}
      %N.eq_of_is_eq(w, x, e4) : {T.Fact{r, o, s, w} == T.Fact{r, o, s, _} : T.Fact}
      {==}

# fact_eq decides syntactic equality of facts.
def fact_eq_eq(a: T.Fact, b: T.Fact, e: {F.fact_eq(a, b) == True{} : Bool}) -> {a == b : T.Fact}:
  match a b:
    case T.Fact{+r, +o, +s, +w} T.Fact{+t, +p, +q, +x}:
      fact_eq_parts(r, o, s, w, t, p, q, x, and4(Nat.is_eq(F.relation_code(r), F.relation_code(t)), Nat.is_eq(o, p), Nat.is_eq(s, q), Nat.is_eq(w, x), e))

def fact_eq_refl(a: T.Fact) -> {F.fact_eq(a, a) == True{} : Bool}:
  match a:
    case T.Fact{+r, +o, +s, +w}:
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), F.relation_code(r)), True{}, N.is_eq_refl(F.relation_code(r))) : {_ && Nat.is_eq(o, o) && Nat.is_eq(s, s) && Nat.is_eq(w, w) == True{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(o, o), True{}, N.is_eq_refl(o)) : {True{} && _ && Nat.is_eq(s, s) && Nat.is_eq(w, w) == True{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(s, s), True{}, N.is_eq_refl(s)) : {True{} && True{} && _ && Nat.is_eq(w, w) == True{} : Bool}
      N.is_eq_refl(w)

def fact_eq_sym(a: T.Fact, b: T.Fact) -> {F.fact_eq(a, b) == F.fact_eq(b, a) : Bool}:
  match a b:
    case T.Fact{+r, +o, +s, +w} T.Fact{+t, +p, +q, +x}:
      %N.is_eq_sym(F.relation_code(r), F.relation_code(t)) : {Nat.is_eq(F.relation_code(r), F.relation_code(t)) && Nat.is_eq(o, p) && Nat.is_eq(s, q) && Nat.is_eq(w, x) == _ && Nat.is_eq(p, o) && Nat.is_eq(q, s) && Nat.is_eq(x, w) : Bool}
      %N.is_eq_sym(o, p) : {Nat.is_eq(F.relation_code(r), F.relation_code(t)) && Nat.is_eq(o, p) && Nat.is_eq(s, q) && Nat.is_eq(w, x) == Nat.is_eq(F.relation_code(r), F.relation_code(t)) && _ && Nat.is_eq(q, s) && Nat.is_eq(x, w) : Bool}
      %N.is_eq_sym(s, q) : {Nat.is_eq(F.relation_code(r), F.relation_code(t)) && Nat.is_eq(o, p) && Nat.is_eq(s, q) && Nat.is_eq(w, x) == Nat.is_eq(F.relation_code(r), F.relation_code(t)) && Nat.is_eq(o, p) && _ && Nat.is_eq(x, w) : Bool}
      %N.is_eq_sym(w, x) : {Nat.is_eq(F.relation_code(r), F.relation_code(t)) && Nat.is_eq(o, p) && Nat.is_eq(s, q) && Nat.is_eq(w, x) == Nat.is_eq(F.relation_code(r), F.relation_code(t)) && Nat.is_eq(o, p) && Nat.is_eq(s, q) && _ : Bool}
      {==}
