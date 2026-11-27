import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/space-directory.bend as Directory
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./facts-lib.bend as FL

def lfp(c: Bool, +h: Nat, -m: List<&2, T.Fact>, -S: List<&2, T.SpaceInfo>, +r: Nat, ih: {V.listed(Directory.ids(S), r) == True{} : Bool}) -> {V.listed(Directory.ids(List.filter.put(T.SpaceInfo, T.SpaceInfo{h, m}, S, c)), r) == True{} : Bool}:
  match c:
    case True{}:
      L.or_true_r2(Nat.is_eq(h, r), V.listed(Directory.ids(S), r), ih)
    case False{}:
      ih

def scan_hit(+r: Nat, +rest: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request, ok: {Tree.alive(xs, r) && Nat.is_eq(Tree.node_kind(xs, r), 2n) && V.visible(xs, req, r) == True{} : Bool}) -> {V.listed(Directory.ids(Directory.scan(r <> rest, xs, req)), r) == True{} : Bool}:
  %Equal.sym(Bool, Tree.alive(xs, r) && Nat.is_eq(Tree.node_kind(xs, r), 2n) && V.visible(xs, req, r), True{}, ok) : {V.listed(Directory.ids(List.filter.put(T.SpaceInfo, T.SpaceInfo{r, Bool.pick(List<&2, T.Fact>, V.signed_in(xs, req), Directory.managers(xs, xs, r), Nil{})}, Directory.scan(rest, xs, req), _)), r) == True{} : Bool}
  L.or_true_l(Nat.is_eq(r, r), V.listed(Directory.ids(Directory.scan(rest, xs, req)), r), N.is_eq_refl(r))

def scan_at(+h: Nat, +r: Nat, +rest: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request, ok: {Tree.alive(xs, r) && Nat.is_eq(Tree.node_kind(xs, r), 2n) && V.visible(xs, req, r) == True{} : Bool}, he: {Nat.is_eq(h, r) == True{} : Bool}) -> {V.listed(Directory.ids(Directory.scan(h <> rest, xs, req)), r) == True{} : Bool}:
  %Equal.sym(Nat, h, r, N.eq_of_is_eq(h, r, he)) : {V.listed(Directory.ids(Directory.scan(_ <> rest, xs, req)), r) == True{} : Bool}
  scan_hit(r, rest, xs, req, ok)

# A listed visible live space reaches the directory.
def listed_scan(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request, +r: Nat, inl: {V.listed(ids, r) == True{} : Bool}, +ok: {Tree.alive(xs, r) && Nat.is_eq(Tree.node_kind(xs, r), 2n) && V.visible(xs, req, r) == True{} : Bool}) -> {V.listed(Directory.ids(Directory.scan(ids, xs, req)), r) == True{} : Bool}:
  match ids:
    case Nil{}:
      L.absurd_ft({V.listed(Directory.ids(Nil{}), r) == True{} : Bool}, inl)
    case +h <> +rest:
      FL.or_elim(Nat.is_eq(h, r), V.listed(rest, r), {V.listed(Directory.ids(Directory.scan(h <> rest, xs, req)), r) == True{} : Bool}, inl, he => scan_at(h, r, rest, xs, req, ok, he), hl => lfp(Tree.alive(xs, h) && Nat.is_eq(Tree.node_kind(xs, h), 2n) && V.visible(xs, req, h), h, Bool.pick(List<&2, T.Fact>, V.signed_in(xs, req), Directory.managers(xs, xs, h), Nil{}), Directory.scan(rest, xs, req), r, listed_scan(rest, xs, req, r, hl, ok)))

def cand_hit(+q: T.Relation, +o: Nat, +r: Nat, +CT: List<&2, Nat>, +e: {Nat.is_eq(F.relation_code(q), 10n) && Nat.is_eq(o, r) == True{} : Bool}) -> {V.listed(List.filter.put(Nat, o, CT, Nat.is_ge(F.relation_code(q), 10n) && Nat.is_le(F.relation_code(q), 12n)), r) == True{} : Bool}:
  %Equal.sym(Nat, F.relation_code(q), 10n, N.eq_of_is_eq(F.relation_code(q), 10n, L.and_l(Nat.is_eq(F.relation_code(q), 10n), Nat.is_eq(o, r), e))) : {V.listed(List.filter.put(Nat, o, CT, Nat.is_ge(_, 10n) && Nat.is_le(_, 12n)), r) == True{} : Bool}
  L.or_true_l(Nat.is_eq(o, r), V.listed(CT, r), L.and_r(Nat.is_eq(F.relation_code(q), 10n), Nat.is_eq(o, r), e))

def lfn(K: Bool, +o: Nat, -CT: List<&2, Nat>, +r: Nat, ih: {V.listed(CT, r) == True{} : Bool}) -> {V.listed(List.filter.put(Nat, o, CT, K), r) == True{} : Bool}:
  match K:
    case True{}:
      L.or_true_r2(Nat.is_eq(o, r), V.listed(CT, r), ih)
    case False{}:
      ih

def cstep(c: Bool, -s: Nat, -FT: Maybe<&2, Nat>, -G: Type, e: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => FT)(Unit{})) == True{} : Bool}, hc: {c == True{} : Bool} -> G, ih: {F.exists(FT) == True{} : Bool} -> G) -> G:
  match c:
    case True{}:
      hc({==})
    case False{}:
      ih(e)

# A space id is among the content candidates.
def cand_of_space(scan: List<&2, T.Fact>, +r: Nat, e: {F.exists(F.field(scan, T.Space{}, r)) == True{} : Bool}) -> {V.listed(V.candidates(scan), r) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({V.listed(Nil{}, r) == True{} : Bool}, e)
    case T.Fact{+q, +o, +s, +v} <> +t:
      cstep(Nat.is_eq(F.relation_code(q), 10n) && Nat.is_eq(o, r), s, F.field(t, T.Space{}, r), {V.listed(V.candidates(T.Fact{q, o, s, v} <> t), r) == True{} : Bool}, e, hc => cand_hit(q, o, r, V.candidates(t), hc), hf => lfn(Nat.is_ge(F.relation_code(q), 10n) && Nat.is_le(F.relation_code(q), 12n), o, V.candidates(t), r, cand_of_space(t, r, hf)))

def ks2(a: Bool, b: Bool, c: Bool, e: {Nat.is_eq(Bool.pick(Nat, a, 2n, Bool.pick(Nat, b, 3n, Bool.pick(Nat, c, 4n, 0n))), 2n) == True{} : Bool}) -> {a == True{} : Bool}:
  match a b c:
    case True{} _ _:
      {==}
    case False{} True{} _:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case False{} False{} True{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case False{} False{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)

def space_of_kind(+xs: List<&2, T.Fact>, r: Nat, e: {Nat.is_eq(Tree.node_kind(xs, r), 2n) == True{} : Bool}) -> {F.exists(F.field(xs, T.Space{}, r)) == True{} : Bool}:
  match r:
    case 0n:
      L.absurd_ft({F.exists(F.field(xs, T.Space{}, 0n)) == True{} : Bool}, e)
    case 1n+(+q):
      ks2(F.exists(F.field(xs, T.Space{}, 1n+q)), F.exists(F.field(xs, T.Folder{}, 1n+q)), F.exists(F.field(xs, T.Page{}, 1n+q)), e)
