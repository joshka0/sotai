import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./rc-inh.bend as RI
import ./ad-lib.bend as AL
import ./ph-cnt.bend as PN
import ./sv-op.bend as OP

def cs10(-a: Nat, e: {a == 10n : Nat}) -> {Nat.is_eq(a, 11n) || Nat.is_eq(a, 12n) == False{} : Bool}:
  %Equal.sym(Nat, a, 10n, e) : {Nat.is_eq(_, 11n) || Nat.is_eq(_, 12n) == False{} : Bool}
  {==}

def lsk(k: Bool, +a: Nat, +b: Nat, e: {Nat.is_ge(a, 1n+b) == True{} : Bool}) -> {Nat.is_ge(1n+a, 1n+(Bool.pick(Nat, k, 1n, 0n) + b : Nat)) == True{} : Bool}:
  match k:
    case True{}:
      e
    case False{}:
      N.ge_trans(a, 1n+b, b, e, RI.ge_s1(b))

def lsb(c: Bool, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +S: Nat, ec: {Nat.is_eq(F.relation_code(r), 10n) && Nat.is_eq(o, S) == c : Bool}, ex: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, T.Space{}, S))(Unit{})) == True{} : Bool}, ih: {F.exists(F.field(t, T.Space{}, S)) == True{} : Bool} -> {Nat.is_ge(List.length(&2, T.Fact, t), 1n+PN.cnt(t)) == True{} : Bool}) -> {Nat.is_ge(1n+List.length(&2, T.Fact, t), 1n+(Bool.pick(Nat, Nat.is_eq(F.relation_code(r), 11n) || Nat.is_eq(F.relation_code(r), 12n), 1n, 0n) + PN.cnt(t) : Nat)) == True{} : Bool}:
  match c:
    case True{}:
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 11n) || Nat.is_eq(F.relation_code(r), 12n), False{}, cs10(F.relation_code(r), N.eq_of_is_eq(F.relation_code(r), 10n, L.and_l(Nat.is_eq(F.relation_code(r), 10n), Nat.is_eq(o, S), ec)))) : {Nat.is_ge(1n+List.length(&2, T.Fact, t), 1n+(Bool.pick(Nat, _, 1n, 0n) + PN.cnt(t) : Nat)) == True{} : Bool}
      PN.cnt_len(t)
    case False{}:
      lsk(Nat.is_eq(F.relation_code(r), 11n) || Nat.is_eq(F.relation_code(r), 12n), List.length(&2, T.Fact, t), PN.cnt(t), ih(ex))

