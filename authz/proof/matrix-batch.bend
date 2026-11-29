import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../laws/support.bend as S
import ../laws/access-matrix.bend as Matrix
import ./matrix-role.bend as MR

def one(shape: Bool, vis: Bool, d: T.Decision, +xs: List<&2, T.Fact>, +s: T.State, +u: Nat, +cmd: T.Command, +at: Nat, +i: Nat, +tail: List<&2, T.Refusal>, +visible: {C.targets_visible(xs, T.Person{u}, C.command_targets(xs, cmd)) == vis && True{} : Bool}) -> {C.refusal(i, C.masked(xs, T.Person{u}, cmd, D.valid_then(shape, d)), tail) == Matrix.single_refusal(i, Bool.pick(T.Outcome, shape, C.commit_decision(s, T.Person{u}, cmd, at, C.masked(xs, T.Person{u}, cmd, d)), T.Rejected{Bool.pick(T.Reason, vis, T.Invalid{}, T.NotFoundReason{})}), tail) : List<&2, T.Refusal>}:
  match shape vis d:
    case True{} True{} T.Permit{}:
      {==}
    case True{} True{} T.Reject{+reason}:
      %Equal.sym(Bool, C.targets_visible(xs, T.Person{u}, C.command_targets(xs, cmd)), True{}, visible) : {C.refusal(i, Bool.pick(T.Decision, _, T.Reject{reason}, T.Reject{T.NotFoundReason{}}), tail) == Matrix.single_refusal(i, C.commit_decision(s, T.Person{u}, cmd, at, Bool.pick(T.Decision, _, T.Reject{reason}, T.Reject{T.NotFoundReason{}})), tail) : List<&2, T.Refusal>}
      {==}
    case True{} False{} T.Permit{}:
      {==}
    case True{} False{} T.Reject{+reason}:
      %Equal.sym(Bool, C.targets_visible(xs, T.Person{u}, C.command_targets(xs, cmd)), False{}, visible) : {C.refusal(i, Bool.pick(T.Decision, _, T.Reject{reason}, T.Reject{T.NotFoundReason{}}), tail) == Matrix.single_refusal(i, C.commit_decision(s, T.Person{u}, cmd, at, Bool.pick(T.Decision, _, T.Reject{reason}, T.Reject{T.NotFoundReason{}})), tail) : List<&2, T.Refusal>}
      {==}
    case False{} True{} T.Permit{}:
      %Equal.sym(Bool, C.targets_visible(xs, T.Person{u}, C.command_targets(xs, cmd)), True{}, visible) : {C.refusal(i, Bool.pick(T.Decision, _, T.Reject{T.Invalid{}}, T.Reject{T.NotFoundReason{}}), tail) == C.refusal(i, T.Reject{T.Invalid{}}, tail) : List<&2, T.Refusal>}
      {==}
    case False{} True{} T.Reject{+reason}:
      %Equal.sym(Bool, C.targets_visible(xs, T.Person{u}, C.command_targets(xs, cmd)), True{}, visible) : {C.refusal(i, Bool.pick(T.Decision, _, T.Reject{T.Invalid{}}, T.Reject{T.NotFoundReason{}}), tail) == C.refusal(i, T.Reject{T.Invalid{}}, tail) : List<&2, T.Refusal>}
      {==}
    case False{} False{} T.Permit{}:
      %Equal.sym(Bool, C.targets_visible(xs, T.Person{u}, C.command_targets(xs, cmd)), False{}, visible) : {C.refusal(i, Bool.pick(T.Decision, _, T.Reject{T.Invalid{}}, T.Reject{T.NotFoundReason{}}), tail) == C.refusal(i, T.Reject{T.NotFoundReason{}}, tail) : List<&2, T.Refusal>}
      {==}
    case False{} False{} T.Reject{+reason}:
      %Equal.sym(Bool, C.targets_visible(xs, T.Person{u}, C.command_targets(xs, cmd)), False{}, visible) : {C.refusal(i, Bool.pick(T.Decision, _, T.Reject{T.Invalid{}}, T.Reject{T.NotFoundReason{}}), tail) == C.refusal(i, T.Reject{T.NotFoundReason{}}, tail) : List<&2, T.Refusal>}
      {==}

