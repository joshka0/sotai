import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as Replay
import ../kernel/users.bend as Users
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/audits.bend as Audits
import ../laws/support.bend as S
import ../laws/audits.bend as AuditLaws
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./has.bend as H
import ./facts-lib.bend as FL

def keep_dag(+a: Nat, x: T.Fact) -> Bool:
  match x:
    case T.Fact{rel, object, who, rank}:
      Bool.not(F.same_relation(rel, T.GrantAgent{}) && Nat.is_eq(who, a))

def same_dag(+h: T.Fact, +x: T.Fact, +a: Nat, e: {F.fact_eq(h, x) == True{} : Bool}) -> {keep_dag(a, h) == keep_dag(a, x) : Bool}:
  %Equal.sym(T.Fact, h, x, FL.fact_eq_eq(h, x, e)) : {keep_dag(a, _) == keep_dag(a, x) : Bool}
  {==}

def has_dag(xs: List<&2, T.Fact>, +a: Nat, +x: T.Fact) -> {F.has(Users.drop_agent_grants(xs, a), x) == F.has(xs, x) && keep_dag(a, x) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +w, +k} <> +t:
      H.fstep(T.Fact{r, o, w, k}, Users.drop_agent_grants(t, a), x, keep_dag(a, T.Fact{r, o, w, k}), F.fact_eq(T.Fact{r, o, w, k}, x), F.has(t, x), keep_dag(a, x), {==}, has_dag(t, a, x), e => same_dag(T.Fact{r, o, w, k}, x, a, e))

# Revoking an agent leaves every fact outside its grants in place.
def dag_frame(+xs: List<&2, T.Fact>, +a: Nat, +x: T.Fact, k: {keep_dag(a, x) == True{} : Bool}, e1: {F.fact_eq(T.Fact{T.AgentRevoked{}, a, 0n, 0n}, x) == False{} : Bool}, e2: {F.fact_eq(x, T.Fact{T.AgentRevoked{}, a, 0n, 0n}) == False{} : Bool}) -> {F.has(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), x) == F.has(xs, x) : Bool}:
  %Equal.sym(Bool, F.has(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), x), F.has(Users.drop_agent_grants(xs, a), x), H.has_put_other(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}, x, e1, e2)) : {_ == F.has(xs, x) : Bool}
  %Equal.sym(Bool, F.has(Users.drop_agent_grants(xs, a), x), F.has(xs, x) && keep_dag(a, x), has_dag(xs, a, x)) : {_ == F.has(xs, x) : Bool}
  %Equal.sym(Bool, keep_dag(a, x), True{}, k) : {F.has(xs, x) && _ == F.has(xs, x) : Bool}
  H.andt(F.has(xs, x))

def active_eq(-xs: List<&2, T.Fact>, -ys: List<&2, T.Fact>, -u: Nat, e1: {F.has(ys, T.Fact{T.KnownUser{}, u, 0n, 0n}) == F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}) : Bool}, e2: {F.has(ys, T.Fact{T.Active{}, u, 0n, 0n}) == F.has(xs, T.Fact{T.Active{}, u, 0n, 0n}) : Bool}, e3: {F.has(ys, T.Fact{T.SyncDisabled{}, u, 0n, 0n}) == F.has(xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n}) : Bool}, e4: {F.has(ys, T.Fact{T.LocalDisabled{}, u, 0n, 0n}) == F.has(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}) : Bool}) -> {Sub.active(ys, u) == Sub.active(xs, u) : Bool}:
  %Equal.sym(Bool, F.has(ys, T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), e1) : {_ && F.flag(ys, T.Active{}, u) && Bool.not(F.flag(ys, T.SyncDisabled{}, u) || F.flag(ys, T.LocalDisabled{}, u)) == Sub.active(xs, u) : Bool}
  %Equal.sym(Bool, F.has(ys, T.Fact{T.Active{}, u, 0n, 0n}), F.has(xs, T.Fact{T.Active{}, u, 0n, 0n}), e2) : {F.flag(xs, T.KnownUser{}, u) && _ && Bool.not(F.flag(ys, T.SyncDisabled{}, u) || F.flag(ys, T.LocalDisabled{}, u)) == Sub.active(xs, u) : Bool}
  %Equal.sym(Bool, F.has(ys, T.Fact{T.SyncDisabled{}, u, 0n, 0n}), F.has(xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n}), e3) : {F.flag(xs, T.KnownUser{}, u) && F.flag(xs, T.Active{}, u) && Bool.not(_ || F.flag(ys, T.LocalDisabled{}, u)) == Sub.active(xs, u) : Bool}
  %Equal.sym(Bool, F.has(ys, T.Fact{T.LocalDisabled{}, u, 0n, 0n}), F.has(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}), e4) : {F.flag(xs, T.KnownUser{}, u) && F.flag(xs, T.Active{}, u) && Bool.not(F.flag(xs, T.SyncDisabled{}, u) || _) == Sub.active(xs, u) : Bool}
  {==}

