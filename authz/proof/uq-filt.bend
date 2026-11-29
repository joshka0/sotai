import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/users.bend as Users
import ../kernel/mutations.bend as M
import ../kernel/grants-view.bend as GV
import ./logic.bend as L
import ./proj.bend as P
import ./ni-lib.bend as NL
import ./uq-lib.bend as U

def nk_rm(+w: Bool, xs: List<&2, T.Fact>, +g: T.Fact, +x: T.Fact, e: {U.nk(w, xs, x) == True{} : Bool}) -> {U.nk(w, F.remove(xs, g), x) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      U.nk_fp(w, h, F.remove(t, g), Bool.not(F.fact_eq(h, g)), x, L.and_l(Bool.not(U.sk(w, h, x)), U.nk(w, t, x), e2), nk_rm(w, t, g, x, L.and_r(Bool.not(U.sk(w, h, x)), U.nk(w, t, x), e2)))

def uq_rm(+w: Bool, +cs: List<&2, Nat>, xs: List<&2, T.Fact>, +g: T.Fact, e: {U.uq(w, cs, xs) == True{} : Bool}) -> {U.uq(w, cs, F.remove(xs, g)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      U.uq_fp(w, cs, h, F.remove(t, g), Bool.not(F.fact_eq(h, g)), NL.om(P.in_fact(cs, h), U.nk(w, t, h), U.nk(w, F.remove(t, g), h), L.and_l(Bool.not(P.in_fact(cs, h)) || U.nk(w, t, h), U.uq(w, cs, t), e2), y => nk_rm(w, t, g, h, y)), uq_rm(w, cs, t, g, L.and_r(Bool.not(P.in_fact(cs, h)) || U.nk(w, t, h), U.uq(w, cs, t), e2)))

def nk_df(+w: Bool, xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +x: T.Fact, e: {U.nk(w, xs, x) == True{} : Bool}) -> {U.nk(w, F.drop_field(xs, rel, id), x) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      U.nk_fp(w, T.Fact{r, o, u, v}, F.drop_field(t, rel, id), Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, id)), x, L.and_l(Bool.not(U.sk(w, T.Fact{r, o, u, v}, x)), U.nk(w, t, x), e2), nk_df(w, t, rel, id, x, L.and_r(Bool.not(U.sk(w, T.Fact{r, o, u, v}, x)), U.nk(w, t, x), e2)))

def uq_df(+w: Bool, +cs: List<&2, Nat>, xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, e: {U.uq(w, cs, xs) == True{} : Bool}) -> {U.uq(w, cs, F.drop_field(xs, rel, id)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      U.uq_fp(w, cs, T.Fact{r, o, u, v}, F.drop_field(t, rel, id), Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, id)), NL.om(P.in_fact(cs, T.Fact{r, o, u, v}), U.nk(w, t, T.Fact{r, o, u, v}), U.nk(w, F.drop_field(t, rel, id), T.Fact{r, o, u, v}), L.and_l(Bool.not(P.in_fact(cs, T.Fact{r, o, u, v})) || U.nk(w, t, T.Fact{r, o, u, v}), U.uq(w, cs, t), e2), y => nk_df(w, t, rel, id, T.Fact{r, o, u, v}, y)), uq_df(w, cs, t, rel, id, L.and_r(Bool.not(P.in_fact(cs, T.Fact{r, o, u, v})) || U.nk(w, t, T.Fact{r, o, u, v}), U.uq(w, cs, t), e2)))

def nk_pt(+w: Bool, xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +root: Nat, +x: T.Fact, e: {U.nk(w, xs, x) == True{} : Bool}) -> {U.nk(w, M.prune_subtree(xs, ys, root), x) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      U.nk_fp(w, h, M.prune_subtree(t, ys, root), M.keep_after_delete(ys, root, h), x, L.and_l(Bool.not(U.sk(w, h, x)), U.nk(w, t, x), e2), nk_pt(w, t, ys, root, x, L.and_r(Bool.not(U.sk(w, h, x)), U.nk(w, t, x), e2)))

def uq_pt(+w: Bool, +cs: List<&2, Nat>, xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +root: Nat, e: {U.uq(w, cs, xs) == True{} : Bool}) -> {U.uq(w, cs, M.prune_subtree(xs, ys, root)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      U.uq_fp(w, cs, h, M.prune_subtree(t, ys, root), M.keep_after_delete(ys, root, h), NL.om(P.in_fact(cs, h), U.nk(w, t, h), U.nk(w, M.prune_subtree(t, ys, root), h), L.and_l(Bool.not(P.in_fact(cs, h)) || U.nk(w, t, h), U.uq(w, cs, t), e2), y => nk_pt(w, t, ys, root, h, y)), uq_pt(w, cs, t, ys, root, L.and_r(Bool.not(P.in_fact(cs, h)) || U.nk(w, t, h), U.uq(w, cs, t), e2)))

def nk_pr(+w: Bool, xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +v: Nat, +x: T.Fact, e: {U.nk(w, xs, x) == True{} : Bool}) -> {U.nk(w, Users.prune(xs, ys, v), x) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      U.nk_fp(w, h, Users.prune(t, ys, v), Users.keep(ys, v, h), x, L.and_l(Bool.not(U.sk(w, h, x)), U.nk(w, t, x), e2), nk_pr(w, t, ys, v, x, L.and_r(Bool.not(U.sk(w, h, x)), U.nk(w, t, x), e2)))

def uq_pr(+w: Bool, +cs: List<&2, Nat>, xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +v: Nat, e: {U.uq(w, cs, xs) == True{} : Bool}) -> {U.uq(w, cs, Users.prune(xs, ys, v)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      U.uq_fp(w, cs, h, Users.prune(t, ys, v), Users.keep(ys, v, h), NL.om(P.in_fact(cs, h), U.nk(w, t, h), U.nk(w, Users.prune(t, ys, v), h), L.and_l(Bool.not(P.in_fact(cs, h)) || U.nk(w, t, h), U.uq(w, cs, t), e2), y => nk_pr(w, t, ys, v, h, y)), uq_pr(w, cs, t, ys, v, L.and_r(Bool.not(P.in_fact(cs, h)) || U.nk(w, t, h), U.uq(w, cs, t), e2)))

def nk_dag(+w: Bool, xs: List<&2, T.Fact>, +a: Nat, +x: T.Fact, e: {U.nk(w, xs, x) == True{} : Bool}) -> {U.nk(w, Users.drop_agent_grants(xs, a), x) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      U.nk_fp(w, T.Fact{r, o, u, v}, Users.drop_agent_grants(t, a), Bool.not(F.same_relation(r, T.GrantAgent{}) && Nat.is_eq(u, a)), x, L.and_l(Bool.not(U.sk(w, T.Fact{r, o, u, v}, x)), U.nk(w, t, x), e2), nk_dag(w, t, a, x, L.and_r(Bool.not(U.sk(w, T.Fact{r, o, u, v}, x)), U.nk(w, t, x), e2)))

def uq_dag(+w: Bool, +cs: List<&2, Nat>, xs: List<&2, T.Fact>, +a: Nat, e: {U.uq(w, cs, xs) == True{} : Bool}) -> {U.uq(w, cs, Users.drop_agent_grants(xs, a)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      U.uq_fp(w, cs, T.Fact{r, o, u, v}, Users.drop_agent_grants(t, a), Bool.not(F.same_relation(r, T.GrantAgent{}) && Nat.is_eq(u, a)), NL.om(P.in_fact(cs, T.Fact{r, o, u, v}), U.nk(w, t, T.Fact{r, o, u, v}), U.nk(w, Users.drop_agent_grants(t, a), T.Fact{r, o, u, v}), L.and_l(Bool.not(P.in_fact(cs, T.Fact{r, o, u, v})) || U.nk(w, t, T.Fact{r, o, u, v}), U.uq(w, cs, t), e2), y => nk_dag(w, t, a, T.Fact{r, o, u, v}, y)), uq_dag(w, cs, t, a, L.and_r(Bool.not(P.in_fact(cs, T.Fact{r, o, u, v})) || U.nk(w, t, T.Fact{r, o, u, v}), U.uq(w, cs, t), e2)))

def nk_gv(+w: Bool, xs: List<&2, T.Fact>, +id: Nat, +x: T.Fact, e: {U.nk(w, xs, x) == True{} : Bool}) -> {U.nk(w, GV.grants(xs, id), x) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      U.nk_fp(w, T.Fact{r, o, u, v}, GV.grants(t, id), Nat.is_eq(o, id) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.GrantAgent{})), x, L.and_l(Bool.not(U.sk(w, T.Fact{r, o, u, v}, x)), U.nk(w, t, x), e2), nk_gv(w, t, id, x, L.and_r(Bool.not(U.sk(w, T.Fact{r, o, u, v}, x)), U.nk(w, t, x), e2)))

def uq_gv(+w: Bool, +cs: List<&2, Nat>, xs: List<&2, T.Fact>, +id: Nat, e: {U.uq(w, cs, xs) == True{} : Bool}) -> {U.uq(w, cs, GV.grants(xs, id)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      U.uq_fp(w, cs, T.Fact{r, o, u, v}, GV.grants(t, id), Nat.is_eq(o, id) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.GrantAgent{})), NL.om(P.in_fact(cs, T.Fact{r, o, u, v}), U.nk(w, t, T.Fact{r, o, u, v}), U.nk(w, GV.grants(t, id), T.Fact{r, o, u, v}), L.and_l(Bool.not(P.in_fact(cs, T.Fact{r, o, u, v})) || U.nk(w, t, T.Fact{r, o, u, v}), U.uq(w, cs, t), e2), y => nk_gv(w, t, id, T.Fact{r, o, u, v}, y)), uq_gv(w, cs, t, id, L.and_r(Bool.not(P.in_fact(cs, T.Fact{r, o, u, v})) || U.nk(w, t, T.Fact{r, o, u, v}), U.uq(w, cs, t), e2)))