def change_ref(+s: T.State, +u: Nat, c: T.SpaceChange, +at: Nat, +i: Nat, +tail: List<&2, T.Refusal>, active: {Sub.active(R.snapshot(s), u) == True{} : Bool}) -> {C.refusal(i, C.masked(R.snapshot(s), T.Person{u}, R.change_command(c), C.change_decision(R.snapshot(s), u, c)), tail) == Matrix.single_refusal(i, Matrix.change_outcome(s, u, c, at), tail) : List<&2, T.Refusal>}:
  match c:
    case T.SpaceGrant{+r, +g, +rank}:
      match g:
        case T.User{+v}:
          %Equal.sym(Bool, Sub.active(R.snapshot(s), u), True{}, active) : {C.refusal(i, C.masked(R.snapshot(s), T.Person{u}, T.Grant{r, T.User{v}, rank}, C.change_decision(R.snapshot(s), u, T.SpaceGrant{r, T.User{v}, rank})), tail) == Matrix.single_refusal(i, Bool.pick(T.Outcome, Matrix.space_change(R.snapshot(s), T.SpaceGrant{r, T.User{v}, rank}), C.commit_decision(s, T.Person{u}, T.Grant{r, T.User{v}, rank}, at, C.masked(R.snapshot(s), T.Person{u}, T.Grant{r, T.User{v}, rank}, Bool.pick(T.Decision, _, C.person_decision(R.snapshot(s), u, T.Grant{r, T.User{v}, rank}, at), T.Reject{T.Forbidden{}}))), T.Rejected{Bool.pick(T.Reason, K.check(s, S.request(u), T.Read{}, r), T.Invalid{}, T.NotFoundReason{})}), tail) : List<&2, T.Refusal>}
          one(Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 2n) && C.space_grantee(T.User{v}), V.visible(R.snapshot(s), S.request(u), r), D.grant_decision(R.snapshot(s), u, r, T.User{v}, rank, False{}), R.snapshot(s), s, u, T.Grant{r, T.User{v}, rank}, at, i, tail, {==})
        case T.Group{+v}:
          %Equal.sym(Bool, Sub.active(R.snapshot(s), u), True{}, active) : {C.refusal(i, C.masked(R.snapshot(s), T.Person{u}, T.Grant{r, T.Group{v}, rank}, C.change_decision(R.snapshot(s), u, T.SpaceGrant{r, T.Group{v}, rank})), tail) == Matrix.single_refusal(i, Bool.pick(T.Outcome, Matrix.space_change(R.snapshot(s), T.SpaceGrant{r, T.Group{v}, rank}), C.commit_decision(s, T.Person{u}, T.Grant{r, T.Group{v}, rank}, at, C.masked(R.snapshot(s), T.Person{u}, T.Grant{r, T.Group{v}, rank}, Bool.pick(T.Decision, _, C.person_decision(R.snapshot(s), u, T.Grant{r, T.Group{v}, rank}, at), T.Reject{T.Forbidden{}}))), T.Rejected{Bool.pick(T.Reason, K.check(s, S.request(u), T.Read{}, r), T.Invalid{}, T.NotFoundReason{})}), tail) : List<&2, T.Refusal>}
          one(Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 2n) && C.space_grantee(T.Group{v}), V.visible(R.snapshot(s), S.request(u), r), D.grant_decision(R.snapshot(s), u, r, T.Group{v}, rank, False{}), R.snapshot(s), s, u, T.Grant{r, T.Group{v}, rank}, at, i, tail, {==})
        case T.Agent{+v}:
          %Equal.sym(Bool, Sub.active(R.snapshot(s), u), True{}, active) : {C.refusal(i, C.masked(R.snapshot(s), T.Person{u}, T.Grant{r, T.Agent{v}, rank}, C.change_decision(R.snapshot(s), u, T.SpaceGrant{r, T.Agent{v}, rank})), tail) == Matrix.single_refusal(i, Bool.pick(T.Outcome, Matrix.space_change(R.snapshot(s), T.SpaceGrant{r, T.Agent{v}, rank}), C.commit_decision(s, T.Person{u}, T.Grant{r, T.Agent{v}, rank}, at, C.masked(R.snapshot(s), T.Person{u}, T.Grant{r, T.Agent{v}, rank}, Bool.pick(T.Decision, _, C.person_decision(R.snapshot(s), u, T.Grant{r, T.Agent{v}, rank}, at), T.Reject{T.Forbidden{}}))), T.Rejected{Bool.pick(T.Reason, K.check(s, S.request(u), T.Read{}, r), T.Invalid{}, T.NotFoundReason{})}), tail) : List<&2, T.Refusal>}
          one(Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 2n) && C.space_grantee(T.Agent{v}), V.visible(R.snapshot(s), S.request(u), r), D.grant_decision(R.snapshot(s), u, r, T.Agent{v}, rank, False{}), R.snapshot(s), s, u, T.Grant{r, T.Agent{v}, rank}, at, i, tail, {==})
        case T.Anonymous{}:
          %Equal.sym(Bool, Sub.active(R.snapshot(s), u), True{}, active) : {C.refusal(i, C.masked(R.snapshot(s), T.Person{u}, T.Grant{r, T.Anonymous{}, rank}, C.change_decision(R.snapshot(s), u, T.SpaceGrant{r, T.Anonymous{}, rank})), tail) == Matrix.single_refusal(i, Bool.pick(T.Outcome, Matrix.space_change(R.snapshot(s), T.SpaceGrant{r, T.Anonymous{}, rank}), C.commit_decision(s, T.Person{u}, T.Grant{r, T.Anonymous{}, rank}, at, C.masked(R.snapshot(s), T.Person{u}, T.Grant{r, T.Anonymous{}, rank}, Bool.pick(T.Decision, _, C.person_decision(R.snapshot(s), u, T.Grant{r, T.Anonymous{}, rank}, at), T.Reject{T.Forbidden{}}))), T.Rejected{Bool.pick(T.Reason, K.check(s, S.request(u), T.Read{}, r), T.Invalid{}, T.NotFoundReason{})}), tail) : List<&2, T.Refusal>}
          one(Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 2n) && C.space_grantee(T.Anonymous{}), V.visible(R.snapshot(s), S.request(u), r), D.grant_decision(R.snapshot(s), u, r, T.Anonymous{}, rank, False{}), R.snapshot(s), s, u, T.Grant{r, T.Anonymous{}, rank}, at, i, tail, {==})
    case T.SpaceRevoke{+r, +g}:
      match g:
        case T.User{+v}:
          %Equal.sym(Bool, Sub.active(R.snapshot(s), u), True{}, active) : {C.refusal(i, C.masked(R.snapshot(s), T.Person{u}, T.Revoke{r, T.User{v}}, C.change_decision(R.snapshot(s), u, T.SpaceRevoke{r, T.User{v}})), tail) == Matrix.single_refusal(i, Bool.pick(T.Outcome, Matrix.space_change(R.snapshot(s), T.SpaceRevoke{r, T.User{v}}), C.commit_decision(s, T.Person{u}, T.Revoke{r, T.User{v}}, at, C.masked(R.snapshot(s), T.Person{u}, T.Revoke{r, T.User{v}}, Bool.pick(T.Decision, _, C.person_decision(R.snapshot(s), u, T.Revoke{r, T.User{v}}, at), T.Reject{T.Forbidden{}}))), T.Rejected{Bool.pick(T.Reason, K.check(s, S.request(u), T.Read{}, r), T.Invalid{}, T.NotFoundReason{})}), tail) : List<&2, T.Refusal>}
          one(Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 2n) && C.space_grantee(T.User{v}), V.visible(R.snapshot(s), S.request(u), r), D.grant_decision(R.snapshot(s), u, r, T.User{v}, 0n, True{}), R.snapshot(s), s, u, T.Revoke{r, T.User{v}}, at, i, tail, {==})
        case T.Group{+v}:
          %Equal.sym(Bool, Sub.active(R.snapshot(s), u), True{}, active) : {C.refusal(i, C.masked(R.snapshot(s), T.Person{u}, T.Revoke{r, T.Group{v}}, C.change_decision(R.snapshot(s), u, T.SpaceRevoke{r, T.Group{v}})), tail) == Matrix.single_refusal(i, Bool.pick(T.Outcome, Matrix.space_change(R.snapshot(s), T.SpaceRevoke{r, T.Group{v}}), C.commit_decision(s, T.Person{u}, T.Revoke{r, T.Group{v}}, at, C.masked(R.snapshot(s), T.Person{u}, T.Revoke{r, T.Group{v}}, Bool.pick(T.Decision, _, C.person_decision(R.snapshot(s), u, T.Revoke{r, T.Group{v}}, at), T.Reject{T.Forbidden{}}))), T.Rejected{Bool.pick(T.Reason, K.check(s, S.request(u), T.Read{}, r), T.Invalid{}, T.NotFoundReason{})}), tail) : List<&2, T.Refusal>}
          one(Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 2n) && C.space_grantee(T.Group{v}), V.visible(R.snapshot(s), S.request(u), r), D.grant_decision(R.snapshot(s), u, r, T.Group{v}, 0n, True{}), R.snapshot(s), s, u, T.Revoke{r, T.Group{v}}, at, i, tail, {==})
        case T.Agent{+v}:
          %Equal.sym(Bool, Sub.active(R.snapshot(s), u), True{}, active) : {C.refusal(i, C.masked(R.snapshot(s), T.Person{u}, T.Revoke{r, T.Agent{v}}, C.change_decision(R.snapshot(s), u, T.SpaceRevoke{r, T.Agent{v}})), tail) == Matrix.single_refusal(i, Bool.pick(T.Outcome, Matrix.space_change(R.snapshot(s), T.SpaceRevoke{r, T.Agent{v}}), C.commit_decision(s, T.Person{u}, T.Revoke{r, T.Agent{v}}, at, C.masked(R.snapshot(s), T.Person{u}, T.Revoke{r, T.Agent{v}}, Bool.pick(T.Decision, _, C.person_decision(R.snapshot(s), u, T.Revoke{r, T.Agent{v}}, at), T.Reject{T.Forbidden{}}))), T.Rejected{Bool.pick(T.Reason, K.check(s, S.request(u), T.Read{}, r), T.Invalid{}, T.NotFoundReason{})}), tail) : List<&2, T.Refusal>}
          one(Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 2n) && C.space_grantee(T.Agent{v}), V.visible(R.snapshot(s), S.request(u), r), D.grant_decision(R.snapshot(s), u, r, T.Agent{v}, 0n, True{}), R.snapshot(s), s, u, T.Revoke{r, T.Agent{v}}, at, i, tail, {==})
        case T.Anonymous{}:
          %Equal.sym(Bool, Sub.active(R.snapshot(s), u), True{}, active) : {C.refusal(i, C.masked(R.snapshot(s), T.Person{u}, T.Revoke{r, T.Anonymous{}}, C.change_decision(R.snapshot(s), u, T.SpaceRevoke{r, T.Anonymous{}})), tail) == Matrix.single_refusal(i, Bool.pick(T.Outcome, Matrix.space_change(R.snapshot(s), T.SpaceRevoke{r, T.Anonymous{}}), C.commit_decision(s, T.Person{u}, T.Revoke{r, T.Anonymous{}}, at, C.masked(R.snapshot(s), T.Person{u}, T.Revoke{r, T.Anonymous{}}, Bool.pick(T.Decision, _, C.person_decision(R.snapshot(s), u, T.Revoke{r, T.Anonymous{}}, at), T.Reject{T.Forbidden{}}))), T.Rejected{Bool.pick(T.Reason, K.check(s, S.request(u), T.Read{}, r), T.Invalid{}, T.NotFoundReason{})}), tail) : List<&2, T.Refusal>}
          one(Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 2n) && C.space_grantee(T.Anonymous{}), V.visible(R.snapshot(s), S.request(u), r), D.grant_decision(R.snapshot(s), u, r, T.Anonymous{}, 0n, True{}), R.snapshot(s), s, u, T.Revoke{r, T.Anonymous{}}, at, i, tail, {==})