# A space fact is never counted among folders and pages.
def lsp(xs: List<&2, T.Fact>, +S: Nat, ex: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}) -> {Nat.is_ge(List.length(&2, T.Fact, xs), 1n+PN.cnt(xs)) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({Nat.is_ge(0n, 1n+PN.cnt(Nil{})) == True{} : Bool}, ex)
    case T.Fact{+r, +o, +s, +v} <> +t:
      lsb(Nat.is_eq(F.relation_code(r), 10n) && Nat.is_eq(o, S), r, o, s, v, t, S, {==}, ex, x => lsp(t, S, x))

def nex(m: Maybe<&2, Nat>, e: {Nat.is_eq(F.number(m), 0n) == False{} : Bool}) -> {F.exists(m) == True{} : Bool}:
  match m:
    case None{}:
      L.absurd({F.exists(None{}) == True{} : Bool}, e)
    case Some{+w}:
      {==}

def kpb(b1: Bool, b2: Bool, b3: Bool, b4: Bool, -F3: Maybe<&2, Nat>, F4: Maybe<&2, Nat>, e1: {b1 == False{} : Bool}, ep: {Nat.is_eq(F.number(Bool.pick(Maybe<&2, Nat>, b3, F3, F4)), 0n) == False{} : Bool}, e4: {F.exists(F4) == b4 : Bool}) -> {Nat.is_ge(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 2n) == True{} : Bool}:
  match b1 b2 b3 b4:
    case True{} _ _ _:
      L.absurd({Nat.is_ge(1n, 2n) == True{} : Bool}, e1)
    case False{} True{} _ _:
      {==}
    case False{} False{} True{} _:
      {==}
    case False{} False{} False{} True{}:
      {==}
    case False{} False{} False{} False{}:
      L.clash({Nat.is_ge(0n, 2n) == True{} : Bool}, F.exists(F4), nex(F4, ep), e4)

# A nonzero node with a nonzero parent is a content node.
def kp2(+xs: List<&2, T.Fact>, +x: Nat, n0: {Nat.is_eq(x, 0n) == False{} : Bool}, np: {Nat.is_eq(Tree.parent(xs, x), 0n) == False{} : Bool}) -> {Nat.is_ge(Tree.node_kind(xs, x), 2n) == True{} : Bool}:
  kpb(Nat.is_eq(x, 0n), F.exists(F.field(xs, T.Space{}, x)), F.exists(F.field(xs, T.Folder{}, x)), F.exists(F.field(xs, T.Page{}, x)), F.field(xs, T.Folder{}, x), F.field(xs, T.Page{}, x), n0, np, {==})

def tz(+p: Nat, +xs: List<&2, T.Fact>, +root: Nat, -y: Nat, e: {y == 0n : Nat}, nz: {Nat.is_eq(root, 0n) == False{} : Bool}) -> {Tree.ancestor(p, xs, root, y) == False{} : Bool}:
  %Equal.sym(Nat, y, 0n, e) : {Tree.ancestor(p, xs, root, _) == False{} : Bool}
  AL.az(p, xs, root, nz)

def pnb(b: Bool, +p: Nat, +xs: List<&2, T.Fact>, +root: Nat, +x: Nat, eb: {Nat.is_eq(Tree.parent(xs, x), 0n) == b : Bool}, +nz: {Nat.is_eq(root, 0n) == False{} : Bool}, e: {Tree.ancestor(p, xs, root, Tree.parent(xs, x)) == True{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.clash({True{} == False{} : Bool}, Tree.ancestor(p, xs, root, Tree.parent(xs, x)), e, tz(p, xs, root, Tree.parent(xs, x), N.eq_of_is_eq(Tree.parent(xs, x), 0n, eb), nz))
    case False{}:
      {==}

def bkb(b: Bool, +p: Nat, +xs: List<&2, T.Fact>, +root: Nat, +x: Nat, eb: {Nat.is_eq(root, x) == b : Bool}, e: {b || Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(p, xs, root, Tree.parent(xs, x)))(Unit{}) == True{} : Bool}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +nz: {Nat.is_eq(root, 0n) == False{} : Bool}) -> {Nat.is_ge(Tree.node_kind(xs, x), 2n) == True{} : Bool}:
  match b:
    case True{}:
      %N.eq_of_is_eq(root, x, eb) : {Nat.is_ge(Tree.node_kind(xs, _), 2n) == True{} : Bool}
      N.ge_trans(Tree.node_kind(xs, root), 3n, 2n, rk, {==})
    case False{}:
      +e2 = e
      kp2(xs, x, OP.pkt(Nat.is_eq(x, 0n), Tree.ancestor(p, xs, root, Tree.parent(xs, x)), e2), pnb(Nat.is_eq(Tree.parent(xs, x), 0n), p, xs, root, x, {==}, nz, OP.pkx(Nat.is_eq(x, 0n), Tree.ancestor(p, xs, root, Tree.parent(xs, x)), e2)))

# Every node beneath a folder or page is a content node.
def bk(f: Nat, +xs: List<&2, T.Fact>, +root: Nat, +x: Nat, e: {Tree.ancestor(f, xs, root, x) == True{} : Bool}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +nz: {Nat.is_eq(root, 0n) == False{} : Bool}) -> {Nat.is_ge(Tree.node_kind(xs, x), 2n) == True{} : Bool}:
  match f:
    case 0n:
      L.absurd_ft({Nat.is_ge(Tree.node_kind(xs, x), 2n) == True{} : Bool}, e)
    case 1n+(+p):
      bkb(Nat.is_eq(root, x), p, xs, root, x, {==}, e, rk, nz)
