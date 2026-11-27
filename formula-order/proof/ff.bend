import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./card.bend as C

def EqL(-W: Data, +ds: List<&2, Nat>, +a: List<&2, K.Cell<W>>, +b: List<&2, K.Cell<W>>) -> Data:
  match ds:
    case Nil{}:
      Unit
    case +d <> +t:
      Sigma<&2, &2, {K.lookup(W, a, d) == K.lookup(W, b, d) : Maybe<&2, K.Outcome<W>>}, e => EqL(W, t, a, b)>

def foj(-W: Data, +found: Maybe<&2, K.Error>, ra: Unit -> Maybe<&2, K.Error>, rb: Unit -> Maybe<&2, K.Error>, +h: {ra(Unit{}) == rb(Unit{}) : Maybe<&2, K.Error>}) -> {K.failure_or_rest(W, found, ra) == K.failure_or_rest(W, found, rb) : Maybe<&2, K.Error>}:
  match found:
    case None{}:
      h
    case Some{e}:
      {==}

def ff_congr(-W: Data, +ds: List<&2, Nat>, +a: List<&2, K.Cell<W>>, +b: List<&2, K.Cell<W>>, +e: EqL(W, ds, a, b)) -> {K.first_failure(W, ds, a) == K.first_failure(W, ds, b) : Maybe<&2, K.Error>}:
  match ds:
    case Nil{}:
      {==}
    case +d <> +rest:
      match e:
        case Tuple{ed, erest}:
          Equal.trans(Maybe<&2, K.Error>, K.first_failure(W, d <> rest, a), K.failure_or_rest(W, K.failure(W, K.lookup(W, b, d)), u => K.first_failure(W, rest, a)), K.first_failure(W, d <> rest, b),
            Equal.cong(Maybe<&2, K.Outcome<W>>, Maybe<&2, K.Error>, w => K.failure_or_rest(W, K.failure(W, w), u => K.first_failure(W, rest, a)), K.lookup(W, a, d), K.lookup(W, b, d), ed),
            foj(W, K.failure(W, K.lookup(W, b, d)), u => K.first_failure(W, rest, a), u => K.first_failure(W, rest, b), ff_congr(W, rest, a, b, erest)))

def bdec2(-G: Type, b: Bool, yes: {b == True{} : Bool} -> G, no: {b == False{} : Bool} -> G) -> G:
  match b:
    case True{}:
      yes({==})
    case False{}:
      no({==})

def isv_fail(-W: Data, +found: Maybe<&2, K.Outcome<W>>, +h: {Laws.is_value(W, found) == True{} : Bool}) -> {K.failure(W, found) == None{} : Maybe<&2, K.Error>}:
  match found:
    case None{}:
      L.absurd_ft({K.failure(W, None{}) == None{} : Maybe<&2, K.Error>}, h)
    case Some{+o}:
      match o:
        case K.Value{+v}:
          {==}
        case K.Failed{+e}:
          L.absurd_ft({K.failure(W, Some{K.Failed{e}}) == None{} : Maybe<&2, K.Error>}, h)

