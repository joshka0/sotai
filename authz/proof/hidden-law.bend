import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/authority.bend as Auth
import ../laws/privacy-commands.bend as PC
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./invisible.bend as HV
import ./hidden-dec.bend as HDec
import ./ts-lib.bend as TS
import ./ts-reach.bend as TSR

def dec_rej(+xs: List<&2, T.Fact>, actor: T.Actor, +op: PC.Attempt, +t: Nat, +at: Nat, +inv: {Auth.visible(xs, actor, t) == False{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}) -> {O.rej(C.decision(xs, actor, PC.at_resource(op, t), at)) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      Dec.gate(Sub.active(xs, u), C.person_decision(xs, u, PC.at_resource(op, t), at), T.Forbidden{}, HDec.person_rej(xs, u, op, t, at, inv, ts))
    case T.Token{+a}:
      Dec.gate(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, PC.at_resource(op, t), at), T.Forbidden{}, HDec.token_rej(xs, a, op, t, at, inv))
    case T.Sync{}:
      HDec.system_rej(xs, False{}, op, t, at)
    case T.SignIn{}:
      HDec.system_rej(xs, True{}, op, t, at)

def tv_false(+xs: List<&2, T.Fact>, +actor: T.Actor, op: PC.Attempt, +t: Nat, +inv: {Auth.visible(xs, actor, t) == False{} : Bool}) -> {C.targets_visible(xs, actor, C.command_targets(xs, PC.at_resource(op, t))) == False{} : Bool}:
  match op:
    case PC.TryGrant{+who, +rank}:
      L.and_false_l(Auth.visible(xs, actor, t), True{}, inv)
    case PC.TryRevoke{+who}:
      L.and_false_l(Auth.visible(xs, actor, t), True{}, inv)
    case PC.TryRestrict{}:
      L.and_false_l(Auth.visible(xs, actor, t), True{}, inv)
    case PC.TryUnrestrict{}:
      L.and_false_l(Auth.visible(xs, actor, t), True{}, inv)
    case PC.TryPublish{}:
      L.and_false_l(Auth.visible(xs, actor, t), True{}, inv)
    case PC.TryUnpublish{}:
      L.and_false_l(Auth.visible(xs, actor, t), True{}, inv)
    case PC.TryCreateLink{+ex}:
      L.and_false_l(Auth.visible(xs, actor, t), True{}, inv)
    case PC.TryCreateFolder{}:
      L.and_false_l(Auth.visible(xs, actor, t), True{}, inv)
    case PC.TryCreatePage{}:
      L.and_false_l(Auth.visible(xs, actor, t), True{}, inv)
    case PC.TryCreateAgent{+mx}:
      L.and_false_l(Auth.visible(xs, actor, t), True{}, inv)
    case PC.TryEditAgent{+ag, +mx}:
      L.and_false_l(Auth.visible(xs, actor, t), True{}, inv)
    case PC.TryDelete{}:
      L.and_false_l(Auth.visible(xs, actor, t), True{}, inv)
    case PC.TryMoveSource{+d}:
      L.and_false_l(Auth.visible(xs, actor, t), Auth.visible(xs, actor, d) && True{}, inv)
    case PC.TryMoveDestination{+src}:
      L.and_false_r(Auth.visible(xs, actor, src), Auth.visible(xs, actor, t) && True{}, L.and_false_l(Auth.visible(xs, actor, t), True{}, inv))

def nfo(+s: T.State, +actor: T.Actor, +cmd: T.Command, -at: Nat, d: T.Decision, e1: {O.rej(d) == True{} : Bool}, e2: {C.targets_visible(Replay.snapshot(s), actor, C.command_targets(Replay.snapshot(s), cmd)) == False{} : Bool}) -> {C.commit_decision(s, actor, cmd, at, C.masked(Replay.snapshot(s), actor, cmd, d)) == T.Rejected{T.NotFoundReason{}} : T.Outcome}:
  match d:
    case T.Permit{}:
      L.absurd_ft({C.commit_decision(s, actor, cmd, at, T.Permit{}) == T.Rejected{T.NotFoundReason{}} : T.Outcome}, e1)
    case T.Reject{r}:
      %Equal.sym(Bool, C.targets_visible(Replay.snapshot(s), actor, C.command_targets(Replay.snapshot(s), cmd)), False{}, e2) : {C.commit_decision(s, actor, cmd, at, Bool.pick(T.Decision, _, T.Reject{r}, T.Reject{T.NotFoundReason{}})) == T.Rejected{T.NotFoundReason{}} : T.Outcome}
      {==}

# A rejected command on an invisible target answers NotFound.
def nf_outcome(+s: T.State, +actor: T.Actor, +cmd: T.Command, +at: Nat, e1: {O.rej(C.decision(Replay.snapshot(s), actor, cmd, at)) == True{} : Bool}, e2: {C.targets_visible(Replay.snapshot(s), actor, C.command_targets(Replay.snapshot(s), cmd)) == False{} : Bool}) -> {K.apply(s, actor, cmd, at) == T.Rejected{T.NotFoundReason{}} : T.Outcome}:
  nfo(s, actor, cmd, at, C.decision(Replay.snapshot(s), actor, cmd, at), e1, e2)

def PC.hidden_and_missing_command_outcomes_agree(s, valid, at, actor, op, hidden, missing, unreadable, missing_kind):
  +inv = unreadable
  +ts = TSR.reach(s, valid)
  +mi = HV.missing_invis(Replay.snapshot(s), actor, missing, missing_kind)
  Equal.trans(T.Outcome, K.apply(s, actor, PC.at_resource(op, hidden), at), T.Rejected{T.NotFoundReason{}}, K.apply(s, actor, PC.at_resource(op, missing), at), nf_outcome(s, actor, PC.at_resource(op, hidden), at, dec_rej(Replay.snapshot(s), actor, op, hidden, at, inv, ts), tv_false(Replay.snapshot(s), actor, op, hidden, inv)), Equal.sym(T.Outcome, K.apply(s, actor, PC.at_resource(op, missing), at), T.Rejected{T.NotFoundReason{}}, nf_outcome(s, actor, PC.at_resource(op, missing), at, dec_rej(Replay.snapshot(s), actor, op, missing, at, mi, ts), tv_false(Replay.snapshot(s), actor, op, missing, mi))))
