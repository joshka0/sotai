import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/anonymous.bend as Anonymous
import ../kernel/replay.bend as Replay
import ../laws/support.bend as S
import ../laws/anonymous-links.bend as Links
import ./anonymous-links.bend as AL
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ../kernel/subjects.bend as Sub
import ../kernel/roles.bend as Roles
import ../kernel/agents.bend as Agents
import ../kernel/views.bend as V
import ../laws/intent-predicates.bend as P

def share_la(+xs: List<&2, T.Fact>, +l: Nat, +top: Nat, +now: Nat, +r: Nat, target: {F.field(xs, T.LinkTarget{}, l) == Some{top} : Maybe<&2, Nat>}, creator: {Nat.is_ge(Anonymous.link_creator_role(xs, l, top), T.editor()) == True{} : Bool}, nr: {F.flag(xs, T.LinkRevoked{}, l) == False{} : Bool}, ne: {Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now) == True{} : Bool}, uncut: {Anonymous.link_path(1n+List.length(&2, T.Fact, xs), xs, top, r) == True{} : Bool}) -> {F.exists(F.field(xs, T.LinkTarget{}, l)) && Bool.not(F.flag(xs, T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), T.editor()) && Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now) && Anonymous.link_path(1n+List.length(&2, T.Fact, xs), xs, F.number(F.field(xs, T.LinkTarget{}, l)), r) == True{} : Bool}:
  %Equal.sym(Maybe<&2, Nat>, F.field(xs, T.LinkTarget{}, l), Some{top}, target) : {F.exists(_) && Bool.not(F.flag(xs, T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(xs, l, F.number(_)), T.editor()) && Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now) && Anonymous.link_path(1n+List.length(&2, T.Fact, xs), xs, F.number(_), r) == True{} : Bool}
  O.and_true(True{} && Bool.not(F.flag(xs, T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(xs, l, top), T.editor()) && Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now), Anonymous.link_path(1n+List.length(&2, T.Fact, xs), xs, top, r), O.and_true(True{} && Bool.not(F.flag(xs, T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(xs, l, top), T.editor()), Anonymous.unexpired(F.field(xs, T.LinkExpiry{}, l), now), O.and_true(True{} && Bool.not(F.flag(xs, T.LinkRevoked{}, l)), Nat.is_ge(Anonymous.link_creator_role(xs, l, top), T.editor()), O.and_true(True{}, Bool.not(F.flag(xs, T.LinkRevoked{}, l)), {==}, L.not_false(F.flag(xs, T.LinkRevoked{}, l), nr)), creator), ne), uncut)

def Links.share_link_reads_subtree(s, valid, l, now, top, r, target, creator, not_revoked, not_expired, uncut, alive):
  AL.pr_one(Tree.alive(Replay.snapshot(s), r), Anonymous.public_path(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r) || F.exists(F.field(Replay.snapshot(s), T.LinkTarget{}, l)) && Bool.not(F.flag(Replay.snapshot(s), T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(Replay.snapshot(s), l, F.number(F.field(Replay.snapshot(s), T.LinkTarget{}, l))), T.editor()) && Anonymous.unexpired(F.field(Replay.snapshot(s), T.LinkExpiry{}, l), now) && Anonymous.link_path(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.LinkTarget{}, l)), r), alive, L.or_true_r2(Anonymous.public_path(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r), F.exists(F.field(Replay.snapshot(s), T.LinkTarget{}, l)) && Bool.not(F.flag(Replay.snapshot(s), T.LinkRevoked{}, l)) && Nat.is_ge(Anonymous.link_creator_role(Replay.snapshot(s), l, F.number(F.field(Replay.snapshot(s), T.LinkTarget{}, l))), T.editor()) && Anonymous.unexpired(F.field(Replay.snapshot(s), T.LinkExpiry{}, l), now) && Anonymous.link_path(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.LinkTarget{}, l)), r), share_la(Replay.snapshot(s), l, top, now, r, target, creator, not_revoked, not_expired, uncut)))

def pub_at(-xs: List<&2, T.Fact>, +top: Nat, +id: Nat, pub: {F.flag(xs, T.Published{}, top) == True{} : Bool}, h: {Nat.is_eq(top, id) == True{} : Bool}) -> {F.flag(xs, T.Published{}, id) == True{} : Bool}:
  %N.eq_of_is_eq(top, id, h) : {F.flag(xs, T.Published{}, _) == True{} : Bool}
  pub

