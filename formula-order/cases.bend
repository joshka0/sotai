import Base
import ./Kernel.bend as K

def overlap() -> List<&2, K.Column>:
  [K.Column{0n, [1n, 2n], None{}}, K.Column{1n, [0n], None{}}, K.Column{2n, [1n], None{}}]

def self_loop() -> List<&2, K.Column>:
  [K.Column{0n, [0n], None{}}]

def reads_loop() -> List<&2, K.Column>:
  [K.Column{0n, [1n], None{}}, K.Column{1n, [2n], None{}}, K.Column{2n, [2n], None{}}]

def loop_own_error() -> List<&2, K.Column>:
  [K.Column{0n, [0n], Some{K.Ref{}}}]

def dependency_priority() -> List<&2, K.Column>:
  [K.Column{0n, [2n, 1n], None{}}, K.Column{1n, Nil{}, Some{K.Error{}}}, K.Column{2n, Nil{}, Some{K.Ref{}}}]

def own_priority() -> List<&2, K.Column>:
  [K.Column{0n, [1n], Some{K.Unsupported{}}}, K.Column{1n, [1n], None{}}]

def chain() -> List<&2, K.Column>:
  [K.Column{0n, [1n], None{}}, K.Column{1n, Nil{}, None{}}]

def values(xs: List<&2, K.Column>) -> List<&2, K.Cell<Nat>>:
  match xs:
    case Nil{}: Nil{}
    case K.Column{+id, deps, own} <> rest: K.Cell{id, K.Value{id}} <> values(rest)

