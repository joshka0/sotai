import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ../kernel/users.bend as Users
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./has.bend as H
import ./proj.bend as P
import ./proj-delete.bend as PD
import ./proj-groups.bend as PGr
import ./revoke-audit.bend as RA

def rcodes() -> List<&2, Nat>:
  [14n, 15n, 27n, 28n]

def rok(h: T.Fact) -> Bool:
  match h:
    case T.Fact{r, o, s, v}:
      Nat.is_le(v, 4n)

def allr(xs: List<&2, T.Fact>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case h <> t:
      rok(h) && allr(t)

# The grant invariant: every grant and restore value is at most manager.
def IR(+xs: List<&2, T.Fact>) -> Bool:
  allr(P.proj(rcodes(), xs))

def cast_in(-h: T.Fact, -t: List<&2, T.Fact>, -IN: Bool, ein: {P.in_fact(rcodes(), h) == IN : Bool}, e: {allr(List.filter.put(T.Fact, h, P.proj(rcodes(), t), P.in_fact(rcodes(), h))) == True{} : Bool}) -> {allr(List.filter.put(T.Fact, h, P.proj(rcodes(), t), IN)) == True{} : Bool}:
  %ein : {allr(List.filter.put(T.Fact, h, P.proj(rcodes(), t), _)) == True{} : Bool}
  e

def fstep_r(+h: T.Fact, -D: List<&2, T.Fact>, -t: List<&2, T.Fact>, K: Bool, IN: Bool, +ein: {P.in_fact(rcodes(), h) == IN : Bool}, ih: {allr(P.proj(rcodes(), t)) == True{} : Bool} -> {allr(P.proj(rcodes(), D)) == True{} : Bool}, e: {allr(P.proj(rcodes(), h <> t)) == True{} : Bool}) -> {allr(P.proj(rcodes(), List.filter.put(T.Fact, h, D, K))) == True{} : Bool}:
  match K IN:
    case True{} True{}:
      +e2 = cast_in(h, t, True{}, ein, e)
      %Equal.sym(Bool, P.in_fact(rcodes(), h), True{}, ein) : {allr(List.filter.put(T.Fact, h, P.proj(rcodes(), D), _)) == True{} : Bool}
      Ox.and_true(rok(h), allr(P.proj(rcodes(), D)), L.and_l(rok(h), allr(P.proj(rcodes(), t)), e2), ih(L.and_r(rok(h), allr(P.proj(rcodes(), t)), e2)))
    case True{} False{}:
      %Equal.sym(Bool, P.in_fact(rcodes(), h), False{}, ein) : {allr(List.filter.put(T.Fact, h, P.proj(rcodes(), D), _)) == True{} : Bool}
      ih(cast_in(h, t, False{}, ein, e))
    case False{} True{}:
      +e2 = cast_in(h, t, True{}, ein, e)
      ih(L.and_r(rok(h), allr(P.proj(rcodes(), t)), e2))
    case False{} False{}:
      ih(cast_in(h, t, False{}, ein, e))

def ar_remove(xs: List<&2, T.Fact>, +g: T.Fact, e: {allr(P.proj(rcodes(), xs)) == True{} : Bool}) -> {allr(P.proj(rcodes(), F.remove(xs, g))) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      fstep_r(h, F.remove(t, g), t, Bool.not(F.fact_eq(h, g)), P.in_fact(rcodes(), h), {==}, x => ar_remove(t, g, x), e)

def ar_drop_field(xs: List<&2, T.Fact>, +rel: T.Relation, +ob: Nat, e: {allr(P.proj(rcodes(), xs)) == True{} : Bool}) -> {allr(P.proj(rcodes(), F.drop_field(xs, rel, ob))) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t:
      fstep_r(T.Fact{a, b, c, d}, F.drop_field(t, rel, ob), t, H.keep_df(rel, ob, T.Fact{a, b, c, d}), P.in_fact(rcodes(), T.Fact{a, b, c, d}), {==}, x => ar_drop_field(t, rel, ob, x), e)

def ar_prune_subtree(xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +root: Nat, e: {allr(P.proj(rcodes(), xs)) == True{} : Bool}) -> {allr(P.proj(rcodes(), M.prune_subtree(xs, ys, root))) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      fstep_r(h, M.prune_subtree(t, ys, root), t, M.keep_after_delete(ys, root, h), P.in_fact(rcodes(), h), {==}, x => ar_prune_subtree(t, ys, root, x), e)

def ar_prune(xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, e: {allr(P.proj(rcodes(), xs)) == True{} : Bool}) -> {allr(P.proj(rcodes(), Users.prune(xs, ys, u))) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      fstep_r(h, Users.prune(t, ys, u), t, Users.keep(ys, u, h), P.in_fact(rcodes(), h), {==}, x => ar_prune(t, ys, u, x), e)

def ar_dag(xs: List<&2, T.Fact>, +a: Nat, e: {allr(P.proj(rcodes(), xs)) == True{} : Bool}) -> {allr(P.proj(rcodes(), Users.drop_agent_grants(xs, a))) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +w, +k} <> +t:
      fstep_r(T.Fact{r, o, w, k}, Users.drop_agent_grants(t, a), t, RA.keep_dag(a, T.Fact{r, o, w, k}), P.in_fact(rcodes(), T.Fact{r, o, w, k}), {==}, x => ar_dag(t, a, x), e)

def ar_delete_group(xs: List<&2, T.Fact>, +g: Nat, e: {allr(P.proj(rcodes(), xs)) == True{} : Bool}) -> {allr(P.proj(rcodes(), M.delete_group(xs, g))) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      fstep_r(T.Fact{r, o, u, v}, M.delete_group(t, g), t, PGr.keep_dg(g, T.Fact{r, o, u, v}), P.in_fact(rcodes(), T.Fact{r, o, u, v}), {==}, x => ar_delete_group(t, g, x), e)
