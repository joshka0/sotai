import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./equality.bend as E

def no_put(v: K.MVerdict) -> Bool:
  match v:
    case K.MKeep{}: True{}
    case K.MSkip{}: True{}
    case K.MPut{b}: False{}

def branch(co: Bool, cv: Bool, +v: Bool) -> {no_put(Bool.pick(Unit -> K.MVerdict, co, u => Bool.pick(K.MVerdict, cv, K.MPut{v}, K.MSkip{}), u => K.MKeep{})(Unit{})) == Bool.not(co && cv) : Bool}:
  match co cv:
    case True{} True{}: {==}
    case True{} False{}: {==}
    case False{} True{}: {==}
    case False{} False{}: {==}

def owner(c: Bool, +eo: K.Origin, +tail: Maybe<&2, K.Origin>) -> Maybe<&2, K.Origin>:
  Bool.pick(Unit -> Maybe<&2, K.Origin>, c, u => Some{eo}, u => tail)(Unit{})

def after(c: Bool, +a: Bool, +tail: Bool) -> Bool:
  Bool.pick(Unit -> Bool, c, u => a, u => tail)(Unit{})

def toggle(same: Bool, +eo: K.Origin, +b: Bool, +a: Bool, +hits: List<&2, K.MHit>, +tailowner: Maybe<&2, K.Origin>, +tailafter: Bool, +o: K.Origin, +now: Bool, +ih: {no_put(K.member_rule(hits, o, now)) == Bool.not(Laws.changer_match(tailowner, o) && K.bool_eq(now, tailafter)) : Bool}) -> {no_put(K.member_rule(Bool.pick(List<&2, K.MHit>, same, hits, K.MHit{eo, b, a} <> hits), o, now)) == Bool.not(Laws.changer_match(owner(Bool.not(same), eo, tailowner), o) && K.bool_eq(now, after(Bool.not(same), a, tailafter))) : Bool}:
  match same:
    case True{}: ih
    case False{}:
      Equal.trans(Bool, no_put(K.member_rule(K.MHit{eo, b, a} <> hits, o, now)), Bool.not(K.origin_eq(o, eo) && K.bool_eq(now, a)), Bool.not(K.origin_eq(eo, o) && K.bool_eq(now, a)), branch(K.origin_eq(o, eo), K.bool_eq(now, a), K.member_start(hits, o, b)), Equal.cong(Bool, Bool, x => Bool.not(x && K.bool_eq(now, a)), K.origin_eq(o, eo), K.origin_eq(eo, o), E.origin_sym(o, eo)))

def step(c: Maybe<&2, K.Change>, +eo: K.Origin, +m: Nat, +hits: List<&2, K.MHit>, +tailowner: Maybe<&2, K.Origin>, +tailafter: Bool, +o: K.Origin, +now: Bool, +ih: {no_put(K.member_rule(hits, o, now)) == Bool.not(Laws.changer_match(tailowner, o) && K.bool_eq(now, tailafter)) : Bool}) -> {no_put(K.member_rule(K.mhit_onto(c, eo, m, hits), o, now)) == Bool.not(Laws.changer_match(owner(Bool.not(K.bool_eq(Laws.in_before(c, m), Laws.in_after(c, m))), eo, tailowner), o) && K.bool_eq(now, after(Bool.not(K.bool_eq(Laws.in_before(c, m), Laws.in_after(c, m))), Laws.in_after(c, m), tailafter))) : Bool}:
  match c:
    case None{}: ih
    case Some{K.Change{f, +b, +a}}: toggle(K.bool_eq(Laws.in_set(b, m), Laws.in_set(a, m)), eo, Laws.in_set(b, m), Laws.in_set(a, m), hits, tailowner, tailafter, o, now, ih)

def decision(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat, +now: Bool) -> {no_put(K.member_rule(K.member_hits(es, f, m), o, now)) == Bool.not(Laws.toggler_is(es, f, m, o) && K.bool_eq(now, Laws.toggler_after(es, f, m))) : Bool}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      %Equal.sym(Maybe<&2, K.Change>, K.change_of(cs, f), Laws.change_at(cs, f), E.change_of(cs, f)) : {no_put(K.member_rule(K.mhit_onto(_, eo, m, K.member_hits(rest, f, m)), o, now)) == Bool.not(Laws.toggler_is(K.Entry{i, eo, t, k, cs} <> rest, f, m, o) && K.bool_eq(now, Laws.toggler_after(K.Entry{i, eo, t, k, cs} <> rest, f, m))) : Bool}
      step(Laws.change_at(cs, f), eo, m, K.member_hits(rest, f, m), Laws.newest_toggler(rest, f, m), Laws.toggler_after(rest, f, m), o, now, decision(rest, o, f, m, now))

def other(+es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat, +now: Bool, +h: {Laws.toggler_is(es, f, m, o) == False{} : Bool}) -> {no_put(K.member_rule(K.member_hits(es, f, m), o, now)) == True{} : Bool}:
  Equal.trans(Bool, no_put(K.member_rule(K.member_hits(es, f, m), o, now)), Bool.not(Laws.toggler_is(es, f, m, o) && K.bool_eq(now, Laws.toggler_after(es, f, m))), True{}, decision(es, o, f, m, now), Equal.cong(Bool, Bool, x => Bool.not(x), Laws.toggler_is(es, f, m, o) && K.bool_eq(now, Laws.toggler_after(es, f, m)), False{}, L.and_f_l(Laws.toggler_is(es, f, m, o), K.bool_eq(now, Laws.toggler_after(es, f, m)), h)))

def since(+es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat, +now: Bool, +h: {K.bool_eq(now, Laws.toggler_after(es, f, m)) == False{} : Bool}) -> {no_put(K.member_rule(K.member_hits(es, f, m), o, now)) == True{} : Bool}:
  Equal.trans(Bool, no_put(K.member_rule(K.member_hits(es, f, m), o, now)), Bool.not(Laws.toggler_is(es, f, m, o) && K.bool_eq(now, Laws.toggler_after(es, f, m))), True{}, decision(es, o, f, m, now), Equal.cong(Bool, Bool, x => Bool.not(x), Laws.toggler_is(es, f, m, o) && K.bool_eq(now, Laws.toggler_after(es, f, m)), False{}, L.and_f_r(Laws.toggler_is(es, f, m, o), K.bool_eq(now, Laws.toggler_after(es, f, m)), h)))
