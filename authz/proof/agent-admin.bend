import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/agents.bend as Agents
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../laws/support.bend as S
import ../laws/actor-scope.bend as Scope
import ../laws/intent-predicates.bend as P
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec

def i1(+s: T.State, +at: Nat, +a: Nat, cmd: T.Command) -> {S.implies(Bool.not(Scope.token_allowed(cmd)), Bool.not(S.succeeds(K.apply(s, T.Token{a}, cmd, at)))) == True{} : Bool}:
  match cmd:
    case T.FirstSignIn{+nu, +sy, +invt}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.FirstSignIn{nu, sy, invt}, at)), O.rejected(s, T.Token{a}, T.FirstSignIn{nu, sy, invt}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.FirstSignIn{nu, sy, invt}, at), T.Forbidden{}, {==})))
    case T.Grant{+r, +g, +v}:
      {==}
    case T.Revoke{+r, +g}:
      {==}
    case T.Restrict{+r}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.Restrict{r}, at)), O.rejected(s, T.Token{a}, T.Restrict{r}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.Restrict{r}, at), T.Forbidden{}, {==})))
    case T.Unrestrict{+r}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.Unrestrict{r}, at)), O.rejected(s, T.Token{a}, T.Unrestrict{r}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.Unrestrict{r}, at), T.Forbidden{}, {==})))
    case T.Publish{+r}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.Publish{r}, at)), O.rejected(s, T.Token{a}, T.Publish{r}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.Publish{r}, at), T.Forbidden{}, {==})))
    case T.Unpublish{+r}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.Unpublish{r}, at)), O.rejected(s, T.Token{a}, T.Unpublish{r}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.Unpublish{r}, at), T.Forbidden{}, {==})))
    case T.CreateLink{+r, +e}:
      {==}
    case T.RevokeLink{+l}:
      {==}
    case T.CreateSpace{}:
      {==}
    case T.CreateFolder{+p}:
      {==}
    case T.CreatePage{+p}:
      {==}
    case T.DeleteResource{+r}:
      {==}
    case T.MoveResource{+r, +d}:
      {==}
    case T.CreateGroup{+g, +sy}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.CreateGroup{g, sy}, at)), O.rejected(s, T.Token{a}, T.CreateGroup{g, sy}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.CreateGroup{g, sy}, at), T.Forbidden{}, {==})))
    case T.RenameGroup{+g, +name}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.RenameGroup{g, name}, at)), O.rejected(s, T.Token{a}, T.RenameGroup{g, name}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.RenameGroup{g, name}, at), T.Forbidden{}, {==})))
    case T.DeleteGroup{+g}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.DeleteGroup{g}, at)), O.rejected(s, T.Token{a}, T.DeleteGroup{g}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.DeleteGroup{g}, at), T.Forbidden{}, {==})))
    case T.SetMembers{+g, +ms}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.SetMembers{g, ms}, at)), O.rejected(s, T.Token{a}, T.SetMembers{g, ms}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.SetMembers{g, ms}, at), T.Forbidden{}, {==})))
    case T.AddMember{+g, +m}:
      {==}
    case T.RemoveMember{+g, +m}:
      {==}
    case T.AppointManager{+g, +v}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.AppointManager{g, v}, at)), O.rejected(s, T.Token{a}, T.AppointManager{g, v}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.AppointManager{g, v}, at), T.Forbidden{}, {==})))
    case T.RemoveManager{+g, +v}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.RemoveManager{g, v}, at)), O.rejected(s, T.Token{a}, T.RemoveManager{g, v}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.RemoveManager{g, v}, at), T.Forbidden{}, {==})))
    case T.EnableUser{+v}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.EnableUser{v}, at)), O.rejected(s, T.Token{a}, T.EnableUser{v}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.EnableUser{v}, at), T.Forbidden{}, {==})))
    case T.DisableUser{+v}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.DisableUser{v}, at)), O.rejected(s, T.Token{a}, T.DisableUser{v}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.DisableUser{v}, at), T.Forbidden{}, {==})))
    case T.DeleteUser{+v}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.DeleteUser{v}, at)), O.rejected(s, T.Token{a}, T.DeleteUser{v}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.DeleteUser{v}, at), T.Forbidden{}, {==})))
    case T.AddAdmin{+v}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.AddAdmin{v}, at)), O.rejected(s, T.Token{a}, T.AddAdmin{v}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.AddAdmin{v}, at), T.Forbidden{}, {==})))
    case T.RemoveAdmin{+v}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.RemoveAdmin{v}, at)), O.rejected(s, T.Token{a}, T.RemoveAdmin{v}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.RemoveAdmin{v}, at), T.Forbidden{}, {==})))
    case T.GrantCreator{+g}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.GrantCreator{g}, at)), O.rejected(s, T.Token{a}, T.GrantCreator{g}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.GrantCreator{g}, at), T.Forbidden{}, {==})))
    case T.RevokeCreator{+g}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.RevokeCreator{g}, at)), O.rejected(s, T.Token{a}, T.RevokeCreator{g}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.RevokeCreator{g}, at), T.Forbidden{}, {==})))
    case T.CreateAgent{+mx, +sc}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.CreateAgent{mx, sc}, at)), O.rejected(s, T.Token{a}, T.CreateAgent{mx, sc}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.CreateAgent{mx, sc}, at), T.Forbidden{}, {==})))
    case T.EditAgent{+ag, +mx, +sc}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.EditAgent{ag, mx, sc}, at)), O.rejected(s, T.Token{a}, T.EditAgent{ag, mx, sc}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.EditAgent{ag, mx, sc}, at), T.Forbidden{}, {==})))
    case T.RevokeAgent{+ag}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.RevokeAgent{ag}, at)), O.rejected(s, T.Token{a}, T.RevokeAgent{ag}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.RevokeAgent{ag}, at), T.Forbidden{}, {==})))
    case T.ProvisionUser{+u, +active}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.ProvisionUser{u, active}, at)), O.rejected(s, T.Token{a}, T.ProvisionUser{u, active}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.ProvisionUser{u, active}, at), T.Forbidden{}, {==})))
    case T.ConvertUser{+u}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.ConvertUser{u}, at)), O.rejected(s, T.Token{a}, T.ConvertUser{u}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.ConvertUser{u}, at), T.Forbidden{}, {==})))

    case T.AdminBatch{+changes}:
      L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.AdminBatch{changes}, at)), O.rejected(s, T.Token{a}, T.AdminBatch{changes}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.AdminBatch{changes}, at), T.Forbidden{}, {==})))

