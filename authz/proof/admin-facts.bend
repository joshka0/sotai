import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./has.bend as H
import ./proj.bend as P

def AC() -> List<&2, Nat>:
  [0n, 1n, 2n, 32n, 33n]

def kx(+xs: List<&2, T.Fact>, +o: Nat) -> Bool:
  F.has(xs, T.Fact{T.KnownUser{}, o, 0n, 0n}) && F.has(xs, T.Fact{T.Active{}, o, 0n, 0n})

def dx(+xs: List<&2, T.Fact>, +o: Nat) -> Bool:
  F.has(xs, T.Fact{T.SyncDisabled{}, o, 0n, 0n}) || F.has(xs, T.Fact{T.LocalDisabled{}, o, 0n, 0n})

def p_ka(+xs: List<&2, T.Fact>, +o: Nat, e: {Sub.admin(xs, o) == True{} : Bool}) -> {kx(xs, o) == True{} : Bool}:
  L.and_l(kx(xs, o), Bool.not(dx(xs, o)), L.and_l(Sub.active(xs, o), F.flag(xs, T.Admin{}, o), e))

def p_k(+xs: List<&2, T.Fact>, +o: Nat, e: {Sub.admin(xs, o) == True{} : Bool}) -> {F.has(xs, T.Fact{T.KnownUser{}, o, 0n, 0n}) == True{} : Bool}:
  L.and_l(F.has(xs, T.Fact{T.KnownUser{}, o, 0n, 0n}), F.has(xs, T.Fact{T.Active{}, o, 0n, 0n}), p_ka(xs, o, e))

def p_a(+xs: List<&2, T.Fact>, +o: Nat, e: {Sub.admin(xs, o) == True{} : Bool}) -> {F.has(xs, T.Fact{T.Active{}, o, 0n, 0n}) == True{} : Bool}:
  L.and_r(F.has(xs, T.Fact{T.KnownUser{}, o, 0n, 0n}), F.has(xs, T.Fact{T.Active{}, o, 0n, 0n}), p_ka(xs, o, e))

def p_d(+xs: List<&2, T.Fact>, +o: Nat, e: {Sub.admin(xs, o) == True{} : Bool}) -> {dx(xs, o) == False{} : Bool}:
  L.not_true(dx(xs, o), L.and_r(kx(xs, o), Bool.not(dx(xs, o)), L.and_l(Sub.active(xs, o), F.flag(xs, T.Admin{}, o), e)))

def p_sd(+xs: List<&2, T.Fact>, +o: Nat, e: {Sub.admin(xs, o) == True{} : Bool}) -> {F.has(xs, T.Fact{T.SyncDisabled{}, o, 0n, 0n}) == False{} : Bool}:
  L.or_false_l(F.has(xs, T.Fact{T.SyncDisabled{}, o, 0n, 0n}), F.has(xs, T.Fact{T.LocalDisabled{}, o, 0n, 0n}), p_d(xs, o, e))

def p_ld(+xs: List<&2, T.Fact>, +o: Nat, e: {Sub.admin(xs, o) == True{} : Bool}) -> {F.has(xs, T.Fact{T.LocalDisabled{}, o, 0n, 0n}) == False{} : Bool}:
  L.or_false_r(F.has(xs, T.Fact{T.SyncDisabled{}, o, 0n, 0n}), F.has(xs, T.Fact{T.LocalDisabled{}, o, 0n, 0n}), p_d(xs, o, e))

def p_ad(+xs: List<&2, T.Fact>, +o: Nat, e: {Sub.admin(xs, o) == True{} : Bool}) -> {F.has(xs, T.Fact{T.Admin{}, o, 0n, 0n}) == True{} : Bool}:
  L.and_r(Sub.active(xs, o), F.flag(xs, T.Admin{}, o), e)

def act4(k: Bool, a: Bool, sd: Bool, ld: Bool, ek: {k == True{} : Bool}, ea: {a == True{} : Bool}, esd: {sd == False{} : Bool}, eld: {ld == False{} : Bool}) -> {k && a && Bool.not(sd || ld) == True{} : Bool}:
  %Equal.sym(Bool, k, True{}, ek) : {_ && a && Bool.not(sd || ld) == True{} : Bool}
  %Equal.sym(Bool, a, True{}, ea) : {True{} && _ && Bool.not(sd || ld) == True{} : Bool}
  %Equal.sym(Bool, sd, False{}, esd) : {True{} && True{} && Bool.not(_ || ld) == True{} : Bool}
  %Equal.sym(Bool, ld, False{}, eld) : {True{} && True{} && Bool.not(False{} || _) == True{} : Bool}
  {==}

# The five facts that make an admin.
def mk(+ys: List<&2, T.Fact>, +o: Nat, k: {F.has(ys, T.Fact{T.KnownUser{}, o, 0n, 0n}) == True{} : Bool}, a: {F.has(ys, T.Fact{T.Active{}, o, 0n, 0n}) == True{} : Bool}, sd: {F.has(ys, T.Fact{T.SyncDisabled{}, o, 0n, 0n}) == False{} : Bool}, ld: {F.has(ys, T.Fact{T.LocalDisabled{}, o, 0n, 0n}) == False{} : Bool}, ad: {F.has(ys, T.Fact{T.Admin{}, o, 0n, 0n}) == True{} : Bool}) -> {Sub.admin(ys, o) == True{} : Bool}:
  Ox.and_true(Sub.active(ys, o), F.flag(ys, T.Admin{}, o), act4(F.has(ys, T.Fact{T.KnownUser{}, o, 0n, 0n}), F.has(ys, T.Fact{T.Active{}, o, 0n, 0n}), F.has(ys, T.Fact{T.SyncDisabled{}, o, 0n, 0n}), F.has(ys, T.Fact{T.LocalDisabled{}, o, 0n, 0n}), k, a, sd, ld), ad)

