import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/admission.bend as Adm
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./has.bend as H
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./inv-users.bend as U

def has_head(+x: T.Fact, -L0: List<&2, T.Fact>) -> {F.has(x <> L0, x) == True{} : Bool}:
  L.or_true_l(F.fact_eq(x, x), F.has(L0, x), FL.fact_eq_refl(x))

def ucm(nl: Bool, fx: Bool, hl: Bool, e: {nl || hl == True{} : Bool}) -> {nl || (fx || hl) == True{} : Bool}:
  match nl fx hl:
    case True{} _ _:
      {==}
    case False{} True{} _:
      {==}
    case False{} False{} True{}:
      {==}
    case False{} False{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)

def uex_cons(xs: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +x: T.Fact, e: {U.uex(xs, L0) == True{} : Bool}) -> {U.uex(xs, x <> L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      Ox.and_true(U.uclause(T.Fact{r, o, s, v}, x <> L0), U.uex(t, x <> L0), ucm(Bool.not(F.same_relation(r, T.SyncedUser{})), F.fact_eq(x, T.Fact{T.KnownUser{}, o, 0n, 0n}), F.has(L0, T.Fact{T.KnownUser{}, o, 0n, 0n}), L.and_l(U.uclause(T.Fact{r, o, s, v}, L0), U.uex(t, L0), e2)), uex_cons(t, L0, x, L.and_r(U.uclause(T.Fact{r, o, s, v}, L0), U.uex(t, L0), e2)))

def su_absent(+xs: List<&2, T.Fact>, +u: Nat, +iv: {U.IU(xs) == True{} : Bool}, fk: {F.flag(xs, T.KnownUser{}, u) == False{} : Bool}) -> {F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}) == False{} : Bool}:
  P.bcase(F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}), {F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}) == False{} : Bool}, ht => L.clash({F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}) == False{} : Bool}, F.flag(xs, T.KnownUser{}, u), U.su_known(xs, u, iv, ht), fk), hf => hf)

# Admitting a new user keeps every synced user known.
def admit_u(+xs: List<&2, T.Fact>, +u: Nat, sy: Bool, +inv: Maybe<&2, T.Invitation>, +iv: {U.IU(xs) == True{} : Bool}, +fk: {F.flag(xs, T.KnownUser{}, u) == False{} : Bool}) -> {U.IU(Adm.admit(xs, u, sy, inv)) == True{} : Bool}:
  match sy:
    case True{}:
      %Equal.sym(List<&2, T.Fact>, P.proj(U.ucodes(), Adm.admit(xs, u, True{}, inv)), P.proj(U.ucodes(), F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n})), PG.proj_redeem(U.ucodes(), xs, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), u, inv, {==}, {==}, {==}, {==})) : {U.iu(_) == True{} : Bool}
      %Equal.sym(List<&2, T.Fact>, F.remove(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), H.remove_absent(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, Equal.trans(Bool, F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.has(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), False{}, H.has_put_other(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n}, {==}, {==}), Equal.trans(Bool, F.has(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}), False{}, H.has_put_other(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n}, {==}, {==}), su_absent(xs, u, iv, fk))))) : {U.iu(T.Fact{T.SyncedUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), _)) == True{} : Bool}
      %Equal.sym(List<&2, T.Fact>, P.proj(U.ucodes(), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), P.proj(U.ucodes(), F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n})), P.proj_put_out(U.ucodes(), F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}, {==})) : {U.iu(T.Fact{T.SyncedUser{}, u, 0n, 0n} <> _) == True{} : Bool}
      %Equal.sym(List<&2, T.Fact>, F.remove(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), xs, H.remove_absent(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, fk)) : {U.iu(T.Fact{T.SyncedUser{}, u, 0n, 0n} <> T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), _)) == True{} : Bool}
      Ox.and_true(U.allu(T.Fact{T.SyncedUser{}, u, 0n, 0n} <> T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), U.uex(T.Fact{T.SyncedUser{}, u, 0n, 0n} <> T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs), T.Fact{T.SyncedUser{}, u, 0n, 0n} <> T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), Ox.and_true(U.uok(T.Fact{T.SyncedUser{}, u, 0n, 0n}), U.allu(T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), {==}, Ox.and_true(U.uok(T.Fact{T.KnownUser{}, u, 0n, 0n}), U.allu(P.proj(U.ucodes(), xs)), {==}, L.and_l(U.allu(P.proj(U.ucodes(), xs)), U.uex(P.proj(U.ucodes(), xs), P.proj(U.ucodes(), xs)), iv))), Ox.and_true(U.uclause(T.Fact{T.SyncedUser{}, u, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n} <> T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), U.uex(T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs), T.Fact{T.SyncedUser{}, u, 0n, 0n} <> T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), L.or_true_r2(F.fact_eq(T.Fact{T.SyncedUser{}, u, 0n, 0n}, T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs), T.Fact{T.KnownUser{}, u, 0n, 0n}), has_head(T.Fact{T.KnownUser{}, u, 0n, 0n}, P.proj(U.ucodes(), xs))), Ox.and_true(U.uclause(T.Fact{T.KnownUser{}, u, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n} <> T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), U.uex(P.proj(U.ucodes(), xs), T.Fact{T.SyncedUser{}, u, 0n, 0n} <> T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), {==}, uex_cons(P.proj(U.ucodes(), xs), T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs), T.Fact{T.SyncedUser{}, u, 0n, 0n}, uex_cons(P.proj(U.ucodes(), xs), P.proj(U.ucodes(), xs), T.Fact{T.KnownUser{}, u, 0n, 0n}, L.and_r(U.allu(P.proj(U.ucodes(), xs)), U.uex(P.proj(U.ucodes(), xs), P.proj(U.ucodes(), xs)), iv))))))
    case False{}:
      %Equal.sym(List<&2, T.Fact>, P.proj(U.ucodes(), Adm.admit(xs, u, False{}, inv)), P.proj(U.ucodes(), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), PG.proj_redeem(U.ucodes(), xs, F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), u, inv, {==}, {==}, {==}, {==})) : {U.iu(_) == True{} : Bool}
      %Equal.sym(List<&2, T.Fact>, P.proj(U.ucodes(), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), P.proj(U.ucodes(), F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n})), P.proj_put_out(U.ucodes(), F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}, {==})) : {U.iu(_) == True{} : Bool}
      %Equal.sym(List<&2, T.Fact>, F.remove(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), xs, H.remove_absent(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, fk)) : {U.iu(T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), _)) == True{} : Bool}
      Ox.and_true(U.allu(T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), U.uex(T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs), T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), Ox.and_true(U.uok(T.Fact{T.KnownUser{}, u, 0n, 0n}), U.allu(P.proj(U.ucodes(), xs)), {==}, L.and_l(U.allu(P.proj(U.ucodes(), xs)), U.uex(P.proj(U.ucodes(), xs), P.proj(U.ucodes(), xs)), iv)), Ox.and_true(U.uclause(T.Fact{T.KnownUser{}, u, 0n, 0n}, T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), U.uex(P.proj(U.ucodes(), xs), T.Fact{T.KnownUser{}, u, 0n, 0n} <> P.proj(U.ucodes(), xs)), {==}, uex_cons(P.proj(U.ucodes(), xs), P.proj(U.ucodes(), xs), T.Fact{T.KnownUser{}, u, 0n, 0n}, L.and_r(U.allu(P.proj(U.ucodes(), xs)), U.uex(P.proj(U.ucodes(), xs), P.proj(U.ucodes(), xs)), iv))))