def ff_none(-W: Data, +ds: List<&2, Nat>, +cs: List<&2, K.Cell<W>>, +h: {Laws.all_values(W, ds, cs) == True{} : Bool}) -> {K.first_failure(W, ds, cs) == None{} : Maybe<&2, K.Error>}:
  match ds:
    case Nil{}:
      {==}
    case +d <> +rest:
      bdec2({K.first_failure(W, d <> rest, cs) == None{} : Maybe<&2, K.Error>}, Laws.is_value(W, K.lookup(W, cs, d)),
        +t => Equal.trans(Maybe<&2, K.Error>, K.first_failure(W, d <> rest, cs), K.failure_or_rest(W, None{}, u => K.first_failure(W, rest, cs)), None{},
          Equal.cong(Maybe<&2, K.Error>, Maybe<&2, K.Error>, w => K.failure_or_rest(W, w, u => K.first_failure(W, rest, cs)), K.failure(W, K.lookup(W, cs, d)), None{}, isv_fail(W, K.lookup(W, cs, d), t)),
          ff_none(W, rest, cs, Equal.trans(Bool, Laws.all_values(W, rest, cs), Bool.pick(Unit -> Bool, Laws.is_value(W, K.lookup(W, cs, d)), u => Laws.all_values(W, rest, cs), u => False{})(Unit{}), True{}, Equal.sym(Bool, Bool.pick(Unit -> Bool, Laws.is_value(W, K.lookup(W, cs, d)), u => Laws.all_values(W, rest, cs), u => False{})(Unit{}), Laws.all_values(W, rest, cs), L.pick_t(Bool, Laws.all_values(W, rest, cs), False{}, Laws.is_value(W, K.lookup(W, cs, d)), t)), h))),
        +n => L.absurd_ft({K.first_failure(W, d <> rest, cs) == None{} : Maybe<&2, K.Error>}, Equal.trans(Bool, False{}, Bool.pick(Unit -> Bool, Laws.is_value(W, K.lookup(W, cs, d)), u => Laws.all_values(W, rest, cs), u => False{})(Unit{}), True{}, Equal.sym(Bool, Bool.pick(Unit -> Bool, Laws.is_value(W, K.lookup(W, cs, d)), u => Laws.all_values(W, rest, cs), u => False{})(Unit{}), False{}, L.pick_f(Bool, Laws.all_values(W, rest, cs), False{}, Laws.is_value(W, K.lookup(W, cs, d)), n)), h)))

def ff_some(-W: Data, +earlier: List<&2, Nat>, +failed: Nat, +later: List<&2, Nat>, +error: K.Error, +cs: List<&2, K.Cell<W>>, +ha: {Laws.all_values(W, earlier, cs) == True{} : Bool}, +hf: {K.lookup(W, cs, failed) == Some{K.Failed{error}} : Maybe<&2, K.Outcome<W>>}) -> {K.first_failure(W, List.append(&2, Nat, earlier, failed <> later), cs) == Some{error} : Maybe<&2, K.Error>}:
  match earlier:
    case Nil{}:
      L.subst(Maybe<&2, K.Outcome<W>>, Some{K.Failed{error}}, K.lookup(W, cs, failed), w => {K.failure_or_rest(W, K.failure(W, w), u => K.first_failure(W, later, cs)) == Some{error} : Maybe<&2, K.Error>}, Equal.sym(Maybe<&2, K.Outcome<W>>, K.lookup(W, cs, failed), Some{K.Failed{error}}, hf), {==})
    case +d <> +t:
      bdec2({K.first_failure(W, List.append(&2, Nat, d <> t, failed <> later), cs) == Some{error} : Maybe<&2, K.Error>}, Laws.is_value(W, K.lookup(W, cs, d)),
        +y => Equal.trans(Maybe<&2, K.Error>, K.first_failure(W, d <> List.append(&2, Nat, t, failed <> later), cs), K.failure_or_rest(W, None{}, u => K.first_failure(W, List.append(&2, Nat, t, failed <> later), cs)), Some{error},
          Equal.cong(Maybe<&2, K.Error>, Maybe<&2, K.Error>, w => K.failure_or_rest(W, w, u => K.first_failure(W, List.append(&2, Nat, t, failed <> later), cs)), K.failure(W, K.lookup(W, cs, d)), None{}, isv_fail(W, K.lookup(W, cs, d), y)),
          ff_some(W, t, failed, later, error, cs, Equal.trans(Bool, Laws.all_values(W, t, cs), Bool.pick(Unit -> Bool, Laws.is_value(W, K.lookup(W, cs, d)), u => Laws.all_values(W, t, cs), u => False{})(Unit{}), True{}, Equal.sym(Bool, Bool.pick(Unit -> Bool, Laws.is_value(W, K.lookup(W, cs, d)), u => Laws.all_values(W, t, cs), u => False{})(Unit{}), Laws.all_values(W, t, cs), L.pick_t(Bool, Laws.all_values(W, t, cs), False{}, Laws.is_value(W, K.lookup(W, cs, d)), y)), ha), hf)),
        +n => L.absurd_ft({K.first_failure(W, List.append(&2, Nat, d <> t, failed <> later), cs) == Some{error} : Maybe<&2, K.Error>}, Equal.trans(Bool, False{}, Bool.pick(Unit -> Bool, Laws.is_value(W, K.lookup(W, cs, d)), u => Laws.all_values(W, t, cs), u => False{})(Unit{}), True{}, Equal.sym(Bool, Bool.pick(Unit -> Bool, Laws.is_value(W, K.lookup(W, cs, d)), u => Laws.all_values(W, t, cs), u => False{})(Unit{}), False{}, L.pick_f(Bool, Laws.all_values(W, t, cs), False{}, Laws.is_value(W, K.lookup(W, cs, d)), n)), ha)))

