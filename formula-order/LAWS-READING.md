# Formula column order spec

This spec follows [INTENT.md](INTENT.md), including its final answers dated
2026-11-05. It covers formula columns in one table. It does not evaluate an
expression or read another table. The operator approved this spec on 2026-11-05,
and the tag `formula-order-spec-frozen-1` holds it.

## Inputs and outputs

`Column` models `PlanInput`. Its natural-number id replaces the native string
id. `deps` keeps the caller's dependency order. `own` models `ownError`.
`PlanColumn` models the native `PlanColumn`; `fixed` models `fixedError`.
`planColumns` returns these records in evaluation order.

`Error`, `Ref`, `Unsupported`, `Budget`, and `Cycle` represent `#ERROR`, `#REF`,
`#UNSUPPORTED`, `#BUDGET`, and `#CYCLE`. An own error can be `Error`, `Ref`, or
`Unsupported`. An evaluation error can be `Error`, `Unsupported`, or `Budget`.
`None` means no error. `Some` holds an error.

`Outcome<V>` holds `Value<V>` or `Failed<Error>`. `V` is an opaque type that
can be copied. The kernel does not inspect a value. The closed examples use
natural-number values. The adapter must distinguish native values from errors
before it compares them to this tagged model. Text that equals an error code
is outside this model, as the intent states.

`Cell<V>` holds an id and its outcome. A list of cells with unique ids models
a native `Map`. Its order is map insertion order. `cellOutcomes` receives the
plan and one supplied evaluation outcome for every column. These supplied
outcomes model one row's callback results, including outcomes for callbacks
that will not run. They are data, not a second implementation of expressions.

`Row<V>` returns the computed map in `cells`. Its `calls` field records only
the callbacks that ran. Each `Call<V>` records the column id and the exact map
that the callback could read before its result was inserted. This extra field
is proof evidence. It adds no native output or behavior.

## Input domain

`valid_input` requires unique column ids. Each dependency list also has unique
ids, and every dependency names a listed column. Own errors have the types
listed above. These conditions come from the intent and its caller contract.

`valid_evaluations` requires exactly one supplied outcome for every column,
with unique ids and no other ids. Evaluation errors have the three allowed
types. Order in the supplied list does not affect lookup.

Every universal law has `valid_input` as a premise. Each law that reads a row
also has `valid_evaluations` as a premise. Each closed law has the concrete
graph's validity as a premise. Its executable case checks graph and evaluation
validity before it checks the result.

The exported functions are total on finite Bend data. Invalid input has no
native contract. For example, `supplied` returns `Failed<Error>` for an absent
supplied outcome. Valid evaluation data makes that branch unreachable. This
branch does not authorize a native fallback or input repair.

## Kernel definitions

| Definition | Reading |
|---|---|
| `has` | Check whether an id occurs in a list. |
| `ids` | Collect the column ids in table order. |
| `unique` | Check that no id occurs twice. |
| `subset` | Check that each id in the first list occurs in the second. |
| `own_valid` | Check the three allowed own error types. |
| `columns_valid` | Check dependency sets, known dependency ids, and own errors. |
| `valid_input` | Combine unique column ids with `columns_valid`. |
| `deps_of` | Find one column's dependency list. An absent id has no dependencies outside the valid domain. |
| `Frontier` | Hold reached ids and the ids whose outgoing edges are next. |
| `discover` | Add each newly reached dependency to `seen` and the next frontier once. |
| `expand` | Read the outgoing edges of each id in the current frontier. |
| `walk` | Consume at most one unit of fuel per path layer and return reached ids. |
| `reachable` | Start at a column with no reached ids and give `walk` the column count as fuel. |
| `on_loop` | Check whether positive-length reachability returns to the source. |
| `Reach` | Store one source id and all ids it can reach. |
| `reach_table` | Compute positive reachability once per column. |
| `reaches` | Read one source-to-target fact from that table. |
| `same_loop` | Require reachability in both directions. |
| `ready` | Require each dependency to be placed or on the same loop as the column. |
| `first_ready` | Scan table order and select the first ready id that is not placed. |
| `fixed_column` | Preserve id and dependencies. Set `Cycle` on a loop; otherwise preserve the own error. |
| `schedule` | Place at most one selected column per fuel unit and return placement order. |
| `planColumns` | Build reachability facts and schedule with fuel equal to the column count. |
| `lookup` | Find the outcome stored under an id. |
| `failure` | Extract an error from an outcome, when it has one. |
| `failure_or_rest` | Use the found dependency error, or inspect later dependencies. |
| `first_failure` | Scan dependencies in their declared order and stop at the first error. |
| `supplied` | Extract a supplied evaluation outcome. Its missing case is outside valid inputs. |
| `evaluate_or_fail` | Propagate a dependency error; otherwise record a callback with its current map and use its outcome. |
| `step` | Apply a fixed error before dependency propagation or evaluation. |
| `run` | Process each plan entry once, then restore insertion order for cells and calls. |
| `cellOutcomes` | Start `run` with an empty map and no callback records. |
| `cell_ids` | Collect the ids in a computed or supplied map. |
| `evaluation_valid` | Accept an opaque value or one of the three evaluation errors. |
| `evaluations_valid` | Check each supplied outcome. |
| `valid_evaluations` | Check complete, unique, correctly typed outcome data. |

