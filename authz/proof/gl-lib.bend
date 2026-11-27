import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/grants-view.bend as GV
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./has.bend as H
import ./proj.bend as P
import ./gk.bend as GK
import ./uq-lib.bend as U

def keep_gv(+id: Nat, x: T.Fact) -> Bool:
  match x:
    case T.Fact{+r, o, u, v}:
      Nat.is_eq(o, id) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.GrantAgent{}))

def same_gv(+h: T.Fact, +x: T.Fact, +id: Nat, e: {F.fact_eq(h, x) == True{} : Bool}) -> {keep_gv(id, h) == keep_gv(id, x) : Bool}:
  %Equal.sym(T.Fact, h, x, FL.fact_eq_eq(h, x, e)) : {keep_gv(id, _) == keep_gv(id, x) : Bool}
  {==}

# The grant listing holds exactly the grant facts on the resource.
def has_gv(xs: List<&2, T.Fact>, +id: Nat, +x: T.Fact) -> {F.has(GV.grants(xs, id), x) == F.has(xs, x) && keep_gv(id, x) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      H.fstep(T.Fact{r, o, u, v}, GV.grants(t, id), x, keep_gv(id, T.Fact{r, o, u, v}), F.fact_eq(T.Fact{r, o, u, v}, x), F.has(t, x), keep_gv(id, x), {==}, has_gv(t, id, x), e => same_gv(T.Fact{r, o, u, v}, x, id, e))

def kin(r: T.Relation, -o: Nat, -u: Nat, -v: Nat, e: {(F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.GrantAgent{})) == True{} : Bool}) -> {P.in_fact(GK.GC(), T.Fact{r, o, u, v}) == True{} : Bool}:
  match r:
    case T.KnownUser{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.KnownUser{}, o, u, v}) == True{} : Bool}, e)
    case T.Active{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.Active{}, o, u, v}) == True{} : Bool}, e)
    case T.Admin{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.Admin{}, o, u, v}) == True{} : Bool}, e)
    case T.CreatorUser{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.CreatorUser{}, o, u, v}) == True{} : Bool}, e)
    case T.CreatorGroup{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.CreatorGroup{}, o, u, v}) == True{} : Bool}, e)
    case T.LocalGroup{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.LocalGroup{}, o, u, v}) == True{} : Bool}, e)
    case T.SyncedGroup{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.SyncedGroup{}, o, u, v}) == True{} : Bool}, e)
    case T.MemberUser{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.MemberUser{}, o, u, v}) == True{} : Bool}, e)
    case T.MemberGroup{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.MemberGroup{}, o, u, v}) == True{} : Bool}, e)
    case T.GroupManager{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.GroupManager{}, o, u, v}) == True{} : Bool}, e)
    case T.Space{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.Space{}, o, u, v}) == True{} : Bool}, e)
    case T.Folder{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.Folder{}, o, u, v}) == True{} : Bool}, e)
    case T.Page{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.Page{}, o, u, v}) == True{} : Bool}, e)
    case T.Tombstone{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.Tombstone{}, o, u, v}) == True{} : Bool}, e)
    case T.GrantUser{}:
      {==}
    case T.GrantGroup{}:
      {==}
    case T.Restricted{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.Restricted{}, o, u, v}) == True{} : Bool}, e)
    case T.Published{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.Published{}, o, u, v}) == True{} : Bool}, e)
    case T.AgentOwner{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.AgentOwner{}, o, u, v}) == True{} : Bool}, e)
    case T.AgentMaximum{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.AgentMaximum{}, o, u, v}) == True{} : Bool}, e)
    case T.AgentScope{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.AgentScope{}, o, u, v}) == True{} : Bool}, e)
    case T.AgentBounded{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.AgentBounded{}, o, u, v}) == True{} : Bool}, e)
    case T.AgentRevoked{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.AgentRevoked{}, o, u, v}) == True{} : Bool}, e)
    case T.LinkTarget{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.LinkTarget{}, o, u, v}) == True{} : Bool}, e)
    case T.LinkCreator{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.LinkCreator{}, o, u, v}) == True{} : Bool}, e)
    case T.LinkExpiry{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.LinkExpiry{}, o, u, v}) == True{} : Bool}, e)
    case T.LinkRevoked{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.LinkRevoked{}, o, u, v}) == True{} : Bool}, e)
    case T.FolderCreator{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.FolderCreator{}, o, u, v}) == True{} : Bool}, e)
    case T.GrantAgent{}:
      {==}
    case T.RestrictGrant{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.RestrictGrant{}, o, u, v}) == True{} : Bool}, e)
    case T.UsedId{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.UsedId{}, o, u, v}) == True{} : Bool}, e)
    case T.SyncedUser{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.SyncedUser{}, o, u, v}) == True{} : Bool}, e)
    case T.GroupDeleted{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.GroupDeleted{}, o, u, v}) == True{} : Bool}, e)
    case T.SyncDisabled{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.SyncDisabled{}, o, u, v}) == True{} : Bool}, e)
    case T.LocalDisabled{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.LocalDisabled{}, o, u, v}) == True{} : Bool}, e)
    case T.UserDeleted{}:
      L.absurd_ft({P.in_fact(GK.GC(), T.Fact{T.UserDeleted{}, o, u, v}) == True{} : Bool}, e)

def fe_false(f: T.Fact, x: T.Fact, ns: {Bool.not(U.sk(True{}, f, x)) == True{} : Bool}) -> {F.fact_eq(f, x) == False{} : Bool}:
  match f x:
    case T.Fact{+r, +o, +s, +v} T.Fact{+r2, +o2, +s2, +v2}:
      L.and_false_l(Nat.is_eq(F.relation_code(r), F.relation_code(r2)) && Nat.is_eq(o, o2) && Nat.is_eq(s, s2), Nat.is_eq(v, v2), L.not_true(Nat.is_eq(F.relation_code(r), F.relation_code(r2)) && Nat.is_eq(o, o2) && Nat.is_eq(s, s2), ns))

def nk_nh(t: List<&2, T.Fact>, +x: T.Fact, e: {U.nk(True{}, t, x) == True{} : Bool}) -> {F.has(t, x) == False{} : Bool}:
  match t:
    case Nil{}:
      {==}
    case +f <> +t2:
      +e2 = e
      %Equal.sym(Bool, F.fact_eq(f, x), False{}, fe_false(f, x, L.and_l(Bool.not(U.sk(True{}, f, x)), U.nk(True{}, t2, x), e2))) : {_ || F.has(t2, x) == False{} : Bool}
      nk_nh(t2, x, L.and_r(Bool.not(U.sk(True{}, f, x)), U.nk(True{}, t2, x), e2))
