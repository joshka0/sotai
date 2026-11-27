import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../laws/intent-folder-creator.bend as Creator
import ../laws/folder-creator.bend as Laws
import ../laws/admin.bend as Admin
import ../laws/support.bend as S
import ./admin-law.bend as AL
import ./nat.bend as N
import ./logic.bend as L
import ./outcomes.bend as O
import ./proj.bend as P
import ./ts-lib.bend as TS
import ./ts-reach.bend as TSR
import ./ph-cnt.bend as PN
import ./lm-gw.bend as LG
import ./ap-lib.bend as AP
import ./folder-erasure.bend as E
import ./folder-public.bend as Pub
import ./folder-agents.bend as AG

def granted(+xs: List<&2, T.Fact>, q: T.Request, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}) -> {V.granted_role(Creator.erase(xs), q, id) == V.granted_role(xs, q, id) : Nat}:
  match q:
    case T.Request{T.User{+u}, +now, +link}: Pub.user_role(xs, u, now, link, id, ts, bd)
    case T.Request{T.Agent{+agent}, +now, +link}: AG.role(xs, agent, now, link, id, ts, bd)
    case T.Request{T.Anonymous{}, +now, +link}: Pub.public_role(xs, now, link, id, ts, bd)
    case T.Request{T.Group{g}, now, link}: {==}

def admin(+xs: List<&2, T.Fact>, +u: Nat) -> {Sub.admin(Creator.erase(xs), u) == Sub.admin(xs, u) : Bool}:
  %LG.act_eq(Creator.erase(xs), xs, u, E.projection(LG.GW(), xs, {==})) : {Sub.active(Creator.erase(xs), u) && F.flag(Creator.erase(xs), T.Admin{}, u) == _ && F.flag(xs, T.Admin{}, u) : Bool}
  %LG.has_eq([2n], Creator.erase(xs), xs, T.Fact{T.Admin{}, u, 0n, 0n}, {==}, E.projection([2n], xs, {==})) : {Sub.active(Creator.erase(xs), u) && F.flag(Creator.erase(xs), T.Admin{}, u) == Sub.active(Creator.erase(xs), u) && _ : Bool}
  {==}

def admin_read(+xs: List<&2, T.Fact>, q: T.Request, +id: Nat) -> {V.admin_read(Creator.erase(xs), q, id) == V.admin_read(xs, q, id) : Bool}:
  match q:
    case T.Request{T.User{+u}, now, link}:
      %admin(xs, u) : {Sub.admin(Creator.erase(xs), u) && Tree.alive(Creator.erase(xs), id) == _ && Tree.alive(xs, id) : Bool}
      %E.alive(xs, id) : {Sub.admin(Creator.erase(xs), u) && Tree.alive(Creator.erase(xs), id) == Sub.admin(Creator.erase(xs), u) && _ : Bool}
      {==}
    case T.Request{T.Agent{a}, now, link}: {==}
    case T.Request{T.Anonymous{}, now, link}: {==}
    case T.Request{T.Group{g}, now, link}: {==}

def role(+xs: List<&2, T.Fact>, +q: T.Request, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}) -> {V.role(Creator.erase(xs), q, id) == V.role(xs, q, id) : Nat}:
  %granted(xs, q, id, ts, bd) : {Nat.max(V.granted_role(Creator.erase(xs), q, id), Bool.pick(Nat, V.admin_read(Creator.erase(xs), q, id), 1n, 0n)) == Nat.max(_, Bool.pick(Nat, V.admin_read(xs, q, id), 1n, 0n)) : Nat}
  %admin_read(xs, q, id) : {Nat.max(V.granted_role(Creator.erase(xs), q, id), Bool.pick(Nat, V.admin_read(Creator.erase(xs), q, id), 1n, 0n)) == Nat.max(V.granted_role(Creator.erase(xs), q, id), Bool.pick(Nat, _, 1n, 0n)) : Nat}
  {==}

