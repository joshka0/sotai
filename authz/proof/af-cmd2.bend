import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as R
import ../kernel/users.bend as Users
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./has.bend as H
import ./facts-lib.bend as FL
import ./frame.bend as FR
import ./ni-lib.bend as NL
import ./ts-lib.bend as TS
import ./proj-agents.bend as PA
import ./af-lib.bend as AL
import ./af-frame.bend as AFr

def af_app(X: List<&2, T.Fact>, +B: List<&2, T.Fact>, +L0: List<&2, T.Fact>, ea: {AL.af(X, L0) == True{} : Bool}, eb: {AL.af(B, L0) == True{} : Bool}) -> {AL.af(List.append(&2, T.Fact, X, B), L0) == True{} : Bool}:
  match X:
    case Nil{}:
      eb
    case +h <> +t:
      +e2 = ea
      Ox.and_true(AL.afok(L0, h), AL.af(List.append(&2, T.Fact, t, B), L0), L.and_l(AL.afok(L0, h), AL.af(t, L0), e2), af_app(t, B, L0, L.and_r(AL.afok(L0, h), AL.af(t, L0), e2), eb))

def af_se(ss: List<&2, Nat>, +a: Nat, +L0: List<&2, T.Fact>, +ra: {AL.reg(L0, a) == True{} : Bool}) -> {AL.af(R.scope_entries(ss, a), L0) == True{} : Bool}:
  match ss:
    case Nil{}:
      {==}
    case +s <> +rest:
      AL.af_put(R.scope_entries(rest, a), T.Fact{T.AgentScope{}, a, s, 0n}, L0, ra, af_se(rest, a, L0, ra))

def af_sf(+a: Nat, sc: Maybe<&2, List<&2, Nat>>, +L0: List<&2, T.Fact>, +ra: {AL.reg(L0, a) == True{} : Bool}) -> {AL.af(R.scope_facts(a, sc), L0) == True{} : Bool}:
  match sc:
    case None{}:
      {==}
    case Some{+ss}:
      Ox.and_true(AL.afok(L0, T.Fact{T.AgentBounded{}, a, 0n, 0n}), AL.af(R.scope_entries(ss, a), L0), ra, af_se(ss, a, L0, ra))

# New ceiling facts of a registered agent keep the invariant.
def af_ceil(+xs: List<&2, T.Fact>, +a: Nat, +mx: Nat, +sc: Maybe<&2, List<&2, Nat>>, +L0: List<&2, T.Fact>, +ra: {AL.reg(L0, a) == True{} : Bool}, e: {AL.af(xs, L0) == True{} : Bool}) -> {AL.af(R.agent_ceiling(xs, a, mx, sc), L0) == True{} : Bool}:
  af_app(R.scope_facts(a, sc), F.set_field(F.drop_field(F.drop_field(xs, T.AgentScope{}, a), T.AgentBounded{}, a), T.AgentMaximum{}, a, mx, 0n), L0, af_sf(a, sc, L0, ra), Ox.and_true(AL.afok(L0, T.Fact{T.AgentMaximum{}, a, mx, 0n}), AL.af(F.drop_field(F.drop_field(F.drop_field(xs, T.AgentScope{}, a), T.AgentBounded{}, a), T.AgentMaximum{}, a), L0), ra, AL.af_df(F.drop_field(F.drop_field(xs, T.AgentScope{}, a), T.AgentBounded{}, a), T.AgentMaximum{}, a, L0, AL.af_df(F.drop_field(xs, T.AgentScope{}, a), T.AgentBounded{}, a, L0, AL.af_df(xs, T.AgentScope{}, a, L0, e)))))

def af_edit(+xs: List<&2, T.Fact>, +actor: T.Actor, +a: Nat, +mx: Nat, +sc: Maybe<&2, List<&2, Nat>>, ex: {F.exists(F.field(xs, T.AgentOwner{}, a)) == True{} : Bool}, e: {AL.AF(xs) == True{} : Bool}) -> {AL.AF(R.agent_ceiling(xs, a, mx, sc)) == True{} : Bool}:
  AFr.af_L([18n, 22n], R.agent_ceiling(xs, a, mx, sc), R.agent_ceiling(xs, a, mx, sc), xs, {==}, {==}, FR.frame([18n, 22n], xs, actor, T.EditAgent{a, mx, sc}, {==}), af_ceil(xs, a, mx, sc, xs, L.or_true_l(F.exists(F.field(xs, T.AgentOwner{}, a)), F.flag(xs, T.AgentRevoked{}, a), ex), e))

