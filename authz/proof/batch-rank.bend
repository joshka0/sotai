import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/mutations.bend as M
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ./logic.bend as L
import ./outcomes.bend as O
import ./manage.bend as Mg
import ./inv-rank.bend as IR
import ./inv-rank-ops2.bend as R2
import ./inv-rank-dec.bend as RD

def refused_head(+index: Nat, d: T.Decision, +rest: List<&2, T.Refusal>, e: {C.batch_verdict(C.refusal(index, d, rest)) == T.Permit{} : T.Decision}) -> {d == T.Permit{} : T.Decision}:
  match d:
    case T.Permit{}:
      {==}
    case T.Reject{reason}:
      O.rp_absurd({T.Reject{reason} == T.Permit{} : T.Decision}, T.BatchRefused{T.Refusal{index, reason} <> rest}, e)

def refused_tail(+index: Nat, d: T.Decision, +rest: List<&2, T.Refusal>, e: {C.batch_verdict(C.refusal(index, d, rest)) == T.Permit{} : T.Decision}) -> {C.batch_verdict(rest) == T.Permit{} : T.Decision}:
  match d:
    case T.Permit{}:
      e
    case T.Reject{reason}:
      O.rp_absurd({C.batch_verdict(rest) == T.Permit{} : T.Decision}, T.BatchRefused{T.Refusal{index, reason} <> rest}, e)

def masked_permit(vis: Bool, d: T.Decision, e: {Bool.pick(T.Decision, vis, d, T.Reject{T.NotFoundReason{}}) == T.Permit{} : T.Decision}) -> {d == T.Permit{} : T.Decision}:
  O.gate_inv(vis, d, T.NotFoundReason{}, e)

def unmask(+xs: List<&2, T.Fact>, +u: Nat, +c: T.SpaceChange, d: T.Decision, e: {C.masked(xs, T.Person{u}, R.change_command(c), d) == T.Permit{} : T.Decision}) -> {d == T.Permit{} : T.Decision}:
  match d:
    case T.Permit{}:
      {==}
    case T.Reject{+reason}:
      O.rp_absurd({T.Reject{reason} == T.Permit{} : T.Decision}, reason, masked_permit(C.targets_visible(xs, T.Person{u}, C.command_targets(xs, R.change_command(c))), T.Reject{reason}, e))

def grant_rank(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +g: T.Subject, +v: Nat, e: {C.change_decision(xs, u, T.SpaceGrant{r, g, v}) == T.Permit{} : T.Decision}) -> {Nat.is_le(v, 4n) == True{} : Bool}:
  +d = O.gate_inv(Nat.is_eq(Tree.node_kind(xs, r), 2n) && C.space_grantee(g), D.grant_decision(xs, u, r, g, v, False{}), T.Invalid{}, e)
  L.and_r(Nat.is_ge(v, T.viewer()), Nat.is_le(v, T.manager()), L.and_r(Tree.alive(xs, r) && (D.grant_target(xs, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n))), False{} || (Nat.is_ge(v, T.viewer()) && Nat.is_le(v, T.manager())), RD.g_valid(D.manages(xs, u, r) || D.recover(xs, u, r, g), D.grantee_known_to(xs, u, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n)), Tree.alive(xs, r) && (D.grant_target(xs, g) || (False{} && Nat.is_gt(F.grant_value(xs, g, r), 0n))) && (False{} || (Nat.is_ge(v, T.viewer()) && Nat.is_le(v, T.manager()))), d)))