def ids(xs: List<&2, K.PlanColumn>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case K.PlanColumn{id, deps, error} <> rest: id <> ids(rest)

def nat_list_eq(xs: List<&2, Nat>, ys: List<&2, Nat>) -> Bool:
  match xs:
    case Nil{}:
      match ys:
        case Nil{}: True{}
        case h <> t: False{}
    case h <> t:
      match ys:
        case Nil{}: False{}
        case k <> u: Nat.is_eq(h, k) && nat_list_eq(t, u)

def error_code(error: K.Error) -> Nat:
  match error:
    case K.Error{}: 0n
    case K.Ref{}: 1n
    case K.Unsupported{}: 2n
    case K.Budget{}: 3n
    case K.Cycle{}: 4n

def failed(found: Maybe<&2, K.Outcome<Nat>>, wanted: K.Error) -> Bool:
  match found:
    case Some{K.Failed{error}}: Nat.is_eq(error_code(error), error_code(wanted))
    case other: False{}

def value(found: Maybe<&2, K.Outcome<Nat>>, wanted: Nat) -> Bool:
  match found:
    case Some{K.Value{v}}: Nat.is_eq(v, wanted)
    case other: False{}

def no_calls(row: K.Row<Nat>) -> Bool:
  match row:
    case K.Row{cells, calls}: List.is_empty(&2, K.Call<Nat>, calls)

def row_cells(row: K.Row<Nat>) -> List<&2, K.Cell<Nat>>:
  match row:
    case K.Row{cells, calls}: cells

def call_ids(xs: List<&2, K.Call<Nat>>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case K.Call{id, computed} <> rest: id <> call_ids(rest)

def row_call_ids(row: K.Row<Nat>) -> List<&2, Nat>:
  match row:
    case K.Row{cells, calls}: call_ids(calls)

def all_cycle(xs: List<&2, Nat>, +row: K.Row<Nat>) -> Bool:
  match xs:
    case Nil{}: True{}
    case id <> rest: failed(K.lookup(Nat, row_cells(row), id), K.Cycle{}) && all_cycle(rest, row)

def overlap_case() -> Bool:
  +graph = overlap()
  +plan = K.planColumns(graph)
  +row = K.cellOutcomes(Nat, plan, values(graph))
  K.valid_input(graph) && K.valid_evaluations(Nat, graph, values(graph)) && K.on_loop(graph, 0n) && K.on_loop(graph, 1n) && K.on_loop(graph, 2n) && K.unique(ids(plan)) && K.subset([0n, 1n, 2n], ids(plan)) && Nat.is_eq(List.length(&2, K.PlanColumn, plan), 3n) && all_cycle([0n, 1n, 2n], row) && no_calls(row)

def self_loop_case() -> Bool:
  +graph = self_loop()
  +plan = K.planColumns(graph)
  +row = K.cellOutcomes(Nat, plan, values(graph))
  K.valid_input(graph) && K.valid_evaluations(Nat, graph, values(graph)) && K.on_loop(graph, 0n) && nat_list_eq(ids(plan), [0n]) && all_cycle([0n], row) && no_calls(row)

def reads_loop_case() -> Bool:
  +graph = reads_loop()
  +plan = K.planColumns(graph)
  +row = K.cellOutcomes(Nat, plan, values(graph))
  K.valid_input(graph) && K.valid_evaluations(Nat, graph, values(graph)) && Bool.not(K.on_loop(graph, 0n)) && Bool.not(K.on_loop(graph, 1n)) && K.on_loop(graph, 2n) && nat_list_eq(ids(plan), [2n, 1n, 0n]) && all_cycle([0n, 1n, 2n], row) && no_calls(row)

def empty_case() -> Bool:
  +graph : List<&2, K.Column> = Nil{}
  +row = K.cellOutcomes(Nat, K.planColumns(graph), Nil{})
  K.valid_input(graph) && K.valid_evaluations(Nat, graph, Nil{}) && List.is_empty(&2, K.PlanColumn, K.planColumns(graph)) && List.is_empty(&2, K.Cell<Nat>, row_cells(row)) && no_calls(row)

def loop_own_error_case() -> Bool:
  +graph = loop_own_error()
  +row = K.cellOutcomes(Nat, K.planColumns(graph), values(graph))
  K.valid_input(graph) && K.valid_evaluations(Nat, graph, values(graph)) && all_cycle([0n], row) && no_calls(row)

def dependency_priority_case() -> Bool:
  +graph = dependency_priority()
  +row = K.cellOutcomes(Nat, K.planColumns(graph), values(graph))
  K.valid_input(graph) && K.valid_evaluations(Nat, graph, values(graph)) && failed(K.lookup(Nat, row_cells(row), 0n), K.Ref{}) && no_calls(row)

def own_priority_case() -> Bool:
  +graph = own_priority()
  +row = K.cellOutcomes(Nat, K.planColumns(graph), values(graph))
  K.valid_input(graph) && K.valid_evaluations(Nat, graph, values(graph)) && failed(K.lookup(Nat, row_cells(row), 0n), K.Unsupported{}) && failed(K.lookup(Nat, row_cells(row), 1n), K.Cycle{}) && no_calls(row)

def chain_case() -> Bool:
  +graph = chain()
  +plan = K.planColumns(graph)
  +row = K.cellOutcomes(Nat, plan, values(graph))
  K.valid_input(graph) && K.valid_evaluations(Nat, graph, values(graph)) && nat_list_eq(ids(plan), [1n, 0n]) && nat_list_eq(row_call_ids(row), [1n, 0n]) && value(K.lookup(Nat, row_cells(row), 0n), 0n) && value(K.lookup(Nat, row_cells(row), 1n), 1n)

def evaluation_error_case() -> Bool:
  +graph = chain()
  +evals : List<&2, K.Cell<Nat>> = [K.Cell{0n, K.Value{0n}}, K.Cell{1n, K.Failed{K.Budget{}}}]
  +row = K.cellOutcomes(Nat, K.planColumns(graph), evals)
  K.valid_input(graph) && K.valid_evaluations(Nat, graph, evals) && failed(K.lookup(Nat, row_cells(row), 0n), K.Budget{}) && failed(K.lookup(Nat, row_cells(row), 1n), K.Budget{}) && nat_list_eq(row_call_ids(row), [1n])
