import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as Replay
import ../kernel/users.bend as Users
import ../laws/support.bend as S
import ../laws/lifecycle-invariants.bend as LI
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./has.bend as H
import ./facts-lib.bend as FL
import ./audits.bend as AU

def ar(f: T.Fact) -> Bool:
  match f:
    case T.Fact{rel, o, w, v}:
      F.same_relation(rel, T.AgentRevoked{}) && Nat.is_eq(w, 0n) && Nat.is_eq(v, 0n)

def ar_hit(+o: Nat, +f: T.Fact, -acc: List<&2, T.Fact>, he: {F.fact_eq(T.Fact{T.AgentRevoked{}, o, 0n, 0n}, f) == True{} : Bool}) -> {ar(f) || F.has(acc, f) == True{} : Bool}:
  %FL.fact_eq_eq(T.Fact{T.AgentRevoked{}, o, 0n, 0n}, f, he) : {ar(_) || F.has(acc, f) == True{} : Bool}
  {==}

def pr_put(+acc: List<&2, T.Fact>, +o: Nat, +f: T.Fact, e: {F.has(F.put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), f) == True{} : Bool}) -> {ar(f) || F.has(acc, f) == True{} : Bool}:
  FL.or_elim(F.fact_eq(T.Fact{T.AgentRevoked{}, o, 0n, 0n}, f), F.has(acc, f) && Bool.not(F.fact_eq(f, T.Fact{T.AgentRevoked{}, o, 0n, 0n})), {ar(f) || F.has(acc, f) == True{} : Bool}, Equal.trans(Bool, F.fact_eq(T.Fact{T.AgentRevoked{}, o, 0n, 0n}, f) || (F.has(acc, f) && Bool.not(F.fact_eq(f, T.Fact{T.AgentRevoked{}, o, 0n, 0n}))), F.has(F.put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), f), True{}, Equal.sym(Bool, F.has(F.put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), f), F.fact_eq(T.Fact{T.AgentRevoked{}, o, 0n, 0n}, f) || (F.has(acc, f) && Bool.not(F.fact_eq(f, T.Fact{T.AgentRevoked{}, o, 0n, 0n}))), H.has_put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}, f)), e), he => ar_hit(o, f, acc, he), hr => L.or_true_r2(ar(f), F.has(acc, f), L.and_l(F.has(acc, f), Bool.not(F.fact_eq(f, T.Fact{T.AgentRevoked{}, o, 0n, 0n})), hr)))

def pr(c: Bool, +acc: List<&2, T.Fact>, +o: Nat, +f: T.Fact, e: {ar(f) || F.has(Bool.pick(List<&2, T.Fact>, c, F.put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), acc), f) == True{} : Bool}) -> {ar(f) || F.has(acc, f) == True{} : Bool}:
  match c:
    case False{}:
      e
    case True{}:
      FL.or_elim(ar(f), F.has(F.put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), f), {ar(f) || F.has(acc, f) == True{} : Bool}, e, ha => L.or_true_l(ar(f), F.has(acc, f), ha), hp => pr_put(acc, o, f, hp))

