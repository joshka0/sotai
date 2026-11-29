import Base

type Error is Data:
  Error{}
  Ref{}
  Unsupported{}
  Budget{}
  Cycle{}

type Column is Data:
  Column{id: Nat, deps: List<&2, Nat>, own: Maybe<&2, Error>}

type PlanColumn is Data:
  PlanColumn{id: Nat, deps: List<&2, Nat>, fixed: Maybe<&2, Error>}

type Outcome<-V: Data> is Data:
  Value{value: V}
  Failed{error: Error}

type Cell<-V: Data> is Data:
  Cell{id: Nat, outcome: Outcome<V>}

type Call<-V: Data> is Data:
  Call{id: Nat, computed: List<&2, Cell<V>>}

type Row<-V: Data> is Data:
  Row{cells: List<&2, Cell<V>>, calls: List<&2, Call<V>>}

type Reach is Data:
  Reach{id: Nat, targets: List<&2, Nat>}

def has(+xs: List<&2, Nat>, +id: Nat) -> Bool:
  List.contains(~Nat, ~Nat.is_eq, xs, id)

def ids(xs: List<&2, Column>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case Column{id, deps, own} <> rest: id <> ids(rest)

def unique(xs: List<&2, Nat>) -> Bool:
  match xs:
    case Nil{}: True{}
    case h <> +rest: Bool.not(has(rest, h)) && unique(rest)

def subset(xs: List<&2, Nat>, +ys: List<&2, Nat>) -> Bool:
  match xs:
    case Nil{}: True{}
    case h <> rest: has(ys, h) && subset(rest, ys)

def own_valid(own: Maybe<&2, Error>) -> Bool:
  match own:
    case None{}: True{}
    case Some{Error{}}: True{}
    case Some{Ref{}}: True{}
    case Some{Unsupported{}}: True{}
    case other: False{}

def columns_valid(xs: List<&2, Column>, +all: List<&2, Nat>) -> Bool:
  match xs:
    case Nil{}: True{}
    case Column{id, +deps, own} <> rest:
      unique(deps) && subset(deps, all) && own_valid(own) && columns_valid(rest, all)

def valid_input(+xs: List<&2, Column>) -> Bool:
  unique(ids(xs)) && columns_valid(xs, ids(xs))

def deps_of(xs: List<&2, Column>, +id: Nat) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case Column{+key, deps, own} <> rest:
      Bool.pick(Unit -> List<&2, Nat>, Nat.is_eq(key, id), u => deps, u => deps_of(rest, id))(Unit{})

type Frontier is Data:
  Frontier{seen: List<&2, Nat>, pending: List<&2, Nat>}

# Add each newly reached id once.
def discover(xs: List<&2, Nat>, state: Frontier) -> Frontier:
  match xs:
    case Nil{}: state
    case +h <> rest:
      match state:
        case Frontier{+seen, +next}:
          +fresh = Bool.not(has(seen, h))
          discover(rest, Frontier{Bool.pick(List<&2, Nat>, fresh, h <> seen, seen), Bool.pick(List<&2, Nat>, fresh, h <> next, next)})

def expand(frontier: List<&2, Nat>, +graph: List<&2, Column>, state: Frontier) -> Frontier:
  match frontier:
    case Nil{}: state
    case h <> rest: expand(rest, graph, discover(deps_of(graph, h), state))

# One structural pass over n layers. No fixed-point test and no DFS stack.
def walk(fuel: Nat, +graph: List<&2, Column>, state: Frontier) -> List<&2, Nat>:
  match fuel:
    case 0n:
      match state:
        case Frontier{seen, pending}: seen
    case 1n+p:
      match state:
        case Frontier{seen, frontier}:
          match frontier:
            case Nil{}: seen
            case h <> rest: walk(p, graph, expand(h <> rest, graph, Frontier{seen, Nil{}}))

def reachable(+graph: List<&2, Column>, id: Nat) -> List<&2, Nat>:
  walk(List.length(&2, Column, graph), graph, Frontier{Nil{}, [id]})

def on_loop(+graph: List<&2, Column>, +id: Nat) -> Bool:
  has(reachable(graph, id), id)

def reach_table(xs: List<&2, Column>, +graph: List<&2, Column>) -> List<&2, Reach>:
  match xs:
    case Nil{}: Nil{}
    case Column{+id, deps, own} <> rest: Reach{id, reachable(graph, id)} <> reach_table(rest, graph)

def reaches(rs: List<&2, Reach>, +from: Nat, +to: Nat) -> Bool:
  match rs:
    case Nil{}: False{}
    case Reach{key, targets} <> rest:
      Bool.pick(Unit -> Bool, Nat.is_eq(key, from), u => has(targets, to), u => reaches(rest, from, to))(Unit{})

def same_loop(+rs: List<&2, Reach>, +a: Nat, +b: Nat) -> Bool:
  reaches(rs, a, b) && reaches(rs, b, a)

def ready(deps: List<&2, Nat>, +id: Nat, +rs: List<&2, Reach>, +placed: List<&2, Nat>) -> Bool:
  match deps:
    case Nil{}: True{}
    case +dep <> rest: (has(placed, dep) || same_loop(rs, id, dep)) && ready(rest, id, rs, placed)

def first_ready(xs: List<&2, Column>, +rs: List<&2, Reach>, +placed: List<&2, Nat>) -> Maybe<&2, Column>:
  match xs:
    case Nil{}: None{}
    case +c <> rest:
      match c:
        case Column{+id, +deps, own}:
          Bool.pick(Unit -> Maybe<&2, Column>, Bool.not(has(placed, id)) && ready(deps, id, rs, placed), u => Some{c}, u => first_ready(rest, rs, placed))(Unit{})

def fixed_column(+rs: List<&2, Reach>, c: Column) -> PlanColumn:
  match c:
    case Column{+id, deps, own}:
      PlanColumn{id, deps, Bool.pick(Maybe<&2, Error>, reaches(rs, id, id), Some{Cycle{}}, own)}

def schedule(fuel: Nat, choice: Maybe<&2, Column>, +graph: List<&2, Column>, +rs: List<&2, Reach>, +placed: List<&2, Nat>, reversed: List<&2, PlanColumn>) -> List<&2, PlanColumn>:
  match fuel:
    case 0n: List.reverse(&2, PlanColumn, reversed)
    case 1n+p:
      match choice:
        case None{}: List.reverse(&2, PlanColumn, reversed)
        case Some{+c}:
          match c:
            case Column{+id, deps, own}:
              schedule(p, first_ready(graph, rs, id <> placed), graph, rs, id <> placed, fixed_column(rs, c) <> reversed)

def planColumns(+columns: List<&2, Column>) -> List<&2, PlanColumn>:
  +rs = reach_table(columns, columns)
  schedule(List.length(&2, Column, columns), first_ready(columns, rs, Nil{}), columns, rs, Nil{}, Nil{})

def lookup(-V: Data, cells: List<&2, Cell<V>>, +id: Nat) -> Maybe<&2, Outcome<V>>:
  match cells:
    case Nil{}: None{}
    case Cell{key, outcome} <> rest:
      Bool.pick(Unit -> Maybe<&2, Outcome<V>>, Nat.is_eq(key, id), u => Some{outcome}, u => lookup(V, rest, id))(Unit{})

def failure(-V: Data, outcome: Maybe<&2, Outcome<V>>) -> Maybe<&2, Error>:
  match outcome:
    case Some{Failed{error}}: Some{error}
    case other: None{}

def failure_or_rest(-V: Data, found: Maybe<&2, Error>, rest: Unit -> Maybe<&2, Error>) -> Maybe<&2, Error>:
  match found:
    case None{}: rest(Unit{})
    case Some{error}: Some{error}

def first_failure(-V: Data, deps: List<&2, Nat>, +cells: List<&2, Cell<V>>) -> Maybe<&2, Error>:
  match deps:
    case Nil{}: None{}
    case id <> rest: failure_or_rest(V, failure(V, lookup(V, cells, id)), u => first_failure(V, rest, cells))

# The missing-outcome branch is outside valid_evaluations, never a native fallback.
def supplied(-V: Data, outcome: Maybe<&2, Outcome<V>>) -> Outcome<V>:
  match outcome:
    case None{}: Failed{Error{}}
    case Some{value}: value

def evaluate_or_fail(-V: Data, +id: Nat, dep_error: Maybe<&2, Error>, +evaluations: List<&2, Cell<V>>, +cells: List<&2, Cell<V>>, calls: List<&2, Call<V>>) -> Row<V>:
  match dep_error:
    case Some{error}: Row{Cell{id, Failed{error}} <> cells, calls}
    case None{}: Row{Cell{id, supplied(V, lookup(V, evaluations, id))} <> cells, Call{id, List.reverse(&2, Cell<V>, cells)} <> calls}

def step(-V: Data, +id: Nat, fixed: Maybe<&2, Error>, deps: List<&2, Nat>, +evaluations: List<&2, Cell<V>>, +cells: List<&2, Cell<V>>, calls: List<&2, Call<V>>) -> Row<V>:
  match fixed:
    case Some{error}: Row{Cell{id, Failed{error}} <> cells, calls}
    case None{}: evaluate_or_fail(V, id, first_failure(V, deps, cells), evaluations, cells, calls)

def run(-V: Data, plan: List<&2, PlanColumn>, +evaluations: List<&2, Cell<V>>, state: Row<V>) -> Row<V>:
  match plan:
    case Nil{}:
      match state:
        case Row{cells, calls}: Row{List.reverse(&2, Cell<V>, cells), List.reverse(&2, Call<V>, calls)}
    case PlanColumn{id, deps, fixed} <> rest:
      match state:
        case Row{cells, calls}: run(V, rest, evaluations, step(V, id, fixed, deps, evaluations, cells, calls))

def cellOutcomes(-V: Data, plan: List<&2, PlanColumn>, evaluations: List<&2, Cell<V>>) -> Row<V>:
  run(V, plan, evaluations, Row{Nil{}, Nil{}})

def cell_ids(-V: Data, cells: List<&2, Cell<V>>) -> List<&2, Nat>:
  match cells:
    case Nil{}: Nil{}
    case Cell{id, value} <> rest: id <> cell_ids(V, rest)

def evaluation_valid(-V: Data, outcome: Outcome<V>) -> Bool:
  match outcome:
    case Value{value}: True{}
    case Failed{Error{}}: True{}
    case Failed{Unsupported{}}: True{}
    case Failed{Budget{}}: True{}
    case other: False{}

def evaluations_valid(-V: Data, cells: List<&2, Cell<V>>) -> Bool:
  match cells:
    case Nil{}: True{}
    case Cell{id, outcome} <> rest: evaluation_valid(V, outcome) && evaluations_valid(V, rest)

def valid_evaluations(-V: Data, +graph: List<&2, Column>, +evaluations: List<&2, Cell<V>>) -> Bool:
  unique(cell_ids(V, evaluations)) && subset(ids(graph), cell_ids(V, evaluations)) && subset(cell_ids(V, evaluations), ids(graph)) && evaluations_valid(V, evaluations)