def and_t_eq(c: Bool, a: Bool, b: Bool, ec: {c == True{} : Bool}, e: {a && c == b && c : Bool}) -> {a == b : Bool}:
  match c:
    case True{}:
      match a b:
        case True{} True{}:
          {==}
        case True{} False{}:
          L.absurd({True{} == False{} : Bool}, e)
        case False{} True{}:
          L.absurd_ft({False{} == True{} : Bool}, e)
        case False{} False{}:
          {==}
    case False{}:
      L.absurd_ft({a == b : Bool}, ec)

def ch(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +x: T.Fact, fr: {P.proj(codes, ys) == P.proj(codes, xs) : List<&2, T.Fact>}) -> {F.has(ys, x) && P.in_fact(codes, x) == F.has(xs, x) && P.in_fact(codes, x) : Bool}:
  %P.has_proj(codes, ys, x) : {_ == F.has(xs, x) && P.in_fact(codes, x) : Bool}
  %P.has_proj(codes, xs, x) : {F.has(P.proj(codes, ys), x) == _ : Bool}
  %fr : {F.has(P.proj(codes, ys), x) == F.has(_, x) : Bool}
  {==}

# Equal projections give equal membership for facts inside them.
def has_tr(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +x: T.Fact, fr: {P.proj(codes, ys) == P.proj(codes, xs) : List<&2, T.Fact>}, inn: {P.in_fact(codes, x) == True{} : Bool}) -> {F.has(ys, x) == F.has(xs, x) : Bool}:
  and_t_eq(P.in_fact(codes, x), F.has(ys, x), F.has(xs, x), inn, ch(codes, xs, ys, x, fr))

def tt(-ys: List<&2, T.Fact>, -xs: List<&2, T.Fact>, -x: T.Fact, -b: Bool, e: {F.has(ys, x) == F.has(xs, x) : Bool}, h: {F.has(xs, x) == b : Bool}) -> {F.has(ys, x) == b : Bool}:
  %h : {F.has(ys, x) == _ : Bool}
  e

def rm_keep(+xs: List<&2, T.Fact>, +g: T.Fact, +x: T.Fact, e: {F.has(xs, x) == True{} : Bool}, ne: {F.fact_eq(x, g) == False{} : Bool}) -> {F.has(F.remove(xs, g), x) == True{} : Bool}:
  %Equal.sym(Bool, F.has(F.remove(xs, g), x), F.has(xs, x) && Bool.not(F.fact_eq(x, g)), H.has_remove(xs, g, x)) : {_ == True{} : Bool}
  %Equal.sym(Bool, F.has(xs, x), True{}, e) : {_ && Bool.not(F.fact_eq(x, g)) == True{} : Bool}
  %Equal.sym(Bool, F.fact_eq(x, g), False{}, ne) : {True{} && Bool.not(_) == True{} : Bool}
  {==}

def rm_down(+xs: List<&2, T.Fact>, +g: T.Fact, +x: T.Fact, e: {F.has(xs, x) == False{} : Bool}) -> {F.has(F.remove(xs, g), x) == False{} : Bool}:
  %Equal.sym(Bool, F.has(F.remove(xs, g), x), F.has(xs, x) && Bool.not(F.fact_eq(x, g)), H.has_remove(xs, g, x)) : {_ == False{} : Bool}
  %Equal.sym(Bool, F.has(xs, x), False{}, e) : {_ && Bool.not(F.fact_eq(x, g)) == False{} : Bool}
  {==}

def put_down(+xs: List<&2, T.Fact>, +g: T.Fact, +x: T.Fact, e: {F.has(xs, x) == False{} : Bool}, ne: {F.fact_eq(g, x) == False{} : Bool}) -> {F.has(F.put(xs, g), x) == False{} : Bool}:
  %Equal.sym(Bool, F.has(F.put(xs, g), x), F.fact_eq(g, x) || (F.has(xs, x) && Bool.not(F.fact_eq(x, g))), H.has_put(xs, g, x)) : {_ == False{} : Bool}
  %Equal.sym(Bool, F.has(xs, x), False{}, e) : {F.fact_eq(g, x) || (_ && Bool.not(F.fact_eq(x, g))) == False{} : Bool}
  %Equal.sym(Bool, F.fact_eq(g, x), False{}, ne) : {_ || (False{} && Bool.not(F.fact_eq(x, g))) == False{} : Bool}
  {==}

def fe_ne(+r: T.Relation, +a: Nat, +b: Nat, ne: {Nat.is_eq(a, b) == False{} : Bool}) -> {F.fact_eq(T.Fact{r, a, 0n, 0n}, T.Fact{r, b, 0n, 0n}) == False{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), F.relation_code(r)), True{}, N.is_eq_refl(F.relation_code(r))) : {_ && Nat.is_eq(a, b) && Nat.is_eq(0n, 0n) && Nat.is_eq(0n, 0n) == False{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(a, b), False{}, ne) : {True{} && _ && Nat.is_eq(0n, 0n) && Nat.is_eq(0n, 0n) == False{} : Bool}
  {==}
