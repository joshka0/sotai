import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/anonymous.bend as Anonymous
import ../kernel/replay.bend as Replay
import ../laws/support.bend as S
import ../laws/anonymous-links.bend as Links
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ../kernel/subjects.bend as Sub
import ../kernel/roles.bend as Roles
import ../kernel/agents.bend as Agents
import ../laws/intent-predicates.bend as P

def pr_zero(al: Bool, pp: Bool, la: Bool, e1: {pp == False{} : Bool}, e2: {la == False{} : Bool}) -> {Nat.is_ge(Nat.max(Bool.pick(Nat, al && (pp || la), 1n, 0n), 0n), 1n) == False{} : Bool}:
  match al pp la:
    case False{} _ _:
      {==}
    case True{} True{} _:
      L.absurd({Nat.is_ge(Bool.pick(Nat, True{} && (True{} || la), 1n, 0n), 1n) == False{} : Bool}, e1)
    case True{} False{} True{}:
      L.absurd({Nat.is_ge(Bool.pick(Nat, True{} && (False{} || True{}), 1n, 0n), 1n) == False{} : Bool}, e2)
    case True{} False{} False{}:
      {==}

def pr_one(al: Bool, -x: Bool, e1: {al == True{} : Bool}, e2: {x == True{} : Bool}) -> {Nat.is_ge(Nat.max(Bool.pick(Nat, al && x, 1n, 0n), 0n), 1n) == True{} : Bool}:
  match al:
    case True{}:
      %Equal.sym(Bool, x, True{}, e2) : {Nat.is_ge(Nat.max(Bool.pick(Nat, True{} && _, 1n, 0n), 0n), 1n) == True{} : Bool}
      {==}
    case False{}:
      L.absurd_ft({Nat.is_ge(Nat.max(Bool.pick(Nat, False{} && x, 1n, 0n), 0n), 1n) == True{} : Bool}, e1)

def pr_public(al: Bool, -x: Bool, e1: {al == True{} : Bool}, e2: {x == True{} : Bool}) -> {Nat.is_ge(Bool.pick(Nat, al && x, 1n, 0n), 1n) == True{} : Bool}:
  match al:
    case True{}:
      %Equal.sym(Bool, x, True{}, e2) : {Nat.is_ge(Bool.pick(Nat, True{} && _, 1n, 0n), 1n) == True{} : Bool}
      {==}
    case False{}:
      L.absurd_ft({Nat.is_ge(Bool.pick(Nat, False{} && x, 1n, 0n), 1n) == True{} : Bool}, e1)

def le_one(b: Bool) -> {Nat.is_le(Nat.max(Bool.pick(Nat, b, 1n, 0n), 0n), 1n) == True{} : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}
def expired_un(-xs: List<&2, T.Fact>, -l: Nat, +deadline: Nat, +now: Nat, expiry: {F.field(xs, T.LinkExpiry{}, l) == Some{deadline} : Maybe<&2, Nat>}, after: {Nat.is_ge(now, deadline) == True{} : Bool}) -> {Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now) == False{} : Bool}:
  %Equal.sym(Maybe<&2, Nat>, F.field(xs, T.LinkExpiry{}, l), Some{deadline}, expiry) : {Anonymous.unexpired(_, now) == False{} : Bool}
  N.cmp_lt_of_ge(Nat.cmp(now, deadline), after)

def stale_cr(+xs: List<&2, T.Fact>, +l: Nat, +target: Nat, lt: {F.field(xs, T.LinkTarget{}, l) == Some{target} : Maybe<&2, Nat>}, lost: {Nat.is_lt(Anonymous.link_creator_role(xs, l, target), T.editor()) == True{} : Bool}) -> {Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor()) == False{} : Bool}:
  %Equal.sym(Maybe<&2, Nat>, F.field(xs, T.LinkTarget{}, l), Some{target}, lt) : {Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(_)), T.editor()) == False{} : Bool}
  N.cmp_ge_of_lt(Nat.cmp(Anonymous.link_creator_role(xs, l, target), T.editor()), lost)

def revoked_nr(-xs: List<&2, T.Fact>, -l: Nat, rv: {F.flag(xs, T.LinkRevoked{}, l) == True{} : Bool}) -> {Bool.not(F.flag(xs, T.LinkRevoked{}, l)) == False{} : Bool}:
  %Equal.sym(Bool, F.flag(xs, T.LinkRevoked{}, l), True{}, rv) : {Bool.not(_) == False{} : Bool}
  {==}

def Links.anonymous_sources_only(s, valid, r, unpublished):
  pr_zero(Tree.alive(Replay.snapshot(s), r), Anonymous.public_path(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r), Anonymous.link_access(Replay.snapshot(s), 0n, None{}, r), unpublished, {==})

def Links.anonymous_never_above_viewer(s, valid, now, link, r):
  le_one(Tree.alive(Replay.snapshot(s), r) && (Anonymous.public_path(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r) || Anonymous.link_access(Replay.snapshot(s), now, link, r)))

