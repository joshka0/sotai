import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../laws/support.bend as S
import ./logic.bend as L

def rej(d: T.Decision) -> Bool:
  match d:
    case T.Permit{}:
      False{}
    case T.Reject{r}:
      True{}

def pick_rej(b: Bool, -x: T.Decision, -y: T.Decision, ex: {rej(x) == True{} : Bool}, ey: {rej(y) == True{} : Bool}) -> {rej(Bool.pick(T.Decision, b, x, y)) == True{} : Bool}:
  match b:
    case True{}:
      ex
    case False{}:
      ey

# A rejected decision rejects the step, whatever the masking does.
def commit_pick(-s: T.State, -actor: T.Actor, -cmd: T.Command, -at: Nat, b: Bool, -r: T.Reason) -> {S.succeeds(C.commit_decision(s, actor, cmd, at, Bool.pick(T.Decision, b, T.Reject{r}, T.Reject{T.NotFoundReason{}}))) == False{} : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}

def rej_commit(+s: T.State, +actor: T.Actor, +cmd: T.Command, -at: Nat, d: T.Decision, e: {rej(d) == True{} : Bool}) -> {S.succeeds(C.commit_decision(s, actor, cmd, at, C.masked(Replay.snapshot(s), actor, cmd, d))) == False{} : Bool}:
  match d:
    case T.Permit{}:
      L.absurd_ft({S.succeeds(C.commit_decision(s, actor, cmd, at, C.masked(Replay.snapshot(s), actor, cmd, T.Permit{}))) == False{} : Bool}, e)
    case T.Reject{r}:
      commit_pick(s, actor, cmd, at, C.targets_visible(Replay.snapshot(s), actor, C.command_targets(Replay.snapshot(s), cmd)), r)

def rejected(+s: T.State, +actor: T.Actor, +cmd: T.Command, +at: Nat, e: {rej(C.decision(Replay.snapshot(s), actor, cmd, at)) == True{} : Bool}) -> {S.succeeds(K.apply(s, actor, cmd, at)) == False{} : Bool}:
  rej_commit(s, actor, cmd, at, C.decision(Replay.snapshot(s), actor, cmd, at), e)

def accepted(-s: T.State, -actor: T.Actor, -cmd: T.Command, -at: Nat, e: {C.decision(Replay.snapshot(s), actor, cmd, at) == T.Permit{} : T.Decision}) -> {K.apply(s, actor, cmd, at) == T.Accepted{T.Event{s, actor, cmd, at}} : T.Outcome}:
  %Equal.sym(T.Decision, C.decision(Replay.snapshot(s), actor, cmd, at), T.Permit{}, e) : {C.commit_decision(s, actor, cmd, at, C.masked(Replay.snapshot(s), actor, cmd, _)) == T.Accepted{T.Event{s, actor, cmd, at}} : T.Outcome}
  {==}

def succeeds_of(-s: T.State, -actor: T.Actor, -cmd: T.Command, -at: Nat, e: {K.apply(s, actor, cmd, at) == T.Accepted{T.Event{s, actor, cmd, at}} : T.Outcome}) -> {S.succeeds(K.apply(s, actor, cmd, at)) == True{} : Bool}:
  %Equal.sym(T.Outcome, K.apply(s, actor, cmd, at), T.Accepted{T.Event{s, actor, cmd, at}}, e) : {S.succeeds(_) == True{} : Bool}
  {==}

def or_false(-a: Bool, -b: Bool, ea: {a == False{} : Bool}, eb: {b == False{} : Bool}) -> {a || b == False{} : Bool}:
  %Equal.sym(Bool, a, False{}, ea) : {_ || b == False{} : Bool}
  eb

def and_true(-a: Bool, -b: Bool, ea: {a == True{} : Bool}, eb: {b == True{} : Bool}) -> {a && b == True{} : Bool}:
  %Equal.sym(Bool, a, True{}, ea) : {_ && b == True{} : Bool}
  eb

def acc_commit(+s: T.State, +actor: T.Actor, +cmd: T.Command, +at: Nat, d: T.Decision, e: {S.succeeds(C.commit_decision(s, actor, cmd, at, C.masked(Replay.snapshot(s), actor, cmd, d))) == True{} : Bool}) -> {C.commit_decision(s, actor, cmd, at, C.masked(Replay.snapshot(s), actor, cmd, d)) == T.Accepted{T.Event{s, actor, cmd, at}} : T.Outcome}:
  match d:
    case T.Permit{}:
      {==}
    case T.Reject{r}:
      L.clash({C.commit_decision(s, actor, cmd, at, C.masked(Replay.snapshot(s), actor, cmd, T.Reject{r})) == T.Accepted{T.Event{s, actor, cmd, at}} : T.Outcome}, S.succeeds(C.commit_decision(s, actor, cmd, at, C.masked(Replay.snapshot(s), actor, cmd, T.Reject{r}))), e, commit_pick(s, actor, cmd, at, C.targets_visible(Replay.snapshot(s), actor, C.command_targets(Replay.snapshot(s), cmd)), r))

# A step that succeeds is the accepted event.
def accepted_of(+s: T.State, +actor: T.Actor, +cmd: T.Command, +at: Nat, e: {S.succeeds(K.apply(s, actor, cmd, at)) == True{} : Bool}) -> {K.apply(s, actor, cmd, at) == T.Accepted{T.Event{s, actor, cmd, at}} : T.Outcome}:
  acc_commit(s, actor, cmd, at, C.decision(Replay.snapshot(s), actor, cmd, at), e)

def dp(+s: T.State, +actor: T.Actor, +cmd: T.Command, +at: Nat, d: T.Decision, e: {S.succeeds(C.commit_decision(s, actor, cmd, at, C.masked(Replay.snapshot(s), actor, cmd, d))) == True{} : Bool}) -> {d == T.Permit{} : T.Decision}:
  match d:
    case T.Permit{}:
      {==}
    case T.Reject{r}:
      L.clash({T.Reject{r} == T.Permit{} : T.Decision}, S.succeeds(C.commit_decision(s, actor, cmd, at, C.masked(Replay.snapshot(s), actor, cmd, T.Reject{r}))), e, commit_pick(s, actor, cmd, at, C.targets_visible(Replay.snapshot(s), actor, C.command_targets(Replay.snapshot(s), cmd)), r))

# A step that succeeds had a permitting decision.
def dec_of_succ(+s: T.State, +actor: T.Actor, +cmd: T.Command, +at: Nat, e: {S.succeeds(K.apply(s, actor, cmd, at)) == True{} : Bool}) -> {C.decision(Replay.snapshot(s), actor, cmd, at) == T.Permit{} : T.Decision}:
  dp(s, actor, cmd, at, C.decision(Replay.snapshot(s), actor, cmd, at), e)

def rp_absurd(-G: Type, -r: T.Reason, e: {T.Reject{r} == T.Permit{} : T.Decision}) -> G:
  L.absurd(G, Equal.cong(T.Decision, Bool, d => rej(d), T.Reject{r}, T.Permit{}, e))

def gate_inv(b: Bool, -x: T.Decision, -r: T.Reason, e: {Bool.pick(T.Decision, b, x, T.Reject{r}) == T.Permit{} : T.Decision}) -> {x == T.Permit{} : T.Decision}:
  match b:
    case True{}:
      e
    case False{}:
      rp_absurd({x == T.Permit{} : T.Decision}, r, e)
