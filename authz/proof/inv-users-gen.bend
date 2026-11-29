import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as R
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./proj.bend as P
import ./inv-users.bend as U
import ./inv-users-new.bend as UN

import ./listlib.bend as LL

def df_hit(+w: Nat, +u: Nat, -L1: List<&2, T.Fact>, he: {Nat.is_eq(w, u) == True{} : Bool}) -> {F.has(T.Fact{T.KnownUser{}, w, 0n, 0n} <> L1, T.Fact{T.KnownUser{}, u, 0n, 0n}) == True{} : Bool}:
  %Equal.sym(Nat, w, u, N.eq_of_is_eq(w, u, he)) : {F.has(T.Fact{T.KnownUser{}, _, 0n, 0n} <> L1, T.Fact{T.KnownUser{}, u, 0n, 0n}) == True{} : Bool}
  UN.has_head(T.Fact{T.KnownUser{}, u, 0n, 0n}, L1)

def mem_df(users: List<&2, Nat>, +u: Nat, e: {Sub.nat_member(users, u) == True{} : Bool}) -> {F.has(P.proj(U.ucodes(), R.directory_facts(users)), T.Fact{T.KnownUser{}, u, 0n, 0n}) == True{} : Bool}:
  match users:
    case Nil{}:
      L.absurd_ft({F.has(Nil{}, T.Fact{T.KnownUser{}, u, 0n, 0n}) == True{} : Bool}, e)
    case +w <> +rest:
      FL.or_elim(Nat.is_eq(w, u), Sub.nat_member(rest, u), {F.has(T.Fact{T.KnownUser{}, w, 0n, 0n} <> P.proj(U.ucodes(), R.directory_facts(rest)), T.Fact{T.KnownUser{}, u, 0n, 0n}) == True{} : Bool}, e, he => df_hit(w, u, P.proj(U.ucodes(), R.directory_facts(rest)), he), hr => L.or_true_r2(F.fact_eq(T.Fact{T.KnownUser{}, w, 0n, 0n}, T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(P.proj(U.ucodes(), R.directory_facts(rest)), T.Fact{T.KnownUser{}, u, 0n, 0n}), mem_df(rest, u, hr)))

def df_ok(users: List<&2, Nat>, +L1: List<&2, T.Fact>) -> {U.allu(P.proj(U.ucodes(), R.directory_facts(users))) && U.uex(P.proj(U.ucodes(), R.directory_facts(users)), L1) == True{} : Bool}:
  match users:
    case Nil{}:
      {==}
    case +u <> +rest:
      LL.comb(U.uok(T.Fact{T.KnownUser{}, u, 0n, 0n}), U.allu(P.proj(U.ucodes(), R.directory_facts(rest))), U.uclause(T.Fact{T.KnownUser{}, u, 0n, 0n}, L1), U.uex(P.proj(U.ucodes(), R.directory_facts(rest)), L1), {==}, {==}, df_ok(rest, L1))

def admin_hit(+admin: Nat, +o: Nat, -L1: List<&2, T.Fact>, he: {Nat.is_eq(admin, o) == True{} : Bool}) -> {F.has(T.Fact{T.KnownUser{}, admin, 0n, 0n} <> L1, T.Fact{T.KnownUser{}, o, 0n, 0n}) == True{} : Bool}:
  %Equal.sym(Nat, admin, o, N.eq_of_is_eq(admin, o, he)) : {F.has(T.Fact{T.KnownUser{}, _, 0n, 0n} <> L1, T.Fact{T.KnownUser{}, o, 0n, 0n}) == True{} : Bool}
  UN.has_head(T.Fact{T.KnownUser{}, o, 0n, 0n}, L1)

def seed_known(+admin: Nat, +users: List<&2, Nat>, +all: List<&2, T.Fact>, +o: Nat, e: {Seed.seed_user(admin, users, all, o) == True{} : Bool}) -> {F.has(T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all)), T.Fact{T.KnownUser{}, o, 0n, 0n}) == True{} : Bool}:
  FL.or_elim(Nat.is_eq(admin, o) || Sub.nat_member(users, o), F.flag(all, T.KnownUser{}, o), {F.has(T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all)), T.Fact{T.KnownUser{}, o, 0n, 0n}) == True{} : Bool}, L.and_r(Nat.is_gt(o, 0n), (Nat.is_eq(admin, o) || Sub.nat_member(users, o)) || F.flag(all, T.KnownUser{}, o), e), h1 => FL.or_elim(Nat.is_eq(admin, o), Sub.nat_member(users, o), {F.has(T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all)), T.Fact{T.KnownUser{}, o, 0n, 0n}) == True{} : Bool}, h1, ha => admin_hit(admin, o, List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all)), ha), hu => L.or_true_r2(F.fact_eq(T.Fact{T.KnownUser{}, admin, 0n, 0n}, T.Fact{T.KnownUser{}, o, 0n, 0n}), F.has(List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all)), T.Fact{T.KnownUser{}, o, 0n, 0n}), LL.has_app_l(P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all), T.Fact{T.KnownUser{}, o, 0n, 0n}, mem_df(users, o, hu)))), hk => L.or_true_r2(F.fact_eq(T.Fact{T.KnownUser{}, admin, 0n, 0n}, T.Fact{T.KnownUser{}, o, 0n, 0n}), F.has(List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all)), T.Fact{T.KnownUser{}, o, 0n, 0n}), LL.has_app_r(P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all), T.Fact{T.KnownUser{}, o, 0n, 0n}, U.in_u(all, T.Fact{T.KnownUser{}, o, 0n, 0n}, hk, {==}))))
