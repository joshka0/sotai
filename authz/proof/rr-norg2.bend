import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./rr-norg.bend as NG

def ng_rm(xs: List<&2, T.Fact>, +g: T.Fact, +r: Nat, e: {NG.norg(xs, r) == True{} : Bool}) -> {NG.norg(F.remove(xs, g), r) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      NG.ng_fp(h, F.remove(t, g), Bool.not(F.fact_eq(h, g)), r, NG.ng_head(h, t, r, e2), ng_rm(t, g, r, NG.ng_tail(h, t, r, e2)))

def ng_df(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +r: Nat, e: {NG.norg(xs, r) == True{} : Bool}) -> {NG.norg(F.drop_field(xs, rel, id), r) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      +e2 = e
      NG.ng_fp(T.Fact{q, o, s, v}, F.drop_field(t, rel, id), Bool.not(F.same_relation(q, rel) && Nat.is_eq(o, id)), r, NG.ng_head(T.Fact{q, o, s, v}, t, r, e2), ng_df(t, rel, id, r, NG.ng_tail(T.Fact{q, o, s, v}, t, r, e2)))

def ng_dk(xs: List<&2, T.Fact>, key: T.Fact, +r: Nat, e: {NG.norg(xs, r) == True{} : Bool}) -> {NG.norg(F.drop_key(xs, key), r) == True{} : Bool}:
  match xs key:
    case Nil{} +k:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t T.Fact{+x1, +x2, +x3, +x4}:
      +e2 = e
      NG.ng_fp(T.Fact{a, b, c, d}, F.drop_key(t, T.Fact{x1, x2, x3, x4}), Bool.not(F.same_relation(x1, a) && Nat.is_eq(x2, b) && Nat.is_eq(x3, c)), r, NG.ng_head(T.Fact{a, b, c, d}, t, r, e2), ng_dk(t, T.Fact{x1, x2, x3, x4}, r, NG.ng_tail(T.Fact{a, b, c, d}, t, r, e2)))

def ng_put(+xs: List<&2, T.Fact>, +f: T.Fact, +r: Nat, ef: {NG.norg([f], r) == True{} : Bool}, +e: {NG.norg(xs, r) == True{} : Bool}) -> {NG.norg(F.put(xs, f), r) == True{} : Bool}:
  NG.ng_cons(f, F.remove(xs, f), r, ef, ng_rm(xs, f, r, e))

def ng_ng(g: T.Subject, +r2: Nat, +rank: Nat, +r: Nat) -> {NG.norg([F.numbered_grant(g, r2, rank)], r) == True{} : Bool}:
  match g:
    case T.User{u}:
      {==}
    case T.Group{h}:
      {==}
    case T.Agent{a}:
      {==}
    case T.Anonymous{}:
      {==}

def ng_co(+xs: List<&2, T.Fact>, g: T.Subject, +r2: Nat, +r: Nat, e: {NG.norg(xs, r) == True{} : Bool}) -> {NG.norg(M.clear_origin(xs, g, r2), r) == True{} : Bool}:
  match g:
    case T.User{+u}:
      ng_dk(xs, T.Fact{T.RestrictGrant{}, r2, u, 0n}, r, e)
    case T.Group{h}:
      e
    case T.Agent{a}:
      e
    case T.Anonymous{}:
      e

def wg_pick(b: Bool, +base: List<&2, T.Fact>, +g: T.Subject, +r2: Nat, +rank: Nat, +r: Nat, +eb: {NG.norg(base, r) == True{} : Bool}) -> {NG.norg(Bool.pick(List<&2, T.Fact>, b, base, F.put(base, F.numbered_grant(g, r2, rank))), r) == True{} : Bool}:
  match b:
    case True{}:
      eb
    case False{}:
      ng_put(base, F.numbered_grant(g, r2, rank), r, ng_ng(g, r2, rank, r), eb)

# Writing a grant never adds an origin.
def ng_wg(+xs: List<&2, T.Fact>, +g: T.Subject, +r2: Nat, +rank: Nat, +r: Nat, e: {NG.norg(xs, r) == True{} : Bool}) -> {NG.norg(M.write_grant(xs, g, r2, rank), r) == True{} : Bool}:
  wg_pick(Nat.is_eq(rank, 0n), F.drop_key(M.clear_origin(xs, g, r2), F.numbered_grant(g, r2, rank)), g, r2, rank, r, ng_dk(M.clear_origin(xs, g, r2), F.numbered_grant(g, r2, rank), r, ng_co(xs, g, r2, r, e)))
