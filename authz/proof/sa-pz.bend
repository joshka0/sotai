import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ph-cnt.bend as PN
import ./pz-lib.bend as Z

def zz(m: Bool, b: Bool, em: {m == True{} : Bool}, e: {Bool.not(m) || Bool.not(b) == True{} : Bool}) -> {b == False{} : Bool}:
  match m:
    case True{}:
      L.not_true(b, e)
    case False{}:
      L.absurd_ft({b == False{} : Bool}, em)

def cm(+cq: Nat, +cr: Nat, eq: {cq == cr : Nat}, inr: {Nat.is_eq(cr, 11n) || Nat.is_eq(cr, 12n) == True{} : Bool}) -> {Nat.is_eq(cq, 11n) || Nat.is_eq(cq, 12n) == True{} : Bool}:
  %Equal.sym(Nat, cq, cr, eq) : {Nat.is_eq(_, 11n) || Nat.is_eq(_, 12n) == True{} : Bool}
  inr

def zfc(c: Bool, +q: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +rel: T.Relation, +y: Nat, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, y) == c : Bool}, ex: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, rel, y))(Unit{})) == True{} : Bool}, zk: {Z.zok(T.Fact{q, o, s, v}) == True{} : Bool}, +inr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, ih: {F.exists(F.field(t, rel, y)) == True{} : Bool} -> {Nat.is_eq(F.number(F.field(t, rel, y)), 0n) == False{} : Bool}) -> {Nat.is_eq(F.number(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, rel, y))(Unit{})), 0n) == False{} : Bool}:
  match c:
    case True{}:
      zz(Nat.is_eq(F.relation_code(q), 11n) || Nat.is_eq(F.relation_code(q), 12n), Nat.is_eq(s, 0n), cm(F.relation_code(q), F.relation_code(rel), N.eq_of_is_eq(F.relation_code(q), F.relation_code(rel), L.and_l(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o, y), ec)), inr), zk)
    case False{}:
      ih(ex)

# A folder or page field names a nonzero parent.
def zf(xs: List<&2, T.Fact>, +rel: T.Relation, +y: Nat, iv: {Z.allz(xs) == True{} : Bool}, +inr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, ex: {F.exists(F.field(xs, rel, y)) == True{} : Bool}) -> {Nat.is_eq(F.number(F.field(xs, rel, y)), 0n) == False{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({Nat.is_eq(F.number(F.field(Nil{}, rel, y)), 0n) == False{} : Bool}, ex)
    case T.Fact{+q, +o, +s, +v} <> +t:
      +iv2 = iv
      zfc(Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, y), q, o, s, v, t, rel, y, {==}, ex, L.and_l(Z.zok(T.Fact{q, o, s, v}), Z.allz(t), iv2), inr, x => zf(t, rel, y, L.and_r(Z.zok(T.Fact{q, o, s, v}), Z.allz(t), iv2), inr, x))

def pzb(b1: Bool, b2: Bool, b3: Bool, b4: Bool, +xs: List<&2, T.Fact>, +x: Nat, eb3: {F.exists(F.field(xs, T.Folder{}, x)) == b3 : Bool}, eb4: {F.exists(F.field(xs, T.Page{}, x)) == b4 : Bool}, iv: {Z.allz(xs) == True{} : Bool}, e1: {b1 == False{} : Bool}, e2: {Nat.is_eq(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 2n) == False{} : Bool}, e3: {Nat.is_gt(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 0n) == True{} : Bool}) -> {Nat.is_eq(F.number(Bool.pick(Maybe<&2, Nat>, b3, F.field(xs, T.Folder{}, x), F.field(xs, T.Page{}, x))), 0n) == False{} : Bool}:
  match b1 b2 b3 b4:
    case True{} _ _ _:
      L.absurd({Nat.is_eq(F.number(Bool.pick(Maybe<&2, Nat>, b3, F.field(xs, T.Folder{}, x), F.field(xs, T.Page{}, x))), 0n) == False{} : Bool}, e1)
    case False{} True{} _ _:
      L.absurd({Nat.is_eq(F.number(Bool.pick(Maybe<&2, Nat>, b3, F.field(xs, T.Folder{}, x), F.field(xs, T.Page{}, x))), 0n) == False{} : Bool}, e2)
    case False{} False{} True{} _:
      zf(xs, T.Folder{}, x, iv, {==}, eb3)
    case False{} False{} False{} True{}:
      zf(xs, T.Page{}, x, iv, {==}, eb4)
    case False{} False{} False{} False{}:
      L.absurd_ft({Nat.is_eq(F.number(Bool.pick(Maybe<&2, Nat>, False{}, F.field(xs, T.Folder{}, x), F.field(xs, T.Page{}, x))), 0n) == False{} : Bool}, e3)

# A live non-space node other than the root has a nonzero parent.
def pz_x(+xs: List<&2, T.Fact>, +x: Nat, iv: {Z.allz(xs) == True{} : Bool}, e1: {Nat.is_eq(x, 0n) == False{} : Bool}, e2: {Nat.is_eq(Tree.node_kind(xs, x), 2n) == False{} : Bool}, e3: {Nat.is_gt(Tree.node_kind(xs, x), 0n) == True{} : Bool}) -> {Nat.is_eq(Tree.parent(xs, x), 0n) == False{} : Bool}:
  pzb(Nat.is_eq(x, 0n), F.exists(F.field(xs, T.Space{}, x)), F.exists(F.field(xs, T.Folder{}, x)), F.exists(F.field(xs, T.Page{}, x)), xs, x, {==}, {==}, iv, e1, e2, e3)

def cnt_pj(xs: List<&2, T.Fact>) -> {Nat.is_ge(PN.cnt(xs), PN.cnt(P.proj(TF.TC(), xs))) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      PN.le_k(P.in_fact(TF.TC(), T.Fact{q, o, s, v}), q, o, s, v, t, P.proj(TF.TC(), t), cnt_pj(t))

# The node projection never counts more nodes than the state has facts.
def bd(+xs: List<&2, T.Fact>) -> {Nat.is_ge(List.length(&2, T.Fact, xs), PN.cnt(P.proj(TF.TC(), xs))) == True{} : Bool}:
  N.ge_trans(List.length(&2, T.Fact, xs), PN.cnt(xs), PN.cnt(P.proj(TF.TC(), xs)), PN.cnt_len(xs), cnt_pj(xs))

def s0b(b: Bool, -R: Nat, k: {Nat.is_eq(Bool.pick(Nat, b, 1n, R), 2n) == True{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.absurd_ft({True{} == False{} : Bool}, k)
    case False{}:
      {==}
