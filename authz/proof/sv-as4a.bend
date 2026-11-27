import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anon
import ../kernel/views.bend as V
import ../laws/move-progress.bend as MP
import ./logic.bend as L
import ./ts-lib.bend as TS
import ./ep-lib.bend as EL
import ./sv-fr.bend as FR
import ./sv-nx2.bend as NX2
import ./sv-as1.bend as AS1
import ./sv-as2.bend as AS2
import ./sv-as3.bend as AS3

def laq(E: Bool, -A1: Bool, -B1: Bool, -C1: Bool, -D1: Bool, -D2: Bool, f: {E == True{} : Bool} -> {D1 == D2 : Bool}) -> {(((E && A1) && B1) && C1) && D1 == (((E && A1) && B1) && C1) && D2 : Bool}:
  match E:
    case True{}:
      %Equal.sym(Bool, D1, D2, f({==})) : {((A1 && B1) && C1) && _ == ((A1 && B1) && C1) && D2 : Bool}
      {==}
    case False{}:
      {==}

# A move keeps every share-link grant.
def la_eq(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +now: Nat, link: Maybe<&2, Nat>, +x: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +ep1: {EL.EP(xs) == True{} : Bool}, +ep2: {EL.EP(F.set_field(xs, rel, root, d, 0n)) == True{} : Bool}, +ln: {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}) -> {Anon.link_access(F.set_field(xs, rel, root, d, 0n), now, link, x) == Anon.link_access(xs, now, link, x) : Bool}:
  match link:
    case None{}:
      {==}
    case Some{+l}:
      %Equal.sym(Maybe<&2, Nat>, F.field(F.set_field(xs, rel, root, d, 0n), T.LinkTarget{}, l), F.field(xs, T.LinkTarget{}, l), FR.fd_any(xs, rel, root, d, T.LinkTarget{}, l, FR.nc(rel, 23n, kr, {==}, {==}), FR.ncr(rel, 23n, kr, {==}, {==}))) : {((((F.exists(_) && Bool.not(F.flag(F.set_field(xs, rel, root, d, 0n), T.LinkRevoked{}, l))) && Nat.is_ge(Anon.link_creator_role(F.set_field(xs, rel, root, d, 0n), l, F.number(_)), T.editor())) && Anon.unexpired(F.field(F.set_field(xs, rel, root, d, 0n), T.LinkExpiry{}, l), now)) && Anon.link_path(1n+List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)), F.set_field(xs, rel, root, d, 0n), F.number(_), x)) == Anon.link_access(xs, now, Some{l}, x) : Bool}
      %Equal.sym(Bool, F.flag(F.set_field(xs, rel, root, d, 0n), T.LinkRevoked{}, l), F.flag(xs, T.LinkRevoked{}, l), FR.hs_off(xs, rel, root, d, T.LinkRevoked{}, l, 0n, 0n, FR.nc(rel, 26n, kr, {==}, {==}), FR.ncr(rel, 26n, kr, {==}, {==}))) : {((((F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(_)) && Nat.is_ge(Anon.link_creator_role(F.set_field(xs, rel, root, d, 0n), l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor())) && Anon.unexpired(F.field(F.set_field(xs, rel, root, d, 0n), T.LinkExpiry{}, l), now)) && Anon.link_path(1n+List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)), F.set_field(xs, rel, root, d, 0n), F.number(F.field(xs, T.LinkTarget{}, l)), x)) == Anon.link_access(xs, now, Some{l}, x) : Bool}
      %Equal.sym(Nat, Anon.link_creator_role(F.set_field(xs, rel, root, d, 0n), l, F.number(F.field(xs, T.LinkTarget{}, l))), Anon.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), AS3.lc_eq(xs, rel, root, d, S, l, F.number(F.field(xs, T.LinkTarget{}, l)), kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx)) : {((((F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l))) && Nat.is_ge(_, T.editor())) && Anon.unexpired(F.field(F.set_field(xs, rel, root, d, 0n), T.LinkExpiry{}, l), now)) && Anon.link_path(1n+List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)), F.set_field(xs, rel, root, d, 0n), F.number(F.field(xs, T.LinkTarget{}, l)), x)) == Anon.link_access(xs, now, Some{l}, x) : Bool}
      %Equal.sym(Maybe<&2, Nat>, F.field(F.set_field(xs, rel, root, d, 0n), T.LinkExpiry{}, l), F.field(xs, T.LinkExpiry{}, l), FR.fd_any(xs, rel, root, d, T.LinkExpiry{}, l, FR.nc(rel, 25n, kr, {==}, {==}), FR.ncr(rel, 25n, kr, {==}, {==}))) : {((((F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l))) && Nat.is_ge(Anon.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor())) && Anon.unexpired(_, now)) && Anon.link_path(1n+List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)), F.set_field(xs, rel, root, d, 0n), F.number(F.field(xs, T.LinkTarget{}, l)), x)) == Anon.link_access(xs, now, Some{l}, x) : Bool}
      %Equal.sym(Nat, List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)), List.length(&2, T.Fact, xs), ln) : {((((F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l))) && Nat.is_ge(Anon.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor())) && Anon.unexpired(F.field(xs, T.LinkExpiry{}, l), now)) && Anon.link_path(1n+_, F.set_field(xs, rel, root, d, 0n), F.number(F.field(xs, T.LinkTarget{}, l)), x)) == Anon.link_access(xs, now, Some{l}, x) : Bool}
      laq(F.exists(F.field(xs, T.LinkTarget{}, l)), Bool.not(F.flag(xs, T.LinkRevoked{}, l)), Nat.is_ge(Anon.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor()), Anon.unexpired(F.field(xs, T.LinkExpiry{}, l), now), Anon.link_path(1n+List.length(&2, T.Fact, xs), F.set_field(xs, rel, root, d, 0n), F.number(F.field(xs, T.LinkTarget{}, l)), x), Anon.link_path(1n+List.length(&2, T.Fact, xs), xs, F.number(F.field(xs, T.LinkTarget{}, l)), x), e => AS2.lnk_eq(xs, rel, root, d, S, F.number(F.field(xs, T.LinkTarget{}, l)), x, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx, NX2.nx_t(xs, xs, S, root, d, l, nt, e)))
