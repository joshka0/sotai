import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anon
import ../laws/move-progress.bend as MP
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ts-lib.bend as TS
import ./ad-lib.bend as AL
import ./lc-shape.bend as LS
import ./ph-cnt.bend as PN
import ./ph-main2.bend as PM
import ./ep-lib.bend as EL
import ./sa-pz.bend as SZ
import ./sa-ep.bend as SE
import ./sv-fr.bend as FR
import ./sv-bnd.bend as SB

def kt2(+A: List<&2, T.Fact>, +B: List<&2, T.Fact>, +x: Nat, eq: {Tree.node_kind(A, x) == Tree.node_kind(B, x) : Nat}, e: {Nat.is_ge(Tree.node_kind(B, x), 2n) == True{} : Bool}) -> {Nat.is_ge(Tree.node_kind(A, x), 2n) == True{} : Bool}:
  %Equal.sym(Nat, Tree.node_kind(A, x), Tree.node_kind(B, x), eq) : {Nat.is_ge(_, 2n) == True{} : Bool}
  e

def tex(+A: List<&2, T.Fact>, +B: List<&2, T.Fact>, +S: Nat, eq: {F.field(A, T.Space{}, S) == F.field(B, T.Space{}, S) : Maybe<&2, Nat>}, e: {F.exists(F.field(B, T.Space{}, S)) == True{} : Bool}) -> {F.exists(F.field(A, T.Space{}, S)) == True{} : Bool}:
  %Equal.sym(Maybe<&2, Nat>, F.field(A, T.Space{}, S), F.field(B, T.Space{}, S), eq) : {F.exists(_) == True{} : Bool}
  e

def tln(-a: Nat, -b: Nat, -c: Nat, eq: {a == b : Nat}, e: {Nat.is_ge(a, c) == True{} : Bool}) -> {Nat.is_ge(b, c) == True{} : Bool}:
  %eq : {Nat.is_ge(_, c) == True{} : Bool}
  e

def ebx_of(+xs: List<&2, T.Fact>, +x: Nat, +ep1: {EL.EP(xs) == True{} : Bool}, +kx: {Nat.is_ge(Tree.node_kind(xs, x), 2n) == True{} : Bool}) -> {Tree.alive_path(1n+PN.cnt(P.proj(TF.TC(), xs)), P.proj(TF.TC(), xs), x) == True{} : Bool}:
  PM.ph(1n+List.length(&2, T.Fact, xs), PN.cnt(P.proj(TF.TC(), xs)), P.proj(TF.TC(), xs), x, LS.ge_refl(PN.cnt(P.proj(TF.TC(), xs))), SE.ep_at(xs, x, ep1, kx))

def eax_of(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +x: Nat, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +ep2: {EL.EP(F.set_field(xs, rel, root, d, 0n)) == True{} : Bool}, +kx: {Nat.is_ge(Tree.node_kind(xs, x), 2n) == True{} : Bool}) -> {Tree.alive_path(1n+PN.cnt(P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n))), P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), x) == True{} : Bool}:
  PM.ph(1n+List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)), PN.cnt(P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n))), P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), x, LS.ge_refl(PN.cnt(P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)))), SE.ep_at(F.set_field(xs, rel, root, d, 0n), x, ep2, kt2(F.set_field(xs, rel, root, d, 0n), xs, x, FR.kd_all(xs, rel, root, d, x, kr0), kx)))

def adb_of(+xs: List<&2, T.Fact>, +S: Nat, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}) -> {Nat.is_ge(1n+List.length(&2, T.Fact, xs), 1n+(1n+PN.cnt(P.proj(TF.TC(), xs)))) == True{} : Bool}:
  N.ge_trans(List.length(&2, T.Fact, xs), 1n+PN.cnt(xs), 1n+PN.cnt(P.proj(TF.TC(), xs)), SB.lsp(xs, S, sx), SZ.cnt_pj(xs))

def ada_of(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +ln: {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}) -> {Nat.is_ge(1n+List.length(&2, T.Fact, xs), 1n+(1n+PN.cnt(P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n))))) == True{} : Bool}:
  N.ge_trans(List.length(&2, T.Fact, xs), 1n+PN.cnt(F.set_field(xs, rel, root, d, 0n)), 1n+PN.cnt(P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n))), tln(List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)), List.length(&2, T.Fact, xs), 1n+PN.cnt(F.set_field(xs, rel, root, d, 0n)), ln, SB.lsp(F.set_field(xs, rel, root, d, 0n), S, tex(F.set_field(xs, rel, root, d, 0n), xs, S, FR.fd_any(xs, rel, root, d, T.Space{}, S, FR.nc(rel, 10n, kr, {==}, {==}), FR.ncr(rel, 10n, kr, {==}, {==})), sx))), SZ.cnt_pj(F.set_field(xs, rel, root, d, 0n)))