def fin_rej(-xs: List<&2, T.Fact>, -g: Nat, -who: T.Subject, -add: Bool, d: T.Decision, e: {O.rej(d) == True{} : Bool}) -> {O.rej(C.token_membership_finish(xs, g, who, add, d)) == True{} : Bool}:
  match d:
    case T.Permit{}:
      L.absurd_ft({O.rej(C.token_membership_finish(xs, g, who, add, T.Permit{})) == True{} : Bool}, e)
    case T.Reject{r}:
      {==}

def i2b(+s: T.State, +at: Nat, +a: Nat, +g: Nat, +who: T.Subject, +cf: {Agents.control_ceiling(Replay.snapshot(s), a) == False{} : Bool}) -> {Bool.not(S.succeeds(K.apply(s, T.Token{a}, T.CreateSpace{}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.AddMember{g, who}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.RemoveMember{g, who}, at))) == True{} : Bool}:
  L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.CreateSpace{}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.AddMember{g, who}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.RemoveMember{g, who}, at)), O.or_false(S.succeeds(K.apply(s, T.Token{a}, T.CreateSpace{}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.AddMember{g, who}, at)), S.succeeds(K.apply(s, T.Token{a}, T.RemoveMember{g, who}, at)), O.or_false(S.succeeds(K.apply(s, T.Token{a}, T.CreateSpace{}, at)), S.succeeds(K.apply(s, T.Token{a}, T.AddMember{g, who}, at)), O.rejected(s, T.Token{a}, T.CreateSpace{}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.CreateSpace{}, at), T.Forbidden{}, Dec.require_off(D.creates_space(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a))) && Agents.control_ceiling(Replay.snapshot(s), a), L.and_false_r(D.creates_space(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a))), Agents.control_ceiling(Replay.snapshot(s), a), cf)))), O.rejected(s, T.Token{a}, T.AddMember{g, who}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.AddMember{g, who}, at), T.Forbidden{}, fin_rej(Replay.snapshot(s), g, who, True{}, D.require(F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), 0n}) && Agents.control_ceiling(Replay.snapshot(s), a)), Dec.require_off(F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), 0n}) && Agents.control_ceiling(Replay.snapshot(s), a), L.and_false_r(F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), 0n}), Agents.control_ceiling(Replay.snapshot(s), a), cf)))))), O.rejected(s, T.Token{a}, T.RemoveMember{g, who}, at, Dec.gate(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.RemoveMember{g, who}, at), T.Forbidden{}, fin_rej(Replay.snapshot(s), g, who, False{}, D.require(F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), 0n}) && Agents.control_ceiling(Replay.snapshot(s), a)), Dec.require_off(F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), 0n}) && Agents.control_ceiling(Replay.snapshot(s), a), L.and_false_r(F.has(Replay.snapshot(s), T.Fact{T.GroupManager{}, g, F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), 0n}), Agents.control_ceiling(Replay.snapshot(s), a), cf)))))))