def admin_eq(-xs: List<&2, T.Fact>, -ys: List<&2, T.Fact>, -u: Nat, ea: {Sub.active(ys, u) == Sub.active(xs, u) : Bool}, e5: {F.has(ys, T.Fact{T.Admin{}, u, 0n, 0n}) == F.has(xs, T.Fact{T.Admin{}, u, 0n, 0n}) : Bool}) -> {Sub.admin(ys, u) == Sub.admin(xs, u) : Bool}:
  %Equal.sym(Bool, Sub.active(ys, u), Sub.active(xs, u), ea) : {_ && F.flag(ys, T.Admin{}, u) == Sub.admin(xs, u) : Bool}
  %Equal.sym(Bool, F.has(ys, T.Fact{T.Admin{}, u, 0n, 0n}), F.has(xs, T.Fact{T.Admin{}, u, 0n, 0n}), e5) : {Sub.active(xs, u) && _ == Sub.admin(xs, u) : Bool}
  {==}

def reader_true(-zs: List<&2, T.Fact>, -u: Nat, -a: Nat, ea: {Sub.active(zs, u) == True{} : Bool}, ed: {Sub.admin(zs, u) == True{} : Bool}) -> {Audits.agent_reader(zs, T.Request{T.User{u}, 0n, None{}}, a) == True{} : Bool}:
  %Equal.sym(Bool, Sub.active(zs, u), True{}, ea) : {_ && (Sub.admin(zs, u) || (F.exists(F.field(zs, T.AgentOwner{}, a)) && Nat.is_eq(F.number(F.field(zs, T.AgentOwner{}, a)), u))) == True{} : Bool}
  %Equal.sym(Bool, Sub.admin(zs, u), True{}, ed) : {True{} && (_ || (F.exists(F.field(zs, T.AgentOwner{}, a)) && Nat.is_eq(F.number(F.field(zs, T.AgentOwner{}, a)), u))) == True{} : Bool}
  {==}

def audit_len(+s: T.State, +u: Nat, +a: Nat, -at: Nat, ya: {Sub.active(Replay.snapshot(T.Event{s, T.Person{u}, T.RevokeAgent{a}, at}), u) == True{} : Bool}, yd: {Sub.admin(Replay.snapshot(T.Event{s, T.Person{u}, T.RevokeAgent{a}, at}), u) == True{} : Bool}, xa: {Sub.active(Replay.snapshot(s), u) == True{} : Bool}, xd: {Sub.admin(Replay.snapshot(s), u) == True{} : Bool}) -> {Nat.is_eq(List.length(&2, T.AuditEntry, K.agent_audit(T.Event{s, T.Person{u}, T.RevokeAgent{a}, at}, S.request(u), a)), 1n+List.length(&2, T.AuditEntry, K.agent_audit(s, S.request(u), a))) == True{} : Bool}:
  %Equal.sym(Bool, Audits.agent_reader(Replay.snapshot(T.Event{s, T.Person{u}, T.RevokeAgent{a}, at}), T.Request{T.User{u}, 0n, None{}}, a), True{}, reader_true(Replay.snapshot(T.Event{s, T.Person{u}, T.RevokeAgent{a}, at}), u, a, ya, yd)) : {Nat.is_eq(List.length(&2, T.AuditEntry, Bool.pick(List<&2, T.AuditEntry>, _, List.filter.put(T.AuditEntry, T.AuditEntry{T.Person{u}, T.RevokeAgent{a}}, Audits.agent_events(s, a), Nat.is_eq(a, a)), Nil{})), 1n+List.length(&2, T.AuditEntry, Bool.pick(List<&2, T.AuditEntry>, Audits.agent_reader(Replay.snapshot(s), T.Request{T.User{u}, 0n, None{}}, a), Audits.agent_events(s, a), Nil{}))) == True{} : Bool}
  %Equal.sym(Bool, Audits.agent_reader(Replay.snapshot(s), T.Request{T.User{u}, 0n, None{}}, a), True{}, reader_true(Replay.snapshot(s), u, a, xa, xd)) : {Nat.is_eq(List.length(&2, T.AuditEntry, List.filter.put(T.AuditEntry, T.AuditEntry{T.Person{u}, T.RevokeAgent{a}}, Audits.agent_events(s, a), Nat.is_eq(a, a))), 1n+List.length(&2, T.AuditEntry, Bool.pick(List<&2, T.AuditEntry>, _, Audits.agent_events(s, a), Nil{}))) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(a, a), True{}, N.is_eq_refl(a)) : {Nat.is_eq(List.length(&2, T.AuditEntry, List.filter.put(T.AuditEntry, T.AuditEntry{T.Person{u}, T.RevokeAgent{a}}, Audits.agent_events(s, a), _)), 1n+List.length(&2, T.AuditEntry, Audits.agent_events(s, a))) == True{} : Bool}
  N.is_eq_refl(List.length(&2, T.AuditEntry, Audits.agent_events(s, a)))

