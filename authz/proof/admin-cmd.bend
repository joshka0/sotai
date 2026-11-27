import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/users.bend as Users
import ./logic.bend as L
import ./has.bend as H
import ./proj.bend as P
import ./admin-facts.bend as AF

def en_core(+xs: List<&2, T.Fact>, +g: T.Fact, +v: Nat, +o: Nat, +e: {Sub.admin(xs, o) == True{} : Bool}, nk: {F.fact_eq(T.Fact{T.KnownUser{}, o, 0n, 0n}, g) == False{} : Bool}, na: {F.fact_eq(T.Fact{T.Active{}, o, 0n, 0n}, g) == False{} : Bool}, nd: {F.fact_eq(T.Fact{T.Admin{}, o, 0n, 0n}, g) == False{} : Bool}) -> {Sub.admin(F.put(F.remove(xs, g), T.Fact{T.Active{}, v, 0n, 0n}), o) == True{} : Bool}:
  AF.mk(F.put(F.remove(xs, g), T.Fact{T.Active{}, v, 0n, 0n}), o, H.put_mono(F.remove(xs, g), T.Fact{T.Active{}, v, 0n, 0n}, T.Fact{T.KnownUser{}, o, 0n, 0n}, AF.rm_keep(xs, g, T.Fact{T.KnownUser{}, o, 0n, 0n}, AF.p_k(xs, o, e), nk)), H.put_mono(F.remove(xs, g), T.Fact{T.Active{}, v, 0n, 0n}, T.Fact{T.Active{}, o, 0n, 0n}, AF.rm_keep(xs, g, T.Fact{T.Active{}, o, 0n, 0n}, AF.p_a(xs, o, e), na)), AF.put_down(F.remove(xs, g), T.Fact{T.Active{}, v, 0n, 0n}, T.Fact{T.SyncDisabled{}, o, 0n, 0n}, AF.rm_down(xs, g, T.Fact{T.SyncDisabled{}, o, 0n, 0n}, AF.p_sd(xs, o, e)), {==}), AF.put_down(F.remove(xs, g), T.Fact{T.Active{}, v, 0n, 0n}, T.Fact{T.LocalDisabled{}, o, 0n, 0n}, AF.rm_down(xs, g, T.Fact{T.LocalDisabled{}, o, 0n, 0n}, AF.p_ld(xs, o, e)), {==}), H.put_mono(F.remove(xs, g), T.Fact{T.Active{}, v, 0n, 0n}, T.Fact{T.Admin{}, o, 0n, 0n}, AF.rm_keep(xs, g, T.Fact{T.Admin{}, o, 0n, 0n}, AF.p_ad(xs, o, e), nd)))

def en_adm(+xs: List<&2, T.Fact>, actor: T.Actor, +v: Nat, +o: Nat, +e: {Sub.admin(xs, o) == True{} : Bool}) -> {Sub.admin(Users.enable(xs, actor, v), o) == True{} : Bool}:
  match actor:
    case T.Sync{}:
      en_core(xs, T.Fact{T.SyncDisabled{}, v, 0n, 0n}, v, o, e, {==}, {==}, {==})
    case T.Person{p}:
      en_core(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}, v, o, e, {==}, {==}, {==})
    case T.Token{a}:
      en_core(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}, v, o, e, {==}, {==}, {==})
    case T.SignIn{}:
      en_core(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}, v, o, e, {==}, {==}, {==})

# Putting a fact that is neither disable flag for o keeps o an admin.
def put_adm(+xs: List<&2, T.Fact>, +g: T.Fact, +o: Nat, +e: {Sub.admin(xs, o) == True{} : Bool}, ns: {F.fact_eq(g, T.Fact{T.SyncDisabled{}, o, 0n, 0n}) == False{} : Bool}, nl: {F.fact_eq(g, T.Fact{T.LocalDisabled{}, o, 0n, 0n}) == False{} : Bool}) -> {Sub.admin(F.put(xs, g), o) == True{} : Bool}:
  AF.mk(F.put(xs, g), o, H.put_mono(xs, g, T.Fact{T.KnownUser{}, o, 0n, 0n}, AF.p_k(xs, o, e)), H.put_mono(xs, g, T.Fact{T.Active{}, o, 0n, 0n}, AF.p_a(xs, o, e)), AF.put_down(xs, g, T.Fact{T.SyncDisabled{}, o, 0n, 0n}, AF.p_sd(xs, o, e), ns), AF.put_down(xs, g, T.Fact{T.LocalDisabled{}, o, 0n, 0n}, AF.p_ld(xs, o, e), nl), H.put_mono(xs, g, T.Fact{T.Admin{}, o, 0n, 0n}, AF.p_ad(xs, o, e)))