def i2(+s: T.State, +at: Nat, +a: Nat, +g: Nat, +who: T.Subject) -> {S.implies(Bool.not(P.unbounded_editor(Replay.snapshot(s), a)), Bool.not(S.succeeds(K.apply(s, T.Token{a}, T.CreateSpace{}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.AddMember{g, who}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.RemoveMember{g, who}, at)))) == True{} : Bool}:
  L.impl_intro(Bool.not(P.unbounded_editor(Replay.snapshot(s), a)), Bool.not(S.succeeds(K.apply(s, T.Token{a}, T.CreateSpace{}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.AddMember{g, who}, at)) || S.succeeds(K.apply(s, T.Token{a}, T.RemoveMember{g, who}, at))), h => i2b(s, at, a, g, who, L.not_true(P.unbounded_editor(Replay.snapshot(s), a), h)))

def cg_eq(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat) -> {D.creator_groups(scan, xs, u) == P.creator_group(scan, xs, u) : Bool}:
  match scan:
    case Nil{}:
      {==}
    case h <> +rest:
      match h:
        case T.Fact{r, +o, +z, +w}:
          match r:
            case T.KnownUser{}:
              cg_eq(rest, xs, u)
            case T.Active{}:
              cg_eq(rest, xs, u)
            case T.Admin{}:
              cg_eq(rest, xs, u)
            case T.CreatorUser{}:
              cg_eq(rest, xs, u)
            case T.CreatorGroup{}:
              %Equal.sym(Bool, D.creator_groups(rest, xs, u), P.creator_group(rest, xs, u), cg_eq(rest, xs, u)) : {(True{} && Sub.member(xs, o, u)) || _ == P.creator_group(T.Fact{T.CreatorGroup{}, o, z, w} <> rest, xs, u) : Bool}
              {==}
            case T.LocalGroup{}:
              cg_eq(rest, xs, u)
            case T.SyncedGroup{}:
              cg_eq(rest, xs, u)
            case T.MemberUser{}:
              cg_eq(rest, xs, u)
            case T.MemberGroup{}:
              cg_eq(rest, xs, u)
            case T.GroupManager{}:
              cg_eq(rest, xs, u)
            case T.Space{}:
              cg_eq(rest, xs, u)
            case T.Folder{}:
              cg_eq(rest, xs, u)
            case T.Page{}:
              cg_eq(rest, xs, u)
            case T.Tombstone{}:
              cg_eq(rest, xs, u)
            case T.GrantUser{}:
              cg_eq(rest, xs, u)
            case T.GrantGroup{}:
              cg_eq(rest, xs, u)
            case T.Restricted{}:
              cg_eq(rest, xs, u)
            case T.Published{}:
              cg_eq(rest, xs, u)
            case T.AgentOwner{}:
              cg_eq(rest, xs, u)
            case T.AgentMaximum{}:
              cg_eq(rest, xs, u)
            case T.AgentScope{}:
              cg_eq(rest, xs, u)
            case T.AgentBounded{}:
              cg_eq(rest, xs, u)
            case T.AgentRevoked{}:
              cg_eq(rest, xs, u)
            case T.LinkTarget{}:
              cg_eq(rest, xs, u)
            case T.LinkCreator{}:
              cg_eq(rest, xs, u)
            case T.LinkExpiry{}:
              cg_eq(rest, xs, u)
            case T.LinkRevoked{}:
              cg_eq(rest, xs, u)
            case T.FolderCreator{}:
              cg_eq(rest, xs, u)
            case T.GrantAgent{}:
              cg_eq(rest, xs, u)
            case T.RestrictGrant{}:
              cg_eq(rest, xs, u)
            case T.UsedId{}:
              cg_eq(rest, xs, u)
            case T.SyncedUser{}:
              cg_eq(rest, xs, u)
            case T.GroupDeleted{}:
              cg_eq(rest, xs, u)
            case T.SyncDisabled{}:
              cg_eq(rest, xs, u)
            case T.LocalDisabled{}:
              cg_eq(rest, xs, u)
            case T.UserDeleted{}:
              cg_eq(rest, xs, u)
