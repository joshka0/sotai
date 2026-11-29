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
import ../kernel/audits.bend as Audits
import ../kernel/reachability.bend as RC
import ../laws/support.bend as S
import ../laws/intent-predicates.bend as P
import ../laws/token-sharing.bend as TokenSharing
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec

# A step succeeds exactly when its decision permits.
def succ_d(+s: T.State, +actor: T.Actor, +cmd: T.Command, +at: Nat, d: T.Decision) -> {S.succeeds(C.commit_decision(s, actor, cmd, at, C.masked(Replay.snapshot(s), actor, cmd, d))) == RC.permitted(d) : Bool}:
  match d:
    case T.Permit{}:
      {==}
    case T.Reject{r}:
      O.commit_pick(s, actor, cmd, at, C.targets_visible(Replay.snapshot(s), actor, C.command_targets(Replay.snapshot(s), cmd)), r)

def succ_eq(+s: T.State, +actor: T.Actor, +cmd: T.Command, +at: Nat) -> {S.succeeds(K.apply(s, actor, cmd, at)) == RC.permitted(C.decision(Replay.snapshot(s), actor, cmd, at)) : Bool}:
  succ_d(s, actor, cmd, at, C.decision(Replay.snapshot(s), actor, cmd, at))

# The token gate admits exactly a live agent with an active owner.
def owner_gate(m: Maybe<&2, Nat>, nr: Bool, act: Bool) -> {F.exists(Bool.pick(Maybe<&2, Nat>, F.exists(m) && nr && act, m, None{})) == F.exists(m) && nr && act : Bool}:
  match m:
    case None{}:
      {==}
    case Some{x}:
      match nr:
        case True{}:
          match act:
            case True{}:
              {==}
            case False{}:
              {==}
        case False{}:
          {==}

def pick_perm(b: Bool, -d: T.Decision) -> {RC.permitted(Bool.pick(T.Decision, b, d, T.Reject{T.Forbidden{}})) == b && RC.permitted(d) : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}

def grant_core(sh: Bool, who: T.Subject, gd: T.Decision) -> {RC.permitted(Bool.pick(T.Decision, sh, C.token_grant_finish(who, False{}, gd), T.Reject{T.Forbidden{}})) == sh && TokenSharing.user_or_group(who) && RC.permitted(Bool.pick(T.Decision, True{}, gd, T.Reject{T.Forbidden{}})) : Bool}:
  match sh:
    case False{}:
      {==}
    case True{}:
      match who:
        case T.User{u}:
          match gd:
            case T.Reject{reason}:
              {==}
            case T.Permit{}:
              {==}
        case T.Group{h}:
          match gd:
            case T.Reject{reason}:
              {==}
            case T.Permit{}:
              {==}
        case T.Agent{x}:
          match gd:
            case T.Reject{reason}:
              {==}
            case T.Permit{}:
              {==}
        case T.Anonymous{}:
          match gd:
            case T.Reject{reason}:
              {==}
            case T.Permit{}:
              {==}

def revoke_core(sh: Bool, -who: T.Subject, gd: T.Decision) -> {RC.permitted(Bool.pick(T.Decision, sh, C.token_grant_finish(who, True{}, gd), T.Reject{T.Forbidden{}})) == sh && RC.permitted(Bool.pick(T.Decision, True{}, gd, T.Reject{T.Forbidden{}})) : Bool}:
  match sh:
    case False{}:
      {==}
    case True{}:
      match gd:
        case T.Reject{reason}:
          {==}
        case T.Permit{}:
          {==}

