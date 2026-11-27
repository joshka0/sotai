import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/replay.bend as R
import ../kernel/authority.bend as Auth
import ../kernel/exposure.bend as Ex
import ../kernel/commands.bend as C
import ../laws/support.bend as S
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./facts-lib.bend as FL
import ./ts-lib.bend as TS
import ./lm-gw.bend as LG
import ./mw-chain.bend as MC
import ./mw-gain.bend as MG
import ./mw-gain2.bend as MG2
import ./mw-gain3.bend as MG3

def cn_none(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +at: Nat, +who: T.Subject, +l: Nat, +r: Nat, +hoa: {S.human_or_anonymous(who) == True{} : Bool}, nb: {F.exists(F.field(xs, T.LinkTarget{}, l)) == False{} : Bool}, nby: {F.exists(F.field(F.set_field(xs, rel, root, d, 0n), T.LinkTarget{}, l)) == False{} : Bool}, c: {Tree.alive(xs, r) && Tree.beneath(xs, root, r) && Bool.not(V.can(xs, T.Request{who, at, Some{l}}, T.Read{}, r)) && V.can(F.set_field(xs, rel, root, d, 0n), T.Request{who, at, Some{l}}, T.Read{}, r) == True{} : Bool}) -> {Tree.alive(xs, r) && Tree.beneath(xs, root, r) && Bool.not(V.can(xs, T.Request{who, at, None{}}, T.Read{}, r)) && V.can(F.set_field(xs, rel, root, d, 0n), T.Request{who, at, None{}}, T.Read{}, r) == True{} : Bool}:
  %MG2.can_none(who, xs, at, l, r, hoa, nb) : {Tree.alive(xs, r) && Tree.beneath(xs, root, r) && Bool.not(_) && V.can(F.set_field(xs, rel, root, d, 0n), T.Request{who, at, None{}}, T.Read{}, r) == True{} : Bool}
  %MG2.can_none(who, F.set_field(xs, rel, root, d, 0n), at, l, r, hoa, nby) : {Tree.alive(xs, r) && Tree.beneath(xs, root, r) && Bool.not(V.can(xs, T.Request{who, at, Some{l}}, T.Read{}, r)) && _ == True{} : Bool}
  c

def ex_f(-m1: Maybe<&2, Nat>, -m2: Maybe<&2, Nat>, eq: {m1 == m2 : Maybe<&2, Nat>}, e: {F.exists(m2) == False{} : Bool}) -> {F.exists(m1) == False{} : Bool}:
  %Equal.sym(Maybe<&2, Nat>, m1, m2, eq) : {F.exists(_) == False{} : Bool}
  e

def lkb(b: Bool, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +at: Nat, +who: T.Subject, +l: Nat, +r: Nat, +hoa: {S.human_or_anonymous(who) == True{} : Bool}, eb: {F.exists(F.field(xs, T.LinkTarget{}, l)) == b : Bool}, +fr23: {P.proj([23n], F.set_field(xs, rel, root, d, 0n)) == P.proj([23n], xs) : List<&2, T.Fact>}, +lst: {V.listed(V.candidates(xs), r) == True{} : Bool}, +c: {Tree.alive(xs, r) && Tree.beneath(xs, root, r) && Bool.not(V.can(xs, T.Request{who, at, Some{l}}, T.Read{}, r)) && V.can(F.set_field(xs, rel, root, d, 0n), T.Request{who, at, Some{l}}, T.Read{}, r) == True{} : Bool}) -> {Ex.gains_subject(xs, F.set_field(xs, rel, root, d, 0n), who, at, root) == True{} : Bool}:
  match b:
    case True{}:
      L.or_true_r2(Ex.gains_nodes(V.candidates(xs), xs, F.set_field(xs, rel, root, d, 0n), T.Request{who, at, None{}}, root), Ex.gains_links(xs, xs, F.set_field(xs, rel, root, d, 0n), who, at, root), MG2.gl_of(xs, xs, F.set_field(xs, rel, root, d, 0n), who, at, root, l, eb, MG.gn_of(V.candidates(xs), xs, F.set_field(xs, rel, root, d, 0n), T.Request{who, at, Some{l}}, root, r, lst, c)))
    case False{}:
      +eb2 = eb
      L.or_true_l(Ex.gains_nodes(V.candidates(xs), xs, F.set_field(xs, rel, root, d, 0n), T.Request{who, at, None{}}, root), Ex.gains_links(xs, xs, F.set_field(xs, rel, root, d, 0n), who, at, root), MG.gn_of(V.candidates(xs), xs, F.set_field(xs, rel, root, d, 0n), T.Request{who, at, None{}}, root, r, lst, cn_none(xs, rel, root, d, at, who, l, r, hoa, eb2, ex_f(F.field(F.set_field(xs, rel, root, d, 0n), T.LinkTarget{}, l), F.field(xs, T.LinkTarget{}, l), MG3.fdx([23n], F.set_field(xs, rel, root, d, 0n), xs, T.LinkTarget{}, l, {==}, fr23), eb2), c)))

