import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/views.bend as V
import ../kernel/delegation.bend as D
import ../laws/support.bend as S
import ../laws/roles-grants.bend as RolesGrants
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./manage.bend as M
import ./folder-clause.bend as FC
import ../laws/intent-folder-creator.bend as Creator

def RolesGrants.viewer_permissions(s, valid, q, r, role):
  %Equal.sym(Nat, V.role(Replay.snapshot(s), q, r), 1n, role) : {Nat.is_ge(_, 1n) && Bool.not(Nat.is_ge(_, 2n)) == True{} : Bool}
  {==}

def RolesGrants.commenter_permissions(s, valid, q, r, role):
  %Equal.sym(Nat, V.role(Replay.snapshot(s), q, r), 2n, role) : {Nat.is_ge(_, 1n) && Nat.is_ge(_, 2n) && Bool.not(Nat.is_ge(_, 3n)) == True{} : Bool}
  {==}

def impl_self(k: Bool) -> {S.implies(k, k && True{}) == True{} : Bool}:
  match k:
    case True{}:
      {==}
    case False{}:
      {==}

def RolesGrants.editor_permissions(s, valid, q, r, role):
  %Equal.sym(Nat, V.role(Replay.snapshot(s), q, r), 3n, role) : {Nat.is_ge(_, 1n) && Nat.is_ge(_, 2n) && Nat.is_ge(_, 3n) && Nat.is_ge(_, 3n) && Nat.is_ge(_, 3n) && Nat.is_ge(_, 3n) && S.implies(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n) && Nat.is_ge(_, 3n)) && Bool.not(Nat.is_ge(_, 4n)) == True{} : Bool}
  %Equal.sym(Bool, S.implies(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n) && True{}), True{}, impl_self(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n))) : {_ && True{} == True{} : Bool}
  {==}

def RolesGrants.manager_permissions(s, valid, q, r, role):
  %Equal.sym(Nat, V.role(Replay.snapshot(s), q, r), 4n, role) : {Nat.is_ge(_, 3n) && S.implies(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n) && Nat.is_ge(_, 3n)) && Nat.is_ge(_, 4n) == True{} : Bool}
  %Equal.sym(Bool, S.implies(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n) && True{}), True{}, impl_self(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n))) : {_ && True{} == True{} : Bool}
  {==}

def rec_no(ad: Bool, al: Bool, k: Bool, e: {ad && k && True{} == False{} : Bool}) -> {ad && al && k == False{} : Bool}:
  match ad al k:
    case True{} True{} True{}:
      L.absurd({True{} == False{} : Bool}, e)
    case True{} True{} False{}:
      {==}
    case True{} False{} _:
      {==}
    case False{} _ _:
      {==}

def rec_absent(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, g: T.Subject, e: {Sub.admin(xs, u) && Nat.is_eq(Tree.node_kind(xs, r), 2n) && S.user_or_group(g) == False{} : Bool}) -> {D.recover(xs, u, r, g) == False{} : Bool}:
  match g:
    case T.User{v}:
      rec_no(Sub.admin(xs, u), Tree.alive(xs, r), Nat.is_eq(Tree.node_kind(xs, r), 2n), e)
    case T.Group{h}:
      rec_no(Sub.admin(xs, u), Tree.alive(xs, r), Nat.is_eq(Tree.node_kind(xs, r), 2n), e)
    case T.Agent{a}:
      {==}
    case T.Anonymous{}:
      {==}

def RolesGrants.revoke_needs_manager(s, valid, at, u, r, g, unmanaged, not_admin_space_change):
  O.rejected(s, T.Person{u}, T.Revoke{r, g}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Revoke{r, g}, at), T.Forbidden{}, M.gd_forbid(Replay.snapshot(s), u, r, g, 0n, True{}, O.or_false(D.manages(Replay.snapshot(s), u, r), D.recover(Replay.snapshot(s), u, r, g), M.not_manages(Replay.snapshot(s), u, r, unmanaged), rec_absent(Replay.snapshot(s), u, r, g, not_admin_space_change)))))

def restrict_term(+s: T.State, +valid: {K.reachable(s) == True{} : Bool}, +at: Nat, +u: Nat, +r: Nat, +unmanaged: {K.check(s, S.request(u), T.Manage{}, r) == False{} : Bool}, c: Bool, ec: {Creator.may_restrict(s, u, r) == c : Bool}) -> {S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)) && Bool.not(c) == False{} : Bool}:
  match c:
    case True{}: L.and_false_r(S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)), False{}, {==})
    case False{}:
      L.and_false_l(S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)), True{}, O.rejected(s, T.Person{u}, T.Restrict{r}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Restrict{r}, at), T.Forbidden{}, Dec.vt_req(Tree.alive(Replay.snapshot(s), r) && Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), D.manages(Replay.snapshot(s), u, r) || C.creator_restricts(Replay.snapshot(s), u, r), O.or_false(D.manages(Replay.snapshot(s), u, r), C.creator_restricts(Replay.snapshot(s), u, r), M.not_manages(Replay.snapshot(s), u, r, unmanaged), Equal.trans(Bool, C.creator_restricts(Replay.snapshot(s), u, r), Creator.may_restrict(s, u, r), False{}, FC.clause(s, valid, u, r), ec))))))

def RolesGrants.policy_needs_manager(s, valid, at, u, r, unmanaged):
  +un = unmanaged
  +mg = M.not_manages(Replay.snapshot(s), u, r, un)
  +no_Unrestrict = O.rejected(s, T.Person{u}, T.Unrestrict{r}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Unrestrict{r}, at), T.Forbidden{}, Dec.vt_req(Tree.alive(Replay.snapshot(s), r) && Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), D.manages(Replay.snapshot(s), u, r), mg)))
  +no_Publish = O.rejected(s, T.Person{u}, T.Publish{r}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Publish{r}, at), T.Forbidden{}, Dec.vt_req(Tree.alive(Replay.snapshot(s), r) && Nat.is_gt(r, 0n), D.manages(Replay.snapshot(s), u, r), mg)))
  +no_Unpublish = O.rejected(s, T.Person{u}, T.Unpublish{r}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.Unpublish{r}, at), T.Forbidden{}, Dec.vt_req(Tree.alive(Replay.snapshot(s), r) && Nat.is_gt(r, 0n), D.manages(Replay.snapshot(s), u, r), mg)))
  O.or_false(S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)) && Bool.not(Creator.may_restrict(s, u, r)) || S.succeeds(K.apply(s, T.Person{u}, T.Unrestrict{r}, at)) || S.succeeds(K.apply(s, T.Person{u}, T.Publish{r}, at)), S.succeeds(K.apply(s, T.Person{u}, T.Unpublish{r}, at)), O.or_false(S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)) && Bool.not(Creator.may_restrict(s, u, r)) || S.succeeds(K.apply(s, T.Person{u}, T.Unrestrict{r}, at)), S.succeeds(K.apply(s, T.Person{u}, T.Publish{r}, at)), O.or_false(S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)) && Bool.not(Creator.may_restrict(s, u, r)), S.succeeds(K.apply(s, T.Person{u}, T.Unrestrict{r}, at)), restrict_term(s, valid, at, u, r, un, Creator.may_restrict(s, u, r), {==}), no_Unrestrict), no_Publish), no_Unpublish)