def lookup_some_tail(-W: Data, +k: Nat, +o: K.Outcome<W>, +t: List<&2, K.Cell<W>>, +d: Nat, +n: {Nat.is_eq(k, d) == False{} : Bool}, +r: Sigma<&2, &2, K.Outcome<W>, o2 => {K.lookup(W, t, d) == Some{o2} : Maybe<&2, K.Outcome<W>>}>) -> Sigma<&2, &2, K.Outcome<W>, w => {K.lookup(W, K.Cell{k, o} <> t, d) == Some{w} : Maybe<&2, K.Outcome<W>>}>:
  match r:
    case Tuple{o2, e2}:
      Tuple{o2, Equal.trans(Maybe<&2, K.Outcome<W>>, K.lookup(W, K.Cell{k, o} <> t, d), K.lookup(W, t, d), Some{o2}, L.pick_f(Maybe<&2, K.Outcome<W>>, Some{o}, K.lookup(W, t, d), Nat.is_eq(k, d), n), e2)}

def lookup_some(-W: Data, +cs: List<&2, K.Cell<W>>, +d: Nat, +h: {K.has(K.cell_ids(W, cs), d) == True{} : Bool}) -> Sigma<&2, &2, K.Outcome<W>, o => {K.lookup(W, cs, d) == Some{o} : Maybe<&2, K.Outcome<W>>}>:
  match cs:
    case Nil{}:
      L.absurd_ft(Sigma<&2, &2, K.Outcome<W>, o => {K.lookup(W, Nil{}, d) == Some{o} : Maybe<&2, K.Outcome<W>>}>, h)
    case K.Cell{+k, +o} <> +t:
      N.eq_dec(Sigma<&2, &2, K.Outcome<W>, w => {K.lookup(W, K.Cell{k, o} <> t, d) == Some{w} : Maybe<&2, K.Outcome<W>>}>, k, d,
        +y => Tuple{o, L.pick_t(Maybe<&2, K.Outcome<W>>, Some{o}, K.lookup(W, t, d), Nat.is_eq(k, d), y)},
        +n => lookup_some_tail(W, k, o, t, d, n, lookup_some(W, t, d, S.has_split_tail(k, K.cell_ids(W, t), d, n, h))))

def isv_of(-W: Data, +o: K.Outcome<W>, +h: {K.failure(W, Some{o}) == None{} : Maybe<&2, K.Error>}) -> {Laws.is_value(W, Some{o}) == True{} : Bool}:
  match o:
    case K.Value{+v}:
      {==}
    case K.Failed{+e}:
      L.none_not_some(K.Error, {Laws.is_value(W, Some{K.Failed{e}}) == True{} : Bool}, e, Equal.sym(Maybe<&2, K.Error>, Some{e}, None{}, h))

# A first failure that is absent, on mapped dependencies, means every dependency is a value.
def head_none(-W: Data, +o: K.Outcome<W>, +rest: Maybe<&2, K.Error>, +h: {K.failure_or_rest(W, K.failure(W, Some{o}), u => rest) == None{} : Maybe<&2, K.Error>}) -> {K.failure(W, Some{o}) == None{} : Maybe<&2, K.Error>}:
  match o:
    case K.Value{+v}:
      {==}
    case K.Failed{+e}:
      L.none_not_some(K.Error, {K.failure(W, Some{K.Failed{e}}) == None{} : Maybe<&2, K.Error>}, e, Equal.sym(Maybe<&2, K.Error>, Some{e}, None{}, h))