def can(+xs: List<&2, T.Fact>, +q: T.Request, action: T.Action, +id: Nat, e: {V.role(Creator.erase(xs), q, id) == V.role(xs, q, id) : Nat}) -> {V.can(Creator.erase(xs), q, action, id) == V.can(xs, q, action, id) : Bool}:
  match action:
    case T.Audit{}:
      %Equal.sym(Nat, Tree.node_kind(Creator.erase(xs), id), Tree.node_kind(xs, id), AP.kd_eq(Creator.erase(xs), xs, id, E.projection(AP.TRC(), xs, {==}))) : {Nat.is_eq(_, 2n) && Nat.is_eq(V.role(Creator.erase(xs), q, id), 4n) == V.can(xs, q, T.Audit{}, id) : Bool}
      %e : {Nat.is_eq(Tree.node_kind(xs, id), 2n) && Nat.is_eq(V.role(Creator.erase(xs), q, id), 4n) == Nat.is_eq(Tree.node_kind(xs, id), 2n) && Nat.is_eq(_, 4n) : Bool}
      {==}
    case T.Share{}:
      %Equal.sym(Nat, Tree.node_kind(Creator.erase(xs), id), Tree.node_kind(xs, id), AP.kd_eq(Creator.erase(xs), xs, id, E.projection(AP.TRC(), xs, {==}))) : {Nat.is_ge(_, 3n) && Nat.is_ge(V.role(Creator.erase(xs), q, id), 3n) == V.can(xs, q, T.Share{}, id) : Bool}
      %e : {Nat.is_ge(Tree.node_kind(xs, id), 3n) && Nat.is_ge(V.role(Creator.erase(xs), q, id), 3n) == Nat.is_ge(Tree.node_kind(xs, id), 3n) && Nat.is_ge(_, 3n) : Bool}
      {==}
    case T.Read{}: Equal.cong(Nat, Bool, n => Nat.is_ge(n, 1n), V.role(Creator.erase(xs), q, id), V.role(xs, q, id), e)
    case T.Comment{}: Equal.cong(Nat, Bool, n => Nat.is_ge(n, 2n), V.role(Creator.erase(xs), q, id), V.role(xs, q, id), e)
    case T.Create{}: Equal.cong(Nat, Bool, n => Nat.is_ge(n, 3n), V.role(Creator.erase(xs), q, id), V.role(xs, q, id), e)
    case T.Edit{}: Equal.cong(Nat, Bool, n => Nat.is_ge(n, 3n), V.role(Creator.erase(xs), q, id), V.role(xs, q, id), e)
    case T.MoveContent{}: Equal.cong(Nat, Bool, n => Nat.is_ge(n, 3n), V.role(Creator.erase(xs), q, id), V.role(xs, q, id), e)
    case T.Delete{}: Equal.cong(Nat, Bool, n => Nat.is_ge(n, 3n), V.role(Creator.erase(xs), q, id), V.role(xs, q, id), e)
    case T.Manage{}: Equal.cong(Nat, Bool, n => Nat.is_ge(n, 4n), V.role(Creator.erase(xs), q, id), V.role(xs, q, id), e)

def same(b: Bool) -> {S.bool_same(b, b) == True{} : Bool}:
  match b:
    case True{}: {==}
    case False{}: {==}

def same_eq(+a: Bool, +b: Bool, e: {a == b : Bool}) -> {S.bool_same(a, b) == True{} : Bool}:
  %e : {S.bool_same(a, _) == True{} : Bool}
  same(a)

def number_eq(+a: Nat, +b: Nat, e: {a == b : Nat}) -> {Nat.is_eq(a, b) == True{} : Bool}:
  %e : {Nat.is_eq(a, _) == True{} : Bool}
  N.is_eq_refl(a)

def Laws.creator_gives_no_access(s, valid, q, action, r):
  +vv = valid
  +xs = R.snapshot(s)
  +ts = TSR.reach(s, vv)
  +bd = E.spare_admin(xs, xs, Admin.active_admin_always_exists(s, vv))
  O.and_true(S.bool_same(V.can(Creator.erase(xs), q, action, r), K.check(s, q, action, r)) && Nat.is_eq(V.granted_role(Creator.erase(xs), q, r), V.granted_role(xs, q, r)), S.bool_same(V.admin_read(Creator.erase(xs), q, r), V.admin_read(xs, q, r)), O.and_true(S.bool_same(V.can(Creator.erase(xs), q, action, r), K.check(s, q, action, r)), Nat.is_eq(V.granted_role(Creator.erase(xs), q, r), V.granted_role(xs, q, r)), same_eq(V.can(Creator.erase(xs), q, action, r), K.check(s, q, action, r), can(xs, q, action, r, role(xs, q, r, ts, bd))), number_eq(V.granted_role(Creator.erase(xs), q, r), V.granted_role(xs, q, r), granted(xs, q, r, ts, bd))), same_eq(V.admin_read(Creator.erase(xs), q, r), V.admin_read(xs, q, r), admin_read(xs, q, r)))