# Facts surviving the agent reservation come from the accumulator or are canonical revocations.
def ra(scan: List<&2, T.Fact>, +u: Nat, +acc: List<&2, T.Fact>, +f: T.Fact, e: {F.has(Users.reserve_agents(scan, u, acc), f) == True{} : Bool}) -> {ar(f) || F.has(acc, f) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.or_true_r2(ar(f), F.has(acc, f), e)
    case h <> +rest:
      match h:
        case T.Fact{rel, +o, +w, v}:
          match rel:
            case T.KnownUser{}:
              ra(rest, u, acc, f, e)
            case T.Active{}:
              ra(rest, u, acc, f, e)
            case T.Admin{}:
              ra(rest, u, acc, f, e)
            case T.CreatorUser{}:
              ra(rest, u, acc, f, e)
            case T.CreatorGroup{}:
              ra(rest, u, acc, f, e)
            case T.LocalGroup{}:
              ra(rest, u, acc, f, e)
            case T.SyncedGroup{}:
              ra(rest, u, acc, f, e)
            case T.MemberUser{}:
              ra(rest, u, acc, f, e)
            case T.MemberGroup{}:
              ra(rest, u, acc, f, e)
            case T.GroupManager{}:
              ra(rest, u, acc, f, e)
            case T.Space{}:
              ra(rest, u, acc, f, e)
            case T.Folder{}:
              ra(rest, u, acc, f, e)
            case T.Page{}:
              ra(rest, u, acc, f, e)
            case T.Tombstone{}:
              ra(rest, u, acc, f, e)
            case T.GrantUser{}:
              ra(rest, u, acc, f, e)
            case T.GrantGroup{}:
              ra(rest, u, acc, f, e)
            case T.Restricted{}:
              ra(rest, u, acc, f, e)
            case T.Published{}:
              ra(rest, u, acc, f, e)
            case T.AgentOwner{}:
              pr(Nat.is_eq(w, u), acc, o, f, ra(rest, u, Bool.pick(List<&2, T.Fact>, Nat.is_eq(w, u), F.put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), acc), f, e))
            case T.AgentMaximum{}:
              ra(rest, u, acc, f, e)
            case T.AgentScope{}:
              ra(rest, u, acc, f, e)
            case T.AgentBounded{}:
              ra(rest, u, acc, f, e)
            case T.AgentRevoked{}:
              ra(rest, u, acc, f, e)
            case T.LinkTarget{}:
              ra(rest, u, acc, f, e)
            case T.LinkCreator{}:
              ra(rest, u, acc, f, e)
            case T.LinkExpiry{}:
              ra(rest, u, acc, f, e)
            case T.LinkRevoked{}:
              ra(rest, u, acc, f, e)
            case T.FolderCreator{}:
              ra(rest, u, acc, f, e)
            case T.GrantAgent{}:
              ra(rest, u, acc, f, e)
            case T.RestrictGrant{}:
              ra(rest, u, acc, f, e)
            case T.UsedId{}:
              ra(rest, u, acc, f, e)
            case T.SyncedUser{}:
              ra(rest, u, acc, f, e)
            case T.GroupDeleted{}:
              ra(rest, u, acc, f, e)
            case T.SyncDisabled{}:
              ra(rest, u, acc, f, e)
            case T.LocalDisabled{}:
              ra(rest, u, acc, f, e)
            case T.UserDeleted{}:
              ra(rest, u, acc, f, e)

def same_keep(+h: T.Fact, +f: T.Fact, +xs: List<&2, T.Fact>, +u: Nat, e: {F.fact_eq(h, f) == True{} : Bool}) -> {Users.keep(xs, u, h) == Users.keep(xs, u, f) : Bool}:
  %Equal.sym(T.Fact, h, f, FL.fact_eq_eq(h, f, e)) : {Users.keep(xs, u, _) == Users.keep(xs, u, f) : Bool}
  {==}

def has_prune(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +f: T.Fact) -> {F.has(Users.prune(scan, xs, u), f) == F.has(scan, f) && Users.keep(xs, u, f) : Bool}:
  match scan:
    case Nil{}:
      {==}
    case +h <> +t:
      H.fstep(h, Users.prune(t, xs, u), f, Users.keep(xs, u, h), F.fact_eq(h, f), F.has(t, f), Users.keep(xs, u, f), {==}, has_prune(t, xs, u, f), e => same_keep(h, f, xs, u, e))

def keep_not_stale(+xs: List<&2, T.Fact>, +u: Nat, f: T.Fact, e: {Users.keep(xs, u, f) == True{} : Bool}) -> {LI.stale_user_fact(xs, u, f) == False{} : Bool}:
  match f:
    case T.Fact{+r, +o, +who, +v}:
      %AU.owner_test(F.field(xs, T.AgentOwner{}, o), u) : {(Nat.is_eq(o, u) && (F.same_relation(r, T.KnownUser{}) || F.same_relation(r, T.Active{}) || F.same_relation(r, T.Admin{}) || F.same_relation(r, T.CreatorUser{}) || F.same_relation(r, T.SyncedUser{}) || F.same_relation(r, T.SyncDisabled{}) || F.same_relation(r, T.LocalDisabled{}))) || (Nat.is_eq(who, u) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.RestrictGrant{}) || F.same_relation(r, T.FolderCreator{}))) || (_ && (F.same_relation(r, T.AgentOwner{}) || F.same_relation(r, T.AgentMaximum{}) || F.same_relation(r, T.AgentScope{}) || F.same_relation(r, T.AgentBounded{}))) || (F.same_relation(r, T.GrantAgent{}) && S.maybe_same(F.field(xs, T.AgentOwner{}, who), Some{u})) == False{} : Bool}
      %AU.owner_test(F.field(xs, T.AgentOwner{}, who), u) : {(Nat.is_eq(o, u) && (F.same_relation(r, T.KnownUser{}) || F.same_relation(r, T.Active{}) || F.same_relation(r, T.Admin{}) || F.same_relation(r, T.CreatorUser{}) || F.same_relation(r, T.SyncedUser{}) || F.same_relation(r, T.SyncDisabled{}) || F.same_relation(r, T.LocalDisabled{}))) || (Nat.is_eq(who, u) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.RestrictGrant{}) || F.same_relation(r, T.FolderCreator{}))) || ((F.exists(F.field(xs, T.AgentOwner{}, o)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, o)), u)) && (F.same_relation(r, T.AgentOwner{}) || F.same_relation(r, T.AgentMaximum{}) || F.same_relation(r, T.AgentScope{}) || F.same_relation(r, T.AgentBounded{}))) || (F.same_relation(r, T.GrantAgent{}) && _) == False{} : Bool}
      L.not_true((Nat.is_eq(o, u) && (F.same_relation(r, T.KnownUser{}) || F.same_relation(r, T.Active{}) || F.same_relation(r, T.Admin{}) || F.same_relation(r, T.CreatorUser{}) || F.same_relation(r, T.SyncedUser{}) || F.same_relation(r, T.SyncDisabled{}) || F.same_relation(r, T.LocalDisabled{}))) || (Nat.is_eq(who, u) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.RestrictGrant{}) || F.same_relation(r, T.FolderCreator{}))) || ((F.exists(F.field(xs, T.AgentOwner{}, o)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, o)), u)) && (F.same_relation(r, T.AgentOwner{}) || F.same_relation(r, T.AgentMaximum{}) || F.same_relation(r, T.AgentScope{}) || F.same_relation(r, T.AgentBounded{}))) || (F.same_relation(r, T.GrantAgent{}) && (F.exists(F.field(xs, T.AgentOwner{}, who)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, who)), u))), e)