# Token grant skeleton: owner gate, Share, grantee kind, owner decision.
def grant_shape(g: Bool, act: Bool, +sh: Bool, +who: T.Subject, +gd: T.Decision, ga: {g == True{} : Bool} -> {act == True{} : Bool}) -> {g && RC.permitted(Bool.pick(T.Decision, sh, C.token_grant_finish(who, False{}, gd), T.Reject{T.Forbidden{}})) == g && sh && TokenSharing.user_or_group(who) && RC.permitted(Bool.pick(T.Decision, act, gd, T.Reject{T.Forbidden{}})) : Bool}:
  match g:
    case False{}:
      {==}
    case True{}:
      %Equal.sym(Bool, act, True{}, ga({==})) : {RC.permitted(Bool.pick(T.Decision, sh, C.token_grant_finish(who, False{}, gd), T.Reject{T.Forbidden{}})) == sh && TokenSharing.user_or_group(who) && RC.permitted(Bool.pick(T.Decision, _, gd, T.Reject{T.Forbidden{}})) : Bool}
      grant_core(sh, who, gd)

def revoke_shape(g: Bool, act: Bool, +sh: Bool, -who: T.Subject, +gd: T.Decision, ga: {g == True{} : Bool} -> {act == True{} : Bool}) -> {g && RC.permitted(Bool.pick(T.Decision, sh, C.token_grant_finish(who, True{}, gd), T.Reject{T.Forbidden{}})) == g && sh && RC.permitted(Bool.pick(T.Decision, act, gd, T.Reject{T.Forbidden{}})) : Bool}:
  match g:
    case False{}:
      {==}
    case True{}:
      %Equal.sym(Bool, act, True{}, ga({==})) : {RC.permitted(Bool.pick(T.Decision, sh, C.token_grant_finish(who, True{}, gd), T.Reject{T.Forbidden{}})) == sh && RC.permitted(Bool.pick(T.Decision, _, gd, T.Reject{T.Forbidden{}})) : Bool}
      revoke_core(sh, who, gd)

def gate_act(e: Bool, nr: Bool, act: Bool, h: {e && nr && act == True{} : Bool}) -> {act == True{} : Bool}:
  L.and_r(e && nr, act, h)

def TokenSharing.token_grant_exactly_bounded(s, valid, a, r, who, rank, at):
  +xs = Replay.snapshot(s)
  +ow = F.number(F.field(xs, T.AgentOwner{}, a))
  +m = F.field(xs, T.AgentOwner{}, a)
  +nr = Bool.not(F.flag(xs, T.AgentRevoked{}, a))
  +act = Sub.active(xs, ow)
  +sh = Auth.can(xs, T.Token{a}, T.Share{}, r)
  +gd = D.grant_decision(xs, ow, r, who, rank, False{})
  %Equal.sym(Bool, S.succeeds(K.apply(s, T.Person{ow}, T.Grant{r, who, rank}, at)), RC.permitted(C.decision(xs, T.Person{ow}, T.Grant{r, who, rank}, at)), succ_eq(s, T.Person{ow}, T.Grant{r, who, rank}, at)) : {S.succeeds(K.apply(s, T.Token{a}, T.Grant{r, who, rank}, at)) == P.active_actor(xs, T.Token{a}) && TokenSharing.share(s, a, r) && TokenSharing.user_or_group(who) && _ : Bool}
  %Equal.sym(Bool, S.succeeds(K.apply(s, T.Token{a}, T.Grant{r, who, rank}, at)), RC.permitted(C.decision(xs, T.Token{a}, T.Grant{r, who, rank}, at)), succ_eq(s, T.Token{a}, T.Grant{r, who, rank}, at)) : {_ == P.active_actor(xs, T.Token{a}) && TokenSharing.share(s, a, r) && TokenSharing.user_or_group(who) && RC.permitted(C.decision(xs, T.Person{ow}, T.Grant{r, who, rank}, at)) : Bool}
  %Equal.sym(Bool, RC.permitted(Bool.pick(T.Decision, F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.Grant{r, who, rank}, at), T.Reject{T.Forbidden{}})), F.exists(Sub.actor_owner(xs, T.Token{a})) && RC.permitted(C.token_decision(xs, a, T.Grant{r, who, rank}, at)), pick_perm(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.Grant{r, who, rank}, at))) : {_ == F.exists(m) && nr && act && sh && TokenSharing.user_or_group(who) && RC.permitted(Bool.pick(T.Decision, act, gd, T.Reject{T.Forbidden{}})) : Bool}
  %Equal.sym(Bool, F.exists(Bool.pick(Maybe<&2, Nat>, F.exists(m) && nr && act, m, None{})), F.exists(m) && nr && act, owner_gate(m, nr, act)) : {_ && RC.permitted(C.token_decision(xs, a, T.Grant{r, who, rank}, at)) == F.exists(m) && nr && act && sh && TokenSharing.user_or_group(who) && RC.permitted(Bool.pick(T.Decision, act, gd, T.Reject{T.Forbidden{}})) : Bool}
  grant_shape(F.exists(m) && nr && act, act, sh, who, gd, h => gate_act(F.exists(m), nr, act, h))

