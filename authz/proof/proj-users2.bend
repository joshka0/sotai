import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/mutations.bend as M
import ../kernel/users.bend as Users
import ../kernel/replay.bend as R
import ./logic.bend as L
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./revoke-audit.bend as RA

def proj_enable(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, actor: T.Actor, +u: Nat, +n1: {Sub.nat_member(codes, 1n) == False{} : Bool}, +n32: {Sub.nat_member(codes, 32n) == False{} : Bool}, +n33: {Sub.nat_member(codes, 33n) == False{} : Bool}) -> {P.proj(codes, Users.enable(xs, actor, u)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match actor:
    case T.Sync{}:
      PG.tr(P.proj(codes, Users.enable(xs, T.Sync{}, u)), P.proj(codes, F.remove(xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n})), P.proj(codes, xs), P.proj_put_out(codes, F.remove(xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}, n1), P.proj_remove_out(codes, xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n}, n32))
    case T.Person{p}:
      PG.tr(P.proj(codes, Users.enable(xs, T.Person{p}, u)), P.proj(codes, F.remove(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n})), P.proj(codes, xs), P.proj_put_out(codes, F.remove(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}, n1), P.proj_remove_out(codes, xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}, n33))
    case T.Token{a}:
      PG.tr(P.proj(codes, Users.enable(xs, T.Token{a}, u)), P.proj(codes, F.remove(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n})), P.proj(codes, xs), P.proj_put_out(codes, F.remove(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}, n1), P.proj_remove_out(codes, xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}, n33))
    case T.SignIn{}:
      PG.tr(P.proj(codes, Users.enable(xs, T.SignIn{}, u)), P.proj(codes, F.remove(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n})), P.proj(codes, xs), P.proj_put_out(codes, F.remove(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}, n1), P.proj_remove_out(codes, xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}, n33))

def proj_disable(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, actor: T.Actor, +u: Nat, +n32: {Sub.nat_member(codes, 32n) == False{} : Bool}, +n33: {Sub.nat_member(codes, 33n) == False{} : Bool}) -> {P.proj(codes, Users.disable(xs, actor, u)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match actor:
    case T.Sync{}:
      P.proj_put_out(codes, xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n}, n32)
    case T.Person{p}:
      P.proj_put_out(codes, xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}, n33)
    case T.Token{a}:
      P.proj_put_out(codes, xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}, n33)
    case T.SignIn{}:
      P.proj_put_out(codes, xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}, n33)
