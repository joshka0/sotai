import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as R
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./uk-lib.bend as UL

def has_app_l(A0: List<&2, T.Fact>, +B: List<&2, T.Fact>, +f: T.Fact, e: {F.has(A0, f) == True{} : Bool}) -> {F.has(List.append(&2, T.Fact, A0, B), f) == True{} : Bool}:
  match A0:
    case Nil{}:
      L.absurd_ft({F.has(B, f) == True{} : Bool}, e)
    case +h <> +t:
      FL.or_elim(F.fact_eq(h, f), F.has(t, f), {F.fact_eq(h, f) || F.has(List.append(&2, T.Fact, t, B), f) == True{} : Bool}, e, x => L.or_true_l(F.fact_eq(h, f), F.has(List.append(&2, T.Fact, t, B), f), x), y => L.or_true_r2(F.fact_eq(h, f), F.has(List.append(&2, T.Fact, t, B), f), has_app_l(t, B, f, y)))

def has_app_r(A0: List<&2, T.Fact>, +B: List<&2, T.Fact>, +f: T.Fact, e: {F.has(B, f) == True{} : Bool}) -> {F.has(List.append(&2, T.Fact, A0, B), f) == True{} : Bool}:
  match A0:
    case Nil{}:
      e
    case +h <> +t:
      L.or_true_r2(F.fact_eq(h, f), F.has(List.append(&2, T.Fact, t, B), f), has_app_r(t, B, f, e))

def tt(x: Bool, e: {x == True{} : Bool}) -> {x && True{} && True{} == True{} : Bool}:
  match x:
    case True{}:
      {==}
    case False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)