def TokenSharing.token_revoke_exactly_bounded(s, valid, a, r, who, at):
  +xs = Replay.snapshot(s)
  +ow = F.number(F.field(xs, T.AgentOwner{}, a))
  +m = F.field(xs, T.AgentOwner{}, a)
  +nr = Bool.not(F.flag(xs, T.AgentRevoked{}, a))
  +act = Sub.active(xs, ow)
  +sh = Auth.can(xs, T.Token{a}, T.Share{}, r)
  +gd = D.grant_decision(xs, ow, r, who, 0n, True{})
  %Equal.sym(Bool, S.succeeds(K.apply(s, T.Person{ow}, T.Revoke{r, who}, at)), RC.permitted(C.decision(xs, T.Person{ow}, T.Revoke{r, who}, at)), succ_eq(s, T.Person{ow}, T.Revoke{r, who}, at)) : {S.succeeds(K.apply(s, T.Token{a}, T.Revoke{r, who}, at)) == P.active_actor(xs, T.Token{a}) && TokenSharing.share(s, a, r) && _ : Bool}
  %Equal.sym(Bool, S.succeeds(K.apply(s, T.Token{a}, T.Revoke{r, who}, at)), RC.permitted(C.decision(xs, T.Token{a}, T.Revoke{r, who}, at)), succ_eq(s, T.Token{a}, T.Revoke{r, who}, at)) : {_ == P.active_actor(xs, T.Token{a}) && TokenSharing.share(s, a, r) && RC.permitted(C.decision(xs, T.Person{ow}, T.Revoke{r, who}, at)) : Bool}
  %Equal.sym(Bool, RC.permitted(Bool.pick(T.Decision, F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.Revoke{r, who}, at), T.Reject{T.Forbidden{}})), F.exists(Sub.actor_owner(xs, T.Token{a})) && RC.permitted(C.token_decision(xs, a, T.Revoke{r, who}, at)), pick_perm(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.Revoke{r, who}, at))) : {_ == F.exists(m) && nr && act && sh && RC.permitted(Bool.pick(T.Decision, act, gd, T.Reject{T.Forbidden{}})) : Bool}
  %Equal.sym(Bool, F.exists(Bool.pick(Maybe<&2, Nat>, F.exists(m) && nr && act, m, None{})), F.exists(m) && nr && act, owner_gate(m, nr, act)) : {_ && RC.permitted(C.token_decision(xs, a, T.Revoke{r, who}, at)) == F.exists(m) && nr && act && sh && RC.permitted(Bool.pick(T.Decision, act, gd, T.Reject{T.Forbidden{}})) : Bool}
  revoke_shape(F.exists(m) && nr && act, act, sh, who, gd, h => gate_act(F.exists(m), nr, act, h))

def fin_agent(-x: Nat, gd: T.Decision) -> {O.rej(C.token_grant_finish(T.Agent{x}, False{}, gd)) == True{} : Bool}:
  match gd:
    case T.Permit{}:
      {==}
    case T.Reject{r}:
      {==}

def fin_anon(gd: T.Decision) -> {O.rej(C.token_grant_finish(T.Anonymous{}, False{}, gd)) == True{} : Bool}:
  match gd:
    case T.Permit{}:
      {==}
    case T.Reject{r}:
      {==}