def aof_fin(-W: Data, +d: Nat, +t: List<&2, Nat>, +cs: List<&2, K.Cell<W>>, +o: K.Outcome<W>, +e: {K.lookup(W, cs, d) == Some{o} : Maybe<&2, K.Outcome<W>>}, +hff: {K.first_failure(W, d <> t, cs) == None{} : Maybe<&2, K.Error>}, +hn: {K.failure(W, Some{o}) == None{} : Maybe<&2, K.Error>}, rec: {K.first_failure(W, t, cs) == None{} : Maybe<&2, K.Error>} -> {Laws.all_values(W, t, cs) == True{} : Bool}) -> {Laws.all_values(W, d <> t, cs) == True{} : Bool}:
  Equal.trans(Bool, Laws.all_values(W, d <> t, cs), Laws.all_values(W, t, cs), True{},
    L.pick_t(Bool, Laws.all_values(W, t, cs), False{}, Laws.is_value(W, K.lookup(W, cs, d)), L.subst(Maybe<&2, K.Outcome<W>>, Some{o}, K.lookup(W, cs, d), w => {Laws.is_value(W, w) == True{} : Bool}, Equal.sym(Maybe<&2, K.Outcome<W>>, K.lookup(W, cs, d), Some{o}, e), isv_of(W, o, hn))),
    rec(Equal.trans(Maybe<&2, K.Error>, K.first_failure(W, t, cs), K.first_failure(W, d <> t, cs), None{}, Equal.sym(Maybe<&2, K.Error>, K.first_failure(W, d <> t, cs), K.first_failure(W, t, cs), Equal.trans(Maybe<&2, K.Error>, K.first_failure(W, d <> t, cs), K.failure_or_rest(W, None{}, u => K.first_failure(W, t, cs)), K.first_failure(W, t, cs), Equal.cong(Maybe<&2, K.Error>, Maybe<&2, K.Error>, w => K.failure_or_rest(W, w, u => K.first_failure(W, t, cs)), K.failure(W, K.lookup(W, cs, d)), None{}, L.subst(Maybe<&2, K.Outcome<W>>, Some{o}, K.lookup(W, cs, d), w => {K.failure(W, w) == None{} : Maybe<&2, K.Error>}, Equal.sym(Maybe<&2, K.Outcome<W>>, K.lookup(W, cs, d), Some{o}, e), hn)), {==})), hff)))

def aof_ex(-W: Data, +d: Nat, +t: List<&2, Nat>, +cs: List<&2, K.Cell<W>>, +ex: Sigma<&2, &2, K.Outcome<W>, o => {K.lookup(W, cs, d) == Some{o} : Maybe<&2, K.Outcome<W>>}>, +hff: {K.first_failure(W, d <> t, cs) == None{} : Maybe<&2, K.Error>}, rec: {K.first_failure(W, t, cs) == None{} : Maybe<&2, K.Error>} -> {Laws.all_values(W, t, cs) == True{} : Bool}) -> {Laws.all_values(W, d <> t, cs) == True{} : Bool}:
  match ex:
    case Tuple{o, e}:
      aof_fin(W, d, t, cs, o, e, hff, head_none(W, o, K.first_failure(W, t, cs), L.subst(Maybe<&2, K.Outcome<W>>, K.lookup(W, cs, d), Some{o}, w => {K.failure_or_rest(W, K.failure(W, w), u => K.first_failure(W, t, cs)) == None{} : Maybe<&2, K.Error>}, e, hff)), rec)

def all_of_ff(-W: Data, +ds: List<&2, Nat>, +cs: List<&2, K.Cell<W>>, +hs: {K.subset(ds, K.cell_ids(W, cs)) == True{} : Bool}, +hff: {K.first_failure(W, ds, cs) == None{} : Maybe<&2, K.Error>}) -> {Laws.all_values(W, ds, cs) == True{} : Bool}:
  match ds:
    case Nil{}:
      {==}
    case +d <> +t:
      aof_ex(W, d, t, cs, lookup_some(W, cs, d, L.and_l(K.has(K.cell_ids(W, cs), d), K.subset(t, K.cell_ids(W, cs)), hs)), hff, h2 => all_of_ff(W, t, cs, L.and_r(K.has(K.cell_ids(W, cs), d), K.subset(t, K.cell_ids(W, cs)), hs), h2))
