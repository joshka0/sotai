import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./proj.bend as P
import ./admin-facts.bend as AF
import ./ts-lib.bend as TS

def TRC() -> List<&2, Nat>:
  [10n, 11n, 12n, 13n]

def fd_eq(+L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +inr: {Sub.nat_member(TRC(), F.relation_code(rel)) == True{} : Bool}, fr: {P.proj(TRC(), L1) == P.proj(TRC(), L2) : List<&2, T.Fact>}) -> {F.field(L1, rel, id) == F.field(L2, rel, id) : Maybe<&2, Nat>}:
  %TS.field_proj(TRC(), L1, rel, id, inr) : {_ == F.field(L2, rel, id) : Maybe<&2, Nat>}
  %Equal.sym(List<&2, T.Fact>, P.proj(TRC(), L1), P.proj(TRC(), L2), fr) : {F.field(_, rel, id) == F.field(L2, rel, id) : Maybe<&2, Nat>}
  TS.field_proj(TRC(), L2, rel, id, inr)

def kd_eq(+L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +id: Nat, +fr: {P.proj(TRC(), L1) == P.proj(TRC(), L2) : List<&2, T.Fact>}) -> {Tree.node_kind(L1, id) == Tree.node_kind(L2, id) : Nat}:
  %Equal.sym(Maybe<&2, Nat>, F.field(L1, T.Space{}, id), F.field(L2, T.Space{}, id), fd_eq(L1, L2, T.Space{}, id, {==}, fr)) : {Bool.pick(Nat, Nat.is_eq(id, 0n), 1n, Bool.pick(Nat, F.exists(_), 2n, Bool.pick(Nat, F.exists(F.field(L1, T.Folder{}, id)), 3n, Bool.pick(Nat, F.exists(F.field(L1, T.Page{}, id)), 4n, 0n)))) == Tree.node_kind(L2, id) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(L1, T.Folder{}, id), F.field(L2, T.Folder{}, id), fd_eq(L1, L2, T.Folder{}, id, {==}, fr)) : {Bool.pick(Nat, Nat.is_eq(id, 0n), 1n, Bool.pick(Nat, F.exists(F.field(L2, T.Space{}, id)), 2n, Bool.pick(Nat, F.exists(_), 3n, Bool.pick(Nat, F.exists(F.field(L1, T.Page{}, id)), 4n, 0n)))) == Tree.node_kind(L2, id) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(L1, T.Page{}, id), F.field(L2, T.Page{}, id), fd_eq(L1, L2, T.Page{}, id, {==}, fr)) : {Bool.pick(Nat, Nat.is_eq(id, 0n), 1n, Bool.pick(Nat, F.exists(F.field(L2, T.Space{}, id)), 2n, Bool.pick(Nat, F.exists(F.field(L2, T.Folder{}, id)), 3n, Bool.pick(Nat, F.exists(_), 4n, 0n)))) == Tree.node_kind(L2, id) : Nat}
  {==}

def pa_eq(+L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +id: Nat, +fr: {P.proj(TRC(), L1) == P.proj(TRC(), L2) : List<&2, T.Fact>}) -> {Tree.parent(L1, id) == Tree.parent(L2, id) : Nat}:
  %Equal.sym(Maybe<&2, Nat>, F.field(L1, T.Folder{}, id), F.field(L2, T.Folder{}, id), fd_eq(L1, L2, T.Folder{}, id, {==}, fr)) : {F.number(Bool.pick(Maybe<&2, Nat>, F.exists(_), _, F.field(L1, T.Page{}, id))) == Tree.parent(L2, id) : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(L1, T.Page{}, id), F.field(L2, T.Page{}, id), fd_eq(L1, L2, T.Page{}, id, {==}, fr)) : {F.number(Bool.pick(Maybe<&2, Nat>, F.exists(F.field(L2, T.Folder{}, id)), F.field(L2, T.Folder{}, id), _)) == Tree.parent(L2, id) : Nat}
  {==}
