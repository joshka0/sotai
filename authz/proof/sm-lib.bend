import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./directory.bend as DIR
import ./ts-lib.bend as TS

def ex_none(m: Maybe<&2, Nat>, e: {F.exists(m) == False{} : Bool}) -> {m == None{} : Maybe<&2, Nat>}:
  match m:
    case None{}:
      {==}
    case Some{x}:
      L.absurd({Some{x} == None{} : Maybe<&2, Nat>}, e)

def tsok_f(+L0: List<&2, T.Fact>, +q: T.Relation, +o2: Nat, -s: Nat, -v: Nat, +rel: T.Relation, +o: Nat, eqc: {F.relation_code(q) == F.relation_code(rel) : Nat}, eo: {o2 == o : Nat}, hr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, es: {F.exists(F.field(L0, T.Space{}, o)) == True{} : Bool}) -> {TS.tsok(L0, T.Fact{q, o2, s, v}) == False{} : Bool}:
  %Equal.sym(Nat, F.relation_code(q), F.relation_code(rel), eqc) : {Bool.not(Nat.is_eq(_, 11n) || Nat.is_eq(_, 12n)) || Bool.not(F.exists(F.field(L0, T.Space{}, o2))) == False{} : Bool}
  %Equal.sym(Nat, o2, o, eo) : {Bool.not(Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n)) || Bool.not(F.exists(F.field(L0, T.Space{}, _))) == False{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n), True{}, hr) : {Bool.not(_) || Bool.not(F.exists(F.field(L0, T.Space{}, o))) == False{} : Bool}
  %Equal.sym(Bool, F.exists(F.field(L0, T.Space{}, o)), True{}, es) : {Bool.not(True{}) || Bool.not(_) == False{} : Bool}
  {==}

def nf_step(c: Bool, +L0: List<&2, T.Fact>, +q: T.Relation, +o2: Nat, +s: Nat, +v: Nat, -t: List<&2, T.Fact>, +rel: T.Relation, +o: Nat, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o2, o) == c : Bool}, +hr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +es: {F.exists(F.field(L0, T.Space{}, o)) == True{} : Bool}, hd: {TS.tsok(L0, T.Fact{q, o2, s, v}) == True{} : Bool}, ih: {F.exists(F.field(t, rel, o)) == False{} : Bool}) -> {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, rel, o))(Unit{})) == False{} : Bool}:
  match c:
    case True{}:
      +ec2 = ec
      L.clash({F.exists(Some{s}) == False{} : Bool}, TS.tsok(L0, T.Fact{q, o2, s, v}), hd, tsok_f(L0, q, o2, s, v, rel, o, N.eq_of_is_eq(F.relation_code(q), F.relation_code(rel), L.and_l(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o2, o), ec2)), N.eq_of_is_eq(o2, o, L.and_r(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o2, o), ec2)), hr, es))
    case False{}:
      ih

# A space id has no folder or page field.
def no_fp(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +rel: T.Relation, +o: Nat, +hr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, e: {TS.ts(scan, L0) == True{} : Bool}, +es: {F.exists(F.field(L0, T.Space{}, o)) == True{} : Bool}) -> {F.exists(F.field(scan, rel, o)) == False{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+q, +o2, +s, +v} <> +t:
      +e2 = e
      nf_step(Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o2, o), L0, q, o2, s, v, t, rel, o, {==}, hr, es, L.and_l(TS.tsok(L0, T.Fact{q, o2, s, v}), TS.ts(t, L0), e2), no_fp(t, L0, rel, o, hr, L.and_r(TS.tsok(L0, T.Fact{q, o2, s, v}), TS.ts(t, L0), e2), es))

# The parent of a space is the root.
def par0(+xs: List<&2, T.Fact>, +id: Nat, k2: {Nat.is_eq(Tree.node_kind(xs, id), 2n) == True{} : Bool}, +e: {TS.ts(xs, xs) == True{} : Bool}) -> {Tree.parent(xs, id) == 0n : Nat}:
  +es = DIR.space_of_kind(xs, id, k2)
  %Equal.sym(Bool, F.exists(F.field(xs, T.Folder{}, id)), False{}, no_fp(xs, xs, T.Folder{}, id, {==}, e, es)) : {F.number(Bool.pick(Maybe<&2, Nat>, _, F.field(xs, T.Folder{}, id), F.field(xs, T.Page{}, id))) == 0n : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(xs, T.Page{}, id), None{}, ex_none(F.field(xs, T.Page{}, id), no_fp(xs, xs, T.Page{}, id, {==}, e, es))) : {F.number(_) == 0n : Nat}
  {==}