### Why reachability uses the column count

A reachable vertex has a positive path of at most `n` edges in a graph with
`n` vertices. For a return to the source, that path can be a simple cycle.
The first expansion reads the source's direct dependencies. The source is not
initially marked reached. Thus an empty path cannot count as a loop.

`walk` makes a structural pass through at most `n` layers. It stops early
when no frontier remains. It does not test a fixed point, keep a recursion
stack for graph vertices, or copy the native depth-first search. `seen`
prevents repeated expansion of reached vertices. The initial source can be
expanded once more if a positive path returns to it.

`reach_table` shares those results across planning. The kernel selects the
first ready column in table order, as the final intent section requires.
Columns on the same loop need no relative order because they never evaluate.
Dependencies outside that loop must come first. The laws leave order ties
unconstrained, including ties within a loop.

## Law support definitions

These functions express observations and independent test conditions. They
state no accessor laws.

| Definition | Reading |
|---|---|
| `input_column`, `planned_column` | Find a full input or plan record by id. |
| `plan_ids`, `cells`, `calls`, `call_ids` | Read the parts needed to state an outcome property. |
| `result`, `evaluated` | Run the public model and observe one result or callback. |
| `path_follows` | Check each edge in an explicit path, independently of the kernel's reachability search. |
| `positive` | Require at least one edge in a path. |
| `is_value`, `all_values` | Check that each named dependency has a computed value. Missing entries fail. |
| `before` | Check that one id occurs strictly before another in an order. |
| `prefix_before` | Collect exactly the map entries before a named result. |

## Open universal laws

| Law | Reading |
|---|---|
| `reachable_has_positive_path` | Every claimed reachability fact has a real nonempty path with at most `n` edges. This rules out invented paths. |
| `positive_path_is_reachable` | Every real nonempty path is represented in reachability. The supplied path can be longer than `n`. This rules out missed loop members. |
| `loop_columns_are_cycle` | A loop column preserves its dependencies, has fixed `Cycle`, returns `Cycle`, and has no callback, regardless of own or dependency errors. |
| `nonloop_plan_keeps_own_error` | A nonloop column preserves its dependencies and own error in the plan. Valid own errors exclude `Cycle`. |
| `own_error_wins_off_loop` | A nonloop column with an own error returns that error and never calls evaluation. |
| `first_failing_dependency_wins` | Split a dependency list into earlier successes, one failed dependency, and later dependencies. The column returns that failure and never evaluates. The split follows dependency order, not table order. |
| `ready_column_uses_evaluation` | A nonloop column without an own error, whose dependencies succeeded, evaluates and returns its supplied value or evaluation error. |
| `every_column_exactly_once` | The plan and computed map each contain exactly the input ids, with no duplicates or extra ids. |
| `dependencies_outside_loop_come_first` | If a dependency cannot reach the column back, it precedes the column in the plan. Together with the two path laws, this is a graph property, not an assumption about the search. |
| `only_error_free_columns_evaluate` | Every callback belongs to a nonloop column without an own error and with successful dependencies. |
| `evaluation_call_ids_are_unique` | No column has more than one callback in a row. |
| `evaluation_reads_only_computed_dependencies` | Each callback snapshot contains every dependency and equals the exact map prefix before its own result. |
| `no_spontaneous_cycle` | A nonloop column whose dependencies succeeded cannot return `Cycle`. This includes columns with an own error. |

## Closed laws

Each closed law calls the same named predicate in `cases.bend`. The separate
runner evaluates those predicates without importing open claims. No closed
law has a proof in this spec.

| Law | Concrete check |
|---|---|
| `overlap_case` | For `0→1, 0→2, 1→0, 2→1`, all three ids are on loops, occur once in the plan, return `Cycle`, and never evaluate. Their relative order is unconstrained. |
| `self_loop_case` | A self-reference is a loop and never evaluates. |
| `reads_loop_case` | For `0→1→2→2`, only `2` is on a loop. The forced order is `2,1,0`. All three return `Cycle`; none evaluates. |
| `empty_case` | No columns produce no plan entries, results, or callbacks. |
| `loop_own_error_case` | A self-loop with own `Ref` still returns `Cycle` and never evaluates. |
| `dependency_priority_case` | Column `0` reads `[2,1]`. Column `1` has own `Error`; `2` has own `Ref`. Column `0` returns `Ref` even though table order places `1` first. |
| `own_priority_case` | A nonloop column with own `Unsupported` reads a self-loop. It keeps `Unsupported`; the loop keeps `Cycle`. Neither evaluates. |
| `chain_case` | For `0→1`, both columns return their supplied values and evaluate in the forced order `1,0`. |
| `evaluation_error_case` | For `0→1`, evaluating `1` returns `Budget`. Column `0` propagates it without evaluation. |

## Intent map

