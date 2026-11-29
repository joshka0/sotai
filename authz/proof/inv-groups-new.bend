import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/seed.bend as Seed
import ../kernel/replay.bend as R
import ./logic.bend as L
import ./nat.bend as N
import ./facts-lib.bend as FL
import ./has.bend as H
import ./proj.bend as P
import ./outcomes.bend as Ox
import ./inv-groups.bend as G

def excl_consL(xs: List<&2, T.Fact>, +P0: List<&2, T.Fact>, +g: Nat, e: {G.excl(xs, P0) == True{} : Bool}) -> {G.excl(xs, T.Fact{T.LocalGroup{}, g, 0n, 0n} <> P0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      Ox.and_true(G.clause(T.Fact{r, o, s, v}, T.Fact{T.LocalGroup{}, g, 0n, 0n} <> P0), G.excl(t, T.Fact{T.LocalGroup{}, g, 0n, 0n} <> P0), L.and_l(G.clause(T.Fact{r, o, s, v}, P0), G.excl(t, P0), e2), excl_consL(t, P0, g, L.and_r(G.clause(T.Fact{r, o, s, v}, P0), G.excl(t, P0), e2)))

def cls(nl: Bool, eq: Bool, -hp: Bool, e1: {nl || Bool.not(hp) == True{} : Bool}, e2: {nl == False{} : Bool} -> {eq == False{} : Bool}) -> {nl || Bool.not((eq && True{} && True{}) || hp) == True{} : Bool}:
  match nl eq:
    case True{} _:
      {==}
    case False{} True{}:
      L.absurd({False{} || Bool.not((True{} && True{} && True{}) || hp) == True{} : Bool}, e2({==}))
    case False{} False{}:
      e1

def mid_false(a: Bool, b: Bool, c: Bool, d: Bool, e1: {a && b && c && d == False{} : Bool}, ea: {a == True{} : Bool}, ec: {c == True{} : Bool}, ed: {d == True{} : Bool}) -> {b == False{} : Bool}:
  match a b c d:
    case True{} True{} True{} True{}:
      L.absurd({True{} == False{} : Bool}, e1)
    case True{} False{} _ _:
      {==}
    case True{} True{} False{} _:
      L.absurd_ft({True{} == False{} : Bool}, ec)
    case True{} True{} True{} False{}:
      L.absurd_ft({True{} == False{} : Bool}, ed)
    case False{} _ _ _:
      L.absurd_ft({b == False{} : Bool}, ea)

def go_ne(+r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +g: Nat, fr: {F.fact_eq(T.Fact{r, o, s, v}, T.Fact{T.LocalGroup{}, g, 0n, 0n}) == False{} : Bool}, z: {G.gok(T.Fact{r, o, s, v}) == True{} : Bool}, nl: {Bool.not(F.same_relation(r, T.LocalGroup{})) == False{} : Bool}) -> {Nat.is_eq(g, o) == False{} : Bool}:
  +z2 = z
  %N.is_eq_sym(o, g) : {_ == False{} : Bool}
  mid_false(F.same_relation(r, T.LocalGroup{}), Nat.is_eq(o, g), Nat.is_eq(s, 0n), Nat.is_eq(v, 0n), fr, L.not_true_t(F.same_relation(r, T.LocalGroup{}), nl), L.and_r(Nat.is_gt(o, 0n), Nat.is_eq(s, 0n), L.and_l(Nat.is_gt(o, 0n) && Nat.is_eq(s, 0n), Nat.is_eq(v, 0n), z2)), L.and_r(Nat.is_gt(o, 0n) && Nat.is_eq(s, 0n), Nat.is_eq(v, 0n), z2))

def excl_consS(xs: List<&2, T.Fact>, +P0: List<&2, T.Fact>, +g: Nat, e: {G.excl(xs, P0) == True{} : Bool}, z: {G.allg(xs) == True{} : Bool}, fr: {F.has(xs, T.Fact{T.LocalGroup{}, g, 0n, 0n}) == False{} : Bool}) -> {G.excl(xs, T.Fact{T.SyncedGroup{}, g, 0n, 0n} <> P0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      +z2 = z
      +f2 = fr
      Ox.and_true(G.clause(T.Fact{r, o, s, v}, T.Fact{T.SyncedGroup{}, g, 0n, 0n} <> P0), G.excl(t, T.Fact{T.SyncedGroup{}, g, 0n, 0n} <> P0), cls(Bool.not(F.same_relation(r, T.LocalGroup{})), Nat.is_eq(g, o), F.has(P0, T.Fact{T.SyncedGroup{}, o, 0n, 0n}), L.and_l(G.clause(T.Fact{r, o, s, v}, P0), G.excl(t, P0), e2), nl => go_ne(r, o, s, v, g, L.or_false_l(F.fact_eq(T.Fact{r, o, s, v}, T.Fact{T.LocalGroup{}, g, 0n, 0n}), F.has(t, T.Fact{T.LocalGroup{}, g, 0n, 0n}), f2), L.and_l(G.gok(T.Fact{r, o, s, v}), G.allg(t), z2), nl)), excl_consS(t, P0, g, L.and_r(G.clause(T.Fact{r, o, s, v}, P0), G.excl(t, P0), e2), L.and_r(G.gok(T.Fact{r, o, s, v}), G.allg(t), z2), L.or_false_r(F.fact_eq(T.Fact{r, o, s, v}, T.Fact{T.LocalGroup{}, g, 0n, 0n}), F.has(t, T.Fact{T.LocalGroup{}, g, 0n, 0n}), f2)))

def gok_new(+g: Nat, gp: {Nat.is_gt(g, 0n) == True{} : Bool}) -> {Nat.is_gt(g, 0n) && Nat.is_eq(0n, 0n) && Nat.is_eq(0n, 0n) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_gt(g, 0n), True{}, gp) : {_ && Nat.is_eq(0n, 0n) && Nat.is_eq(0n, 0n) == True{} : Bool}
  {==}

def proj_false(+xs: List<&2, T.Fact>, +x: T.Fact, e: {F.has(xs, x) == False{} : Bool}) -> {F.has(P.proj(G.gcodes(), xs), x) == False{} : Bool}:
  %Equal.sym(Bool, F.has(P.proj(G.gcodes(), xs), x), F.has(xs, x) && P.in_fact(G.gcodes(), x), P.has_proj(G.gcodes(), xs, x)) : {_ == False{} : Bool}
  L.and_false_l(F.has(xs, x), P.in_fact(G.gcodes(), x), e)

# Creating a fresh group keeps the group invariant.
def create_ok(+xs: List<&2, T.Fact>, +g: Nat, sync: Bool, +inv: {G.IG(xs) == True{} : Bool}, fl: {F.has(xs, T.Fact{T.LocalGroup{}, g, 0n, 0n}) == False{} : Bool}, fs: {F.has(xs, T.Fact{T.SyncedGroup{}, g, 0n, 0n}) == False{} : Bool}, gp: {Nat.is_gt(g, 0n) == True{} : Bool}) -> {G.IG(F.put(xs, T.Fact{Bool.pick(T.Relation, sync, T.SyncedGroup{}, T.LocalGroup{}), g, 0n, 0n})) == True{} : Bool}:
  match sync:
    case False{}:
      %Equal.sym(List<&2, T.Fact>, F.remove(xs, T.Fact{T.LocalGroup{}, g, 0n, 0n}), xs, H.remove_absent(xs, T.Fact{T.LocalGroup{}, g, 0n, 0n}, fl)) : {G.ig(T.Fact{T.LocalGroup{}, g, 0n, 0n} <> P.proj(G.gcodes(), _)) == True{} : Bool}
      Ox.and_true(G.allg(T.Fact{T.LocalGroup{}, g, 0n, 0n} <> P.proj(G.gcodes(), xs)), G.excl(T.Fact{T.LocalGroup{}, g, 0n, 0n} <> P.proj(G.gcodes(), xs), T.Fact{T.LocalGroup{}, g, 0n, 0n} <> P.proj(G.gcodes(), xs)), Ox.and_true(G.gok(T.Fact{T.LocalGroup{}, g, 0n, 0n}), G.allg(P.proj(G.gcodes(), xs)), gok_new(g, gp), L.and_l(G.allg(P.proj(G.gcodes(), xs)), G.excl(P.proj(G.gcodes(), xs), P.proj(G.gcodes(), xs)), inv)), Ox.and_true(G.clause(T.Fact{T.LocalGroup{}, g, 0n, 0n}, T.Fact{T.LocalGroup{}, g, 0n, 0n} <> P.proj(G.gcodes(), xs)), G.excl(P.proj(G.gcodes(), xs), T.Fact{T.LocalGroup{}, g, 0n, 0n} <> P.proj(G.gcodes(), xs)), L.not_false(F.has(P.proj(G.gcodes(), xs), T.Fact{T.SyncedGroup{}, g, 0n, 0n}), proj_false(xs, T.Fact{T.SyncedGroup{}, g, 0n, 0n}, fs)), excl_consL(P.proj(G.gcodes(), xs), P.proj(G.gcodes(), xs), g, L.and_r(G.allg(P.proj(G.gcodes(), xs)), G.excl(P.proj(G.gcodes(), xs), P.proj(G.gcodes(), xs)), inv))))
    case True{}:
      %Equal.sym(List<&2, T.Fact>, F.remove(xs, T.Fact{T.SyncedGroup{}, g, 0n, 0n}), xs, H.remove_absent(xs, T.Fact{T.SyncedGroup{}, g, 0n, 0n}, fs)) : {G.ig(T.Fact{T.SyncedGroup{}, g, 0n, 0n} <> P.proj(G.gcodes(), _)) == True{} : Bool}
      Ox.and_true(G.allg(T.Fact{T.SyncedGroup{}, g, 0n, 0n} <> P.proj(G.gcodes(), xs)), G.excl(T.Fact{T.SyncedGroup{}, g, 0n, 0n} <> P.proj(G.gcodes(), xs), T.Fact{T.SyncedGroup{}, g, 0n, 0n} <> P.proj(G.gcodes(), xs)), Ox.and_true(G.gok(T.Fact{T.SyncedGroup{}, g, 0n, 0n}), G.allg(P.proj(G.gcodes(), xs)), gok_new(g, gp), L.and_l(G.allg(P.proj(G.gcodes(), xs)), G.excl(P.proj(G.gcodes(), xs), P.proj(G.gcodes(), xs)), inv)), Ox.and_true(G.clause(T.Fact{T.SyncedGroup{}, g, 0n, 0n}, T.Fact{T.SyncedGroup{}, g, 0n, 0n} <> P.proj(G.gcodes(), xs)), G.excl(P.proj(G.gcodes(), xs), T.Fact{T.SyncedGroup{}, g, 0n, 0n} <> P.proj(G.gcodes(), xs)), {==}, excl_consS(P.proj(G.gcodes(), xs), P.proj(G.gcodes(), xs), g, L.and_r(G.allg(P.proj(G.gcodes(), xs)), G.excl(P.proj(G.gcodes(), xs), P.proj(G.gcodes(), xs)), inv), L.and_l(G.allg(P.proj(G.gcodes(), xs)), G.excl(P.proj(G.gcodes(), xs), P.proj(G.gcodes(), xs)), inv), proj_false(xs, T.Fact{T.LocalGroup{}, g, 0n, 0n}, fl))))

def nl(h: T.Fact) -> Bool:
  match h:
    case T.Fact{r, o, s, v}:
      Bool.not(F.same_relation(r, T.LocalGroup{}))

def noloc(xs: List<&2, T.Fact>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case h <> t:
      nl(h) && noloc(t)

def excl_noloc(xs: List<&2, T.Fact>, +L0: List<&2, T.Fact>, e: {noloc(xs) == True{} : Bool}) -> {G.excl(xs, L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      Ox.and_true(G.clause(T.Fact{r, o, s, v}, L0), G.excl(t, L0), L.or_true_l(Bool.not(F.same_relation(r, T.LocalGroup{})), Bool.not(F.has(L0, T.Fact{T.SyncedGroup{}, o, 0n, 0n})), L.and_l(Bool.not(F.same_relation(r, T.LocalGroup{})), noloc(t), e2)), excl_noloc(t, L0, L.and_r(Bool.not(F.same_relation(r, T.LocalGroup{})), noloc(t), e2)))

def gen_sg(+o: Nat, +z: Nat, +v: Nat, +PR: List<&2, T.Fact>, e1: {G.gok(T.Fact{T.SyncedGroup{}, o, z, v}) == True{} : Bool}, e2: {G.allg(PR) && noloc(PR) == True{} : Bool}) -> {G.allg(T.Fact{T.SyncedGroup{}, o, z, v} <> PR) && noloc(T.Fact{T.SyncedGroup{}, o, z, v} <> PR) == True{} : Bool}:
  +e3 = e2
  Ox.and_true(G.allg(T.Fact{T.SyncedGroup{}, o, z, v} <> PR), noloc(T.Fact{T.SyncedGroup{}, o, z, v} <> PR), Ox.and_true(G.gok(T.Fact{T.SyncedGroup{}, o, z, v}), G.allg(PR), e1, L.and_l(G.allg(PR), noloc(PR), e3)), L.and_r(G.allg(PR), noloc(PR), e3))

# Seeds contain only synced groups with positive ids and zero fields.
def gen(scan: List<&2, T.Fact>, +all: List<&2, T.Fact>, +admin: Nat, +users: List<&2, Nat>, e: {Seed.seed_valid(scan, all, admin, users) == True{} : Bool}) -> {G.allg(P.proj(G.gcodes(), scan)) && noloc(P.proj(G.gcodes(), scan)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case h <> +rest:
      match h:
        case T.Fact{r, +o, +z, +v}:
          match r:
            case T.KnownUser{}:
              gen(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.KnownUser{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e))
            case T.Active{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.Admin{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.CreatorUser{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.CreatorGroup{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.LocalGroup{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), T.Fact{T.LocalGroup{}, o, z, v} <> rest)) && noloc(P.proj(G.gcodes(), T.Fact{T.LocalGroup{}, o, z, v} <> rest)) == True{} : Bool}, e)
            case T.SyncedGroup{}:
              +e2 = e
              gen_sg(o, z, v, P.proj(G.gcodes(), rest), L.and_l(Seed.seed_fact(all, admin, users, T.Fact{T.SyncedGroup{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e2), gen(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.SyncedGroup{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e2)))
            case T.MemberUser{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.MemberGroup{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.GroupManager{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.Space{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.Folder{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.Page{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.Tombstone{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.GrantUser{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.GrantGroup{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.Restricted{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.Published{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.AgentOwner{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.AgentMaximum{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.AgentScope{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.AgentBounded{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.AgentRevoked{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.LinkTarget{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.LinkCreator{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.LinkExpiry{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.LinkRevoked{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.FolderCreator{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.GrantAgent{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.RestrictGrant{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.UsedId{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.SyncedUser{}:
              gen(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.SyncedUser{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e))
            case T.GroupDeleted{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
            case T.SyncDisabled{}:
              gen(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.SyncDisabled{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e))
            case T.LocalDisabled{}:
              gen(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.LocalDisabled{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e))
            case T.UserDeleted{}:
              L.absurd_ft({G.allg(P.proj(G.gcodes(), rest)) && noloc(P.proj(G.gcodes(), rest)) == True{} : Bool}, e)