def gsub(link: Maybe<&2, Nat>, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +at: Nat, +who: T.Subject, +r: Nat, +hoa: {S.human_or_anonymous(who) == True{} : Bool}, +fr23: {P.proj([23n], F.set_field(xs, rel, root, d, 0n)) == P.proj([23n], xs) : List<&2, T.Fact>}, +lst: {V.listed(V.candidates(xs), r) == True{} : Bool}, +c: {Tree.alive(xs, r) && Tree.beneath(xs, root, r) && Bool.not(V.can(xs, T.Request{who, at, link}, T.Read{}, r)) && V.can(F.set_field(xs, rel, root, d, 0n), T.Request{who, at, link}, T.Read{}, r) == True{} : Bool}) -> {Ex.gains_subject(xs, F.set_field(xs, rel, root, d, 0n), who, at, root) == True{} : Bool}:
  match link:
    case None{}:
      L.or_true_l(Ex.gains_nodes(V.candidates(xs), xs, F.set_field(xs, rel, root, d, 0n), T.Request{who, at, None{}}, root), Ex.gains_links(xs, xs, F.set_field(xs, rel, root, d, 0n), who, at, root), MG.gn_of(V.candidates(xs), xs, F.set_field(xs, rel, root, d, 0n), T.Request{who, at, None{}}, root, r, lst, c))
    case Some{+l}:
      lkb(F.exists(F.field(xs, T.LinkTarget{}, l)), xs, rel, root, d, at, who, l, r, hoa, {==}, fr23, lst, c)

def kux(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +u: Nat, fr0: {P.proj([0n], F.set_field(xs, rel, root, d, 0n)) == P.proj([0n], xs) : List<&2, T.Fact>}, e: {F.flag(F.set_field(xs, rel, root, d, 0n), T.KnownUser{}, u) == True{} : Bool}) -> {F.flag(xs, T.KnownUser{}, u) == True{} : Bool}:
  %LG.has_eq([0n], F.set_field(xs, rel, root, d, 0n), xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, {==}, fr0) : {_ == True{} : Bool}
  e

