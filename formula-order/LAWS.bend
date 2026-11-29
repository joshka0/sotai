import Base
import ./Kernel.bend as K
import ./cases.bend as C

def input_column(xs: List<&2, K.Column>, +id: Nat) -> Maybe<&2, K.Column>:
  match xs:
    case Nil{}: None{}
    case +c <> rest:
      match c:
        case K.Column{key, deps, own}:
          Bool.pick(Unit -> Maybe<&2, K.Column>, Nat.is_eq(key, id), u => Some{c}, u => input_column(rest, id))(Unit{})

def planned_column(xs: List<&2, K.PlanColumn>, +id: Nat) -> Maybe<&2, K.PlanColumn>:
  match xs:
    case Nil{}: None{}
    case +c <> rest:
      match c:
        case K.PlanColumn{key, deps, fixed}:
          Bool.pick(Unit -> Maybe<&2, K.PlanColumn>, Nat.is_eq(key, id), u => Some{c}, u => planned_column(rest, id))(Unit{})

def plan_ids(xs: List<&2, K.PlanColumn>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case K.PlanColumn{id, deps, fixed} <> rest: id <> plan_ids(rest)

def cells(-V: Data, row: K.Row<V>) -> List<&2, K.Cell<V>>:
  match row:
    case K.Row{xs, calls}: xs

def calls(-V: Data, row: K.Row<V>) -> List<&2, K.Call<V>>:
  match row:
    case K.Row{xs, calls}: calls

def call_ids(-V: Data, xs: List<&2, K.Call<V>>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case K.Call{id, computed} <> rest: id <> call_ids(V, rest)

def result(-V: Data, +graph: List<&2, K.Column>, evaluations: List<&2, K.Cell<V>>, id: Nat) -> Maybe<&2, K.Outcome<V>>:
  K.lookup(V, cells(V, K.cellOutcomes(V, K.planColumns(graph), evaluations)), id)

def evaluated(-V: Data, +graph: List<&2, K.Column>, evaluations: List<&2, K.Cell<V>>, id: Nat) -> Bool:
  K.has(call_ids(V, calls(V, K.cellOutcomes(V, K.planColumns(graph), evaluations))), id)

# A path lists the vertices after its source. [] is the zero-step path.
def path_follows(path: List<&2, Nat>, +graph: List<&2, K.Column>, +from: Nat, +to: Nat) -> Bool:
  match path:
    case Nil{}: Nat.is_eq(from, to)
    case +next <> rest: K.has(K.deps_of(graph, from), next) && path_follows(rest, graph, next, to)

def positive(path: List<&2, Nat>) -> Bool:
  match path:
    case Nil{}: False{}
    case h <> rest: True{}

def is_value(-V: Data, found: Maybe<&2, K.Outcome<V>>) -> Bool:
  match found:
    case Some{K.Value{value}}: True{}
    case other: False{}

def all_values(-V: Data, deps: List<&2, Nat>, +computed: List<&2, K.Cell<V>>) -> Bool:
  match deps:
    case Nil{}: True{}
    case id <> rest:
      found = K.lookup(V, computed, id)
      Bool.pick(Unit -> Bool, is_value(V, found), u => all_values(V, rest, computed), u => False{})(Unit{})

def before(+order: List<&2, Nat>, +first: Nat, +second: Nat) -> Bool:
  match order:
    case Nil{}: False{}
    case +id <> rest:
      Bool.pick(Unit -> Bool, Nat.is_eq(id, second), u => False{}, u => Bool.pick(Unit -> Bool, Nat.is_eq(id, first), v => K.has(rest, second), v => before(rest, first, second))(Unit{}))(Unit{})

def prefix_before(-V: Data, xs: List<&2, K.Cell<V>>, +id: Nat) -> List<&2, K.Cell<V>>:
  match xs:
    case Nil{}: Nil{}
    case +c <> rest:
      match c:
        case K.Cell{key, value}:
          Bool.pick(Unit -> List<&2, K.Cell<V>>, Nat.is_eq(key, id), u => Nil{}, u => c <> prefix_before(V, rest, id))(Unit{})

law reachable_has_positive_path:
  for +graph: List<&2, K.Column>
  for valid: {K.valid_input(graph) == True{} : Bool}
  for +source: Nat
  for +target: Nat
  for listed: {K.has(K.ids(graph), source) && K.has(K.ids(graph), target) == True{} : Bool}
  for reached: {K.has(K.reachable(graph, source), target) == True{} : Bool}
  exs path: List<&2, Nat>
  {positive(path) && path_follows(path, graph, source, target) && Nat.is_le(List.length(&2, Nat, path), List.length(&2, K.Column, graph)) == True{} : Bool}

law positive_path_is_reachable:
  for +graph: List<&2, K.Column>
  for valid: {K.valid_input(graph) == True{} : Bool}
  for +source: Nat
  for +target: Nat
  for listed: {K.has(K.ids(graph), source) && K.has(K.ids(graph), target) == True{} : Bool}
  for +path: List<&2, Nat>
  for witness: {positive(path) && path_follows(path, graph, source, target) == True{} : Bool}
  {K.has(K.reachable(graph, source), target) == True{} : Bool}

law loop_columns_are_cycle:
  for -V: Data
  for +graph: List<&2, K.Column>
  for valid: {K.valid_input(graph) == True{} : Bool}
  for +evals: List<&2, K.Cell<V>>
  for outcomes_valid: {K.valid_evaluations(V, graph, evals) == True{} : Bool}
  for +id: Nat
  for +deps: List<&2, Nat>
  for +own: Maybe<&2, K.Error>
  for listed: {input_column(graph, id) == Some{K.Column{id, deps, own}} : Maybe<&2, K.Column>}
  for loop: {K.on_loop(graph, id) == True{} : Bool}
  {(planned_column(K.planColumns(graph), id), result(V, graph, evals, id), evaluated(V, graph, evals, id)) == (Some{K.PlanColumn{id, deps, Some{K.Cycle{}}}}, Some{K.Failed{K.Cycle{}}}, False{}) : Maybe<&2, K.PlanColumn> & Maybe<&2, K.Outcome<V>> & Bool}

law nonloop_plan_keeps_own_error:
  for +graph: List<&2, K.Column>
  for valid: {K.valid_input(graph) == True{} : Bool}
  for +id: Nat
  for +deps: List<&2, Nat>
  for +own: Maybe<&2, K.Error>
  for listed: {input_column(graph, id) == Some{K.Column{id, deps, own}} : Maybe<&2, K.Column>}
  for no_loop: {K.on_loop(graph, id) == False{} : Bool}
  {planned_column(K.planColumns(graph), id) == Some{K.PlanColumn{id, deps, own}} : Maybe<&2, K.PlanColumn>}

law own_error_wins_off_loop:
  for -V: Data
  for +graph: List<&2, K.Column>
  for valid: {K.valid_input(graph) == True{} : Bool}
  for +evals: List<&2, K.Cell<V>>
  for outcomes_valid: {K.valid_evaluations(V, graph, evals) == True{} : Bool}
  for +id: Nat
  for +deps: List<&2, Nat>
  for +error: K.Error
  for listed: {input_column(graph, id) == Some{K.Column{id, deps, Some{error}}} : Maybe<&2, K.Column>}
  for no_loop: {K.on_loop(graph, id) == False{} : Bool}
  {(result(V, graph, evals, id), evaluated(V, graph, evals, id)) == (Some{K.Failed{error}}, False{}) : Maybe<&2, K.Outcome<V>> & Bool}

law first_failing_dependency_wins:
  for -V: Data
  for +graph: List<&2, K.Column>
  for valid: {K.valid_input(graph) == True{} : Bool}
  for +evals: List<&2, K.Cell<V>>
  for outcomes_valid: {K.valid_evaluations(V, graph, evals) == True{} : Bool}
  for +id: Nat
  for +earlier: List<&2, Nat>
  for +failed: Nat
  for +later: List<&2, Nat>
  for +error: K.Error
  for listed: {input_column(graph, id) == Some{K.Column{id, List.append(&2, Nat, earlier, failed <> later), None{}}} : Maybe<&2, K.Column>}
  for no_loop: {K.on_loop(graph, id) == False{} : Bool}
  for earlier_succeeded: {all_values(V, earlier, cells(V, K.cellOutcomes(V, K.planColumns(graph), evals))) == True{} : Bool}
  for dependency_failed: {result(V, graph, evals, failed) == Some{K.Failed{error}} : Maybe<&2, K.Outcome<V>>}
  {(result(V, graph, evals, id), evaluated(V, graph, evals, id)) == (Some{K.Failed{error}}, False{}) : Maybe<&2, K.Outcome<V>> & Bool}

law ready_column_uses_evaluation:
  for -V: Data
  for +graph: List<&2, K.Column>
  for valid: {K.valid_input(graph) == True{} : Bool}
  for +evals: List<&2, K.Cell<V>>
  for outcomes_valid: {K.valid_evaluations(V, graph, evals) == True{} : Bool}
  for +id: Nat
  for +deps: List<&2, Nat>
  for listed: {input_column(graph, id) == Some{K.Column{id, deps, None{}}} : Maybe<&2, K.Column>}
  for no_loop: {K.on_loop(graph, id) == False{} : Bool}
  for dependencies_succeeded: {all_values(V, deps, cells(V, K.cellOutcomes(V, K.planColumns(graph), evals))) == True{} : Bool}
  {(result(V, graph, evals, id), evaluated(V, graph, evals, id)) == (K.lookup(V, evals, id), True{}) : Maybe<&2, K.Outcome<V>> & Bool}

law every_column_exactly_once:
  for -V: Data
  for +graph: List<&2, K.Column>
  for valid: {K.valid_input(graph) == True{} : Bool}
  for +evals: List<&2, K.Cell<V>>
  for outcomes_valid: {K.valid_evaluations(V, graph, evals) == True{} : Bool}
  {K.unique(plan_ids(K.planColumns(graph))) && K.subset(K.ids(graph), plan_ids(K.planColumns(graph))) && K.subset(plan_ids(K.planColumns(graph)), K.ids(graph)) && K.unique(K.cell_ids(V, cells(V, K.cellOutcomes(V, K.planColumns(graph), evals)))) && K.subset(K.ids(graph), K.cell_ids(V, cells(V, K.cellOutcomes(V, K.planColumns(graph), evals)))) && K.subset(K.cell_ids(V, cells(V, K.cellOutcomes(V, K.planColumns(graph), evals))), K.ids(graph)) == True{} : Bool}

law dependencies_outside_loop_come_first:
  for +graph: List<&2, K.Column>
  for valid: {K.valid_input(graph) == True{} : Bool}
  for +id: Nat
  for listed: {K.has(K.ids(graph), id) == True{} : Bool}
  for +dep: Nat
  for dependency: {K.has(K.deps_of(graph, id), dep) == True{} : Bool}
  for outside: {K.has(K.reachable(graph, dep), id) == False{} : Bool}
  {before(plan_ids(K.planColumns(graph)), dep, id) == True{} : Bool}

law only_error_free_columns_evaluate:
  for -V: Data
  for +graph: List<&2, K.Column>
  for valid: {K.valid_input(graph) == True{} : Bool}
  for +evals: List<&2, K.Cell<V>>
  for outcomes_valid: {K.valid_evaluations(V, graph, evals) == True{} : Bool}
  for +id: Nat
  for listed: {K.has(K.ids(graph), id) == True{} : Bool}
  for ran: {evaluated(V, graph, evals, id) == True{} : Bool}
  {K.on_loop(graph, id) == False{} : Bool} & {input_column(graph, id) == Some{K.Column{id, K.deps_of(graph, id), None{}}} : Maybe<&2, K.Column>} & {all_values(V, K.deps_of(graph, id), cells(V, K.cellOutcomes(V, K.planColumns(graph), evals))) == True{} : Bool}

law evaluation_call_ids_are_unique:
  for -V: Data
  for +graph: List<&2, K.Column>
  for valid: {K.valid_input(graph) == True{} : Bool}
  for +evals: List<&2, K.Cell<V>>
  for outcomes_valid: {K.valid_evaluations(V, graph, evals) == True{} : Bool}
  {K.unique(call_ids(V, calls(V, K.cellOutcomes(V, K.planColumns(graph), evals)))) == True{} : Bool}

law evaluation_reads_only_computed_dependencies:
  for -V: Data
  for +graph: List<&2, K.Column>
  for valid: {K.valid_input(graph) == True{} : Bool}
  for +evals: List<&2, K.Cell<V>>
  for outcomes_valid: {K.valid_evaluations(V, graph, evals) == True{} : Bool}
  for +id: Nat
  for +snapshot: List<&2, K.Cell<V>>
  for +earlier_calls: List<&2, K.Call<V>>
  for +later_calls: List<&2, K.Call<V>>
  for call_recorded: {calls(V, K.cellOutcomes(V, K.planColumns(graph), evals)) == List.append(&2, K.Call<V>, earlier_calls, K.Call{id, snapshot} <> later_calls) : List<&2, K.Call<V>>}
  {K.subset(K.deps_of(graph, id), K.cell_ids(V, snapshot)) == True{} : Bool} & {snapshot == prefix_before(V, cells(V, K.cellOutcomes(V, K.planColumns(graph), evals)), id) : List<&2, K.Cell<V>>}

law no_spontaneous_cycle:
  for -V: Data
  for +graph: List<&2, K.Column>
  for valid: {K.valid_input(graph) == True{} : Bool}
  for +evals: List<&2, K.Cell<V>>
  for outcomes_valid: {K.valid_evaluations(V, graph, evals) == True{} : Bool}
  for +id: Nat
  for listed: {K.has(K.ids(graph), id) == True{} : Bool}
  for no_loop: {K.on_loop(graph, id) == False{} : Bool}
  for dependencies_succeeded: {all_values(V, K.deps_of(graph, id), cells(V, K.cellOutcomes(V, K.planColumns(graph), evals))) == True{} : Bool}
  {result(V, graph, evals, id) != Some{K.Failed{K.Cycle{}}} : Maybe<&2, K.Outcome<V>>}

law overlap_case:
  for valid: {K.valid_input(C.overlap()) == True{} : Bool}
  {C.overlap_case() == True{} : Bool}

law self_loop_case:
  for valid: {K.valid_input(C.self_loop()) == True{} : Bool}
  {C.self_loop_case() == True{} : Bool}

law reads_loop_case:
  for valid: {K.valid_input(C.reads_loop()) == True{} : Bool}
  {C.reads_loop_case() == True{} : Bool}

law empty_case:
  for valid: {K.valid_input(Nil{}) == True{} : Bool}
  {C.empty_case() == True{} : Bool}

law loop_own_error_case:
  for valid: {K.valid_input(C.loop_own_error()) == True{} : Bool}
  {C.loop_own_error_case() == True{} : Bool}

law dependency_priority_case:
  for valid: {K.valid_input(C.dependency_priority()) == True{} : Bool}
  {C.dependency_priority_case() == True{} : Bool}

law own_priority_case:
  for valid: {K.valid_input(C.own_priority()) == True{} : Bool}
  {C.own_priority_case() == True{} : Bool}

law chain_case:
  for valid: {K.valid_input(C.chain()) == True{} : Bool}
  {C.chain_case() == True{} : Bool}

law evaluation_error_case:
  for valid: {K.valid_input(C.chain()) == True{} : Bool}
  {C.evaluation_error_case() == True{} : Bool}
