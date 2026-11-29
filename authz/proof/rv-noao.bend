import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ni-lib3.bend as NL3
import ./uq-lib.bend as U
import ./rv-ao.bend as RA

def nn(x: Bool, -c: Bool, e: {Bool.not(x && True{}) == True{} : Bool}) -> {Bool.not(x && c) == True{} : Bool}:
  match x:
    case True{}:
      L.absurd_ft({Bool.not(True{} && c) == True{} : Bool}, e)
    case False{}:
      {==}

def nq(+r2: T.Relation, +o2: Nat, +s2: Nat, -w2: Nat, +q: T.Relation, +o: Nat, -s: Nat, -w: Nat, +b: Nat, +v: Nat, eq: {F.relation_code(q) == 18n : Nat}, eo: {o == b : Nat}, e: {Bool.not(U.sk(False{}, T.Fact{r2, o2, s2, w2}, T.Fact{q, o, s, w})) == True{} : Bool}) -> {Bool.not(Nat.is_eq(F.relation_code(r2), 18n) && Nat.is_eq(o2, b) && Nat.is_eq(s2, v)) == True{} : Bool}:
  %eq : {Bool.not(Nat.is_eq(F.relation_code(r2), _) && Nat.is_eq(o2, b) && Nat.is_eq(s2, v)) == True{} : Bool}
  %eo : {Bool.not(Nat.is_eq(F.relation_code(r2), F.relation_code(q)) && Nat.is_eq(o2, _) && Nat.is_eq(s2, v)) == True{} : Bool}
  nn(Nat.is_eq(F.relation_code(r2), F.relation_code(q)) && Nat.is_eq(o2, o), Nat.is_eq(s2, v), e)

# The only owner fact for an agent excludes every other.
def nk_noao(t: List<&2, T.Fact>, +q: T.Relation, +o: Nat, +s: Nat, +w: Nat, +b: Nat, +v: Nat, +eq: {F.relation_code(q) == 18n : Nat}, +eo: {o == b : Nat}, e: {U.nk(False{}, t, T.Fact{q, o, s, w}) == True{} : Bool}) -> {RA.noao(t, b, v) == True{} : Bool}:
  match t:
    case Nil{}:
      {==}
    case T.Fact{+r2, +o2, +s2, +w2} <> +t2:
      +e2 = e
      Ox.and_true(Bool.not(Nat.is_eq(F.relation_code(r2), 18n) && Nat.is_eq(o2, b) && Nat.is_eq(s2, v)), RA.noao(t2, b, v), nq(r2, o2, s2, w2, q, o, s, w, b, v, eq, eo, L.and_l(Bool.not(U.sk(False{}, T.Fact{r2, o2, s2, w2}, T.Fact{q, o, s, w})), U.nk(False{}, t2, T.Fact{q, o, s, w}), e2)), nk_noao(t2, q, o, s, w, b, v, eq, eo, L.and_r(Bool.not(U.sk(False{}, T.Fact{r2, o2, s2, w2}, T.Fact{q, o, s, w})), U.nk(False{}, t2, T.Fact{q, o, s, w}), e2)))

def in18(+q: T.Relation, -o: Nat, -s: Nat, -w: Nat, e: {Nat.is_eq(F.relation_code(q), 18n) == True{} : Bool}) -> {P.in_fact([18n], T.Fact{q, o, s, w}) == True{} : Bool}:
  %N.is_eq_sym(F.relation_code(q), 18n) : {_ || False{} == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(q), 18n), True{}, e) : {_ || False{} == True{} : Bool}
  {==}

def an_step(c: Bool, +q: T.Relation, +o: Nat, +s: Nat, +w: Nat, +t: List<&2, T.Fact>, +b: Nat, +v: Nat, ec: {Nat.is_eq(F.relation_code(q), 18n) && Nat.is_eq(o, b) == c : Bool}, own: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, T.AgentOwner{}, b))(Unit{})) && Nat.is_eq(F.number(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, T.AgentOwner{}, b))(Unit{})), v) == False{} : Bool}, hd: {Bool.not(P.in_fact([18n], T.Fact{q, o, s, w})) || U.nk(False{}, t, T.Fact{q, o, s, w}) == True{} : Bool}, ih: {F.exists(F.field(t, T.AgentOwner{}, b)) && Nat.is_eq(F.number(F.field(t, T.AgentOwner{}, b)), v) == False{} : Bool} -> {RA.noao(t, b, v) == True{} : Bool}) -> {RA.noao(T.Fact{q, o, s, w} <> t, b, v) == True{} : Bool}:
  match c:
    case True{}:
      +ec2 = ec
      +c1 = L.and_l(Nat.is_eq(F.relation_code(q), 18n), Nat.is_eq(o, b), ec2)
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(q), 18n) && Nat.is_eq(o, b), True{}, ec2) : {Bool.not(_ && Nat.is_eq(s, v)) && RA.noao(t, b, v) == True{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(s, v), False{}, own) : {Bool.not(True{} && _) && RA.noao(t, b, v) == True{} : Bool}
      nk_noao(t, q, o, s, w, b, v, N.eq_of_is_eq(F.relation_code(q), 18n, c1), N.eq_of_is_eq(o, b, L.and_r(Nat.is_eq(F.relation_code(q), 18n), Nat.is_eq(o, b), ec2)), NL3.ont(P.in_fact([18n], T.Fact{q, o, s, w}), U.nk(False{}, t, T.Fact{q, o, s, w}), hd, in18(q, o, s, w, c1)))
    case False{}:
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(q), 18n) && Nat.is_eq(o, b), False{}, ec) : {Bool.not(_ && Nat.is_eq(s, v)) && RA.noao(t, b, v) == True{} : Bool}
      ih(own)

# An agent not owned by v has no owner fact naming v.
def ao_noao(scan: List<&2, T.Fact>, +b: Nat, +v: Nat, uq: {U.uq(False{}, [18n], scan) == True{} : Bool}, own: {F.exists(F.field(scan, T.AgentOwner{}, b)) && Nat.is_eq(F.number(F.field(scan, T.AgentOwner{}, b)), v) == False{} : Bool}) -> {RA.noao(scan, b, v) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +w} <> +t:
      +u2 = uq
      an_step(Nat.is_eq(F.relation_code(q), 18n) && Nat.is_eq(o, b), q, o, s, w, t, b, v, {==}, own, L.and_l(Bool.not(P.in_fact([18n], T.Fact{q, o, s, w})) || U.nk(False{}, t, T.Fact{q, o, s, w}), U.uq(False{}, [18n], t), u2), x => ao_noao(t, b, v, L.and_r(Bool.not(P.in_fact([18n], T.Fact{q, o, s, w})) || U.nk(False{}, t, T.Fact{q, o, s, w}), U.uq(False{}, [18n], t), u2), x))