def ar_eq(+cs: List<&2, Nat>, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +o: Nat, +in22: {Sub.nat_member(cs, 22n) == True{} : Bool}, fr: {P.proj(cs, L1) == P.proj(cs, L2) : List<&2, T.Fact>}) -> {F.has(L1, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) == F.has(L2, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) : Bool}:
  %Equal.sym(Bool, F.has(L1, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), F.has(P.proj(cs, L1), T.Fact{T.AgentRevoked{}, o, 0n, 0n}), AL.hp(cs, L1, o, in22)) : {_ == F.has(L2, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(cs, L1), P.proj(cs, L2), fr) : {F.has(_, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) == F.has(L2, T.Fact{T.AgentRevoked{}, o, 0n, 0n}) : Bool}
  Equal.sym(Bool, F.has(L2, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), F.has(P.proj(cs, L2), T.Fact{T.AgentRevoked{}, o, 0n, 0n}), AL.hp(cs, L2, o, in22))

def fd_eq(+cs: List<&2, Nat>, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +o: Nat, +in18: {Sub.nat_member(cs, 18n) == True{} : Bool}, fr: {P.proj(cs, L1) == P.proj(cs, L2) : List<&2, T.Fact>}) -> {F.field(L1, T.AgentOwner{}, o) == F.field(L2, T.AgentOwner{}, o) : Maybe<&2, Nat>}:
  %TS.field_proj(cs, L1, T.AgentOwner{}, o, in18) : {_ == F.field(L2, T.AgentOwner{}, o) : Maybe<&2, Nat>}
  %Equal.sym(List<&2, T.Fact>, P.proj(cs, L1), P.proj(cs, L2), fr) : {F.field(_, T.AgentOwner{}, o) == F.field(L2, T.AgentOwner{}, o) : Maybe<&2, Nat>}
  TS.field_proj(cs, L2, T.AgentOwner{}, o, in18)

def tr_ex(-m1: Maybe<&2, Nat>, -m2: Maybe<&2, Nat>, eq: {m1 == m2 : Maybe<&2, Nat>}, e: {F.exists(m1) == True{} : Bool}) -> {F.exists(m2) == True{} : Bool}:
  %eq : {F.exists(_) == True{} : Bool}
  e

def tr_b(-b1: Bool, -b2: Bool, eq: {b1 == b2 : Bool}, e: {b1 == True{} : Bool}) -> {b2 == True{} : Bool}:
  %eq : {_ == True{} : Bool}
  e

def reg_rv(+xs: List<&2, T.Fact>, +actor: T.Actor, +a: Nat, +o: Nat, e: {AL.reg(xs, o) == True{} : Bool}) -> {AL.reg(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), o) == True{} : Bool}:
  FL.or_elim(F.exists(F.field(xs, T.AgentOwner{}, o)), F.flag(xs, T.AgentRevoked{}, o), {AL.reg(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), o) == True{} : Bool}, e, x => L.or_true_l(F.exists(F.field(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), T.AgentOwner{}, o)), F.flag(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), T.AgentRevoked{}, o), tr_ex(F.field(xs, T.AgentOwner{}, o), F.field(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), T.AgentOwner{}, o), Equal.sym(Maybe<&2, Nat>, F.field(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), T.AgentOwner{}, o), F.field(xs, T.AgentOwner{}, o), fd_eq([18n], F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), xs, o, {==}, FR.frame([18n], xs, actor, T.RevokeAgent{a}, {==}))), x)), y => L.or_true_r2(F.exists(F.field(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), T.AgentOwner{}, o)), F.flag(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), T.AgentRevoked{}, o), H.put_mono(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}, T.Fact{T.AgentRevoked{}, o, 0n, 0n}, tr_b(F.has(xs, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), F.has(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, o, 0n, 0n}), Equal.sym(Bool, F.has(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, o, 0n, 0n}), F.has(xs, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), ar_eq([22n], Users.drop_agent_grants(xs, a), xs, o, {==}, PA.proj_dag([22n], xs, a, {==}))), y))))

def up_rv(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +actor: T.Actor, +a: Nat, e: {AL.af(scan, xs) == True{} : Bool}) -> {AL.af(scan, F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n})) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      Ox.and_true(AL.afok(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), T.Fact{r, o, s, v}), AL.af(t, F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n})), NL.om(Sub.nat_member(AL.AFC(), F.relation_code(r)), AL.reg(xs, o), AL.reg(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), o), L.and_l(AL.afok(xs, T.Fact{r, o, s, v}), AL.af(t, xs), e2), x => reg_rv(xs, actor, a, o, x)), up_rv(t, xs, actor, a, L.and_r(AL.afok(xs, T.Fact{r, o, s, v}), AL.af(t, xs), e2)))

def af_via(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj(AL.AFC(), ys) == P.proj(AL.AFC(), xs) : List<&2, T.Fact>}, up: {AL.af(xs, ys) == True{} : Bool}) -> {AL.af(ys, ys) == True{} : Bool}:
  %AFr.af_projS(AL.AFC(), ys, ys, {==}, {==}, {==}) : {_ == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(AL.AFC(), ys), P.proj(AL.AFC(), xs), fr) : {AL.af(_, ys) == True{} : Bool}
  %Equal.sym(Bool, AL.af(P.proj(AL.AFC(), xs), ys), AL.af(xs, ys), AFr.af_projS(AL.AFC(), xs, ys, {==}, {==}, {==})) : {_ == True{} : Bool}
  up

# Revoking adds a marker and leaves ceilings and owners alone.
def af_rev(+xs: List<&2, T.Fact>, +actor: T.Actor, +a: Nat, e: {AL.AF(xs) == True{} : Bool}) -> {AL.AF(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n})) == True{} : Bool}:
  af_via(xs, F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), FR.frame(AL.AFC(), xs, actor, T.RevokeAgent{a}, {==}), up_rv(xs, xs, actor, a, e))
