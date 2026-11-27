import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anonymous
import ../kernel/agents.bend as Agents
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../laws/support.bend as S
import ../laws/agents.bend as AgentLaws
import ./logic.bend as L
import ./order.bend as Ord
import ./outcomes.bend as O
import ./decisions.bend as Dec

def AgentLaws.agent_never_above_editor(s, valid, a, now, link, r):
  Ord.max_le(Agents.agent_role(Replay.snapshot(s), a, now, link, r), 0n, 3n, Ord.pick_le(Agents.live(Replay.snapshot(s), a) && Sub.active(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a))), Nat.max(Nat.min(Anonymous.user_role(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), now, None{}, r), Nat.min(Agents.allowance(Replay.snapshot(s), a, r), T.editor())), Anonymous.public_role(Replay.snapshot(s), now, link, r)), 3n, Ord.max_le(Nat.min(Anonymous.user_role(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), now, None{}, r), Nat.min(Agents.allowance(Replay.snapshot(s), a, r), T.editor())), Anonymous.public_role(Replay.snapshot(s), now, link, r), 3n, Ord.le_trans(Nat.min(Anonymous.user_role(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), now, None{}, r), Nat.min(Agents.allowance(Replay.snapshot(s), a, r), T.editor())), Nat.min(Agents.allowance(Replay.snapshot(s), a, r), T.editor()), 3n, Ord.min_le_r(Anonymous.user_role(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), now, None{}, r), Nat.min(Agents.allowance(Replay.snapshot(s), a, r), T.editor())), Ord.min_le_r(Agents.allowance(Replay.snapshot(s), a, r), 3n)), Ord.pick_le(Tree.alive(Replay.snapshot(s), r) && (Anonymous.public_path(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r) || Anonymous.link_access(Replay.snapshot(s), now, link, r)), 1n, 3n, {==}))), Ord.le_zero(3n))

def AgentLaws.agent_never_above_allowance(s, valid, a, now, link, r):
  Ord.max_le(Agents.agent_role(Replay.snapshot(s), a, now, link, r), 0n, Nat.max(Agents.allowance(Replay.snapshot(s), a, r), Anonymous.public_role(Replay.snapshot(s), now, link, r)), Ord.pick_le(Agents.live(Replay.snapshot(s), a) && Sub.active(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a))), Nat.max(Nat.min(Anonymous.user_role(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), now, None{}, r), Nat.min(Agents.allowance(Replay.snapshot(s), a, r), T.editor())), Anonymous.public_role(Replay.snapshot(s), now, link, r)), Nat.max(Agents.allowance(Replay.snapshot(s), a, r), Anonymous.public_role(Replay.snapshot(s), now, link, r)), Ord.max_mono(Nat.min(Anonymous.user_role(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), now, None{}, r), Nat.min(Agents.allowance(Replay.snapshot(s), a, r), T.editor())), Anonymous.public_role(Replay.snapshot(s), now, link, r), Agents.allowance(Replay.snapshot(s), a, r), Anonymous.public_role(Replay.snapshot(s), now, link, r), Ord.le_trans(Nat.min(Anonymous.user_role(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), now, None{}, r), Nat.min(Agents.allowance(Replay.snapshot(s), a, r), T.editor())), Nat.min(Agents.allowance(Replay.snapshot(s), a, r), T.editor()), Agents.allowance(Replay.snapshot(s), a, r), Ord.min_le_r(Anonymous.user_role(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), now, None{}, r), Nat.min(Agents.allowance(Replay.snapshot(s), a, r), T.editor())), Ord.min_le_l(Agents.allowance(Replay.snapshot(s), a, r), 3n)), Ord.le_refl(Anonymous.public_role(Replay.snapshot(s), now, link, r)))), Ord.le_zero(Nat.max(Agents.allowance(Replay.snapshot(s), a, r), Anonymous.public_role(Replay.snapshot(s), now, link, r))))

def pub_mono(al: Bool, pp: Bool, la: Bool) -> {Nat.is_le(Bool.pick(Nat, al && (pp || False{}), 1n, 0n), Bool.pick(Nat, al && (pp || la), 1n, 0n)) == True{} : Bool}:
  match al pp la:
    case True{} True{} _:
      {==}
    case True{} False{} True{}:
      {==}
    case True{} False{} False{}:
      {==}
    case False{} _ _:
      {==}

def under_user(Lv: Bool, A: Bool, +P: Nat, +PN: Nat, +PL: Nat, +M: Nat, e: {Nat.is_le(PN, PL) == True{} : Bool}) -> {Nat.is_le(Bool.pick(Nat, Lv && A, Nat.max(Nat.min(Bool.pick(Nat, A, Nat.max(P, PN), 0n), M), PL), 0n), Bool.pick(Nat, A, Nat.max(P, PL), 0n)) == True{} : Bool}:
  match Lv A:
    case True{} True{}:
      Ord.max_le(Nat.min(Nat.max(P, PN), M), PL, Nat.max(P, PL), Ord.le_trans(Nat.min(Nat.max(P, PN), M), Nat.max(P, PN), Nat.max(P, PL), Ord.min_le_l(Nat.max(P, PN), M), Ord.max_mono(P, PN, P, PL, Ord.le_refl(P), e)), Ord.le_max_r(P, PL))
    case True{} False{}:
      {==}
    case False{} _:
      Ord.le_zero(Bool.pick(Nat, A, Nat.max(P, PL), 0n))

def AgentLaws.agent_never_above_user(s, valid, a, now, link, r):
  Ord.max_le(Agents.agent_role(Replay.snapshot(s), a, now, link, r), 0n, S.user_rank(s, F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), now, link, r), under_user(Agents.live(Replay.snapshot(s), a), Sub.active(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a))), Roles.private_role(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), r), Anonymous.public_role(Replay.snapshot(s), now, None{}, r), Anonymous.public_role(Replay.snapshot(s), now, link, r), Nat.min(Agents.allowance(Replay.snapshot(s), a, r), T.editor()), pub_mono(Tree.alive(Replay.snapshot(s), r), Anonymous.public_path(1n+List.length(&2, T.Fact, Replay.snapshot(s)), Replay.snapshot(s), r), Anonymous.link_access(Replay.snapshot(s), now, link, r))), Ord.le_zero(S.user_rank(s, F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), now, link, r)))

def AgentLaws.agent_cannot_change_policy(s, valid, at, a, r, g, v):
  O.or_false(S.succeeds(K.apply(s, T.Token{a}, T.Restrict{r}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.Unrestrict{r}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.Publish{r}, at)), S.succeeds(K.apply(s, T.Token{a}, T.Unpublish{r}, at)), O.or_false(S.succeeds(K.apply(s, T.Token{a}, T.Restrict{r}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.Unrestrict{r}, at)), S.succeeds(K.apply(s, T.Token{a}, T.Publish{r}, at)), O.or_false(S.succeeds(K.apply(s, T.Token{a}, T.Restrict{r}, at)), S.succeeds(K.apply(s, T.Token{a}, T.Unrestrict{r}, at)), O.rejected(s, T.Token{a}, T.Restrict{r}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.Restrict{r}, at), T.Forbidden{}, {==})), O.rejected(s, T.Token{a}, T.Unrestrict{r}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.Unrestrict{r}, at), T.Forbidden{}, {==}))), O.rejected(s, T.Token{a}, T.Publish{r}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.Publish{r}, at), T.Forbidden{}, {==}))), O.rejected(s, T.Token{a}, T.Unpublish{r}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.Unpublish{r}, at), T.Forbidden{}, {==})))