def walk_step(E: Bool, C: Bool, +Q: Bool, -LR: Bool, -PR: Bool, lp: {E || Bool.pick(Unit -> Bool, C, u => False{}, u => LR)(Unit{}) == True{} : Bool}, hE: {E == True{} : Bool} -> {Q == True{} : Bool}, ih: {LR == True{} : Bool} -> {PR == True{} : Bool}) -> {Q || Bool.pick(Unit -> Bool, C, u => False{}, u => PR)(Unit{}) == True{} : Bool}:
  match E C:
    case True{} _:
      L.or_true_l(Q, Bool.pick(Unit -> Bool, C, u => False{}, u => PR)(Unit{}), hE({==}))
    case False{} True{}:
      L.absurd_ft({Q || False{} == True{} : Bool}, lp)
    case False{} False{}:
      L.or_true_r2(Q, PR, ih(lp))

# An uncut path to a published node is a public path.
def pp_of_lp(fuel: Nat, +xs: List<&2, T.Fact>, +top: Nat, +id: Nat, +pub: {F.flag(xs, T.Published{}, top) == True{} : Bool}, lp: {Anonymous.link_path(fuel, xs, top, id) == True{} : Bool}) -> {Anonymous.public_path(fuel, xs, id) == True{} : Bool}:
  match fuel:
    case 0n:
      L.absurd_ft({Anonymous.public_path(0n, xs, id) == True{} : Bool}, lp)
    case 1n+p:
      walk_step(Nat.is_eq(top, id), Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), F.flag(xs, T.Published{}, id), Anonymous.link_path(p, xs, top, Tree.parent(xs, id)), Anonymous.public_path(p, xs, Tree.parent(xs, id)), lp, h => pub_at(xs, top, id, pub, h), h => pp_of_lp(p, xs, top, Tree.parent(xs, id), pub, h))

def pub_role(+xs: List<&2, T.Fact>, +top: Nat, +r: Nat, pub: {F.flag(xs, T.Published{}, top) == True{} : Bool}, lp: {Anonymous.link_path(1n+List.length(&2, T.Fact, xs), xs, top, r) == True{} : Bool}, alive: {Tree.alive(xs, r) == True{} : Bool}) -> {Nat.is_ge(Anonymous.public_role(xs, 0n, None{}, r), 1n) == True{} : Bool}:
  AL.pr_public(Tree.alive(xs, r), Anonymous.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || Anonymous.link_access(xs, 0n, None{}, r), alive, L.or_true_l(Anonymous.public_path(1n+List.length(&2, T.Fact, xs), xs, r), Anonymous.link_access(xs, 0n, None{}, r), pp_of_lp(1n+List.length(&2, T.Fact, xs), xs, top, r, pub, lp)))

def pub_view(-active: Bool, +private: Nat, +public: Nat, +floor: Nat, enabled: {active == True{} : Bool}, read: {Nat.is_ge(public, 1n) == True{} : Bool}) -> {Nat.is_ge(Nat.max(Bool.pick(Nat, active, Nat.max(private, public), 0n), floor), 1n) == True{} : Bool}:
  %Equal.sym(Bool, active, True{}, enabled) : {Nat.is_ge(Nat.max(Bool.pick(Nat, _, Nat.max(private, public), 0n), floor), 1n) == True{} : Bool}
  N.ge_max_l(Nat.max(private, public), floor, 1n, N.ge_max_r(private, public, 1n, read))

def Links.publication_reads_subtree(s, valid, who, enabled_subject, top, r, published, path, alive):
  match who:
    case T.User{+u}:
      pub_view(Sub.active(Replay.snapshot(s), u), Roles.private_role(Replay.snapshot(s), u, r), Anonymous.public_role(Replay.snapshot(s), 0n, None{}, r), Bool.pick(Nat, Sub.admin(Replay.snapshot(s), u) && Tree.alive(Replay.snapshot(s), r), 1n, 0n), enabled_subject, pub_role(Replay.snapshot(s), top, r, published, path, alive))
    case T.Agent{+a}:
      pub_view(P.enabled_subject(Replay.snapshot(s), T.Agent{a}), Agents.normal_role(Replay.snapshot(s), a, 0n, r), Anonymous.public_role(Replay.snapshot(s), 0n, None{}, r), 0n, enabled_subject, pub_role(Replay.snapshot(s), top, r, published, path, alive))
    case T.Anonymous{}:
      N.ge_max_l(Anonymous.public_role(Replay.snapshot(s), 0n, None{}, r), 0n, 1n, pub_role(Replay.snapshot(s), top, r, published, path, alive))
    case T.Group{+g}:
      L.absurd_ft({K.check(s, T.Request{T.Group{g}, 0n, None{}}, T.Read{}, r) == True{} : Bool}, enabled_subject)
