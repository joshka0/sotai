import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/replay.bend as R
import ../kernel/authority.bend as Auth
import ../kernel/exposure.bend as Ex
import ../kernel/commands.bend as C
import ../laws/support.bend as S
import ../laws/intent-predicates.bend as P
import ../laws/moves.bend as Mv
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./editor-create.bend as EC
import ./mw-p2.bend as M2

def dec_m(actor: T.Actor, +xs: List<&2, T.Fact>, +root: Nat, +d: Nat, +at: Nat, act: {P.active_actor(xs, actor) == True{} : Bool}) -> {C.decision(xs, actor, T.MoveResource{root, d}, at) == Auth.move(xs, actor, root, d, at) : T.Decision}:
  match actor:
    case T.Person{+u}:
      M2.gate_t(Sub.active(xs, u), Auth.move(xs, T.Person{u}, root, d, at), T.Forbidden{}, act)
    case T.Token{+a}:
      +ac = act
      M2.gate_t(F.exists(Sub.actor_owner(xs, T.Token{a})), Auth.move(xs, T.Token{a}, root, d, at), T.Forbidden{}, EC.tok_live(F.exists(F.field(xs, T.AgentOwner{}, a)) && Bool.not(F.flag(xs, T.AgentRevoked{}, a)) && Sub.active(xs, F.number(F.field(xs, T.AgentOwner{}, a))), F.field(xs, T.AgentOwner{}, a), ac, L.and_l(F.exists(F.field(xs, T.AgentOwner{}, a)), Bool.not(F.flag(xs, T.AgentRevoked{}, a)), L.and_l(F.exists(F.field(xs, T.AgentOwner{}, a)) && Bool.not(F.flag(xs, T.AgentRevoked{}, a)), Sub.active(xs, F.number(F.field(xs, T.AgentOwner{}, a))), ac))))
    case T.Sync{}:
      L.absurd_ft({C.decision(xs, T.Sync{}, T.MoveResource{root, d}, at) == Auth.move(xs, T.Sync{}, root, d, at) : T.Decision}, act)
    case T.SignIn{}:
      L.absurd_ft({C.decision(xs, T.SignIn{}, T.MoveResource{root, d}, at) == Auth.move(xs, T.SignIn{}, root, d, at) : T.Decision}, act)

def rd(role: Nat, e: {Nat.is_ge(role, 3n) == True{} : Bool}) -> {Nat.is_ge(role, 1n) == True{} : Bool}:
  N.ge_trans(role, 3n, 1n, e, {==})

