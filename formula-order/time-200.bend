import Base
import ./Kernel.bend as K

def acyclic_column(+id: Nat) -> K.Column:
  match id:
    case 0n: K.Column{0n, Nil{}, None{}}
    case 1n+p:
      match p:
        case 0n: K.Column{1n, [0n], None{}}
        case 1n+q: K.Column{id, [p, q], None{}}

def column(+id: Nat) -> K.Column:
  Bool.pick(Unit -> K.Column, Nat.is_eq(id, 100n), u => K.Column{id, [id], None{}}, u => acyclic_column(id))(Unit{})

def columns(xs: List<&2, Nat>) -> List<&2, K.Column>:
  match xs:
    case Nil{}: Nil{}
    case id <> rest: column(id) <> columns(rest)

def evaluations(xs: List<&2, K.Column>) -> List<&2, K.Cell<Nat>>:
  match xs:
    case Nil{}: Nil{}
    case K.Column{+id, deps, own} <> rest: K.Cell{id, K.Value{id}} <> evaluations(rest)

def expected(outcome: K.Outcome<Nat>, +id: Nat) -> Bool:
  match outcome:
    case K.Value{v}: Nat.is_lt(id, 100n) && Nat.is_eq(v, id)
    case K.Failed{K.Cycle{}}: Nat.is_ge(id, 100n)
    case other: False{}

def correct_cells(xs: List<&2, K.Cell<Nat>>) -> Bool:
  match xs:
    case Nil{}: True{}
    case K.Cell{+id, outcome} <> rest: expected(outcome, id) && correct_cells(rest)

def report(passed: Bool) -> IO(Unit):
  match passed:
    case True{}: IO.print("200 columns: 100 values, 100 #CYCLE outcomes, 100 evaluations")
    case False{}: IO.die(Unit, 1, "200-column result failed")

def finish(row: K.Row<Nat>) -> IO(Unit):
  match row:
    case K.Row{+cells, calls}:
      report(Nat.is_eq(List.length(&2, K.Cell<Nat>, cells), 200n) && correct_cells(cells) && Nat.is_eq(List.length(&2, K.Call<Nat>, calls), 100n))

def main() -> IO(Unit):
  +graph = columns(List.range(200n))
  finish(K.cellOutcomes(Nat, K.planColumns(graph), evaluations(graph)))
