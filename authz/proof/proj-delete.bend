import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./outcomes.bend as O

def O_or6(-a: Bool, -b: Bool, -c: Bool, -d: Bool, -e1: Bool, -f: Bool, ea: {a == False{} : Bool}, eb: {b == False{} : Bool}, ec: {c == False{} : Bool}, ed: {d == False{} : Bool}, ee: {e1 == False{} : Bool}, ef: {f == False{} : Bool}) -> {a || b || c || d || e1 || f == False{} : Bool}:
  %Equal.sym(Bool, a, False{}, ea) : {_ || b || c || d || e1 || f == False{} : Bool}
  %Equal.sym(Bool, b, False{}, eb) : {False{} || _ || c || d || e1 || f == False{} : Bool}
  %Equal.sym(Bool, c, False{}, ec) : {False{} || False{} || _ || d || e1 || f == False{} : Bool}
  %Equal.sym(Bool, d, False{}, ed) : {False{} || False{} || False{} || _ || e1 || f == False{} : Bool}
  %Equal.sym(Bool, e1, False{}, ee) : {False{} || False{} || False{} || False{} || _ || f == False{} : Bool}
  ef

def or6f(-a: Bool, -b: Bool, -c: Bool, -d: Bool, -e1: Bool, -f: Bool, ea: {a == False{} : Bool}, eb: {b == False{} : Bool}, ec: {c == False{} : Bool}, ed: {d == False{} : Bool}, ee: {e1 == False{} : Bool}, ef: {f == False{} : Bool}) -> {a || b || c || d || e1 || f == False{} : Bool}:
  O_or6(a, b, c, d, e1, f, ea, eb, ec, ed, ee, ef)

def rp_false(+codes: List<&2, Nat>, +r: T.Relation, +e: {Sub.nat_member(codes, F.relation_code(r)) == True{} : Bool}, +n14: {Sub.nat_member(codes, 14n) == False{} : Bool}, +n15: {Sub.nat_member(codes, 15n) == False{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}, +n16: {Sub.nat_member(codes, 16n) == False{} : Bool}, +n28: {Sub.nat_member(codes, 28n) == False{} : Bool}, +n17: {Sub.nat_member(codes, 17n) == False{} : Bool}, +n35: {Sub.nat_member(codes, 35n) == False{} : Bool}) -> {M.resource_policy(r) == False{} : Bool}:
  O.or_false(F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.GrantAgent{}) || F.same_relation(r, T.Restricted{}) || F.same_relation(r, T.RestrictGrant{}) || F.same_relation(r, T.Published{}), F.same_relation(r, T.FolderCreator{}), or6f(F.same_relation(r, T.GrantUser{}), F.same_relation(r, T.GrantGroup{}), F.same_relation(r, T.GrantAgent{}), F.same_relation(r, T.Restricted{}), F.same_relation(r, T.RestrictGrant{}), F.same_relation(r, T.Published{}), P.out_ne(codes, r, T.GrantUser{}, e, n14), P.out_ne(codes, r, T.GrantGroup{}, e, n15), P.out_ne(codes, r, T.GrantAgent{}, e, n27), P.out_ne(codes, r, T.Restricted{}, e, n16), P.out_ne(codes, r, T.RestrictGrant{}, e, n28), P.out_ne(codes, r, T.Published{}, e, n17)), P.out_ne(codes, r, T.FolderCreator{}, e, n35))

def lr_false(+codes: List<&2, Nat>, +r: T.Relation, +e: {Sub.nat_member(codes, F.relation_code(r)) == True{} : Bool}, +n23: {Sub.nat_member(codes, 23n) == False{} : Bool}, +n24: {Sub.nat_member(codes, 24n) == False{} : Bool}, +n25: {Sub.nat_member(codes, 25n) == False{} : Bool}, +n26: {Sub.nat_member(codes, 26n) == False{} : Bool}) -> {M.link_relation(r) == False{} : Bool}:
  or6f(False{}, False{}, F.same_relation(r, T.LinkTarget{}), F.same_relation(r, T.LinkCreator{}), F.same_relation(r, T.LinkExpiry{}), F.same_relation(r, T.LinkRevoked{}), {==}, {==}, P.out_ne(codes, r, T.LinkTarget{}, e, n23), P.out_ne(codes, r, T.LinkCreator{}, e, n24), P.out_ne(codes, r, T.LinkExpiry{}, e, n25), P.out_ne(codes, r, T.LinkRevoked{}, e, n26))

def kad_shape(rp: Bool, lr: Bool, -b1: Bool, -ex: Bool, -bn: Bool, e1: {rp == False{} : Bool}, e2: {lr == False{} : Bool}) -> {Bool.not((rp && b1) || (lr && ex && bn)) == True{} : Bool}:
  %Equal.sym(Bool, rp, False{}, e1) : {Bool.not((_ && b1) || (lr && ex && bn)) == True{} : Bool}
  %Equal.sym(Bool, lr, False{}, e2) : {Bool.not((False{} && b1) || (_ && ex && bn)) == True{} : Bool}
  {==}

