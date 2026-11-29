import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./has.bend as H
import ./ts-lib.bend as TS
import ./ts-frame.bend as TF

# Every node's parent chain ends, ignoring tombstones.
def epok(+N0: List<&2, T.Fact>, h: T.Fact) -> Bool:
  match h:
    case T.Fact{+r, +o, s, v}:
      Bool.not(Sub.nat_member(TF.TC(), F.relation_code(r))) || Tree.alive_path(1n+List.length(&2, T.Fact, N0), N0, o)

def ep(scan: List<&2, T.Fact>, +N0: List<&2, T.Fact>) -> Bool:
  match scan:
    case Nil{}:
      True{}
    case +h <> t:
      epok(N0, h) && ep(t, N0)

def EP(+xs: List<&2, T.Fact>) -> Bool:
  ep(xs, P.proj(TF.TC(), xs))

def ep_fp(+N0: List<&2, T.Fact>, +h: T.Fact, -D: List<&2, T.Fact>, K: Bool, eh: {epok(N0, h) == True{} : Bool}, ed: {ep(D, N0) == True{} : Bool}) -> {ep(List.filter.put(T.Fact, h, D, K), N0) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(epok(N0, h), ep(D, N0), eh, ed)
    case False{}:
      ed

def ep_rm(xs: List<&2, T.Fact>, +g: T.Fact, +N0: List<&2, T.Fact>, e: {ep(xs, N0) == True{} : Bool}) -> {ep(F.remove(xs, g), N0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      ep_fp(N0, h, F.remove(t, g), Bool.not(F.fact_eq(h, g)), L.and_l(epok(N0, h), ep(t, N0), e2), ep_rm(t, g, N0, L.and_r(epok(N0, h), ep(t, N0), e2)))

def ep_df(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +N0: List<&2, T.Fact>, e: {ep(xs, N0) == True{} : Bool}) -> {ep(F.drop_field(xs, rel, id), N0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      ep_fp(N0, T.Fact{r, o, s, v}, F.drop_field(t, rel, id), Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, id)), L.and_l(epok(N0, T.Fact{r, o, s, v}), ep(t, N0), e2), ep_df(t, rel, id, N0, L.and_r(epok(N0, T.Fact{r, o, s, v}), ep(t, N0), e2)))

def ep_put(+xs: List<&2, T.Fact>, +f: T.Fact, +N0: List<&2, T.Fact>, ef: {epok(N0, f) == True{} : Bool}, +e: {ep(xs, N0) == True{} : Bool}) -> {ep(F.put(xs, f), N0) == True{} : Bool}:
  Ox.and_true(epok(N0, f), ep(F.remove(xs, f), N0), ef, ep_rm(xs, f, N0, e))

def fdn(+xs: List<&2, T.Fact>, +rel: T.Relation, +x: Nat, +inr: {Sub.nat_member(TF.TC(), F.relation_code(rel)) == True{} : Bool}) -> {F.field(P.proj(TF.TC(), xs), rel, x) == F.field(xs, rel, x) : Maybe<&2, Nat>}:
  TS.field_proj(TF.TC(), xs, rel, x, inr)

def kdn(+xs: List<&2, T.Fact>, +x: Nat) -> {Tree.node_kind(P.proj(TF.TC(), xs), x) == Tree.node_kind(xs, x) : Nat}:
  %Equal.sym(Maybe<&2, Nat>, F.field(P.proj(TF.TC(), xs), T.Space{}, x), F.field(xs, T.Space{}, x), fdn(xs, T.Space{}, x, {==})) : {Bool.pick(Nat, Nat.is_eq(x, 0n), 1n, Bool.pick(Nat, F.exists(_), 2n, Bool.pick(Nat, F.exists(F.field(P.proj(TF.TC(), xs), T.Folder{}, x)), 3n, Bool.pick(Nat, F.exists(F.field(P.proj(TF.TC(), xs), T.Page{}, x)), 4n, 0n)))) == Tree.node_kind(xs, x) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(P.proj(TF.TC(), xs), T.Folder{}, x), F.field(xs, T.Folder{}, x), fdn(xs, T.Folder{}, x, {==})) : {Bool.pick(Nat, Nat.is_eq(x, 0n), 1n, Bool.pick(Nat, F.exists(F.field(xs, T.Space{}, x)), 2n, Bool.pick(Nat, F.exists(_), 3n, Bool.pick(Nat, F.exists(F.field(P.proj(TF.TC(), xs), T.Page{}, x)), 4n, 0n)))) == Tree.node_kind(xs, x) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(P.proj(TF.TC(), xs), T.Page{}, x), F.field(xs, T.Page{}, x), fdn(xs, T.Page{}, x, {==})) : {Bool.pick(Nat, Nat.is_eq(x, 0n), 1n, Bool.pick(Nat, F.exists(F.field(xs, T.Space{}, x)), 2n, Bool.pick(Nat, F.exists(F.field(xs, T.Folder{}, x)), 3n, Bool.pick(Nat, F.exists(_), 4n, 0n)))) == Tree.node_kind(xs, x) : Nat}
  {==}

def pan(+xs: List<&2, T.Fact>, +x: Nat) -> {Tree.parent(P.proj(TF.TC(), xs), x) == Tree.parent(xs, x) : Nat}:
  %Equal.sym(Maybe<&2, Nat>, F.field(P.proj(TF.TC(), xs), T.Folder{}, x), F.field(xs, T.Folder{}, x), fdn(xs, T.Folder{}, x, {==})) : {F.number(Bool.pick(Maybe<&2, Nat>, F.exists(_), _, F.field(P.proj(TF.TC(), xs), T.Page{}, x))) == Tree.parent(xs, x) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(P.proj(TF.TC(), xs), T.Page{}, x), F.field(xs, T.Page{}, x), fdn(xs, T.Page{}, x, {==})) : {F.number(Bool.pick(Maybe<&2, Nat>, F.exists(F.field(xs, T.Folder{}, x)), F.field(xs, T.Folder{}, x), _)) == Tree.parent(xs, x) : Nat}
  {==}

# The node projection has no tombstones.
def tbn(+xs: List<&2, T.Fact>, +x: Nat) -> {F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, x, 0n, 0n}) == False{} : Bool}:
  %Equal.sym(Bool, F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, x, 0n, 0n}), F.has(xs, T.Fact{T.Tombstone{}, x, 0n, 0n}) && P.in_fact(TF.TC(), T.Fact{T.Tombstone{}, x, 0n, 0n}), P.has_proj(TF.TC(), xs, T.Fact{T.Tombstone{}, x, 0n, 0n})) : {_ == False{} : Bool}
  L.and_false_r(F.has(xs, T.Fact{T.Tombstone{}, x, 0n, 0n}), False{}, {==})