def refusals_eq(changes: List<&2, T.SpaceChange>, +s: T.State, +u: Nat, +at: Nat, +i: Nat, +active: {Sub.active(R.snapshot(s), u) == True{} : Bool}) -> {C.refusals(changes, R.snapshot(s), u, i) == Matrix.expected_refusals(changes, s, u, at, i) : List<&2, T.Refusal>}:
  match changes:
    case Nil{}: {==}
    case +c <> +rest:
      %Equal.sym(List<&2, T.Refusal>, C.refusals(rest, R.snapshot(s), u, 1n+i), Matrix.expected_refusals(rest, s, u, at, 1n+i), refusals_eq(rest, s, u, at, 1n+i, active)) : {C.refusal(i, C.masked(R.snapshot(s), T.Person{u}, R.change_command(c), C.change_decision(R.snapshot(s), u, c)), _) == Matrix.expected_refusals(c <> rest, s, u, at, i) : List<&2, T.Refusal>}
      change_ref(s, u, c, at, i, Matrix.expected_refusals(rest, s, u, at, 1n+i), active)

def verdict_eq(found: List<&2, T.Refusal>, +s: T.State, +u: Nat, +c: T.SpaceChange, +rest: List<&2, T.SpaceChange>, +at: Nat) -> {C.commit_decision(s, T.Person{u}, T.AdminBatch{c <> rest}, at, C.batch_verdict(found)) == Matrix.batch_outcome(found, T.Event{s, T.Person{u}, T.AdminBatch{c <> rest}, at}) : T.Outcome}:
  match found:
    case Nil{}: {==}
    case h <> t: {==}