def expired_off(+xs: List<&2, T.Fact>, +l: Nat, +deadline: Nat, +now: Nat, -r: Nat, expiry: {F.field(xs, T.LinkExpiry{}, l) == Some{deadline} : Maybe<&2, Nat>}, after: {Nat.is_ge(now, deadline) == True{} : Bool}) -> {F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor()) && Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now) && Anonymous.link_path(1n+List.length(&2, T.Fact, xs), xs, F.number(F.field(xs, T.LinkTarget{}, l)), r) == False{} : Bool}:
  L.and_false_l(F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor()) && Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now), Anonymous.link_path(1n+List.length(&2, T.Fact, xs), xs, F.number(F.field(xs, T.LinkTarget{}, l)), r), L.and_false_r(F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor()), Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now), expired_un(xs, l, deadline, now, expiry, after)))

def Links.expired_link_grants_nothing(s, valid, l, deadline, now, r, expiry, after, unpublished):
  pr_zero(Tree.alive(Replay.snapshot(s), r), Anonymous.public_path(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r), F.exists(F.field(Replay.snapshot(s), T.LinkTarget{}, l)) && Bool.not(F.flag(Replay.snapshot(s), T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(Replay.snapshot(s), l, F.number(F.field(Replay.snapshot(s), T.LinkTarget{}, l))), T.editor()) && Anonymous.unexpired(F.field(Replay.snapshot(s), T.LinkExpiry{}, l), now) && Anonymous.link_path(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.LinkTarget{}, l)), r), unpublished, expired_off(Replay.snapshot(s), l, deadline, now, r, expiry, after))

def stale_off(+xs: List<&2, T.Fact>, +l: Nat, +target: Nat, +now: Nat, -r: Nat, lt: {F.field(xs, T.LinkTarget{}, l) == Some{target} : Maybe<&2, Nat>}, lost: {Nat.is_lt(Anonymous.link_creator_role(xs, l, target), T.editor()) == True{} : Bool}) -> {F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor()) && Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now) && Anonymous.link_path(1n+List.length(&2, T.Fact, xs), xs, F.number(F.field(xs, T.LinkTarget{}, l)), r) == False{} : Bool}:
  L.and_false_l(F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor()) && Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now), Anonymous.link_path(1n+List.length(&2, T.Fact, xs), xs, F.number(F.field(xs, T.LinkTarget{}, l)), r), L.and_false_l(F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor()), Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now), L.and_false_r(F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l)), Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor()), stale_cr(xs, l, target, lt, lost))))

def Links.stale_creator_link_grants_nothing(s, valid, l, target, now, r, link_target, creator_lost_editor, unpublished):
  pr_zero(Tree.alive(Replay.snapshot(s), r), Anonymous.public_path(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r), F.exists(F.field(Replay.snapshot(s), T.LinkTarget{}, l)) && Bool.not(F.flag(Replay.snapshot(s), T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(Replay.snapshot(s), l, F.number(F.field(Replay.snapshot(s), T.LinkTarget{}, l))), T.editor()) && Anonymous.unexpired(F.field(Replay.snapshot(s), T.LinkExpiry{}, l), now) && Anonymous.link_path(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.LinkTarget{}, l)), r), unpublished, stale_off(Replay.snapshot(s), l, target, now, r, link_target, creator_lost_editor))

def revoked_off(+xs: List<&2, T.Fact>, +l: Nat, +now: Nat, -r: Nat, rv: {F.flag(xs, T.LinkRevoked{}, l) == True{} : Bool}) -> {F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor()) && Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now) && Anonymous.link_path(1n+List.length(&2, T.Fact, xs), xs, F.number(F.field(xs, T.LinkTarget{}, l)), r) == False{} : Bool}:
  L.and_false_l(F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor()) && Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now), Anonymous.link_path(1n+List.length(&2, T.Fact, xs), xs, F.number(F.field(xs, T.LinkTarget{}, l)), r), L.and_false_l(F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor()), Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now), L.and_false_l(F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l)), Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor()), L.and_false_r(F.exists(F.field(xs, T.LinkTarget{}, l)), Bool.not(F.flag(xs, T.LinkRevoked{}, l)), revoked_nr(xs, l, rv)))))

def Links.revoked_link_grants_nothing(s, valid, l, now, r, revoked, unpublished):
  pr_zero(Tree.alive(Replay.snapshot(s), r), Anonymous.public_path(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r), F.exists(F.field(Replay.snapshot(s), T.LinkTarget{}, l)) && Bool.not(F.flag(Replay.snapshot(s), T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(Replay.snapshot(s), l, F.number(F.field(Replay.snapshot(s), T.LinkTarget{}, l))), T.editor()) && Anonymous.unexpired(F.field(Replay.snapshot(s), T.LinkExpiry{}, l), now) && Anonymous.link_path(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.LinkTarget{}, l)), r), unpublished, revoked_off(Replay.snapshot(s), l, now, r, revoked))
