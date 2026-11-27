import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/users.bend as Users
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./proj-users.bend as PU
import ./delete-user.bend as DU
import ./admin-facts.bend as AF

def kz(p: Bool, q: Bool, r: Bool, ep: {p == False{} : Bool}) -> {Bool.not((p && True{}) || (q && False{}) || (r && False{}) || False{}) == True{} : Bool}:
  match p q r:
    case True{} _ _:
      L.absurd({Bool.not((True{} && True{}) || (q && False{}) || (r && False{}) || False{}) == True{} : Bool}, ep)
    case False{} True{} True{}:
      {==}
    case False{} True{} False{}:
      {==}
    case False{} False{} True{}:
      {==}
    case False{} False{} False{}:
      {==}

def kp(+xs: List<&2, T.Fact>, +v: Nat, +o: Nat, ne: {Nat.is_eq(o, v) == False{} : Bool}) -> {Nat.is_eq(o, v) && True{} || Nat.is_eq(0n, v) && False{} || F.exists(F.field(xs, T.AgentOwner{}, o)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, o)), v) && False{} || False{} == False{} : Bool}:
  L.not_true(Nat.is_eq(o, v) && True{} || Nat.is_eq(0n, v) && False{} || F.exists(F.field(xs, T.AgentOwner{}, o)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, o)), v) && False{} || False{}, kz(Nat.is_eq(o, v), Nat.is_eq(0n, v), F.exists(F.field(xs, T.AgentOwner{}, o)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, o)), v), ne))

def pr_t(+xs: List<&2, T.Fact>, +v: Nat, +x: T.Fact, e: {F.has(xs, x) == True{} : Bool}, k: {Users.keep(xs, v, x) == True{} : Bool}) -> {F.has(Users.prune(xs, xs, v), x) == True{} : Bool}:
  %Equal.sym(Bool, F.has(Users.prune(xs, xs, v), x), F.has(xs, x) && Users.keep(xs, v, x), DU.has_prune(xs, xs, v, x)) : {_ == True{} : Bool}
  Ox.and_true(F.has(xs, x), Users.keep(xs, v, x), e, k)

def pr_f(+xs: List<&2, T.Fact>, +v: Nat, +x: T.Fact, e: {F.has(xs, x) == False{} : Bool}) -> {F.has(Users.prune(xs, xs, v), x) == False{} : Bool}:
  %Equal.sym(Bool, F.has(Users.prune(xs, xs, v), x), F.has(xs, x) && Users.keep(xs, v, x), DU.has_prune(xs, xs, v, x)) : {_ == False{} : Bool}
  L.and_false_l(F.has(xs, x), Users.keep(xs, v, x), e)

def fr_del(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +v: Nat, n34: {P.in_fact(codes, T.Fact{T.UserDeleted{}, v, 0n, 0n}) == False{} : Bool}, n22: {Sub.nat_member(codes, 22n) == False{} : Bool}) -> {P.proj(codes, Users.delete(xs, v)) == P.proj(codes, Users.prune(xs, xs, v)) : List<&2, T.Fact>}:
  PG.tr(P.proj(codes, Users.delete(xs, v)), P.proj(codes, Users.reserve_agents(xs, v, Users.prune(xs, xs, v))), P.proj(codes, Users.prune(xs, xs, v)), P.proj_put_out(codes, Users.reserve_agents(xs, v, Users.prune(xs, xs, v)), T.Fact{T.UserDeleted{}, v, 0n, 0n}, n34), PU.proj_reserve(codes, xs, v, Users.prune(xs, xs, v), n22))

def del_go(+xs: List<&2, T.Fact>, +v: Nat, +o: Nat, +e: {Sub.admin(xs, o) == True{} : Bool}, +ne: {Nat.is_eq(o, v) == False{} : Bool}, +fr: {P.proj(AF.AC(), Users.delete(xs, v)) == P.proj(AF.AC(), Users.prune(xs, xs, v)) : List<&2, T.Fact>}) -> {Sub.admin(Users.delete(xs, v), o) == True{} : Bool}:
  AF.mk(Users.delete(xs, v), o, AF.tt(Users.delete(xs, v), Users.prune(xs, xs, v), T.Fact{T.KnownUser{}, o, 0n, 0n}, True{}, AF.has_tr(AF.AC(), Users.prune(xs, xs, v), Users.delete(xs, v), T.Fact{T.KnownUser{}, o, 0n, 0n}, fr, {==}), pr_t(xs, v, T.Fact{T.KnownUser{}, o, 0n, 0n}, AF.p_k(xs, o, e), L.not_false(Nat.is_eq(o, v) && True{} || Nat.is_eq(0n, v) && False{} || F.exists(F.field(xs, T.AgentOwner{}, o)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, o)), v) && False{} || False{}, kp(xs, v, o, ne)))), AF.tt(Users.delete(xs, v), Users.prune(xs, xs, v), T.Fact{T.Active{}, o, 0n, 0n}, True{}, AF.has_tr(AF.AC(), Users.prune(xs, xs, v), Users.delete(xs, v), T.Fact{T.Active{}, o, 0n, 0n}, fr, {==}), pr_t(xs, v, T.Fact{T.Active{}, o, 0n, 0n}, AF.p_a(xs, o, e), L.not_false(Nat.is_eq(o, v) && True{} || Nat.is_eq(0n, v) && False{} || F.exists(F.field(xs, T.AgentOwner{}, o)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, o)), v) && False{} || False{}, kp(xs, v, o, ne)))), AF.tt(Users.delete(xs, v), Users.prune(xs, xs, v), T.Fact{T.SyncDisabled{}, o, 0n, 0n}, False{}, AF.has_tr(AF.AC(), Users.prune(xs, xs, v), Users.delete(xs, v), T.Fact{T.SyncDisabled{}, o, 0n, 0n}, fr, {==}), pr_f(xs, v, T.Fact{T.SyncDisabled{}, o, 0n, 0n}, AF.p_sd(xs, o, e))), AF.tt(Users.delete(xs, v), Users.prune(xs, xs, v), T.Fact{T.LocalDisabled{}, o, 0n, 0n}, False{}, AF.has_tr(AF.AC(), Users.prune(xs, xs, v), Users.delete(xs, v), T.Fact{T.LocalDisabled{}, o, 0n, 0n}, fr, {==}), pr_f(xs, v, T.Fact{T.LocalDisabled{}, o, 0n, 0n}, AF.p_ld(xs, o, e))), AF.tt(Users.delete(xs, v), Users.prune(xs, xs, v), T.Fact{T.Admin{}, o, 0n, 0n}, True{}, AF.has_tr(AF.AC(), Users.prune(xs, xs, v), Users.delete(xs, v), T.Fact{T.Admin{}, o, 0n, 0n}, fr, {==}), pr_t(xs, v, T.Fact{T.Admin{}, o, 0n, 0n}, AF.p_ad(xs, o, e), L.not_false(Nat.is_eq(o, v) && True{} || Nat.is_eq(0n, v) && False{} || F.exists(F.field(xs, T.AgentOwner{}, o)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, o)), v) && False{} || False{}, kp(xs, v, o, ne)))))

# Deleting another user keeps o an admin.
def del_adm(+xs: List<&2, T.Fact>, +v: Nat, +o: Nat, +e: {Sub.admin(xs, o) == True{} : Bool}, +ne: {Nat.is_eq(o, v) == False{} : Bool}) -> {Sub.admin(Users.delete(xs, v), o) == True{} : Bool}:
  del_go(xs, v, o, e, ne, fr_del(AF.AC(), xs, v, {==}, {==}))
