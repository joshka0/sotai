import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/views.bend as V
import ../kernel/sessions.bend as Sessions
import ../laws/support.bend as S
import ../laws/views-sessions.bend as ViewsSessions
import ../laws/view-contracts.bend as ViewContracts
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O

def ViewContracts.session_rank_matches_current_permissions(s, valid, q, r):
  {==}

def subject_same_refl(who: T.Subject) -> {S.subject_same(who, who) == True{} : Bool}:
  match who:
    case T.User{x}:
      N.is_eq_refl(x)
    case T.Group{x}:
      N.is_eq_refl(x)
    case T.Agent{x}:
      N.is_eq_refl(x)
    case T.Anonymous{}:
      {==}

def maybe_same_refl(m: Maybe<&2, Nat>) -> {S.maybe_same(m, m) == True{} : Bool}:
  match m:
    case None{}:
      {==}
    case Some{x}:
      N.is_eq_refl(x)

# Refreshing sessions pairs each one with its current rank.
def refresh_exact(+s: T.State, +now: Nat, sessions: List<&2, T.LiveSession>) -> {S.exact_sessions(s, now, sessions, Sessions.refresh(s, now, sessions)) == True{} : Bool}:
  match sessions:
    case Nil{}:
      {==}
    case T.LiveSession{req, +r, +v} <> rest:
      match req:
        case T.Request{+who, +old, +link}:
          O.and_true(S.subject_same(who, who) && S.maybe_same(link, link) && Nat.is_eq(now, now) && Nat.is_eq(r, r) && Nat.is_eq(V.recheck(s, T.Request{who, now, link}, r), S.policy_rank(s, T.Request{who, now, link}, r)), S.exact_sessions(s, now, rest, Sessions.refresh(s, now, rest)),
            O.and_true(S.subject_same(who, who) && S.maybe_same(link, link) && Nat.is_eq(now, now) && Nat.is_eq(r, r), Nat.is_eq(V.recheck(s, T.Request{who, now, link}, r), S.policy_rank(s, T.Request{who, now, link}, r)),
              O.and_true(S.subject_same(who, who) && S.maybe_same(link, link) && Nat.is_eq(now, now), Nat.is_eq(r, r),
                O.and_true(S.subject_same(who, who) && S.maybe_same(link, link), Nat.is_eq(now, now),
                  O.and_true(S.subject_same(who, who), S.maybe_same(link, link), subject_same_refl(who), maybe_same_refl(link)),
                  N.is_eq_refl(now)),
                N.is_eq_refl(r)),
              N.is_eq_refl(V.recheck(s, T.Request{who, now, link}, r))),
            refresh_exact(s, now, rest))

def ViewsSessions.clock_refresh_preserves_sessions(s, valid, now, sessions):
  refresh_exact(s, now, sessions)

def ViewsSessions.live_sessions_refresh_exactly(s, valid, actor, cmd, now, sessions, accepted):
  %Equal.sym(T.Outcome, K.apply(s, actor, cmd, now), T.Accepted{T.Event{s, actor, cmd, now}}, O.accepted_of(s, actor, cmd, now, accepted)) : {S.accepted_live_exact(s, actor, cmd, now, sessions, Sessions.live_finish(sessions, now, _)) == True{} : Bool}
  refresh_exact(T.Event{s, actor, cmd, now}, now, sessions)

def ViewsSessions.unreadable_lookup_scope_is_not_found(s, valid, q, action, kind, within, unreadable):
  %Equal.sym(Bool, K.check(s, q, T.Read{}, within), False{}, unreadable) : {Bool.pick(T.LookupAnswer, _, T.Results{V.lookup_scan(0n <> V.candidates(Replay.snapshot(s)), Replay.snapshot(s), q, action, kind, Some{within})}, T.LookupNotFound{}) == T.LookupNotFound{} : T.LookupAnswer}
  {==}