def dir_has(users: List<&2, Nat>, +o: Nat, e: {Sub.nat_member(users, o) == True{} : Bool}) -> {F.has(R.directory_facts(users), T.Fact{T.KnownUser{}, o, 0n, 0n}) == True{} : Bool}:
  match users:
    case Nil{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case +h <> +t:
      FL.or_elim(Nat.is_eq(h, o), Sub.nat_member(t, o), {(Nat.is_eq(h, o) && True{} && True{}) || F.has(R.directory_facts(t), T.Fact{T.KnownUser{}, o, 0n, 0n}) == True{} : Bool}, e, x => L.or_true_l(Nat.is_eq(h, o) && True{} && True{}, F.has(R.directory_facts(t), T.Fact{T.KnownUser{}, o, 0n, 0n}), tt(Nat.is_eq(h, o), x)), y => L.or_true_r2(Nat.is_eq(h, o) && True{} && True{}, F.has(R.directory_facts(t), T.Fact{T.KnownUser{}, o, 0n, 0n}), dir_has(t, o, y)))

# A seeded user is known in the genesis snapshot.
def ku_L(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, +o: Nat, su: {Seed.seed_user(a, users, seed, o) == True{} : Bool}) -> {F.flag(R.snapshot(T.Genesis{a, users, seed}), T.KnownUser{}, o) == True{} : Bool}:
  FL.or_elim(Nat.is_eq(a, o) || Sub.nat_member(users, o), F.flag(seed, T.KnownUser{}, o), {(Nat.is_eq(a, o) && True{} && True{}) || F.has(List.append(&2, T.Fact, R.directory_facts(users), seed), T.Fact{T.KnownUser{}, o, 0n, 0n}) == True{} : Bool}, L.and_r(Nat.is_gt(o, 0n), (Nat.is_eq(a, o) || Sub.nat_member(users, o)) || F.flag(seed, T.KnownUser{}, o), su), x => FL.or_elim(Nat.is_eq(a, o), Sub.nat_member(users, o), {(Nat.is_eq(a, o) && True{} && True{}) || F.has(List.append(&2, T.Fact, R.directory_facts(users), seed), T.Fact{T.KnownUser{}, o, 0n, 0n}) == True{} : Bool}, x, x1 => L.or_true_l(Nat.is_eq(a, o) && True{} && True{}, F.has(List.append(&2, T.Fact, R.directory_facts(users), seed), T.Fact{T.KnownUser{}, o, 0n, 0n}), tt(Nat.is_eq(a, o), x1)), x2 => L.or_true_r2(Nat.is_eq(a, o) && True{} && True{}, F.has(List.append(&2, T.Fact, R.directory_facts(users), seed), T.Fact{T.KnownUser{}, o, 0n, 0n}), has_app_l(R.directory_facts(users), seed, T.Fact{T.KnownUser{}, o, 0n, 0n}, dir_has(users, o, x2)))), y => L.or_true_r2(Nat.is_eq(a, o) && True{} && True{}, F.has(List.append(&2, T.Fact, R.directory_facts(users), seed), T.Fact{T.KnownUser{}, o, 0n, 0n}), has_app_r(R.directory_facts(users), seed, T.Fact{T.KnownUser{}, o, 0n, 0n}, y)))

def gs(r: T.Relation, +o: Nat, +z: Nat, +w: Nat, +a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, ef: {Seed.seed_fact(seed, a, users, T.Fact{r, o, z, w}) == True{} : Bool}) -> {UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{r, o, z, w}) == True{} : Bool}:
  match r:
    case T.KnownUser{}:
      {==}
    case T.Active{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.Active{}, o, z, w}) == True{} : Bool}, ef)
    case T.Admin{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.Admin{}, o, z, w}) == True{} : Bool}, ef)
    case T.CreatorUser{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.CreatorUser{}, o, z, w}) == True{} : Bool}, ef)
    case T.CreatorGroup{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.CreatorGroup{}, o, z, w}) == True{} : Bool}, ef)
    case T.LocalGroup{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.LocalGroup{}, o, z, w}) == True{} : Bool}, ef)
    case T.SyncedGroup{}:
      {==}
    case T.MemberUser{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.MemberUser{}, o, z, w}) == True{} : Bool}, ef)
    case T.MemberGroup{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.MemberGroup{}, o, z, w}) == True{} : Bool}, ef)
    case T.GroupManager{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.GroupManager{}, o, z, w}) == True{} : Bool}, ef)
    case T.Space{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.Space{}, o, z, w}) == True{} : Bool}, ef)
    case T.Folder{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.Folder{}, o, z, w}) == True{} : Bool}, ef)
    case T.Page{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.Page{}, o, z, w}) == True{} : Bool}, ef)
    case T.Tombstone{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.Tombstone{}, o, z, w}) == True{} : Bool}, ef)
    case T.GrantUser{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.GrantUser{}, o, z, w}) == True{} : Bool}, ef)
    case T.GrantGroup{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.GrantGroup{}, o, z, w}) == True{} : Bool}, ef)
    case T.Restricted{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.Restricted{}, o, z, w}) == True{} : Bool}, ef)
    case T.Published{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.Published{}, o, z, w}) == True{} : Bool}, ef)
    case T.AgentOwner{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.AgentOwner{}, o, z, w}) == True{} : Bool}, ef)
    case T.AgentMaximum{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.AgentMaximum{}, o, z, w}) == True{} : Bool}, ef)
    case T.AgentScope{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.AgentScope{}, o, z, w}) == True{} : Bool}, ef)
    case T.AgentBounded{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.AgentBounded{}, o, z, w}) == True{} : Bool}, ef)
    case T.AgentRevoked{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.AgentRevoked{}, o, z, w}) == True{} : Bool}, ef)
    case T.LinkTarget{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.LinkTarget{}, o, z, w}) == True{} : Bool}, ef)
    case T.LinkCreator{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.LinkCreator{}, o, z, w}) == True{} : Bool}, ef)
    case T.LinkExpiry{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.LinkExpiry{}, o, z, w}) == True{} : Bool}, ef)
    case T.LinkRevoked{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.LinkRevoked{}, o, z, w}) == True{} : Bool}, ef)
    case T.FolderCreator{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.FolderCreator{}, o, z, w}) == True{} : Bool}, ef)
    case T.GrantAgent{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.GrantAgent{}, o, z, w}) == True{} : Bool}, ef)
    case T.RestrictGrant{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.RestrictGrant{}, o, z, w}) == True{} : Bool}, ef)
    case T.UsedId{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.UsedId{}, o, z, w}) == True{} : Bool}, ef)
    case T.SyncedUser{}:
      ku_L(a, users, seed, o, L.and_l(Seed.seed_user(a, users, seed, o), Nat.is_eq(z, 0n), L.and_l(Seed.seed_user(a, users, seed, o) && Nat.is_eq(z, 0n), Nat.is_eq(w, 0n), ef)))
    case T.GroupDeleted{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.GroupDeleted{}, o, z, w}) == True{} : Bool}, ef)
    case T.SyncDisabled{}:
      ku_L(a, users, seed, o, L.and_l(Seed.seed_user(a, users, seed, o), F.flag(seed, T.SyncedUser{}, o), L.and_l(Seed.seed_user(a, users, seed, o) && F.flag(seed, T.SyncedUser{}, o), Nat.is_ne(o, a), L.and_l(Seed.seed_user(a, users, seed, o) && F.flag(seed, T.SyncedUser{}, o) && Nat.is_ne(o, a), Nat.is_eq(z, 0n), L.and_l(Seed.seed_user(a, users, seed, o) && F.flag(seed, T.SyncedUser{}, o) && Nat.is_ne(o, a) && Nat.is_eq(z, 0n), Nat.is_eq(w, 0n), ef)))))
    case T.LocalDisabled{}:
      ku_L(a, users, seed, o, L.and_l(Seed.seed_user(a, users, seed, o), Nat.is_ne(o, a), L.and_l(Seed.seed_user(a, users, seed, o) && Nat.is_ne(o, a), Nat.is_eq(z, 0n), L.and_l(Seed.seed_user(a, users, seed, o) && Nat.is_ne(o, a) && Nat.is_eq(z, 0n), Nat.is_eq(w, 0n), ef))))
    case T.UserDeleted{}:
      L.absurd_ft({UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.UserDeleted{}, o, z, w}) == True{} : Bool}, ef)