def or4f(a: Bool, b: Bool, c: Bool, -d: Bool) -> {(a && False{}) || (b && False{}) || (c && False{}) || (False{} && d) == False{} : Bool}:
  match a b c:
    case True{} True{} True{}:
      {==}
    case True{} True{} False{}:
      {==}
    case True{} False{} True{}:
      {==}
    case True{} False{} False{}:
      {==}
    case False{} True{} True{}:
      {==}
    case False{} True{} False{}:
      {==}
    case False{} False{} True{}:
      {==}
    case False{} False{} False{}:
      {==}

def stale_ar(+xs: List<&2, T.Fact>, +u: Nat, f: T.Fact, e: {ar(f) == True{} : Bool}) -> {LI.stale_user_fact(xs, u, f) == False{} : Bool}:
  match f:
    case T.Fact{+rel, +o, +who, +v}:
      %Equal.sym(T.Relation, rel, T.AgentRevoked{}, FL.code_inj(rel, T.AgentRevoked{}, N.eq_of_is_eq(F.relation_code(rel), F.relation_code(T.AgentRevoked{}), L.and_l(F.same_relation(rel, T.AgentRevoked{}), Nat.is_eq(who, 0n), L.and_l(F.same_relation(rel, T.AgentRevoked{}) && Nat.is_eq(who, 0n), Nat.is_eq(v, 0n), e))))) : {LI.stale_user_fact(xs, u, T.Fact{_, o, who, v}) == False{} : Bool}
      or4f(Nat.is_eq(o, u), Nat.is_eq(who, u), S.maybe_same(F.field(xs, T.AgentOwner{}, o), Some{u}), S.maybe_same(F.field(xs, T.AgentOwner{}, who), Some{u}))

def survive(+xs: List<&2, T.Fact>, +u: Nat, +f: T.Fact, e: {F.has(Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), f) == True{} : Bool}) -> {LI.stale_user_fact(xs, u, f) == False{} : Bool}:
  FL.or_elim(ar(f), F.has(Users.prune(xs, xs, u), f), {LI.stale_user_fact(xs, u, f) == False{} : Bool}, ra(xs, u, Users.prune(xs, xs, u), f, e), ha => stale_ar(xs, u, f, ha), hp => keep_not_stale(xs, u, f, L.and_r(F.has(xs, f), Users.keep(xs, u, f), Equal.trans(Bool, F.has(xs, f) && Users.keep(xs, u, f), F.has(Users.prune(xs, xs, u), f), True{}, Equal.sym(Bool, F.has(Users.prune(xs, xs, u), f), F.has(xs, f) && Users.keep(xs, u, f), has_prune(xs, xs, u, f)), hp))))

def ud_case(+xs: List<&2, T.Fact>, +u: Nat, +f: T.Fact, he: {F.fact_eq(T.Fact{T.UserDeleted{}, u, 0n, 0n}, f) == True{} : Bool}) -> {LI.stale_user_fact(xs, u, f) == False{} : Bool}:
  %FL.fact_eq_eq(T.Fact{T.UserDeleted{}, u, 0n, 0n}, f, he) : {LI.stale_user_fact(xs, u, _) == False{} : Bool}
  or4f(Nat.is_eq(u, u), Nat.is_eq(0n, u), S.maybe_same(F.field(xs, T.AgentOwner{}, u), Some{u}), S.maybe_same(F.field(xs, T.AgentOwner{}, 0n), Some{u}))
