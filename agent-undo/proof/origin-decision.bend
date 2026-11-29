import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./equality.bend as E
import ./origin-avoid.bend as A

def no_put_branch(co: Bool, cv: Bool, +v: K.Value) -> {A.no_put(Bool.pick(Unit -> K.Verdict, co, u => Bool.pick(K.Verdict, cv, K.Put{v}, K.Skip{}), u => K.Keep{})(Unit{})) == Bool.not(co && cv) : Bool}:
  match co cv:
    case True{} True{}: {==}
    case True{} False{}: {==}
    case False{} True{}: {==}
    case False{} False{}: {==}

def newest_onto(c: Maybe<&2, K.Change>, +eo: K.Origin, +tail: Maybe<&2, K.Origin>) -> Maybe<&2, K.Origin>:
  Bool.pick(Unit -> Maybe<&2, K.Origin>, Maybe.is_some(&2, K.Change, c), u => Some{eo}, u => tail)(Unit{})

def decision_step(c: Maybe<&2, K.Change>, +eo: K.Origin, +tailhits: List<&2, K.Hit>, +tailowner: Maybe<&2, K.Origin>, +tailafter: Maybe<&2, K.Value>, +o: K.Origin, +now: K.Value, +ih: {A.no_put(K.run_rule(tailhits, o, now)) == Bool.not(Laws.changer_match(tailowner, o) && Laws.holds_value(tailafter, now)) : Bool}) -> {A.no_put(K.run_rule(K.hit_onto(c, eo, tailhits), o, now)) == Bool.not(Laws.changer_match(newest_onto(c, eo, tailowner), o) && Laws.holds_value(Laws.after_or(c, tailafter), now)) : Bool}:
  match c:
    case None{}: ih
    case Some{K.Change{f, +b, +a}}:
      Equal.trans(Bool, A.no_put(K.run_rule(K.Hit{eo, b, a} <> tailhits, o, now)), Bool.not(K.origin_eq(o, eo) && K.value_eq(now, a)), Bool.not(K.origin_eq(eo, o) && K.value_eq(a, now)), no_put_branch(K.origin_eq(o, eo), K.value_eq(now, a), K.run_start(tailhits, o, b)), Equal.cong(Bool, Bool, x => Bool.not(x), K.origin_eq(o, eo) && K.value_eq(now, a), K.origin_eq(eo, o) && K.value_eq(a, now), E.and_eq(K.origin_eq(o, eo), K.origin_eq(eo, o), K.value_eq(now, a), K.value_eq(a, now), E.origin_sym(o, eo), E.value_sym(now, a))))

def decision(done: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +now: K.Value) -> {A.no_put(K.run_rule(K.field_hits(done, f), o, now)) == Bool.not(Laws.changer_is(done, f, o) && Laws.is_newest_after(done, f, now)) : Bool}:
  match done:
    case Nil{}: {==}
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      %Equal.sym(Maybe<&2, K.Change>, K.change_of(cs, f), Laws.change_at(cs, f), E.change_of(cs, f)) : {A.no_put(K.run_rule(K.hit_onto(_, eo, K.field_hits(rest, f)), o, now)) == Bool.not(Laws.changer_is(K.Entry{i, eo, t, k, cs} <> rest, f, o) && Laws.is_newest_after(K.Entry{i, eo, t, k, cs} <> rest, f, now)) : Bool}
      decision_step(Laws.change_at(cs, f), eo, K.field_hits(rest, f), Laws.newest_changer(rest, f), Laws.newest_after(rest, f), o, now, decision(rest, o, f, now))

def other_no_put(+done: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +now: K.Value, +other: {Laws.changer_is(done, f, o) == False{} : Bool}) -> {A.no_put(K.run_rule(K.field_hits(done, f), o, now)) == True{} : Bool}:
  Equal.trans(Bool, A.no_put(K.run_rule(K.field_hits(done, f), o, now)), Bool.not(Laws.changer_is(done, f, o) && Laws.is_newest_after(done, f, now)), True{}, decision(done, o, f, now), Equal.cong(Bool, Bool, x => Bool.not(x), Laws.changer_is(done, f, o) && Laws.is_newest_after(done, f, now), False{}, L.and_f_l(Laws.changer_is(done, f, o), Laws.is_newest_after(done, f, now), other)))

def since_no_put(+done: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +now: K.Value, +since: {Laws.is_newest_after(done, f, now) == False{} : Bool}) -> {A.no_put(K.run_rule(K.field_hits(done, f), o, now)) == True{} : Bool}:
  Equal.trans(Bool, A.no_put(K.run_rule(K.field_hits(done, f), o, now)), Bool.not(Laws.changer_is(done, f, o) && Laws.is_newest_after(done, f, now)), True{}, decision(done, o, f, now), Equal.cong(Bool, Bool, x => Bool.not(x), Laws.changer_is(done, f, o) && Laws.is_newest_after(done, f, now), False{}, L.and_f_r(Laws.changer_is(done, f, o), Laws.is_newest_after(done, f, now), since)))