def ug(scan: List<&2, T.Fact>, +a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, v: {Seed.seed_valid(scan, seed, a, users) == True{} : Bool}) -> {UL.uk(scan, R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +z, +w} <> +t:
      +v2 = v
      Ox.and_true(UL.uok(R.snapshot(T.Genesis{a, users, seed}), T.Fact{r, o, z, w}), UL.uk(t, R.snapshot(T.Genesis{a, users, seed})), gs(r, o, z, w, a, users, seed, L.and_l(Seed.seed_fact(seed, a, users, T.Fact{r, o, z, w}), Seed.seed_valid(t, seed, a, users), v2)), ug(t, a, users, seed, L.and_r(Seed.seed_fact(seed, a, users, T.Fact{r, o, z, w}), Seed.seed_valid(t, seed, a, users), v2)))

def ud(us: List<&2, Nat>, +L0: List<&2, T.Fact>) -> {UL.uk(R.directory_facts(us), L0) == True{} : Bool}:
  match us:
    case Nil{}:
      {==}
    case +h <> +t:
      ud(t, L0)

def uk_app(X: List<&2, T.Fact>, +B: List<&2, T.Fact>, +L0: List<&2, T.Fact>, ea: {UL.uk(X, L0) == True{} : Bool}, eb: {UL.uk(B, L0) == True{} : Bool}) -> {UL.uk(List.append(&2, T.Fact, X, B), L0) == True{} : Bool}:
  match X:
    case Nil{}:
      eb
    case +h <> +t:
      +e2 = ea
      Ox.and_true(UL.uok(L0, h), UL.uk(List.append(&2, T.Fact, t, B), L0), L.and_l(UL.uok(L0, h), UL.uk(t, L0), e2), uk_app(t, B, L0, L.and_r(UL.uok(L0, h), UL.uk(t, L0), e2), eb))

def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {UL.UK(R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  uk_app(R.directory_facts(users), seed, R.snapshot(T.Genesis{a, users, seed}), ud(users, R.snapshot(T.Genesis{a, users, seed})), ug(seed, a, users, seed, v))