def link_ps(+codes: List<&2, Nat>, h: T.Fact, -xs: List<&2, T.Fact>, -root: Nat, e: {P.in_fact(codes, h) == True{} : Bool}, +n14: {Sub.nat_member(codes, 14n) == False{} : Bool}, +n15: {Sub.nat_member(codes, 15n) == False{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}, +n16: {Sub.nat_member(codes, 16n) == False{} : Bool}, +n28: {Sub.nat_member(codes, 28n) == False{} : Bool}, +n17: {Sub.nat_member(codes, 17n) == False{} : Bool}, +n23: {Sub.nat_member(codes, 23n) == False{} : Bool}, +n24: {Sub.nat_member(codes, 24n) == False{} : Bool}, +n25: {Sub.nat_member(codes, 25n) == False{} : Bool}, +n26: {Sub.nat_member(codes, 26n) == False{} : Bool}, +n35: {Sub.nat_member(codes, 35n) == False{} : Bool}) -> {M.keep_after_delete(xs, root, h) == True{} : Bool}:
  match h:
    case T.Fact{+r, +o, +u, +v}:
      +e2 = e
      kad_shape(M.resource_policy(r), M.link_relation(r), Tree.beneath(xs, root, o), F.exists(F.field(xs, T.LinkTarget{}, o)), Tree.beneath(xs, root, F.number(F.field(xs, T.LinkTarget{}, o))), rp_false(codes, r, e2, n14, n15, n27, n16, n28, n17, n35), lr_false(codes, r, e2, n23, n24, n25, n26))

def proj_prune_subtree(+codes: List<&2, Nat>, scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +root: Nat, +n14: {Sub.nat_member(codes, 14n) == False{} : Bool}, +n15: {Sub.nat_member(codes, 15n) == False{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}, +n16: {Sub.nat_member(codes, 16n) == False{} : Bool}, +n28: {Sub.nat_member(codes, 28n) == False{} : Bool}, +n17: {Sub.nat_member(codes, 17n) == False{} : Bool}, +n23: {Sub.nat_member(codes, 23n) == False{} : Bool}, +n24: {Sub.nat_member(codes, 24n) == False{} : Bool}, +n25: {Sub.nat_member(codes, 25n) == False{} : Bool}, +n26: {Sub.nat_member(codes, 26n) == False{} : Bool}, +n35: {Sub.nat_member(codes, 35n) == False{} : Bool}) -> {P.proj(codes, M.prune_subtree(scan, xs, root)) == P.proj(codes, scan) : List<&2, T.Fact>}:
  match scan:
    case Nil{}:
      {==}
    case +h <> +rest:
      P.pf_step(codes, h, M.prune_subtree(rest, xs, root), rest, M.keep_after_delete(xs, root, h), P.in_fact(codes, h), {==}, e => link_ps(codes, h, xs, root, e, n14, n15, n27, n16, n28, n17, n23, n24, n25, n26, n35), proj_prune_subtree(codes, rest, xs, root, n14, n15, n27, n16, n28, n17, n23, n24, n25, n26, n35))

def proj_tombstones(+codes: List<&2, Nat>, scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +root: Nat, +acc: List<&2, T.Fact>, +n13: {Sub.nat_member(codes, 13n) == False{} : Bool}) -> {P.proj(codes, M.tombstones(scan, xs, root, acc)) == P.proj(codes, acc) : List<&2, T.Fact>}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+rel, +o, +u, +v} <> +rest:
      PG.tr(P.proj(codes, M.tombstones(rest, xs, root, Bool.pick(List<&2, T.Fact>, (F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(xs, root, o), F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc))), P.proj(codes, Bool.pick(List<&2, T.Fact>, (F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(xs, root, o), F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc)), P.proj(codes, acc), proj_tombstones(codes, rest, xs, root, Bool.pick(List<&2, T.Fact>, (F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(xs, root, o), F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc), n13), P.pick_proj((F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(xs, root, o), codes, F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc, P.proj(codes, acc), P.proj_put_out(codes, acc, T.Fact{T.Tombstone{}, o, 0n, 0n}, n13), {==}))

def proj_delete_subtree(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +root: Nat, +n14: {Sub.nat_member(codes, 14n) == False{} : Bool}, +n15: {Sub.nat_member(codes, 15n) == False{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}, +n16: {Sub.nat_member(codes, 16n) == False{} : Bool}, +n28: {Sub.nat_member(codes, 28n) == False{} : Bool}, +n17: {Sub.nat_member(codes, 17n) == False{} : Bool}, +n23: {Sub.nat_member(codes, 23n) == False{} : Bool}, +n24: {Sub.nat_member(codes, 24n) == False{} : Bool}, +n25: {Sub.nat_member(codes, 25n) == False{} : Bool}, +n26: {Sub.nat_member(codes, 26n) == False{} : Bool}, +n13: {Sub.nat_member(codes, 13n) == False{} : Bool}, +n35: {Sub.nat_member(codes, 35n) == False{} : Bool}) -> {P.proj(codes, M.delete_subtree(xs, root)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  PG.tr(P.proj(codes, M.delete_subtree(xs, root)), P.proj(codes, M.prune_subtree(xs, xs, root)), P.proj(codes, xs), proj_tombstones(codes, xs, xs, root, M.prune_subtree(xs, xs, root), n13), proj_prune_subtree(codes, xs, xs, root, n14, n15, n27, n16, n28, n17, n23, n24, n25, n26, n35))
