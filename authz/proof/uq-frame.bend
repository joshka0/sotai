import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./uq-lib.bend as U
import ./uq-dg.bend as UD
import ./seed-out.bend as SO

def np_step(+w: Bool, +cs: List<&2, Nat>, +f: T.Fact, -PT: List<&2, T.Fact>, -t: List<&2, T.Fact>, +h: T.Fact, IN: Bool, ein: {P.in_fact(cs, f) == IN : Bool}, hin: {P.in_fact(cs, h) == True{} : Bool}, ih: {U.nk(w, PT, h) == U.nk(w, t, h) : Bool}) -> {U.nk(w, List.filter.put(T.Fact, f, PT, IN), h) == Bool.not(U.sk(w, f, h)) && U.nk(w, t, h) : Bool}:
  match IN:
    case True{}:
      %ih : {Bool.not(U.sk(w, f, h)) && U.nk(w, PT, h) == Bool.not(U.sk(w, f, h)) && _ : Bool}
      {==}
    case False{}:
      %Equal.sym(Bool, Bool.not(U.sk(w, f, h)), True{}, UD.sk_out(w, cs, f, h, ein, hin)) : {U.nk(w, PT, h) == _ && U.nk(w, t, h) : Bool}
      ih

def nk_proj(+w: Bool, +cs: List<&2, Nat>, xs: List<&2, T.Fact>, +h: T.Fact, +hin: {P.in_fact(cs, h) == True{} : Bool}) -> {U.nk(w, P.proj(cs, xs), h) == U.nk(w, xs, h) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +f <> +t:
      np_step(w, cs, f, P.proj(cs, t), t, h, P.in_fact(cs, f), {==}, hin, nk_proj(w, cs, t, h, hin))

def up_step(+w: Bool, +cs: List<&2, Nat>, +h: T.Fact, +t: List<&2, T.Fact>, IN: Bool, ein: {P.in_fact(cs, h) == IN : Bool}, ih: {U.uq(w, cs, P.proj(cs, t)) == U.uq(w, cs, t) : Bool}) -> {U.uq(w, cs, List.filter.put(T.Fact, h, P.proj(cs, t), IN)) == U.uq(w, cs, h <> t) : Bool}:
  match IN:
    case True{}:
      +ein2 = ein
      %Equal.sym(Bool, P.in_fact(cs, h), True{}, ein2) : {(Bool.not(_) || U.nk(w, P.proj(cs, t), h)) && U.uq(w, cs, P.proj(cs, t)) == (Bool.not(_) || U.nk(w, t, h)) && U.uq(w, cs, t) : Bool}
      %ih : {(False{} || U.nk(w, P.proj(cs, t), h)) && U.uq(w, cs, P.proj(cs, t)) == (False{} || U.nk(w, t, h)) && _ : Bool}
      %nk_proj(w, cs, t, h, ein2) : {(False{} || U.nk(w, P.proj(cs, t), h)) && U.uq(w, cs, P.proj(cs, t)) == (False{} || _) && U.uq(w, cs, P.proj(cs, t)) : Bool}
      {==}
    case False{}:
      %Equal.sym(Bool, P.in_fact(cs, h), False{}, ein) : {U.uq(w, cs, P.proj(cs, t)) == (Bool.not(_) || U.nk(w, t, h)) && U.uq(w, cs, t) : Bool}
      ih

def uq_proj(+w: Bool, +cs: List<&2, Nat>, xs: List<&2, T.Fact>) -> {U.uq(w, cs, P.proj(cs, xs)) == U.uq(w, cs, xs) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      up_step(w, cs, h, t, P.in_fact(cs, h), {==}, uq_proj(w, cs, t))

# Commands that leave the listed relations alone keep their keys distinct.
def uq_frame(+w: Bool, +cs: List<&2, Nat>, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj(cs, ys) == P.proj(cs, xs) : List<&2, T.Fact>}, e: {U.uq(w, cs, xs) == True{} : Bool}) -> {U.uq(w, cs, ys) == True{} : Bool}:
  %uq_proj(w, cs, ys) : {_ == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(cs, ys), P.proj(cs, xs), fr) : {U.uq(w, cs, _) == True{} : Bool}
  %Equal.sym(Bool, U.uq(w, cs, P.proj(cs, xs)), U.uq(w, cs, xs), uq_proj(w, cs, xs)) : {_ == True{} : Bool}
  e

def uq_allout(+w: Bool, +cs: List<&2, Nat>, xs: List<&2, T.Fact>, e: {SO.allout(cs, xs) == True{} : Bool}) -> {U.uq(w, cs, xs) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      Ox.and_true(Bool.not(P.in_fact(cs, h)) || U.nk(w, t, h), U.uq(w, cs, t), L.or_true_l(Bool.not(P.in_fact(cs, h)), U.nk(w, t, h), L.and_l(Bool.not(P.in_fact(cs, h)), SO.allout(cs, t), e2)), uq_allout(w, cs, t, L.and_r(Bool.not(P.in_fact(cs, h)), SO.allout(cs, t), e2)))
