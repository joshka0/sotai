import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anonymous
import ../kernel/replay.bend as Replay
import ../laws/support.bend as S
import ../laws/roles-grants.bend as RolesGrants
import ./logic.bend as L
import ./nat.bend as N
import ./facts-lib.bend as FL

def grant_head(+t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, +v: Nat) -> {Nat.is_ge(Roles.direct(T.Fact{T.GrantUser{}, id, u, v} <> t, xs, u, id), v) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(id, id), True{}, N.is_eq_refl(id)) : {Nat.is_ge(Nat.max(Bool.pick(Nat, _ && ((Nat.is_eq(F.relation_code(T.GrantUser{}), F.relation_code(T.GrantUser{})) && Nat.is_eq(u, u)) || (Nat.is_eq(F.relation_code(T.GrantUser{}), F.relation_code(T.GrantGroup{})) && Sub.member(xs, u, u))), v, 0n), Roles.direct(t, xs, u, id)), v) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(u, u), True{}, N.is_eq_refl(u)) : {Nat.is_ge(Nat.max(Bool.pick(Nat, True{} && ((Nat.is_eq(F.relation_code(T.GrantUser{}), F.relation_code(T.GrantUser{})) && _) || (Nat.is_eq(F.relation_code(T.GrantUser{}), F.relation_code(T.GrantGroup{})) && Sub.member(xs, u, u))), v, 0n), Roles.direct(t, xs, u, id)), v) == True{} : Bool}
  N.ge_max_l(v, Roles.direct(t, xs, u, id), v, Nat.ge_refl(v))

def head_case(+h: T.Fact, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, +v: Nat, hf: {F.fact_eq(h, T.Fact{T.GrantUser{}, id, u, v}) == True{} : Bool}) -> {Nat.is_ge(Roles.direct(h <> t, xs, u, id), v) == True{} : Bool}:
  %Equal.sym(T.Fact, h, T.Fact{T.GrantUser{}, id, u, v}, FL.fact_eq_eq(h, T.Fact{T.GrantUser{}, id, u, v}, hf)) : {Nat.is_ge(Roles.direct(_ <> t, xs, u, id), v) == True{} : Bool}
  grant_head(t, xs, u, id, v)

# A user grant on a resource bounds its direct role from below.
def direct_ge(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, +v: Nat, e: {F.has(scan, T.Fact{T.GrantUser{}, id, u, v}) == True{} : Bool}) -> {Nat.is_ge(Roles.direct(scan, xs, u, id), v) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({Nat.is_ge(0n, v) == True{} : Bool}, e)
    case T.Fact{+r, +o, +s, +w} <> +t:
      FL.or_elim(F.fact_eq(T.Fact{r, o, s, w}, T.Fact{T.GrantUser{}, id, u, v}), F.has(t, T.Fact{T.GrantUser{}, id, u, v}), {Nat.is_ge(Roles.direct(T.Fact{r, o, s, w} <> t, xs, u, id), v) == True{} : Bool}, e, hf => head_case(T.Fact{r, o, s, w}, t, xs, u, id, v, hf), hr => N.ge_max_r(Bool.pick(Nat, Nat.is_eq(o, id) && ((Nat.is_eq(F.relation_code(r), F.relation_code(T.GrantUser{})) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), F.relation_code(T.GrantGroup{})) && Sub.member(xs, s, u))), w, 0n), Roles.direct(t, xs, u, id), v, direct_ge(t, xs, u, id, v, hr)))

def istep(E: Bool, C: Bool, +D: Nat, -LR: Bool, +IR: Nat, +v: Nat, lp: {E || Bool.pick(Unit -> Bool, C, u => False{}, u => LR)(Unit{}) == True{} : Bool}, hE: {E == True{} : Bool} -> {Nat.is_ge(D, v) == True{} : Bool}, ih: {LR == True{} : Bool} -> {Nat.is_ge(IR, v) == True{} : Bool}) -> {Nat.is_ge(Nat.max(D, Bool.pick(Unit -> Nat, C, x => 0n, x => IR)(Unit{})), v) == True{} : Bool}:
  match E:
    case True{}:
      match C:
        case True{}:
          N.ge_max_l(D, 0n, v, hE({==}))
        case False{}:
          N.ge_max_l(D, IR, v, hE({==}))
    case False{}:
      match C:
        case True{}:
          L.absurd_ft({Nat.is_ge(Nat.max(D, 0n), v) == True{} : Bool}, lp)
        case False{}:
          N.ge_max_r(D, IR, v, ih(lp))

def direct_at(+xs: List<&2, T.Fact>, +u: Nat, +top: Nat, +id: Nat, +v: Nat, dg: {Nat.is_ge(Roles.direct(xs, xs, u, top), v) == True{} : Bool}, h: {Nat.is_eq(top, id) == True{} : Bool}) -> {Nat.is_ge(Roles.direct(xs, xs, u, id), v) == True{} : Bool}:
  %N.eq_of_is_eq(top, id, h) : {Nat.is_ge(Roles.direct(xs, xs, u, _), v) == True{} : Bool}
  dg

# A grant reaches every node below it along an uncut path.
def inh_of_lp(fuel: Nat, +xs: List<&2, T.Fact>, +u: Nat, +top: Nat, +id: Nat, +v: Nat, +dg: {Nat.is_ge(Roles.direct(xs, xs, u, top), v) == True{} : Bool}, lp: {Anonymous.link_path(fuel, xs, top, id) == True{} : Bool}) -> {Nat.is_ge(Roles.inherited(fuel, xs, u, id), v) == True{} : Bool}:
  match fuel:
    case 0n:
      L.absurd_ft({Nat.is_ge(0n, v) == True{} : Bool}, lp)
    case 1n+(+p):
      istep(Nat.is_eq(top, id), Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), Roles.direct(xs, xs, u, id), Anonymous.link_path(p, xs, top, Tree.parent(xs, id)), Roles.inherited(p, xs, u, Tree.parent(xs, id)), v, lp, h => direct_at(xs, u, top, id, v, dg, h), h => inh_of_lp(p, xs, u, top, Tree.parent(xs, id), v, dg, h))

def RolesGrants.grant_inherits(s, valid, u, top, r, v, enabled, alive, grant, path):
  %Equal.sym(Bool, Sub.active(Replay.snapshot(s), u), True{}, enabled) : {Nat.is_ge(Bool.pick(Nat, _ && Tree.alive(Replay.snapshot(s), r), Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), u, Tree.space_of(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r)), T.manager()), T.manager(), 0n)), 0n), v) == True{} : Bool}
  %Equal.sym(Bool, Tree.alive(Replay.snapshot(s), r), True{}, alive) : {Nat.is_ge(Bool.pick(Nat, True{} && _, Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), u, Tree.space_of(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r)), T.manager()), T.manager(), 0n)), 0n), v) == True{} : Bool}
  N.ge_max_l(Roles.inherited(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), u, Tree.space_of(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r)), T.manager()), T.manager(), 0n), v, inh_of_lp(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), u, top, r, v, direct_ge(Replay.snapshot(s), Replay.snapshot(s), u, top, v, grant), path))
