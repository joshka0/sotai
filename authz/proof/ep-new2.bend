import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/allocation.bend as A
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./has.bend as H
import ./ts-frame.bend as TF
import ./ni-lib.bend as NL
import ./ni-lib2.bend as NL2
import ./ni-lib3.bend as NL3
import ./ap-lib2.bend as AP2
import ./ph-cnt.bend as PN
import ./ph-main2.bend as PM
import ./lc-shape.bend as LS
import ./ep-lib.bend as EL
import ./ep-lib2.bend as EL2
import ./ep-add.bend as EA
import ./ep-new.bend as EN

def allr_pj(+n: Nat, +cs: List<&2, Nat>, xs: List<&2, T.Fact>, e: {NL.allr(n, xs) == True{} : Bool}) -> {NL.allr(n, P.proj(cs, xs)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      NL.allr_fp(n, h, P.proj(cs, t), P.in_fact(cs, h), L.and_l(NL.ok(n, h), NL.allr(n, t), e2), allr_pj(n, cs, t, L.and_r(NL.ok(n, h), NL.allr(n, t), e2)))

def fhb(b: Bool, +xs: List<&2, T.Fact>, +rel: T.Relation, +s: Nat, +v: Nat, eb: {F.has(xs, T.Fact{rel, A.next_id(xs), s, v}) == b : Bool}, +inr: {Sub.nat_member(NL.NC(), F.relation_code(rel)) == True{} : Bool}, +ni: {NL.NI(xs) == True{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.clash({True{} == False{} : Bool}, Nat.is_ge(A.next_id(xs), 1n+A.next_id(xs)), NL3.ont(P.in_fact(NL.NC(), T.Fact{rel, A.next_id(xs), s, v}), Nat.is_ge(A.next_id(xs), 1n+A.next_id(xs)), NL3.allr_mem(A.next_id(xs), xs, T.Fact{rel, A.next_id(xs), s, v}, ni, eb), inr), NL3.ge_succ(A.next_id(xs)))
    case False{}:
      {==}

# A fact about the next free id is not yet present.
def fh(+xs: List<&2, T.Fact>, +rel: T.Relation, +s: Nat, +v: Nat, +inr: {Sub.nat_member(NL.NC(), F.relation_code(rel)) == True{} : Bool}, +ni: {NL.NI(xs) == True{} : Bool}) -> {F.has(xs, T.Fact{rel, A.next_id(xs), s, v}) == False{} : Bool}:
  fhb(F.has(xs, T.Fact{rel, A.next_id(xs), s, v}), xs, rel, s, v, {==}, inr, ni)

def lift(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +rel: T.Relation, +p: Nat, +n13: {Nat.is_eq(F.relation_code(rel), 13n) == False{} : Bool}, +a: {NL.allr(A.next_id(xs), P.proj(TF.TC(), xs)) == True{} : Bool}, e: {EL.ep(scan, P.proj(TF.TC(), xs)) == True{} : Bool}) -> {EL.ep(scan, T.Fact{rel, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      Ox.and_true(EL.epok(T.Fact{rel, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), T.Fact{r, o, s, v}), EL.ep(t, T.Fact{rel, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs)), NL.om(Sub.nat_member(TF.TC(), F.relation_code(r)), Tree.alive_path(1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), P.proj(TF.TC(), xs), o), Tree.alive_path(2n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), T.Fact{rel, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), o), L.and_l(EL.epok(P.proj(TF.TC(), xs), T.Fact{r, o, s, v}), EL.ep(t, P.proj(TF.TC(), xs)), e2), x => AP2.ap_mono(1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), 2n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), T.Fact{rel, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), o, LS.ge_s(List.length(&2, T.Fact, P.proj(TF.TC(), xs))), EA.ap_add(1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), P.proj(TF.TC(), xs), rel, A.next_id(xs), p, n13, a, NL2.nid_ge1(xs), o, x))), lift(t, xs, rel, p, n13, a, L.and_r(EL.epok(P.proj(TF.TC(), xs), T.Fact{r, o, s, v}), EL.ep(t, P.proj(TF.TC(), xs)), e2)))

def tlr(-a: List<&2, T.Fact>, -b: List<&2, T.Fact>, -c: List<&2, T.Fact>, e1: {a == b : List<&2, T.Fact>}, e2: {b == c : List<&2, T.Fact>}) -> {a == c : List<&2, T.Fact>}:
  %e2 : {a == _ : List<&2, T.Fact>}
  e1


def tf(-a: Bool, -c: Bool, eq: {a == c : Bool}, e: {c == False{} : Bool}) -> {a == False{} : Bool}:
  %Equal.sym(Bool, a, c, eq) : {_ == False{} : Bool}
  e


def nn_Space(+xs: List<&2, T.Fact>, +p: Nat, +ni: {NL.NI(xs) == True{} : Bool}) -> {P.proj(TF.TC(), F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), p, 0n})) == T.Fact{T.Space{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs) : List<&2, T.Fact>}:
  %Equal.sym(List<&2, T.Fact>, F.remove(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), p, 0n}), F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), H.remove_absent(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), p, 0n}, tf(F.has(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), p, 0n}), F.has(xs, T.Fact{T.Space{}, A.next_id(xs), p, 0n}), H.has_put_other(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, T.Fact{T.Space{}, A.next_id(xs), p, 0n}, {==}, {==}), fh(xs, T.Space{}, p, 0n, {==}, ni)))) : {T.Fact{T.Space{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), _) == T.Fact{T.Space{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs) : List<&2, T.Fact>}
  %Equal.sym(List<&2, T.Fact>, P.proj(TF.TC(), F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n})), P.proj(TF.TC(), xs), P.proj_put_out(TF.TC(), xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, {==})) : {T.Fact{T.Space{}, A.next_id(xs), p, 0n} <> _ == T.Fact{T.Space{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs) : List<&2, T.Fact>}
  {==}


def nn_Folder(+xs: List<&2, T.Fact>, +p: Nat, +ni: {NL.NI(xs) == True{} : Bool}) -> {P.proj(TF.TC(), F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Folder{}, A.next_id(xs), p, 0n})) == T.Fact{T.Folder{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs) : List<&2, T.Fact>}:
  %Equal.sym(List<&2, T.Fact>, F.remove(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), H.remove_absent(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, tf(F.has(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), F.has(xs, T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), H.has_put_other(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, {==}, {==}), fh(xs, T.Folder{}, p, 0n, {==}, ni)))) : {T.Fact{T.Folder{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), _) == T.Fact{T.Folder{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs) : List<&2, T.Fact>}
  %Equal.sym(List<&2, T.Fact>, P.proj(TF.TC(), F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n})), P.proj(TF.TC(), xs), P.proj_put_out(TF.TC(), xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, {==})) : {T.Fact{T.Folder{}, A.next_id(xs), p, 0n} <> _ == T.Fact{T.Folder{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs) : List<&2, T.Fact>}
  {==}


def nn_Page(+xs: List<&2, T.Fact>, +p: Nat, +ni: {NL.NI(xs) == True{} : Bool}) -> {P.proj(TF.TC(), F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Page{}, A.next_id(xs), p, 0n})) == T.Fact{T.Page{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs) : List<&2, T.Fact>}:
  %Equal.sym(List<&2, T.Fact>, F.remove(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Page{}, A.next_id(xs), p, 0n}), F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), H.remove_absent(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Page{}, A.next_id(xs), p, 0n}, tf(F.has(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Page{}, A.next_id(xs), p, 0n}), F.has(xs, T.Fact{T.Page{}, A.next_id(xs), p, 0n}), H.has_put_other(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, T.Fact{T.Page{}, A.next_id(xs), p, 0n}, {==}, {==}), fh(xs, T.Page{}, p, 0n, {==}, ni)))) : {T.Fact{T.Page{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), _) == T.Fact{T.Page{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs) : List<&2, T.Fact>}
  %Equal.sym(List<&2, T.Fact>, P.proj(TF.TC(), F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n})), P.proj(TF.TC(), xs), P.proj_put_out(TF.TC(), xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, {==})) : {T.Fact{T.Page{}, A.next_id(xs), p, 0n} <> _ == T.Fact{T.Page{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs) : List<&2, T.Fact>}
  {==}


def nxp(+L0: List<&2, T.Fact>, +x: Nat, +p: Nat, +q: Nat, eq: {Tree.parent(L0, x) == p : Nat}, e: {Tree.alive_path(q, L0, p) == True{} : Bool}) -> {Tree.alive_path(q, L0, Tree.parent(L0, x)) == True{} : Bool}:
  %Equal.sym(Nat, Tree.parent(L0, x), p, eq) : {Tree.alive_path(q, L0, _) == True{} : Bool}
  e


# Creating a space keeps every chain finite.
def ep_Space(+xs: List<&2, T.Fact>, +ni: {NL.NI(xs) == True{} : Bool}, e: {EL.EP(xs) == True{} : Bool}) -> {EL.EP(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n})) == True{} : Bool}:
  +a = allr_pj(A.next_id(xs), TF.TC(), xs, ni)
  %Equal.sym(List<&2, T.Fact>, P.proj(TF.TC(), F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n})), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n} <> P.proj(TF.TC(), xs), nn_Space(xs, 0n, ni)) : {EL.ep(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), _) == True{} : Bool}
  Ox.and_true(EL.epok(T.Fact{T.Space{}, A.next_id(xs), 0n, 0n} <> P.proj(TF.TC(), xs), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), EL.ep(F.remove(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n} <> P.proj(TF.TC(), xs)), EN.apk(1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n} <> P.proj(TF.TC(), xs), A.next_id(xs), 2n, EN.kd_sp(P.proj(TF.TC(), xs), A.next_id(xs), 0n, EA.n0x(A.next_id(xs), NL2.nid_ge1(xs))), EL.tbn(xs, A.next_id(xs)), EA.n0x(A.next_id(xs), NL2.nid_ge1(xs)), {==}), EL.ep_rm(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, T.Fact{T.Space{}, A.next_id(xs), 0n, 0n} <> P.proj(TF.TC(), xs), EL.ep_put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, T.Fact{T.Space{}, A.next_id(xs), 0n, 0n} <> P.proj(TF.TC(), xs), {==}, lift(xs, xs, T.Space{}, 0n, {==}, a, e))))


