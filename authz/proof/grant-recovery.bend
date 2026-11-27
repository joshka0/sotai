import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ../laws/roles-grants.bend as RolesGrants
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./manage.bend as M

def gnr(m: Bool, ad: Bool, al: Bool, k: Bool, +known: Bool, +gtx: Bool, ge: Bool, le: Bool, em: {m == False{} : Bool}, enr: {ad && k && True{} && ge && le == False{} : Bool}) -> {O.rej(M.gshape(m || (ad && al && k), known, al && gtx && (False{} || (ge && le)))) == True{} : Bool}:
  match m ad al k ge le:
    case True{} _ _ _ _ _:
      L.absurd({O.rej(M.gshape(True{} || (ad && al && k), known, al && gtx && (False{} || (ge && le)))) == True{} : Bool}, em)
    case False{} True{} True{} True{} True{} True{}:
      L.absurd({O.rej(M.gshape(True{}, known, True{} && gtx && True{})) == True{} : Bool}, enr)
    case False{} True{} True{} True{} True{} False{}:
      M.g_invalid(True{}, known, True{} && gtx && False{}, L.and_false_r(True{} && gtx, False{}, {==}))
    case False{} True{} True{} True{} False{} _:
      M.g_invalid(True{}, known, True{} && gtx && (False{} && le), L.and_false_r(True{} && gtx, False{} && le, {==}))
    case False{} False{} _ _ _ _:
      {==}
    case False{} True{} False{} _ _ _:
      {==}
    case False{} True{} True{} False{} _ _:
      {==}

def kshape(a: Bool, b: Bool, c: Bool, e: {Nat.is_gt(Bool.pick(Nat, a, 2n, Bool.pick(Nat, b, 3n, Bool.pick(Nat, c, 4n, 0n))), 0n) == True{} : Bool}) -> {Nat.is_ge(Bool.pick(Nat, a, 2n, Bool.pick(Nat, b, 3n, Bool.pick(Nat, c, 4n, 0n))), 2n) == True{} : Bool}:
  match a b c:
    case True{} _ _:
      {==}
    case False{} True{} _:
      {==}
    case False{} False{} True{}:
      {==}
    case False{} False{} False{}:
      L.absurd_ft({Nat.is_ge(0n, 2n) == True{} : Bool}, e)

def kind_pos(+xs: List<&2, T.Fact>, +r: Nat, e: {Tree.alive(xs, r) == True{} : Bool}) -> {Nat.is_gt(Tree.node_kind(xs, r), 0n) == True{} : Bool}:
  L.and_l(Nat.is_gt(Tree.node_kind(xs, r), 0n), Bool.not(F.flag(xs, T.Tombstone{}, r)), L.and_l(Nat.is_gt(Tree.node_kind(xs, r), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, r)), Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(xs, r), 2n), u => True{}, u => Tree.alive_path(List.length(&2, T.Fact, xs), xs, Tree.parent(xs, r)))(Unit{}), e))

# Alive content with a positive id is a space, folder or page.
def kind2(+xs: List<&2, T.Fact>, r: Nat, e: {Tree.alive(xs, r) == True{} : Bool}, ep: {Nat.is_gt(r, 0n) == True{} : Bool}) -> {Nat.is_ge(Tree.node_kind(xs, r), 2n) == True{} : Bool}:
  match r:
    case 0n:
      L.absurd_ft({Nat.is_ge(Tree.node_kind(xs, 0n), 2n) == True{} : Bool}, ep)
    case 1n+(+q):
      kshape(F.exists(F.field(xs, T.Space{}, 1n+q)), F.exists(F.field(xs, T.Folder{}, 1n+q)), F.exists(F.field(xs, T.Page{}, 1n+q)), kind_pos(xs, 1n+q, e))

def RolesGrants.grant_needs_manager_or_recovery(s, valid, at, u, r, g, v, unmanaged, not_recovery):
  match g:
    case T.User{+w}:
      O.rejected(s, T.Person{u}, T.Grant{r, T.User{w}, v}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Grant{r, T.User{w}, v}, at), T.Forbidden{}, gnr(D.manages(Replay.snapshot(s), u, r), Sub.admin(Replay.snapshot(s), u), Tree.alive(Replay.snapshot(s), r), Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n), D.grantee_known_to(Replay.snapshot(s), u, T.User{w}) || (False{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), T.User{w}, r), 0n)), D.grant_target(Replay.snapshot(s), T.User{w}) || (False{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), T.User{w}, r), 0n)), Nat.is_ge(v, T.viewer()), Nat.is_le(v, T.manager()), M.not_manages(Replay.snapshot(s), u, r, unmanaged), not_recovery)))
    case T.Group{+h}:
      O.rejected(s, T.Person{u}, T.Grant{r, T.Group{h}, v}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Grant{r, T.Group{h}, v}, at), T.Forbidden{}, gnr(D.manages(Replay.snapshot(s), u, r), Sub.admin(Replay.snapshot(s), u), Tree.alive(Replay.snapshot(s), r), Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n), D.grantee_known_to(Replay.snapshot(s), u, T.Group{h}) || (False{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), T.Group{h}, r), 0n)), D.grant_target(Replay.snapshot(s), T.Group{h}) || (False{} && Nat.is_gt(F.grant_value(Replay.snapshot(s), T.Group{h}, r), 0n)), Nat.is_ge(v, T.viewer()), Nat.is_le(v, T.manager()), M.not_manages(Replay.snapshot(s), u, r, unmanaged), not_recovery)))
    case T.Agent{+a}:
      O.rejected(s, T.Person{u}, T.Grant{r, T.Agent{a}, v}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Grant{r, T.Agent{a}, v}, at), T.Forbidden{}, M.gd_forbid(Replay.snapshot(s), u, r, T.Agent{a}, v, False{}, O.or_false(D.manages(Replay.snapshot(s), u, r), D.recover(Replay.snapshot(s), u, r, T.Agent{a}), M.not_manages(Replay.snapshot(s), u, r, unmanaged), {==}))))
    case T.Anonymous{}:
      O.rejected(s, T.Person{u}, T.Grant{r, T.Anonymous{}, v}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Grant{r, T.Anonymous{}, v}, at), T.Forbidden{}, M.gd_forbid(Replay.snapshot(s), u, r, T.Anonymous{}, v, False{}, O.or_false(D.manages(Replay.snapshot(s), u, r), D.recover(Replay.snapshot(s), u, r, T.Anonymous{}), M.not_manages(Replay.snapshot(s), u, r, unmanaged), {==}))))