def verdict_pair(found: List<&2, T.Refusal>, +s: T.State, +u: Nat, +c: T.SpaceChange, +rest: List<&2, T.SpaceChange>, +at: Nat) -> {(C.commit_decision(s, T.Person{u}, T.AdminBatch{c <> rest}, at, C.masked(R.snapshot(s), T.Person{u}, T.AdminBatch{c <> rest}, C.batch_verdict(found))), T.Rejected{T.Invalid{}}) == (Matrix.batch_outcome(found, T.Event{s, T.Person{u}, T.AdminBatch{c <> rest}, at}), T.Rejected{T.Invalid{}}) : T.Outcome & T.Outcome}:
  match found:
    case Nil{}: {==}
    case h <> t: {==}

def Matrix.admin_batch_matches_single_changes(s, valid, at, u, c, rest, administrator):
  +admin = administrator
  +active = MR.active_admin(R.snapshot(s), u, admin)
  %Equal.sym(Bool, Sub.active(R.snapshot(s), u), True{}, active) : {(C.commit_decision(s, T.Person{u}, T.AdminBatch{c <> rest}, at, C.masked(R.snapshot(s), T.Person{u}, T.AdminBatch{c <> rest}, Bool.pick(T.Decision, _, C.person_decision(R.snapshot(s), u, T.AdminBatch{c <> rest}, at), T.Reject{T.Forbidden{}}))), C.commit_decision(s, T.Person{u}, T.AdminBatch{Nil{}}, at, C.masked(R.snapshot(s), T.Person{u}, T.AdminBatch{Nil{}}, Bool.pick(T.Decision, _, C.person_decision(R.snapshot(s), u, T.AdminBatch{Nil{}}, at), T.Reject{T.Forbidden{}})))) == (Matrix.batch_outcome(Matrix.expected_refusals(c <> rest, s, u, at, 0n), T.Event{s, T.Person{u}, T.AdminBatch{c <> rest}, at}), T.Rejected{T.Invalid{}}) : T.Outcome & T.Outcome}
  %Equal.sym(Bool, Sub.admin(R.snapshot(s), u), True{}, admin) : {(C.commit_decision(s, T.Person{u}, T.AdminBatch{c <> rest}, at, C.masked(R.snapshot(s), T.Person{u}, T.AdminBatch{c <> rest}, Bool.pick(T.Decision, _, D.valid_then(C.nonempty(c <> rest), C.batch_verdict(C.refusals(c <> rest, R.snapshot(s), u, 0n))), T.Reject{T.Forbidden{}}))), C.commit_decision(s, T.Person{u}, T.AdminBatch{Nil{}}, at, C.masked(R.snapshot(s), T.Person{u}, T.AdminBatch{Nil{}}, Bool.pick(T.Decision, _, D.valid_then(C.nonempty(Nil{}), C.batch_verdict(C.refusals(Nil{}, R.snapshot(s), u, 0n))), T.Reject{T.Forbidden{}})))) == (Matrix.batch_outcome(Matrix.expected_refusals(c <> rest, s, u, at, 0n), T.Event{s, T.Person{u}, T.AdminBatch{c <> rest}, at}), T.Rejected{T.Invalid{}}) : T.Outcome & T.Outcome}
  %Equal.sym(List<&2, T.Refusal>, C.refusals(c <> rest, R.snapshot(s), u, 0n), Matrix.expected_refusals(c <> rest, s, u, at, 0n), refusals_eq(c <> rest, s, u, at, 0n, active)) : {(C.commit_decision(s, T.Person{u}, T.AdminBatch{c <> rest}, at, C.masked(R.snapshot(s), T.Person{u}, T.AdminBatch{c <> rest}, C.batch_verdict(_))), T.Rejected{T.Invalid{}}) == (Matrix.batch_outcome(Matrix.expected_refusals(c <> rest, s, u, at, 0n), T.Event{s, T.Person{u}, T.AdminBatch{c <> rest}, at}), T.Rejected{T.Invalid{}}) : T.Outcome & T.Outcome}
  verdict_pair(Matrix.expected_refusals(c <> rest, s, u, at, 0n), s, u, c, rest, at)