def batch_rank(changes: List<&2, T.SpaceChange>, +prefix: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +index: Nat, iv: {IR.IR(xs) == True{} : Bool}, e: {C.batch_verdict(C.refusals(changes, prefix, u, index)) == T.Permit{} : T.Decision}) -> {IR.IR(R.change_grants(changes, xs)) == True{} : Bool}:
  match changes:
    case Nil{}:
      iv
    case T.SpaceGrant{+r, +g, +v} <> +rest:
      +dec = C.masked(prefix, T.Person{u}, R.change_command(T.SpaceGrant{r, g, v}), C.change_decision(prefix, u, T.SpaceGrant{r, g, v}))
      +rs = C.refusals(rest, prefix, u, 1n+index)
      +proof = e
      batch_rank(rest, prefix, M.write_grant(xs, g, r, v), u, 1n+index, R2.write_grant_r(xs, g, r, v, grant_rank(prefix, u, r, g, v, unmask(prefix, u, T.SpaceGrant{r, g, v}, C.change_decision(prefix, u, T.SpaceGrant{r, g, v}), refused_head(index, dec, rs, proof))), iv), refused_tail(index, dec, rs, proof))
    case T.SpaceRevoke{+r, +g} <> +rest:
      +dec = C.masked(prefix, T.Person{u}, R.change_command(T.SpaceRevoke{r, g}), C.change_decision(prefix, u, T.SpaceRevoke{r, g}))
      batch_rank(rest, prefix, M.write_grant(xs, g, r, 0n), u, 1n+index, R2.write_grant_r(xs, g, r, 0n, {==}, iv), refused_tail(index, dec, C.refusals(rest, prefix, u, 1n+index), e))

def batch_step(+xs: List<&2, T.Fact>, actor: T.Actor, +changes: List<&2, T.SpaceChange>, +at: Nat, +iv: {IR.IR(xs) == True{} : Bool}, e: {C.decision(xs, actor, T.AdminBatch{changes}, at) == T.Permit{} : T.Decision}) -> {IR.IR(R.change_grants(changes, xs)) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      +d = O.gate_inv(Sub.active(xs, u), C.person_decision(xs, u, T.AdminBatch{changes}, at), T.Forbidden{}, e)
      +d2 = O.gate_inv(Sub.admin(xs, u), D.valid_then(C.nonempty(changes), C.batch_verdict(C.refusals(changes, xs, u, 0n))), T.Forbidden{}, d)
      batch_rank(changes, xs, xs, u, 0n, iv, O.gate_inv(C.nonempty(changes), C.batch_verdict(C.refusals(changes, xs, u, 0n)), T.Invalid{}, d2))
    case T.Token{+a}:
      O.rp_absurd({IR.IR(R.change_grants(changes, xs)) == True{} : Bool}, T.Forbidden{}, O.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.AdminBatch{changes}, at), T.Forbidden{}, e))
    case T.Sync{}:
      O.rp_absurd({IR.IR(R.change_grants(changes, xs)) == True{} : Bool}, T.Forbidden{}, e)
    case T.SignIn{}:
      O.rp_absurd({IR.IR(R.change_grants(changes, xs)) == True{} : Bool}, T.Forbidden{}, e)

def valid_then_inv(ok: Bool, -d: T.Decision, e: {D.valid_then(ok, d) == T.Permit{} : T.Decision}) -> {ok == True{} : Bool}:
  match ok:
    case True{}:
      {==}
    case False{}:
      O.rp_absurd({False{} == True{} : Bool}, T.Invalid{}, e)

def batch_permit(+xs: List<&2, T.Fact>, +u: Nat, +changes: List<&2, T.SpaceChange>, +at: Nat, e: {C.decision(xs, T.Person{u}, T.AdminBatch{changes}, at) == T.Permit{} : T.Decision}) -> {C.batch_verdict(C.refusals(changes, xs, u, 0n)) == T.Permit{} : T.Decision}:
  +d = O.gate_inv(Sub.active(xs, u), C.person_decision(xs, u, T.AdminBatch{changes}, at), T.Forbidden{}, e)
  +d2 = O.gate_inv(Sub.admin(xs, u), D.valid_then(C.nonempty(changes), C.batch_verdict(C.refusals(changes, xs, u, 0n))), T.Forbidden{}, d)
  O.gate_inv(C.nonempty(changes), C.batch_verdict(C.refusals(changes, xs, u, 0n)), T.Invalid{}, d2)