def AuditLaws.admin_agent_revocation_records_readable_event(s, valid, at, a, u, admin, exists):
  +adm = admin
  +act = L.and_l(Sub.active(Replay.snapshot(s), u), F.flag(Replay.snapshot(s), T.Admin{}, u), adm)
  +eact = active_eq(Replay.snapshot(s), Replay.snapshot(T.Event{s, T.Person{u}, T.RevokeAgent{a}, at}), u, dag_frame(Replay.snapshot(s), a, T.Fact{T.KnownUser{}, u, 0n, 0n}, {==}, {==}, {==}), dag_frame(Replay.snapshot(s), a, T.Fact{T.Active{}, u, 0n, 0n}, {==}, {==}, {==}), dag_frame(Replay.snapshot(s), a, T.Fact{T.SyncDisabled{}, u, 0n, 0n}, {==}, {==}, {==}), dag_frame(Replay.snapshot(s), a, T.Fact{T.LocalDisabled{}, u, 0n, 0n}, {==}, {==}, {==}))
  +eadm = admin_eq(Replay.snapshot(s), Replay.snapshot(T.Event{s, T.Person{u}, T.RevokeAgent{a}, at}), u, eact, dag_frame(Replay.snapshot(s), a, T.Fact{T.Admin{}, u, 0n, 0n}, {==}, {==}, {==}))
  O.and_true(S.succeeds(K.apply(s, T.Person{u}, T.RevokeAgent{a}, at)), Nat.is_eq(List.length(&2, T.AuditEntry, K.agent_audit(T.Event{s, T.Person{u}, T.RevokeAgent{a}, at}, S.request(u), a)), 1n+List.length(&2, T.AuditEntry, K.agent_audit(s, S.request(u), a))),
    O.succeeds_of(s, T.Person{u}, T.RevokeAgent{a}, at, O.accepted(s, T.Person{u}, T.RevokeAgent{a}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.RevokeAgent{a}, at), T.Forbidden{}, act, Dec.gate_permit(D.agent_known_to(Replay.snapshot(s), u, a), T.Permit{}, T.NotFoundReason{}, O.and_true(F.exists(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), Sub.admin(Replay.snapshot(s), u) || Nat.is_eq(F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), u), exists, L.or_true_l(Sub.admin(Replay.snapshot(s), u), Nat.is_eq(F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), u), adm)), {==})))),
    audit_len(s, u, a, at, Equal.trans(Bool, Sub.active(Replay.snapshot(T.Event{s, T.Person{u}, T.RevokeAgent{a}, at}), u), Sub.active(Replay.snapshot(s), u), True{}, eact, act), Equal.trans(Bool, Sub.admin(Replay.snapshot(T.Event{s, T.Person{u}, T.RevokeAgent{a}, at}), u), Sub.admin(Replay.snapshot(s), u), True{}, eadm, adm), act, adm))
