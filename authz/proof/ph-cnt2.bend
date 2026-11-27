import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./rc-inh.bend as RI
import ./ph-df.bend as PD
import ./ph-cnt.bend as PN

def dc(c: Bool, +q: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id) == c : Bool}, e: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, rel, id))(Unit{})) == True{} : Bool}, +hr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, ih: {F.exists(F.field(t, rel, id)) == True{} : Bool} -> {Nat.is_ge(PN.cnt(t), 1n+PN.cnt(F.drop_field(t, rel, id))) == True{} : Bool}) -> {Nat.is_ge(PN.cnt(T.Fact{q, o, s, v} <> t), 1n+PN.cnt(List.filter.put(T.Fact, T.Fact{q, o, s, v}, F.drop_field(t, rel, id), Bool.not(c)))) == True{} : Bool}:
  match c:
    case True{}:
      %Equal.sym(Nat, F.relation_code(q), F.relation_code(rel), N.eq_of_is_eq(F.relation_code(q), F.relation_code(rel), L.and_l(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o, id), ec))) : {Nat.is_ge((Bool.pick(Nat, Nat.is_eq(_, 11n) || Nat.is_eq(_, 12n), 1n, 0n) + PN.cnt(t) : Nat), 1n+PN.cnt(F.drop_field(t, rel, id))) == True{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n), True{}, hr) : {Nat.is_ge((Bool.pick(Nat, _, 1n, 0n) + PN.cnt(t) : Nat), 1n+PN.cnt(F.drop_field(t, rel, id))) == True{} : Bool}
      PN.cnt_dfle(t, rel, id)
    case False{}:
      %RI.add_s(Bool.pick(Nat, Nat.is_eq(F.relation_code(q), 11n) || Nat.is_eq(F.relation_code(q), 12n), 1n, 0n), PN.cnt(F.drop_field(t, rel, id))) : {Nat.is_ge((Bool.pick(Nat, Nat.is_eq(F.relation_code(q), 11n) || Nat.is_eq(F.relation_code(q), 12n), 1n, 0n) + PN.cnt(t) : Nat), _) == True{} : Bool}
      PN.ge_pk(Nat.is_eq(F.relation_code(q), 11n) || Nat.is_eq(F.relation_code(q), 12n), PN.cnt(t), 1n+PN.cnt(F.drop_field(t, rel, id)), ih(e))

# Dropping a present folder or page field removes at least one such fact.
def cnt_dflt(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, e: {F.exists(F.field(xs, rel, id)) == True{} : Bool}, +hr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}) -> {Nat.is_ge(PN.cnt(xs), 1n+PN.cnt(F.drop_field(xs, rel, id))) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({Nat.is_ge(0n, 1n+PN.cnt(F.drop_field(Nil{}, rel, id))) == True{} : Bool}, e)
    case T.Fact{+q, +o, +s, +v} <> +t:
      dc(Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), q, o, s, v, t, rel, id, {==}, e, hr, h => cnt_dflt(t, rel, id, h, hr))

def k34(b1: Bool, b2: Bool, b3: Bool, b4: Bool, e: {Nat.is_ge(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == True{} : Bool}) -> {b3 || b4 == True{} : Bool}:
  match b1 b2 b3 b4:
    case True{} True{} True{} True{}:
      L.absurd_ft({True{} || True{} == True{} : Bool}, e)
    case True{} True{} True{} False{}:
      L.absurd_ft({True{} || False{} == True{} : Bool}, e)
    case True{} True{} False{} True{}:
      L.absurd_ft({False{} || True{} == True{} : Bool}, e)
    case True{} True{} False{} False{}:
      L.absurd_ft({False{} || False{} == True{} : Bool}, e)
    case True{} False{} True{} True{}:
      L.absurd_ft({True{} || True{} == True{} : Bool}, e)
    case True{} False{} True{} False{}:
      L.absurd_ft({True{} || False{} == True{} : Bool}, e)
    case True{} False{} False{} True{}:
      L.absurd_ft({False{} || True{} == True{} : Bool}, e)
    case True{} False{} False{} False{}:
      L.absurd_ft({False{} || False{} == True{} : Bool}, e)
    case False{} True{} True{} True{}:
      L.absurd_ft({True{} || True{} == True{} : Bool}, e)
    case False{} True{} True{} False{}:
      L.absurd_ft({True{} || False{} == True{} : Bool}, e)
    case False{} True{} False{} True{}:
      L.absurd_ft({False{} || True{} == True{} : Bool}, e)
    case False{} True{} False{} False{}:
      L.absurd_ft({False{} || False{} == True{} : Bool}, e)
    case False{} False{} True{} True{}:
      {==}
    case False{} False{} True{} False{}:
      {==}
    case False{} False{} False{} True{}:
      {==}
    case False{} False{} False{} False{}:
      L.absurd_ft({False{} || False{} == True{} : Bool}, e)

def pg_at(+L0: List<&2, T.Fact>, +x: Nat, e: {False{} || F.exists(F.field(L0, T.Page{}, x)) == True{} : Bool}) -> {F.exists(F.field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x)) == True{} : Bool}:
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), F.field(L0, T.Page{}, x), PD.field_df(L0, T.Folder{}, x, T.Page{}, x, {==})) : {F.exists(_) == True{} : Bool}
  e

def lx_b(b3: Bool, +L0: List<&2, T.Fact>, +x: Nat, eb: {F.exists(F.field(L0, T.Folder{}, x)) == b3 : Bool}, e: {b3 || F.exists(F.field(L0, T.Page{}, x)) == True{} : Bool}) -> {Nat.is_ge(PN.cnt(L0), 1n+PN.cnt(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x))) == True{} : Bool}:
  match b3:
    case True{}:
      N.ge_trans(PN.cnt(L0), 1n+PN.cnt(F.drop_field(L0, T.Folder{}, x)), 1n+PN.cnt(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x)), cnt_dflt(L0, T.Folder{}, x, eb, {==}), PN.cnt_dfle(F.drop_field(L0, T.Folder{}, x), T.Page{}, x))
    case False{}:
      N.ge_trans(PN.cnt(L0), PN.cnt(F.drop_field(L0, T.Folder{}, x)), 1n+PN.cnt(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x)), PN.cnt_dfle(L0, T.Folder{}, x), cnt_dflt(F.drop_field(L0, T.Folder{}, x), T.Page{}, x, pg_at(L0, x, e), {==}))

# Removing a node's folder and page facts lowers the count.
def cnt_lx(+L0: List<&2, T.Fact>, +x: Nat, k3: {Nat.is_ge(Tree.node_kind(L0, x), 3n) == True{} : Bool}) -> {Nat.is_ge(PN.cnt(L0), 1n+PN.cnt(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x))) == True{} : Bool}:
  lx_b(F.exists(F.field(L0, T.Folder{}, x)), L0, x, {==}, k34(Nat.is_eq(x, 0n), F.exists(F.field(L0, T.Space{}, x)), F.exists(F.field(L0, T.Folder{}, x)), F.exists(F.field(L0, T.Page{}, x)), k3))