# Creating a folder keeps every chain finite.
def ep_Folder(+xs: List<&2, T.Fact>, +p: Nat, +ni: {NL.NI(xs) == True{} : Bool}, e: {EL.EP(xs) == True{} : Bool}, alp: {Tree.alive(xs, p) == True{} : Bool}) -> {EL.EP(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Folder{}, A.next_id(xs), p, 0n})) == True{} : Bool}:
  +a = allr_pj(A.next_id(xs), TF.TC(), xs, ni)
  %Equal.sym(List<&2, T.Fact>, P.proj(TF.TC(), F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Folder{}, A.next_id(xs), p, 0n})), T.Fact{T.Folder{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), nn_Folder(xs, p, ni)) : {EL.ep(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), _) == True{} : Bool}
  Ox.and_true(EL.epok(T.Fact{T.Folder{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), EL.ep(F.remove(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), T.Fact{T.Folder{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs)), EN.apk(1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), T.Fact{T.Folder{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), A.next_id(xs), 3n, EN.kd_fo(P.proj(TF.TC(), xs), A.next_id(xs), p, EA.n0x(A.next_id(xs), NL2.nid_ge1(xs)), EN.fr_f(P.proj(TF.TC(), xs), T.Space{}, A.next_id(xs), {==}, a)), EL.tbn(xs, A.next_id(xs)), EA.n0x(A.next_id(xs), NL2.nid_ge1(xs)), nxp(T.Fact{T.Folder{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), A.next_id(xs), p, 1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), EN.pa_fo(P.proj(TF.TC(), xs), A.next_id(xs), p), EA.ap_add(1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), P.proj(TF.TC(), xs), T.Folder{}, A.next_id(xs), p, {==}, a, NL2.nid_ge1(xs), p, PM.ph(1n+List.length(&2, T.Fact, xs), List.length(&2, T.Fact, P.proj(TF.TC(), xs)), P.proj(TF.TC(), xs), p, PN.cnt_len(P.proj(TF.TC(), xs)), EL2.ap_N(1n+List.length(&2, T.Fact, xs), xs, p, alp))))), EL.ep_rm(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, T.Fact{T.Folder{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), EL.ep_put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, T.Fact{T.Folder{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), {==}, lift(xs, xs, T.Folder{}, p, {==}, a, e))))


# Creating a page keeps every chain finite.
def ep_Page(+xs: List<&2, T.Fact>, +p: Nat, +ni: {NL.NI(xs) == True{} : Bool}, e: {EL.EP(xs) == True{} : Bool}, alp: {Tree.alive(xs, p) == True{} : Bool}) -> {EL.EP(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Page{}, A.next_id(xs), p, 0n})) == True{} : Bool}:
  +a = allr_pj(A.next_id(xs), TF.TC(), xs, ni)
  %Equal.sym(List<&2, T.Fact>, P.proj(TF.TC(), F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Page{}, A.next_id(xs), p, 0n})), T.Fact{T.Page{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), nn_Page(xs, p, ni)) : {EL.ep(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Page{}, A.next_id(xs), p, 0n}), _) == True{} : Bool}
  Ox.and_true(EL.epok(T.Fact{T.Page{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), T.Fact{T.Page{}, A.next_id(xs), p, 0n}), EL.ep(F.remove(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Page{}, A.next_id(xs), p, 0n}), T.Fact{T.Page{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs)), EN.apk(1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), T.Fact{T.Page{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), A.next_id(xs), 4n, EN.kd_pg(P.proj(TF.TC(), xs), A.next_id(xs), p, EA.n0x(A.next_id(xs), NL2.nid_ge1(xs)), EN.fr_f(P.proj(TF.TC(), xs), T.Space{}, A.next_id(xs), {==}, a), EN.fr_f(P.proj(TF.TC(), xs), T.Folder{}, A.next_id(xs), {==}, a)), EL.tbn(xs, A.next_id(xs)), EA.n0x(A.next_id(xs), NL2.nid_ge1(xs)), nxp(T.Fact{T.Page{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), A.next_id(xs), p, 1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), EN.pa_pg(P.proj(TF.TC(), xs), A.next_id(xs), p, EN.fr_f(P.proj(TF.TC(), xs), T.Folder{}, A.next_id(xs), {==}, a)), EA.ap_add(1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), P.proj(TF.TC(), xs), T.Page{}, A.next_id(xs), p, {==}, a, NL2.nid_ge1(xs), p, PM.ph(1n+List.length(&2, T.Fact, xs), List.length(&2, T.Fact, P.proj(TF.TC(), xs)), P.proj(TF.TC(), xs), p, PN.cnt_len(P.proj(TF.TC(), xs)), EL2.ap_N(1n+List.length(&2, T.Fact, xs), xs, p, alp))))), EL.ep_rm(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Page{}, A.next_id(xs), p, 0n}, T.Fact{T.Page{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), EL.ep_put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, T.Fact{T.Page{}, A.next_id(xs), p, 0n} <> P.proj(TF.TC(), xs), {==}, lift(xs, xs, T.Page{}, p, {==}, a, e))))
