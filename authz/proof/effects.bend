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
import ../laws/transition-effects.bend as Effects
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec

def imp_contra(p: Bool, c: Bool, f: {c == False{} : Bool} -> {p == False{} : Bool}) -> {S.implies(p, c) == True{} : Bool}:
  match p c:
    case True{} True{}:
      {==}
    case True{} False{}:
      L.absurd({S.implies(True{}, False{}) == True{} : Bool}, f({==}))
    case False{} _:
      {==}

def Effects.accepted_create_and_share_pass_check(s, valid, at, actor, p, expiry):
  match actor:
    case T.Person{+u}:
      O.and_true(S.implies(S.succeeds(K.apply(s, T.Person{u}, T.CreateFolder{p}, at)) || S.succeeds(K.apply(s, T.Person{u}, T.CreatePage{p}, at)), K.check(s, Auth.request(T.Person{u}), T.Create{}, p)), S.implies(S.succeeds(K.apply(s, T.Person{u}, T.CreateLink{p, expiry}, at)), K.check(s, Auth.request(T.Person{u}), T.Share{}, p)), imp_contra(S.succeeds(K.apply(s, T.Person{u}, T.CreateFolder{p}, at)) || S.succeeds(K.apply(s, T.Person{u}, T.CreatePage{p}, at)), K.check(s, Auth.request(T.Person{u}), T.Create{}, p), +h => O.or_false(S.succeeds(K.apply(s, T.Person{u}, T.CreateFolder{p}, at)), S.succeeds(K.apply(s, T.Person{u}, T.CreatePage{p}, at)), O.rejected(s, T.Person{u}, T.CreateFolder{p}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.CreateFolder{p}, at), T.Forbidden{}, Dec.vt(Tree.parent_valid(Replay.snapshot(s), p, False{}), D.require(Auth.can(Replay.snapshot(s), T.Person{u}, T.Create{}, p)), Dec.require_off(Auth.can(Replay.snapshot(s), T.Person{u}, T.Create{}, p), h)))), O.rejected(s, T.Person{u}, T.CreatePage{p}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.CreatePage{p}, at), T.Forbidden{}, Dec.vt(Tree.parent_valid(Replay.snapshot(s), p, True{}), D.require(Auth.can(Replay.snapshot(s), T.Person{u}, T.Create{}, p)), Dec.require_off(Auth.can(Replay.snapshot(s), T.Person{u}, T.Create{}, p), h)))))), imp_contra(S.succeeds(K.apply(s, T.Person{u}, T.CreateLink{p, expiry}, at)), K.check(s, Auth.request(T.Person{u}), T.Share{}, p), h => O.rejected(s, T.Person{u}, T.CreateLink{p, expiry}, at, Dec.gate(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.CreateLink{p, expiry}, at), T.Forbidden{}, Dec.vt(Tree.alive(Replay.snapshot(s), p) && Nat.is_ge(Tree.node_kind(Replay.snapshot(s), p), 3n), D.require(Auth.can(Replay.snapshot(s), T.Person{u}, T.Share{}, p)), Dec.require_off(Auth.can(Replay.snapshot(s), T.Person{u}, T.Share{}, p), h))))))
    case T.Token{+a}:
      O.and_true(S.implies(S.succeeds(K.apply(s, T.Token{a}, T.CreateFolder{p}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.CreatePage{p}, at)), K.check(s, Auth.request(T.Token{a}), T.Create{}, p)), S.implies(S.succeeds(K.apply(s, T.Token{a}, T.CreateLink{p, expiry}, at)), K.check(s, Auth.request(T.Token{a}), T.Share{}, p)), imp_contra(S.succeeds(K.apply(s, T.Token{a}, T.CreateFolder{p}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.CreatePage{p}, at)), K.check(s, Auth.request(T.Token{a}), T.Create{}, p), +h => O.or_false(S.succeeds(K.apply(s, T.Token{a}, T.CreateFolder{p}, at)), S.succeeds(K.apply(s, T.Token{a}, T.CreatePage{p}, at)), O.rejected(s, T.Token{a}, T.CreateFolder{p}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.CreateFolder{p}, at), T.Forbidden{}, Dec.vt(Tree.parent_valid(Replay.snapshot(s), p, False{}), D.require(Auth.can(Replay.snapshot(s), T.Token{a}, T.Create{}, p)), Dec.require_off(Auth.can(Replay.snapshot(s), T.Token{a}, T.Create{}, p), h)))), O.rejected(s, T.Token{a}, T.CreatePage{p}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.CreatePage{p}, at), T.Forbidden{}, Dec.vt(Tree.parent_valid(Replay.snapshot(s), p, True{}), D.require(Auth.can(Replay.snapshot(s), T.Token{a}, T.Create{}, p)), Dec.require_off(Auth.can(Replay.snapshot(s), T.Token{a}, T.Create{}, p), h)))))), imp_contra(S.succeeds(K.apply(s, T.Token{a}, T.CreateLink{p, expiry}, at)), K.check(s, Auth.request(T.Token{a}), T.Share{}, p), h => O.rejected(s, T.Token{a}, T.CreateLink{p, expiry}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.CreateLink{p, expiry}, at), T.Forbidden{}, Dec.vt(Tree.alive(Replay.snapshot(s), p) && Nat.is_ge(Tree.node_kind(Replay.snapshot(s), p), 3n), D.require(Auth.can(Replay.snapshot(s), T.Token{a}, T.Share{}, p)), Dec.require_off(Auth.can(Replay.snapshot(s), T.Token{a}, T.Share{}, p), h))))))
    case T.Sync{}:
      O.and_true(S.implies(S.succeeds(K.apply(s, T.Sync{}, T.CreateFolder{p}, at)) || S.succeeds(K.apply(s, T.Sync{}, T.CreatePage{p}, at)), K.check(s, Auth.request(T.Sync{}), T.Create{}, p)), S.implies(S.succeeds(K.apply(s, T.Sync{}, T.CreateLink{p, expiry}, at)), K.check(s, Auth.request(T.Sync{}), T.Share{}, p)), imp_contra(S.succeeds(K.apply(s, T.Sync{}, T.CreateFolder{p}, at)) || S.succeeds(K.apply(s, T.Sync{}, T.CreatePage{p}, at)), K.check(s, Auth.request(T.Sync{}), T.Create{}, p), h => O.or_false(S.succeeds(K.apply(s, T.Sync{}, T.CreateFolder{p}, at)), S.succeeds(K.apply(s, T.Sync{}, T.CreatePage{p}, at)), O.rejected(s, T.Sync{}, T.CreateFolder{p}, at, {==}), O.rejected(s, T.Sync{}, T.CreatePage{p}, at, {==}))), imp_contra(S.succeeds(K.apply(s, T.Sync{}, T.CreateLink{p, expiry}, at)), K.check(s, Auth.request(T.Sync{}), T.Share{}, p), h => O.rejected(s, T.Sync{}, T.CreateLink{p, expiry}, at, {==})))
    case T.SignIn{}:
      O.and_true(S.implies(S.succeeds(K.apply(s, T.SignIn{}, T.CreateFolder{p}, at)) || S.succeeds(K.apply(s, T.SignIn{}, T.CreatePage{p}, at)), K.check(s, Auth.request(T.SignIn{}), T.Create{}, p)), S.implies(S.succeeds(K.apply(s, T.SignIn{}, T.CreateLink{p, expiry}, at)), K.check(s, Auth.request(T.SignIn{}), T.Share{}, p)), imp_contra(S.succeeds(K.apply(s, T.SignIn{}, T.CreateFolder{p}, at)) || S.succeeds(K.apply(s, T.SignIn{}, T.CreatePage{p}, at)), K.check(s, Auth.request(T.SignIn{}), T.Create{}, p), h => O.or_false(S.succeeds(K.apply(s, T.SignIn{}, T.CreateFolder{p}, at)), S.succeeds(K.apply(s, T.SignIn{}, T.CreatePage{p}, at)), O.rejected(s, T.SignIn{}, T.CreateFolder{p}, at, {==}), O.rejected(s, T.SignIn{}, T.CreatePage{p}, at, {==}))), imp_contra(S.succeeds(K.apply(s, T.SignIn{}, T.CreateLink{p, expiry}, at)), K.check(s, Auth.request(T.SignIn{}), T.Share{}, p), h => O.rejected(s, T.SignIn{}, T.CreateLink{p, expiry}, at, {==})))
