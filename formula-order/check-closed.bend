import Base
import ./cases.bend as C

def report(name: String, passed: Bool) -> IO(Unit):
  match passed:
    case True{}: IO.print(name ++ ": true")
    case False{}: IO.die(Unit, 1, name ++ ": FALSE")

def main() -> IO(Unit):
  do IO<Unit>:
    report("overlap_case", C.overlap_case())
    report("self_loop_case", C.self_loop_case())
    report("reads_loop_case", C.reads_loop_case())
    report("empty_case", C.empty_case())
    report("loop_own_error_case", C.loop_own_error_case())
    report("dependency_priority_case", C.dependency_priority_case())
    report("own_priority_case", C.own_priority_case())
    report("chain_case", C.chain_case())
    report("evaluation_error_case", C.evaluation_error_case())
