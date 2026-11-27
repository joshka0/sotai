import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./facts-lib.bend as FL
import ./ni-lib.bend as NL
import ./ph-df.bend as PD
import ./af-lib.bend as AL
import ./af-frame.bend as AFr
import ./af-cmd2.bend as AC2

def fo(b: Bool, +xs: List<&2, T.Fact>, +mx: Nat, +sc: Maybe<&2, List<&2, Nat>>, +u: Nat, +o: Nat, eb: {Nat.is_eq(A.next_agent(xs), o) == b : Bool}, +fr18: {P.proj([18n], R.agent_ceiling(xs, A.next_agent(xs), mx, sc)) == P.proj([18n], xs) : List<&2, T.Fact>}, ex: {F.exists(F.field(xs, T.AgentOwner{}, o)) == True{} : Bool}) -> {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, b, z => Some{u}, z => F.field(F.drop_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs)), T.AgentOwner{}, o))(Unit{})) == True{} : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs)), T.AgentOwner{}, o), F.field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, o), PD.field_df(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), T.AgentOwner{}, o, AFr.sy(o, A.next_agent(xs), eb))) : {F.exists(_) == True{} : Bool}
      AC2.tr_ex(F.field(xs, T.AgentOwner{}, o), F.field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, o), Equal.sym(Maybe<&2, Nat>, F.field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, o), F.field(xs, T.AgentOwner{}, o), AC2.fd_eq([18n], R.agent_ceiling(xs, A.next_agent(xs), mx, sc), xs, o, {==}, fr18)), ex)

# Owners survive agent creation; the new agent gets an owner.
def reg_cr(+xs: List<&2, T.Fact>, +mx: Nat, +sc: Maybe<&2, List<&2, Nat>>, +u: Nat, +o: Nat, +fr18: {P.proj([18n], R.agent_ceiling(xs, A.next_agent(xs), mx, sc)) == P.proj([18n], xs) : List<&2, T.Fact>}, +fr22: {P.proj([22n], F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n)) == P.proj([22n], xs) : List<&2, T.Fact>}, e: {AL.reg(xs, o) == True{} : Bool}) -> {AL.reg(F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), o) == True{} : Bool}:
  FL.or_elim(F.exists(F.field(xs, T.AgentOwner{}, o)), F.flag(xs, T.AgentRevoked{}, o), {AL.reg(F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), o) == True{} : Bool}, e, x => L.or_true_l(F.exists(F.field(F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), T.AgentOwner{}, o)), F.flag(F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), T.AgentRevoked{}, o), fo(Nat.is_eq(A.next_agent(xs), o), xs, mx, sc, u, o, {==}, fr18, x)), y => L.or_true_r2(F.exists(F.field(F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), T.AgentOwner{}, o)), F.flag(F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), T.AgentRevoked{}, o), AC2.tr_b(F.has(xs, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), F.has(F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), T.Fact{T.AgentRevoked{}, o, 0n, 0n}), Equal.sym(Bool, F.has(F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), T.Fact{T.AgentRevoked{}, o, 0n, 0n}), F.has(xs, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), AC2.ar_eq([22n], F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), xs, o, {==}, fr22)), y)))

def up_cr(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +mx: Nat, +sc: Maybe<&2, List<&2, Nat>>, +u: Nat, +fr18: {P.proj([18n], R.agent_ceiling(xs, A.next_agent(xs), mx, sc)) == P.proj([18n], xs) : List<&2, T.Fact>}, +fr22: {P.proj([22n], F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n)) == P.proj([22n], xs) : List<&2, T.Fact>}, e: {AL.af(scan, xs) == True{} : Bool}) -> {AL.af(scan, F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      Ox.and_true(AL.afok(F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), T.Fact{r, o, s, v}), AL.af(t, F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n)), NL.om(Sub.nat_member(AL.AFC(), F.relation_code(r)), AL.reg(xs, o), AL.reg(F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), o), L.and_l(AL.afok(xs, T.Fact{r, o, s, v}), AL.af(t, xs), e2), x => reg_cr(xs, mx, sc, u, o, fr18, fr22, x)), up_cr(t, xs, mx, sc, u, fr18, fr22, L.and_r(AL.afok(xs, T.Fact{r, o, s, v}), AL.af(t, xs), e2)))

def reg_n(+xs: List<&2, T.Fact>, +mx: Nat, +sc: Maybe<&2, List<&2, Nat>>, +u: Nat) -> {AL.reg(F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), A.next_agent(xs)) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(A.next_agent(xs), A.next_agent(xs)), True{}, N.is_eq_refl(A.next_agent(xs))) : {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, _, z => Some{u}, z => F.field(F.drop_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs)), T.AgentOwner{}, A.next_agent(xs)))(Unit{})) || F.flag(F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), T.AgentRevoked{}, A.next_agent(xs)) == True{} : Bool}
  {==}

# Creating an owned agent keeps the invariant.
def af_create(+xs: List<&2, T.Fact>, ow: Maybe<&2, Nat>, +mx: Nat, +sc: Maybe<&2, List<&2, Nat>>, eo: {F.exists(ow) == True{} : Bool}, +fr18: {P.proj([18n], R.agent_ceiling(xs, A.next_agent(xs), mx, sc)) == P.proj([18n], xs) : List<&2, T.Fact>}, fr22: {P.proj([22n], R.agent_owner(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), A.next_agent(xs), ow)) == P.proj([22n], xs) : List<&2, T.Fact>}, e: {AL.AF(xs) == True{} : Bool}) -> {AL.AF(R.agent_owner(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), A.next_agent(xs), ow)) == True{} : Bool}:
  match ow:
    case None{}:
      L.absurd_ft({AL.AF(R.agent_ceiling(xs, A.next_agent(xs), mx, sc)) == True{} : Bool}, eo)
    case Some{+u}:
      +f22 = fr22
      Ox.and_true(AL.afok(F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), T.Fact{T.AgentOwner{}, A.next_agent(xs), u, 0n}), AL.af(F.drop_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs)), F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n)), {==}, AL.af_df(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), AC2.af_ceil(xs, A.next_agent(xs), mx, sc, F.set_field(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), T.AgentOwner{}, A.next_agent(xs), u, 0n), reg_n(xs, mx, sc, u), up_cr(xs, xs, mx, sc, u, fr18, f22, e))))
