import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/authority.bend as Auth
import ../laws/support.bend as S
import ../laws/tree-restrictions.bend as TreeLaws
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec

def folder_dead(+xs: List<&2, T.Fact>, actor: T.Actor, +p: Nat, -at: Nat, +e: {Tree.alive(xs, p) == False{} : Bool}) -> {O.rej(C.decision(xs, actor, T.CreateFolder{p}, at)) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      Dec.gate(Sub.active(xs, u), C.person_decision(xs, u, T.CreateFolder{p}, at), T.Forbidden{}, Dec.vt_off(Tree.parent_valid(xs, p, False{}), D.require(Auth.can(xs, T.Person{u}, T.Create{}, p)), L.and_false_l(Tree.alive(xs, p), Nat.is_eq(Tree.node_kind(xs, p), 2n) || Nat.is_eq(Tree.node_kind(xs, p), 3n) || (False{} && Nat.is_eq(Tree.node_kind(xs, p), 4n)), e)))
    case T.Token{+a}:
      Dec.gate(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.CreateFolder{p}, at), T.Forbidden{}, Dec.vt_off(Tree.parent_valid(xs, p, False{}), D.require(Auth.can(xs, T.Token{a}, T.Create{}, p)), L.and_false_l(Tree.alive(xs, p), Nat.is_eq(Tree.node_kind(xs, p), 2n) || Nat.is_eq(Tree.node_kind(xs, p), 3n) || (False{} && Nat.is_eq(Tree.node_kind(xs, p), 4n)), e)))
    case T.Sync{}:
      {==}
    case T.SignIn{}:
      {==}

def page_dead(+xs: List<&2, T.Fact>, actor: T.Actor, +p: Nat, -at: Nat, +e: {Tree.alive(xs, p) == False{} : Bool}) -> {O.rej(C.decision(xs, actor, T.CreatePage{p}, at)) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      Dec.gate(Sub.active(xs, u), C.person_decision(xs, u, T.CreatePage{p}, at), T.Forbidden{}, Dec.vt_off(Tree.parent_valid(xs, p, True{}), D.require(Auth.can(xs, T.Person{u}, T.Create{}, p)), L.and_false_l(Tree.alive(xs, p), Nat.is_eq(Tree.node_kind(xs, p), 2n) || Nat.is_eq(Tree.node_kind(xs, p), 3n) || (True{} && Nat.is_eq(Tree.node_kind(xs, p), 4n)), e)))
    case T.Token{+a}:
      Dec.gate(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.CreatePage{p}, at), T.Forbidden{}, Dec.vt_off(Tree.parent_valid(xs, p, True{}), D.require(Auth.can(xs, T.Token{a}, T.Create{}, p)), L.and_false_l(Tree.alive(xs, p), Nat.is_eq(Tree.node_kind(xs, p), 2n) || Nat.is_eq(Tree.node_kind(xs, p), 3n) || (True{} && Nat.is_eq(Tree.node_kind(xs, p), 4n)), e)))
    case T.Sync{}:
      {==}
    case T.SignIn{}:
      {==}

def TreeLaws.tree_parent_existing(s, valid, at, actor, p, missing):
  +m = missing
  O.or_false(S.succeeds(K.apply(s, actor, T.CreateFolder{p}, at)), S.succeeds(K.apply(s, actor, T.CreatePage{p}, at)), O.rejected(s, actor, T.CreateFolder{p}, at, folder_dead(Replay.snapshot(s), actor, p, at, m)), O.rejected(s, actor, T.CreatePage{p}, at, page_dead(Replay.snapshot(s), actor, p, at, m)))