def wd_who(who: T.Subject, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +at: Nat, +link: Maybe<&2, Nat>, +r: Nat, +hoa: {S.human_or_anonymous(who) == True{} : Bool}, +ca: {V.can(F.set_field(xs, rel, root, d, 0n), T.Request{who, at, link}, T.Read{}, r) == True{} : Bool}, +fr0: {P.proj([0n], F.set_field(xs, rel, root, d, 0n)) == P.proj([0n], xs) : List<&2, T.Fact>}, +fr23: {P.proj([23n], F.set_field(xs, rel, root, d, 0n)) == P.proj([23n], xs) : List<&2, T.Fact>}, +lst: {V.listed(V.candidates(xs), r) == True{} : Bool}, +c: {Tree.alive(xs, r) && Tree.beneath(xs, root, r) && Bool.not(V.can(xs, T.Request{who, at, link}, T.Read{}, r)) && V.can(F.set_field(xs, rel, root, d, 0n), T.Request{who, at, link}, T.Read{}, r) == True{} : Bool}) -> {Ex.gains_subject(xs, F.set_field(xs, rel, root, d, 0n), T.Anonymous{}, at, root) || Ex.gains_subjects(xs, xs, F.set_field(xs, rel, root, d, 0n), at, root) == True{} : Bool}:
  match who:
    case T.User{+u}:
      L.or_true_r2(Ex.gains_subject(xs, F.set_field(xs, rel, root, d, 0n), T.Anonymous{}, at, root), Ex.gains_subjects(xs, xs, F.set_field(xs, rel, root, d, 0n), at, root), MG2.gs_of(xs, xs, F.set_field(xs, rel, root, d, 0n), at, root, u, kux(xs, rel, root, d, u, fr0, MG3.ku_of(F.set_field(xs, rel, root, d, 0n), u, at, link, r, ca)), gsub(link, xs, rel, root, d, at, T.User{u}, r, hoa, fr23, lst, c)))
    case T.Anonymous{}:
      L.or_true_l(Ex.gains_subject(xs, F.set_field(xs, rel, root, d, 0n), T.Anonymous{}, at, root), Ex.gains_subjects(xs, xs, F.set_field(xs, rel, root, d, 0n), at, root), gsub(link, xs, rel, root, d, at, T.Anonymous{}, r, hoa, fr23, lst, c))
    case T.Group{g}:
      L.absurd_ft({Ex.gains_subject(xs, F.set_field(xs, rel, root, d, 0n), T.Anonymous{}, at, root) || Ex.gains_subjects(xs, xs, F.set_field(xs, rel, root, d, 0n), at, root) == True{} : Bool}, hoa)
    case T.Agent{a}:
      L.absurd_ft({Ex.gains_subject(xs, F.set_field(xs, rel, root, d, 0n), T.Anonymous{}, at, root) || Ex.gains_subjects(xs, xs, F.set_field(xs, rel, root, d, 0n), at, root) == True{} : Bool}, hoa)

# A gained reader beneath the moved root widens exposure.
def wd_rel(+who: T.Subject, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +at: Nat, +link: Maybe<&2, Nat>, +r: Nat, +n13: {Nat.is_eq(F.relation_code(rel), 13n) == False{} : Bool}, +n13b: {Nat.is_eq(13n, F.relation_code(rel)) == False{} : Bool}, +hoa: {S.human_or_anonymous(who) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +bn: {Tree.beneath(xs, root, r) == True{} : Bool}, +nb: {V.can(xs, T.Request{who, at, link}, T.Read{}, r) == False{} : Bool}, +ca: {V.can(F.set_field(xs, rel, root, d, 0n), T.Request{who, at, link}, T.Read{}, r) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +fr0: {P.proj([0n], F.set_field(xs, rel, root, d, 0n)) == P.proj([0n], xs) : List<&2, T.Fact>}, +fr23: {P.proj([23n], F.set_field(xs, rel, root, d, 0n)) == P.proj([23n], xs) : List<&2, T.Fact>}) -> {Ex.gains_subject(xs, F.set_field(xs, rel, root, d, 0n), T.Anonymous{}, at, root) || Ex.gains_subjects(xs, xs, F.set_field(xs, rel, root, d, 0n), at, root) == True{} : Bool}:
  +rnz = MG3.rnz(xs, root, rk)
  +lst = MG.rc(xs, root, r, bn, rk, rnz)
  +c = Ox.and_true(Tree.alive(xs, r) && Tree.beneath(xs, root, r) && Bool.not(V.can(xs, T.Request{who, at, link}, T.Read{}, r)), V.can(F.set_field(xs, rel, root, d, 0n), T.Request{who, at, link}, T.Read{}, r), Ox.and_true(Tree.alive(xs, r) && Tree.beneath(xs, root, r), Bool.not(V.can(xs, T.Request{who, at, link}, T.Read{}, r)), Ox.and_true(Tree.alive(xs, r), Tree.beneath(xs, root, r), MC.ch(1n+List.length(&2, T.Fact, xs), 1n+List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)), xs, rel, root, d, r, n13, n13b, bn, MG3.al_of(who, F.set_field(xs, rel, root, d, 0n), at, link, r, hoa, ca), alr, rnz, ts), bn), L.not_false(V.can(xs, T.Request{who, at, link}, T.Read{}, r), nb)), ca)
  wd_who(who, xs, rel, root, d, at, link, r, hoa, ca, fr0, fr23, lst, c)