def TokenSharing.token_never_grants_agent_or_anonymous(s, valid, a, r, recipient, rank, at):
  +xs = Replay.snapshot(s)
  +ow = F.number(F.field(xs, T.AgentOwner{}, a))
  O.or_false(S.succeeds(K.apply(s, T.Token{a}, T.Grant{r, T.Agent{recipient}, rank}, at)), S.succeeds(K.apply(s, T.Token{a}, T.Grant{r, T.Anonymous{}, rank}, at)), O.rejected(s, T.Token{a}, T.Grant{r, T.Agent{recipient}, rank}, at, Dec.gate(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.Grant{r, T.Agent{recipient}, rank}, at), T.Forbidden{}, Dec.gate(Auth.can(xs, T.Token{a}, T.Share{}, r), C.token_grant_finish(T.Agent{recipient}, False{}, D.grant_decision(xs, ow, r, T.Agent{recipient}, rank, False{})), T.Forbidden{}, fin_agent(recipient, D.grant_decision(xs, ow, r, T.Agent{recipient}, rank, False{}))))), O.rejected(s, T.Token{a}, T.Grant{r, T.Anonymous{}, rank}, at, Dec.gate(F.exists(Sub.actor_owner(xs, T.Token{a})), C.token_decision(xs, a, T.Grant{r, T.Anonymous{}, rank}, at), T.Forbidden{}, Dec.gate(Auth.can(xs, T.Token{a}, T.Share{}, r), C.token_grant_finish(T.Anonymous{}, False{}, D.grant_decision(xs, ow, r, T.Anonymous{}, rank, False{})), T.Forbidden{}, fin_anon(D.grant_decision(xs, ow, r, T.Anonymous{}, rank, False{}))))))

def TokenSharing.token_grant_retains_actor(s, valid, a, r, who, rank, at, allowed):
  O.accepted(s, T.Token{a}, T.Grant{r, who, rank}, at, O.dec_of_succ(s, T.Token{a}, T.Grant{r, who, rank}, at, Equal.trans(Bool, S.succeeds(K.apply(s, T.Token{a}, T.Grant{r, who, rank}, at)), TokenSharing.grant_allowed(s, a, r, who, rank, at), True{}, TokenSharing.token_grant_exactly_bounded(s, valid, a, r, who, rank, at), allowed)))

def TokenSharing.token_revoke_retains_actor(s, valid, a, r, who, at, allowed):
  O.accepted(s, T.Token{a}, T.Revoke{r, who}, at, O.dec_of_succ(s, T.Token{a}, T.Revoke{r, who}, at, Equal.trans(Bool, S.succeeds(K.apply(s, T.Token{a}, T.Revoke{r, who}, at)), TokenSharing.revoke_allowed(s, a, r, who, at), True{}, TokenSharing.token_revoke_exactly_bounded(s, valid, a, r, who, at), allowed)))

def TokenSharing.token_grant_enters_space_audit(s, valid, a, r, who, rank, at, space, allowed, target):
  %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(Replay.snapshot(s), space), 2n) && Tree.beneath(Replay.snapshot(s), space, r), True{}, target) : {List.filter.put(T.AuditEntry, T.AuditEntry{T.Token{a}, T.Grant{r, who, rank}}, Audits.space_events(s, space), _ || False{}) == T.AuditEntry{T.Token{a}, T.Grant{r, who, rank}} <> Audits.space_events(s, space) : List<&2, T.AuditEntry>}
  {==}

def TokenSharing.token_revoke_enters_space_audit(s, valid, a, r, who, at, space, allowed, target):
  %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(Replay.snapshot(s), space), 2n) && Tree.beneath(Replay.snapshot(s), space, r), True{}, target) : {List.filter.put(T.AuditEntry, T.AuditEntry{T.Token{a}, T.Revoke{r, who}}, Audits.space_events(s, space), _ || False{}) == T.AuditEntry{T.Token{a}, T.Revoke{r, who}} <> Audits.space_events(s, space) : List<&2, T.AuditEntry>}
  {==}
