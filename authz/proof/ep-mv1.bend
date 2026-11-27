import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./ph-df.bend as PD


def sy_fo(+xs: List<&2, T.Fact>, +r: Nat, +d: Nat, ns: {F.exists(F.field(xs, T.Space{}, r)) == False{} : Bool}) -> {F.exists(F.field(F.set_field(xs, T.Folder{}, r, d, 0n), T.Space{}, r)) == False{} : Bool}:
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(xs, T.Folder{}, r), T.Space{}, r), F.field(xs, T.Space{}, r), PD.field_df(xs, T.Folder{}, r, T.Space{}, r, {==})) : {F.exists(_) == False{} : Bool}
  ns


def sy_pa(+xs: List<&2, T.Fact>, +r: Nat, +d: Nat, ns: {F.exists(F.field(xs, T.Space{}, r)) == False{} : Bool}) -> {F.exists(F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Space{}, r)) == False{} : Bool}:
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(xs, T.Page{}, r), T.Space{}, r), F.field(xs, T.Space{}, r), PD.field_df(xs, T.Page{}, r, T.Space{}, r, {==})) : {F.exists(_) == False{} : Bool}
  ns


def oy_fo(+xs: List<&2, T.Fact>, +r: Nat, +d: Nat) -> {F.field(F.set_field(xs, T.Folder{}, r, d, 0n), T.Folder{}, r) == Some{d} : Maybe<&2, Nat>}:
  %Equal.sym(Bool, Nat.is_eq(r, r), True{}, N.is_eq_refl(r)) : {Bool.pick(Unit -> Maybe<&2, Nat>, _, u => Some{d}, u => F.field(F.drop_field(xs, T.Folder{}, r), T.Folder{}, r))(Unit{}) == Some{d} : Maybe<&2, Nat>}
  {==}


def oy_pa(+xs: List<&2, T.Fact>, +r: Nat, +d: Nat) -> {F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Page{}, r) == Some{d} : Maybe<&2, Nat>}:
  %Equal.sym(Bool, Nat.is_eq(r, r), True{}, N.is_eq_refl(r)) : {Bool.pick(Unit -> Maybe<&2, Nat>, _, u => Some{d}, u => F.field(F.drop_field(xs, T.Page{}, r), T.Page{}, r))(Unit{}) == Some{d} : Maybe<&2, Nat>}
  {==}


def ny_pg(+xs: List<&2, T.Fact>, +r: Nat, +d: Nat, nf: {F.exists(F.field(xs, T.Folder{}, r)) == False{} : Bool}) -> {F.exists(F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Folder{}, r)) == False{} : Bool}:
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(xs, T.Page{}, r), T.Folder{}, r), F.field(xs, T.Folder{}, r), PD.field_df(xs, T.Page{}, r, T.Folder{}, r, {==})) : {F.exists(_) == False{} : Bool}
  nf

# A moved folder stays a folder under its new parent.
def ky_fo(+xs: List<&2, T.Fact>, +r: Nat, +d: Nat, rnz: {Nat.is_eq(r, 0n) == False{} : Bool}, ns: {F.exists(F.field(xs, T.Space{}, r)) == False{} : Bool}) -> {Tree.node_kind(F.set_field(xs, T.Folder{}, r, d, 0n), r) == 3n : Nat}:
  %Equal.sym(Bool, Nat.is_eq(r, 0n), False{}, rnz) : {Bool.pick(Nat, _, 1n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, T.Folder{}, r, d, 0n), T.Space{}, r)), 2n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, T.Folder{}, r, d, 0n), T.Folder{}, r)), 3n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, T.Folder{}, r, d, 0n), T.Page{}, r)), 4n, 0n)))) == 3n : Nat}
  %Equal.sym(Bool, F.exists(F.field(F.set_field(xs, T.Folder{}, r, d, 0n), T.Space{}, r)), False{}, sy_fo(xs, r, d, ns)) : {Bool.pick(Nat, _, 2n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, T.Folder{}, r, d, 0n), T.Folder{}, r)), 3n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, T.Folder{}, r, d, 0n), T.Page{}, r)), 4n, 0n))) == 3n : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.set_field(xs, T.Folder{}, r, d, 0n), T.Folder{}, r), Some{d}, oy_fo(xs, r, d)) : {Bool.pick(Nat, F.exists(_), 3n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, T.Folder{}, r, d, 0n), T.Page{}, r)), 4n, 0n)) == 3n : Nat}
  {==}

def ky_pg(+xs: List<&2, T.Fact>, +r: Nat, +d: Nat, rnz: {Nat.is_eq(r, 0n) == False{} : Bool}, ns: {F.exists(F.field(xs, T.Space{}, r)) == False{} : Bool}, nf: {F.exists(F.field(xs, T.Folder{}, r)) == False{} : Bool}) -> {Tree.node_kind(F.set_field(xs, T.Page{}, r, d, 0n), r) == 4n : Nat}:
  %Equal.sym(Bool, Nat.is_eq(r, 0n), False{}, rnz) : {Bool.pick(Nat, _, 1n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Space{}, r)), 2n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Folder{}, r)), 3n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Page{}, r)), 4n, 0n)))) == 4n : Nat}
  %Equal.sym(Bool, F.exists(F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Space{}, r)), False{}, sy_pa(xs, r, d, ns)) : {Bool.pick(Nat, _, 2n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Folder{}, r)), 3n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Page{}, r)), 4n, 0n))) == 4n : Nat}
  %Equal.sym(Bool, F.exists(F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Folder{}, r)), False{}, ny_pg(xs, r, d, nf)) : {Bool.pick(Nat, _, 3n, Bool.pick(Nat, F.exists(F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Page{}, r)), 4n, 0n)) == 4n : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Page{}, r), Some{d}, oy_pa(xs, r, d)) : {Bool.pick(Nat, F.exists(_), 4n, 0n) == 4n : Nat}
  {==}

def py_fo(+xs: List<&2, T.Fact>, +r: Nat, +d: Nat) -> {Tree.parent(F.set_field(xs, T.Folder{}, r, d, 0n), r) == d : Nat}:
  %Equal.sym(Maybe<&2, Nat>, F.field(F.set_field(xs, T.Folder{}, r, d, 0n), T.Folder{}, r), Some{d}, oy_fo(xs, r, d)) : {F.number(Bool.pick(Maybe<&2, Nat>, F.exists(_), _, F.field(F.set_field(xs, T.Folder{}, r, d, 0n), T.Page{}, r))) == d : Nat}
  {==}

# A moved page names its new parent.
def py_pg(+xs: List<&2, T.Fact>, +r: Nat, +d: Nat, nf: {F.exists(F.field(xs, T.Folder{}, r)) == False{} : Bool}) -> {Tree.parent(F.set_field(xs, T.Page{}, r, d, 0n), r) == d : Nat}:
  %Equal.sym(Bool, F.exists(F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Folder{}, r)), False{}, ny_pg(xs, r, d, nf)) : {F.number(Bool.pick(Maybe<&2, Nat>, _, F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Folder{}, r), F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Page{}, r))) == d : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.set_field(xs, T.Page{}, r, d, 0n), T.Page{}, r), Some{d}, oy_pa(xs, r, d)) : {F.number(_) == d : Nat}
  {==}