# The endpoints of a move by an editor with create rights are visible to it.
def vis2(actor: T.Actor, +xs: List<&2, T.Fact>, +root: Nat, +d: Nat, alr: {Tree.alive(xs, root) == True{} : Bool}, ald: {Tree.alive(xs, d) == True{} : Bool}, ce: {Auth.can(xs, actor, T.MoveContent{}, root) == True{} : Bool}, cc: {Auth.can(xs, actor, T.Create{}, d) == True{} : Bool}) -> {C.targets_visible(xs, actor, [root, d]) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      Ox.and_true(Auth.visible(xs, T.Person{u}, root), Auth.visible(xs, T.Person{u}, d) && True{}, rd(V.role(xs, T.Request{T.User{u}, 0n, None{}}, root), ce), Ox.and_true(Auth.visible(xs, T.Person{u}, d), True{}, rd(V.role(xs, T.Request{T.User{u}, 0n, None{}}, d), cc), {==}))
    case T.Token{+a}:
      Ox.and_true(Auth.visible(xs, T.Token{a}, root), Auth.visible(xs, T.Token{a}, d) && True{}, rd(V.role(xs, T.Request{T.Agent{a}, 0n, None{}}, root), ce), Ox.and_true(Auth.visible(xs, T.Token{a}, d), True{}, rd(V.role(xs, T.Request{T.Agent{a}, 0n, None{}}, d), cc), {==}))
    case T.Sync{}:
      Ox.and_true(Auth.visible(xs, T.Sync{}, root), Auth.visible(xs, T.Sync{}, d) && True{}, rd(V.role(xs, T.Request{T.Anonymous{}, 0n, None{}}, root), ce), Ox.and_true(Auth.visible(xs, T.Sync{}, d), True{}, rd(V.role(xs, T.Request{T.Anonymous{}, 0n, None{}}, d), cc), {==}))
    case T.SignIn{}:
      Ox.and_true(Auth.visible(xs, T.SignIn{}, root), Auth.visible(xs, T.SignIn{}, d) && True{}, rd(V.role(xs, T.Request{T.Anonymous{}, 0n, None{}}, root), ce), Ox.and_true(Auth.visible(xs, T.SignIn{}, d), True{}, rd(V.role(xs, T.Request{T.Anonymous{}, 0n, None{}}, d), cc), {==}))

def ap_rej(+s: T.State, +actor: T.Actor, cmd: T.Command, +at: Nat, dr: {C.decision(R.snapshot(s), actor, cmd, at) == T.Reject{T.Forbidden{}} : T.Decision}, tv: {C.targets_visible(R.snapshot(s), actor, C.command_targets(R.snapshot(s), cmd)) == True{} : Bool}) -> {Mv.forbidden(K.apply(s, actor, cmd, at)) == True{} : Bool}:
  %Equal.sym(T.Decision, C.decision(R.snapshot(s), actor, cmd, at), T.Reject{T.Forbidden{}}, dr) : {Mv.forbidden(C.commit_decision(s, actor, cmd, at, C.masked(R.snapshot(s), actor, cmd, _))) == True{} : Bool}
  %Equal.sym(Bool, C.targets_visible(R.snapshot(s), actor, C.command_targets(R.snapshot(s), cmd)), True{}, tv) : {Mv.forbidden(C.commit_decision(s, actor, cmd, at, Bool.pick(T.Decision, _, T.Reject{T.Forbidden{}}, T.Reject{T.NotFoundReason{}}))) == True{} : Bool}
  {==}

def wc(w: Bool, +s: T.State, +actor: T.Actor, +root: Nat, +d: Nat, +at: Nat, ew: {Bool.not(Ex.widens(R.snapshot(s), root, d, at)) || Auth.can(R.snapshot(s), actor, T.Manage{}, root) == w : Bool}, +act: {P.active_actor(R.snapshot(s), actor) == True{} : Bool}, +sh: {Tree.alive(R.snapshot(s), root) && Nat.is_ge(Tree.node_kind(R.snapshot(s), root), 3n) && Tree.parent_valid(R.snapshot(s), d, Nat.is_eq(Tree.node_kind(R.snapshot(s), root), 4n)) && Bool.not(Tree.beneath(R.snapshot(s), root, d)) == True{} : Bool}, +ce: {Auth.can(R.snapshot(s), actor, T.MoveContent{}, root) == True{} : Bool}, +cc: {Auth.can(R.snapshot(s), actor, T.Create{}, d) == True{} : Bool}, ns: {S.succeeds(K.apply(s, actor, T.MoveResource{root, d}, at)) == False{} : Bool}) -> {Mv.forbidden(K.apply(s, actor, T.MoveResource{root, d}, at)) == True{} : Bool}:
  match w:
    case True{}:
      L.clash({Mv.forbidden(K.apply(s, actor, T.MoveResource{root, d}, at)) == True{} : Bool}, S.succeeds(K.apply(s, actor, T.MoveResource{root, d}, at)), Ox.succeeds_of(s, actor, T.MoveResource{root, d}, at, Ox.accepted(s, actor, T.MoveResource{root, d}, at, M2.dtr(C.decision(R.snapshot(s), actor, T.MoveResource{root, d}, at), Auth.move(R.snapshot(s), actor, root, d, at), T.Permit{}, dec_m(actor, R.snapshot(s), root, d, at, act), M2.mv_perm(R.snapshot(s), actor, root, d, at, sh, ce, cc, ew)))), ns)
    case False{}:
      ap_rej(s, actor, T.MoveResource{root, d}, at, M2.dtr(C.decision(R.snapshot(s), actor, T.MoveResource{root, d}, at), Auth.move(R.snapshot(s), actor, root, d, at), T.Reject{T.Forbidden{}}, dec_m(actor, R.snapshot(s), root, d, at, act), M2.mv_rej(R.snapshot(s), actor, root, d, at, sh, ce, cc, ew)), vis2(actor, R.snapshot(s), root, d, L.and_l(Tree.alive(R.snapshot(s), root), Nat.is_ge(Tree.node_kind(R.snapshot(s), root), 3n), L.and_l(Tree.alive(R.snapshot(s), root) && Nat.is_ge(Tree.node_kind(R.snapshot(s), root), 3n), Tree.parent_valid(R.snapshot(s), d, Nat.is_eq(Tree.node_kind(R.snapshot(s), root), 4n)), L.and_l(Tree.alive(R.snapshot(s), root) && Nat.is_ge(Tree.node_kind(R.snapshot(s), root), 3n) && Tree.parent_valid(R.snapshot(s), d, Nat.is_eq(Tree.node_kind(R.snapshot(s), root), 4n)), Bool.not(Tree.beneath(R.snapshot(s), root, d)), sh))), L.and_l(Tree.alive(R.snapshot(s), d), Nat.is_eq(Tree.node_kind(R.snapshot(s), d), 2n) || Nat.is_eq(Tree.node_kind(R.snapshot(s), d), 3n) || (Nat.is_eq(Tree.node_kind(R.snapshot(s), root), 4n) && Nat.is_eq(Tree.node_kind(R.snapshot(s), d), 4n)), L.and_r(Tree.alive(R.snapshot(s), root) && Nat.is_ge(Tree.node_kind(R.snapshot(s), root), 3n), Tree.parent_valid(R.snapshot(s), d, Nat.is_eq(Tree.node_kind(R.snapshot(s), root), 4n)), L.and_l(Tree.alive(R.snapshot(s), root) && Nat.is_ge(Tree.node_kind(R.snapshot(s), root), 3n) && Tree.parent_valid(R.snapshot(s), d, Nat.is_eq(Tree.node_kind(R.snapshot(s), root), 4n)), Bool.not(Tree.beneath(R.snapshot(s), root, d)), sh))), ce, cc))

# A refused move by an active editor with create rights is refused as forbidden.
def p2(+s: T.State, +at: Nat, +actor: T.Actor, +root: Nat, +d: Nat) -> {S.implies(P.active_actor(R.snapshot(s), actor) && Mv.move_shape(R.snapshot(s), root, d) && K.check(s, Auth.request(actor), T.Edit{}, root) && K.check(s, Auth.request(actor), T.Create{}, d) && Bool.not(S.succeeds(K.apply(s, actor, T.MoveResource{root, d}, at))), Mv.forbidden(K.apply(s, actor, T.MoveResource{root, d}, at))) == True{} : Bool}:
  L.impl_intro(P.active_actor(R.snapshot(s), actor) && Mv.move_shape(R.snapshot(s), root, d) && K.check(s, Auth.request(actor), T.Edit{}, root) && K.check(s, Auth.request(actor), T.Create{}, d) && Bool.not(S.succeeds(K.apply(s, actor, T.MoveResource{root, d}, at))), Mv.forbidden(K.apply(s, actor, T.MoveResource{root, d}, at)), +h => wc(Bool.not(Ex.widens(R.snapshot(s), root, d, at)) || Auth.can(R.snapshot(s), actor, T.Manage{}, root), s, actor, root, d, at, {==}, L.and_l(P.active_actor(R.snapshot(s), actor), Mv.move_shape(R.snapshot(s), root, d), L.and_l(P.active_actor(R.snapshot(s), actor) && Mv.move_shape(R.snapshot(s), root, d), K.check(s, Auth.request(actor), T.Edit{}, root), L.and_l(P.active_actor(R.snapshot(s), actor) && Mv.move_shape(R.snapshot(s), root, d) && K.check(s, Auth.request(actor), T.Edit{}, root), K.check(s, Auth.request(actor), T.Create{}, d), L.and_l(P.active_actor(R.snapshot(s), actor) && Mv.move_shape(R.snapshot(s), root, d) && K.check(s, Auth.request(actor), T.Edit{}, root) && K.check(s, Auth.request(actor), T.Create{}, d), Bool.not(S.succeeds(K.apply(s, actor, T.MoveResource{root, d}, at))), h)))), L.and_r(P.active_actor(R.snapshot(s), actor), Mv.move_shape(R.snapshot(s), root, d), L.and_l(P.active_actor(R.snapshot(s), actor) && Mv.move_shape(R.snapshot(s), root, d), K.check(s, Auth.request(actor), T.Edit{}, root), L.and_l(P.active_actor(R.snapshot(s), actor) && Mv.move_shape(R.snapshot(s), root, d) && K.check(s, Auth.request(actor), T.Edit{}, root), K.check(s, Auth.request(actor), T.Create{}, d), L.and_l(P.active_actor(R.snapshot(s), actor) && Mv.move_shape(R.snapshot(s), root, d) && K.check(s, Auth.request(actor), T.Edit{}, root) && K.check(s, Auth.request(actor), T.Create{}, d), Bool.not(S.succeeds(K.apply(s, actor, T.MoveResource{root, d}, at))), h)))), L.and_r(P.active_actor(R.snapshot(s), actor) && Mv.move_shape(R.snapshot(s), root, d), K.check(s, Auth.request(actor), T.Edit{}, root), L.and_l(P.active_actor(R.snapshot(s), actor) && Mv.move_shape(R.snapshot(s), root, d) && K.check(s, Auth.request(actor), T.Edit{}, root), K.check(s, Auth.request(actor), T.Create{}, d), L.and_l(P.active_actor(R.snapshot(s), actor) && Mv.move_shape(R.snapshot(s), root, d) && K.check(s, Auth.request(actor), T.Edit{}, root) && K.check(s, Auth.request(actor), T.Create{}, d), Bool.not(S.succeeds(K.apply(s, actor, T.MoveResource{root, d}, at))), h))), L.and_r(P.active_actor(R.snapshot(s), actor) && Mv.move_shape(R.snapshot(s), root, d) && K.check(s, Auth.request(actor), T.Edit{}, root), K.check(s, Auth.request(actor), T.Create{}, d), L.and_l(P.active_actor(R.snapshot(s), actor) && Mv.move_shape(R.snapshot(s), root, d) && K.check(s, Auth.request(actor), T.Edit{}, root) && K.check(s, Auth.request(actor), T.Create{}, d), Bool.not(S.succeeds(K.apply(s, actor, T.MoveResource{root, d}, at))), h)), L.not_true(S.succeeds(K.apply(s, actor, T.MoveResource{root, d}, at)), L.and_r(P.active_actor(R.snapshot(s), actor) && Mv.move_shape(R.snapshot(s), root, d) && K.check(s, Auth.request(actor), T.Edit{}, root) && K.check(s, Auth.request(actor), T.Create{}, d), Bool.not(S.succeeds(K.apply(s, actor, T.MoveResource{root, d}, at))), h))))
