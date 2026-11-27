import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./cu-lib.bend as CL
import ./cu-lib2.bend as CL2
import ./cu-gone.bend as CG

def dib(s: Bool, K: Bool, +r: T.Relation, +o: Nat, +sb: Nat, +v: Nat, +t2: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +inr: {CL.rg(rel) == True{} : Bool}, es: {F.same_relation(r, rel) == s : Bool}, eK: {CL.rg(r) == K : Bool}, nl: {V.listed(List.filter.put(Nat, o, V.candidates(t2), K), root) == False{} : Bool}, ih: {F.drop_field(t2, rel, root) == t2 : List<&2, T.Fact>}) -> {List.filter.put(T.Fact, T.Fact{r, o, sb, v}, F.drop_field(t2, rel, root), Bool.not(s && Nat.is_eq(o, root))) == T.Fact{r, o, sb, v} <> t2 : List<&2, T.Fact>}:
  match s K:
    case True{} True{}:
      %Equal.sym(Bool, Nat.is_eq(o, root), False{}, L.or_false_l(Nat.is_eq(o, root), V.listed(V.candidates(t2), root), nl)) : {List.filter.put(T.Fact, T.Fact{r, o, sb, v}, F.drop_field(t2, rel, root), Bool.not(True{} && _)) == T.Fact{r, o, sb, v} <> t2 : List<&2, T.Fact>}
      %Equal.sym(List<&2, T.Fact>, F.drop_field(t2, rel, root), t2, ih) : {T.Fact{r, o, sb, v} <> _ == T.Fact{r, o, sb, v} <> t2 : List<&2, T.Fact>}
      {==}
    case True{} False{}:
      L.clash({List.filter.put(T.Fact, T.Fact{r, o, sb, v}, F.drop_field(t2, rel, root), Bool.not(True{} && Nat.is_eq(o, root))) == T.Fact{r, o, sb, v} <> t2 : List<&2, T.Fact>}, CL.rg(r), CL2.rg_eq(r, rel, es, inr), eK)
    case False{} _:
      %Equal.sym(List<&2, T.Fact>, F.drop_field(t2, rel, root), t2, ih) : {T.Fact{r, o, sb, v} <> _ == T.Fact{r, o, sb, v} <> t2 : List<&2, T.Fact>}
      {==}

# Dropping an absent field changes nothing.
def df_id(t: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +inr: {CL.rg(rel) == True{} : Bool}, nl: {V.listed(V.candidates(t), root) == False{} : Bool}) -> {F.drop_field(t, rel, root) == t : List<&2, T.Fact>}:
  match t:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t2:
      +nl2 = nl
      dib(F.same_relation(r, rel), CL.rg(r), r, o, s, v, t2, rel, root, inr, {==}, {==}, nl2, df_id(t2, rel, root, inr, CL.nl_drop(o, V.candidates(t2), CL.rg(r), root, nl2)))

def tnl(+C: List<&2, Nat>, -o: Nat, -root: Nat, e: {o == root : Nat}, nl: {V.listed(C, o) == False{} : Bool}) -> {V.listed(C, root) == False{} : Bool}:
  %e : {V.listed(C, _) == False{} : Bool}
  nl

def lnb(c: Bool, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +inr: {CL.rg(rel) == True{} : Bool}, ec: {Nat.is_eq(F.relation_code(r), F.relation_code(rel)) && Nat.is_eq(o, root) == c : Bool}, ex: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, rel, root))(Unit{})) == True{} : Bool}, u: {S.unique_ids(List.filter.put(Nat, o, V.candidates(t), CL.rg(r))) == True{} : Bool}, ih: {F.exists(F.field(t, rel, root)) == True{} : Bool} -> {List.length(&2, T.Fact, t) == 1n+List.length(&2, T.Fact, F.drop_field(t, rel, root)) : Nat}) -> {1n+List.length(&2, T.Fact, t) == 1n+List.length(&2, T.Fact, List.filter.put(T.Fact, T.Fact{r, o, s, v}, F.drop_field(t, rel, root), Bool.not(c))) : Nat}:
  match c:
    case True{}:
      +ec2 = ec
      %Equal.sym(List<&2, T.Fact>, F.drop_field(t, rel, root), t, df_id(t, rel, root, inr, tnl(V.candidates(t), o, root, N.eq_of_is_eq(o, root, L.and_r(Nat.is_eq(F.relation_code(r), F.relation_code(rel)), Nat.is_eq(o, root), ec2)), CG.hd(o, V.candidates(t), CL.rg(r), CL2.rg_eq(r, rel, L.and_l(Nat.is_eq(F.relation_code(r), F.relation_code(rel)), Nat.is_eq(o, root), ec2), inr), u)))) : {1n+List.length(&2, T.Fact, t) == 1n+List.length(&2, T.Fact, _) : Nat}
      {==}
    case False{}:
      %Equal.sym(Nat, List.length(&2, T.Fact, t), 1n+List.length(&2, T.Fact, F.drop_field(t, rel, root)), ih(ex)) : {1n+_ == 1n+(1n+List.length(&2, T.Fact, F.drop_field(t, rel, root))) : Nat}
      {==}

# A unique folder or page fact is the only fact a move replaces.
def ln_df(xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +inr: {CL.rg(rel) == True{} : Bool}, u: {S.unique_ids(V.candidates(xs)) == True{} : Bool}, ex: {F.exists(F.field(xs, rel, root)) == True{} : Bool}) -> {List.length(&2, T.Fact, xs) == 1n+List.length(&2, T.Fact, F.drop_field(xs, rel, root)) : Nat}:
  match xs:
    case Nil{}:
      L.absurd_ft({0n == 1n+List.length(&2, T.Fact, F.drop_field(Nil{}, rel, root)) : Nat}, ex)
    case T.Fact{+r, +o, +s, +v} <> +t:
      +u2 = u
      lnb(Nat.is_eq(F.relation_code(r), F.relation_code(rel)) && Nat.is_eq(o, root), r, o, s, v, t, rel, root, inr, {==}, ex, u2, x => ln_df(t, rel, root, inr, CL.un_drop(o, V.candidates(t), CL.rg(r), u2), x))

# A move keeps the number of facts.
def ln_eq(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +inr: {CL.rg(rel) == True{} : Bool}, u: {S.unique_ids(V.candidates(xs)) == True{} : Bool}, ex: {F.exists(F.field(xs, rel, root)) == True{} : Bool}) -> {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}:
  Equal.sym(Nat, List.length(&2, T.Fact, xs), 1n+List.length(&2, T.Fact, F.drop_field(xs, rel, root)), ln_df(xs, rel, root, inr, u, ex))