def dis_adm(+xs: List<&2, T.Fact>, actor: T.Actor, +v: Nat, +o: Nat, +e: {Sub.admin(xs, o) == True{} : Bool}, +ne: {Nat.is_eq(v, o) == False{} : Bool}) -> {Sub.admin(Users.disable(xs, actor, v), o) == True{} : Bool}:
  match actor:
    case T.Sync{}:
      put_adm(xs, T.Fact{T.SyncDisabled{}, v, 0n, 0n}, o, e, AF.fe_ne(T.SyncDisabled{}, v, o, ne), {==})
    case T.Person{p}:
      put_adm(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}, o, e, {==}, AF.fe_ne(T.LocalDisabled{}, v, o, ne))
    case T.Token{a}:
      put_adm(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}, o, e, {==}, AF.fe_ne(T.LocalDisabled{}, v, o, ne))
    case T.SignIn{}:
      put_adm(xs, T.Fact{T.LocalDisabled{}, v, 0n, 0n}, o, e, {==}, AF.fe_ne(T.LocalDisabled{}, v, o, ne))

def rm_adm(+xs: List<&2, T.Fact>, +v: Nat, +o: Nat, +e: {Sub.admin(xs, o) == True{} : Bool}, ne: {Nat.is_eq(o, v) == False{} : Bool}) -> {Sub.admin(F.remove(xs, T.Fact{T.Admin{}, v, 0n, 0n}), o) == True{} : Bool}:
  AF.mk(F.remove(xs, T.Fact{T.Admin{}, v, 0n, 0n}), o, AF.rm_keep(xs, T.Fact{T.Admin{}, v, 0n, 0n}, T.Fact{T.KnownUser{}, o, 0n, 0n}, AF.p_k(xs, o, e), {==}), AF.rm_keep(xs, T.Fact{T.Admin{}, v, 0n, 0n}, T.Fact{T.Active{}, o, 0n, 0n}, AF.p_a(xs, o, e), {==}), AF.rm_down(xs, T.Fact{T.Admin{}, v, 0n, 0n}, T.Fact{T.SyncDisabled{}, o, 0n, 0n}, AF.p_sd(xs, o, e)), AF.rm_down(xs, T.Fact{T.Admin{}, v, 0n, 0n}, T.Fact{T.LocalDisabled{}, o, 0n, 0n}, AF.p_ld(xs, o, e)), AF.rm_keep(xs, T.Fact{T.Admin{}, v, 0n, 0n}, T.Fact{T.Admin{}, o, 0n, 0n}, AF.p_ad(xs, o, e), AF.fe_ne(T.Admin{}, o, v, ne)))

# Commands that leave the five admin relations alone keep o an admin.
def fr_adm(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +o: Nat, +e: {Sub.admin(xs, o) == True{} : Bool}, +fr: {P.proj(AF.AC(), ys) == P.proj(AF.AC(), xs) : List<&2, T.Fact>}) -> {Sub.admin(ys, o) == True{} : Bool}:
  AF.mk(ys, o, AF.tt(ys, xs, T.Fact{T.KnownUser{}, o, 0n, 0n}, True{}, AF.has_tr(AF.AC(), xs, ys, T.Fact{T.KnownUser{}, o, 0n, 0n}, fr, {==}), AF.p_k(xs, o, e)), AF.tt(ys, xs, T.Fact{T.Active{}, o, 0n, 0n}, True{}, AF.has_tr(AF.AC(), xs, ys, T.Fact{T.Active{}, o, 0n, 0n}, fr, {==}), AF.p_a(xs, o, e)), AF.tt(ys, xs, T.Fact{T.SyncDisabled{}, o, 0n, 0n}, False{}, AF.has_tr(AF.AC(), xs, ys, T.Fact{T.SyncDisabled{}, o, 0n, 0n}, fr, {==}), AF.p_sd(xs, o, e)), AF.tt(ys, xs, T.Fact{T.LocalDisabled{}, o, 0n, 0n}, False{}, AF.has_tr(AF.AC(), xs, ys, T.Fact{T.LocalDisabled{}, o, 0n, 0n}, fr, {==}), AF.p_ld(xs, o, e)), AF.tt(ys, xs, T.Fact{T.Admin{}, o, 0n, 0n}, True{}, AF.has_tr(AF.AC(), xs, ys, T.Fact{T.Admin{}, o, 0n, 0n}, fr, {==}), AF.p_ad(xs, o, e)))