| Intent item | Enforcement |
|---|---|
| Rule 1 | `reachable`, `on_loop`; both independent path laws; overlap and self-loop cases. |
| Rule 2 | `fixed_column`, `step`; `loop_columns_are_cycle`; loop-own-error case. |
| Rule 3 | `nonloop_plan_keeps_own_error`; `no_spontaneous_cycle`; reads-loop case distinguishes loop membership from propagation. |
| Rule 4 | `step`; `own_error_wins_off_loop`; own-priority case. |
| Rule 5 | `first_failure`; `first_failing_dependency_wins`; dependency-priority and reads-loop cases. |
| Rule 6 | `evaluate_or_fail`; `ready_column_uses_evaluation`; value-chain and evaluation-error cases. |
| Rule 7 | `every_column_exactly_once`; empty and overlap cases. |
| Rule 8 | `ready`, `schedule`; `dependencies_outside_loop_come_first`; `evaluation_reads_only_computed_dependencies`. |
| Rule 9 | Callback records; `loop_columns_are_cycle`, `own_error_wins_off_loop`, `first_failing_dependency_wins`, and `only_error_free_columns_evaluate`. |
| 2026-11-05 review: at most one callback per column per row | `evaluation_call_ids_are_unique` requires unique ids across every recorded callback. |
| Rule 10 | Pure functions and explicit input data. No clock, randomness, I/O, or callback code occurs in the kernel. |
| Never show a value or another error on a loop | `loop_columns_are_cycle`. |
| Never invent `Cycle` off-loop without a failing dependency | `no_spontaneous_cycle`; allowed own and evaluation errors exclude `Cycle`. |
| Never read a dependency before it is computed | `evaluation_reads_only_computed_dependencies`, with exact callback snapshots. |
| Never fail to terminate | Bend checks structural termination of every kernel definition. Graph traversal and scheduling consume finite fuel. Row processing consumes the plan. `every_column_exactly_once` also forbids a scheduler that stops early on valid input. |

## Checks

Run from the worktree root, with Bend 2.0.39:

```sh
BEND_NO_TELEMETRY=1 bend formula-order/Kernel.bend --check-only
BEND_NO_TELEMETRY=1 bend formula-order/LAWS.bend --check-only
BEND_NO_TELEMETRY=1 bend formula-order/cases.bend --check-only
BEND_NO_TELEMETRY=1 bend formula-order/check-closed.bend -o formula-order/check-closed
./formula-order/check-closed +RTS --threads 2
rm formula-order/check-closed
```

The kernel and cases checks exit 0. The laws check exits 1 and reports exactly
`22 TODOs found`: 13 universal claims and 9 closed claims. These claims remain
open by design. There are no parse or type errors. The compiled closed runner
exits 0 and prints `true` for all nine cases. It exits 1 on any false case.
The runner is not a proof gate. [checks.json](checks.json) records the exact
check commands, exit codes, stdout, and stderr.

Bend 2.0.39 rejects compiler options `--jobs` and `--threads`. One Bend
process ran at a time. The guide puts the thread cap on the built binary as
`+RTS --threads 2`. The same form caps the timing run below.

## Timing evidence

The claim is limited to a compiled reference run on this host. It is not an
application latency measurement, a comparison, or a throughput limit.

`time-200.bend` constructs 200 columns in table order. Except at column `100`,
column `i` reads the previous two ids when they exist. Column `100` instead
reads itself. This gives 396 edges: 100 successful columns, one loop column,
and 99 columns that propagate its cycle error. The supplied values are opaque
natural numbers. The binary executes planning and row processing, then checks
all 200 outcomes and the callback count. It prints `100 values, 100 #CYCLE
outcomes, 100 evaluations` or exits 1. No expression engine or I/O is timed
except process start and the final print.

```sh
BEND_NO_TELEMETRY=1 bend formula-order/time-200.bend -o formula-order/time-200
/usr/bin/time -p ./formula-order/time-200 +RTS --threads 2
rm formula-order/time-200
```

Five sequential runs on `mbpjk.local`, Darwin arm64, Bend 2.0.39, with two
runtime threads, exited 0 with correct output and empty stderr. Measured wall
times were 0.542448, 0.273359, 0.273136, 0.274975, and 0.275690 seconds.
The median was 0.274975 seconds. The range was 0.273136 to 0.542448 seconds.
The first run is included. CPU preflight reported 1065% free out of 1600%,
with a 400% reserve. This exceeds the required 400% free for two benchmark
threads. The load can vary during a run. These timings establish that this
input runs; they do not establish a performance limit or a speedup.

[timing-200.json](timing-200.json) holds the raw times, host, command, exit
codes, output, and stderr. A Python `time.perf_counter` interval around
`subprocess.run` measured each built-process invocation. Build time is excluded.
All generated binaries were removed after the checks.

## Questions

None open. The parent resolved the callback error domain, opaque values, and
reference order in the final section of `INTENT.md`. Universal order laws
leave ties unconstrained, as that section requires. Native differential tests
must still compare the reference plan's exact first-ready order.

Cross-family review, freeze approval, proofs, the native change, and independent
differential tests remain outside this spec author's assignment. No claim here
says that a law is proven or that the current native code meets it. Files outside
`formula-order/` were not audited. The author read only the named authz layout
examples and the required tool and skill guidance.
