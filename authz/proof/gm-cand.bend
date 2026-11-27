import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/views.bend as V
import ../kernel/group-views.bend as GV
import ./logic.bend as L
import ./has.bend as H
import ./proj.bend as P
import ./inv-admin.bend as IA
import ./gm-names.bend as GN

def oa(a: Bool, b: Bool, c: Bool) -> {a || (b || c) == (a || b) || c : Bool}:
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

def os(a: Bool, b: Bool, c: Bool) -> {a || (b || c) == b || (a || c) : Bool}:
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

def cstep(rel: T.Relation, +o: Nat, +u: Nat, +v: Nat, +t: List<&2, T.Fact>, +g: Nat, z: {IA.alla(P.proj([5n, 6n], T.Fact{rel, o, u, v} <> t)) == True{} : Bool}, ih: {IA.alla(P.proj([5n, 6n], t)) == True{} : Bool} -> {V.listed(GV.candidates(t), g) == F.flag(t, T.LocalGroup{}, g) || F.flag(t, T.SyncedGroup{}, g) : Bool}) -> {V.listed(GV.candidates(T.Fact{rel, o, u, v} <> t), g) == F.flag(T.Fact{rel, o, u, v} <> t, T.LocalGroup{}, g) || F.flag(T.Fact{rel, o, u, v} <> t, T.SyncedGroup{}, g) : Bool}:
  match rel:
    case T.KnownUser{}:
      ih(z)
    case T.Active{}:
      ih(z)
    case T.Admin{}:
      ih(z)
    case T.CreatorUser{}:
      ih(z)
    case T.CreatorGroup{}:
      ih(z)
    case T.LocalGroup{}:
      +z2 = z
      +zz = L.and_l(Nat.is_eq(u, 0n) && Nat.is_eq(v, 0n), IA.alla(P.proj([5n, 6n], t)), z2)
      %Equal.sym(Bool, Nat.is_eq(u, 0n), True{}, L.and_l(Nat.is_eq(u, 0n), Nat.is_eq(v, 0n), zz)) : {Nat.is_eq(o, g) || V.listed(GV.candidates(t), g) == (Nat.is_eq(o, g) && _ && Nat.is_eq(v, 0n) || F.flag(t, T.LocalGroup{}, g)) || F.flag(t, T.SyncedGroup{}, g) : Bool}
      %Equal.sym(Bool, Nat.is_eq(v, 0n), True{}, L.and_r(Nat.is_eq(u, 0n), Nat.is_eq(v, 0n), zz)) : {Nat.is_eq(o, g) || V.listed(GV.candidates(t), g) == (Nat.is_eq(o, g) && True{} && _ || F.flag(t, T.LocalGroup{}, g)) || F.flag(t, T.SyncedGroup{}, g) : Bool}
      %Equal.sym(Bool, Nat.is_eq(o, g) && True{} && True{}, Nat.is_eq(o, g) && True{}, H.andt(Nat.is_eq(o, g) && True{})) : {Nat.is_eq(o, g) || V.listed(GV.candidates(t), g) == (_ || F.flag(t, T.LocalGroup{}, g)) || F.flag(t, T.SyncedGroup{}, g) : Bool}
      %Equal.sym(Bool, Nat.is_eq(o, g) && True{}, Nat.is_eq(o, g), H.andt(Nat.is_eq(o, g))) : {Nat.is_eq(o, g) || V.listed(GV.candidates(t), g) == (_ || F.flag(t, T.LocalGroup{}, g)) || F.flag(t, T.SyncedGroup{}, g) : Bool}
      %Equal.sym(Bool, V.listed(GV.candidates(t), g), F.flag(t, T.LocalGroup{}, g) || F.flag(t, T.SyncedGroup{}, g), ih(L.and_r(Nat.is_eq(u, 0n) && Nat.is_eq(v, 0n), IA.alla(P.proj([5n, 6n], t)), z2))) : {Nat.is_eq(o, g) || _ == (Nat.is_eq(o, g) || F.flag(t, T.LocalGroup{}, g)) || F.flag(t, T.SyncedGroup{}, g) : Bool}
      oa(Nat.is_eq(o, g), F.flag(t, T.LocalGroup{}, g), F.flag(t, T.SyncedGroup{}, g))
    case T.SyncedGroup{}:
      +z2 = z
      +zz = L.and_l(Nat.is_eq(u, 0n) && Nat.is_eq(v, 0n), IA.alla(P.proj([5n, 6n], t)), z2)
      %Equal.sym(Bool, Nat.is_eq(u, 0n), True{}, L.and_l(Nat.is_eq(u, 0n), Nat.is_eq(v, 0n), zz)) : {Nat.is_eq(o, g) || V.listed(GV.candidates(t), g) == F.flag(t, T.LocalGroup{}, g) || (Nat.is_eq(o, g) && _ && Nat.is_eq(v, 0n) || F.flag(t, T.SyncedGroup{}, g)) : Bool}
      %Equal.sym(Bool, Nat.is_eq(v, 0n), True{}, L.and_r(Nat.is_eq(u, 0n), Nat.is_eq(v, 0n), zz)) : {Nat.is_eq(o, g) || V.listed(GV.candidates(t), g) == F.flag(t, T.LocalGroup{}, g) || (Nat.is_eq(o, g) && True{} && _ || F.flag(t, T.SyncedGroup{}, g)) : Bool}
      %Equal.sym(Bool, Nat.is_eq(o, g) && True{} && True{}, Nat.is_eq(o, g) && True{}, H.andt(Nat.is_eq(o, g) && True{})) : {Nat.is_eq(o, g) || V.listed(GV.candidates(t), g) == F.flag(t, T.LocalGroup{}, g) || (_ || F.flag(t, T.SyncedGroup{}, g)) : Bool}
      %Equal.sym(Bool, Nat.is_eq(o, g) && True{}, Nat.is_eq(o, g), H.andt(Nat.is_eq(o, g))) : {Nat.is_eq(o, g) || V.listed(GV.candidates(t), g) == F.flag(t, T.LocalGroup{}, g) || (_ || F.flag(t, T.SyncedGroup{}, g)) : Bool}
      %Equal.sym(Bool, V.listed(GV.candidates(t), g), F.flag(t, T.LocalGroup{}, g) || F.flag(t, T.SyncedGroup{}, g), ih(L.and_r(Nat.is_eq(u, 0n) && Nat.is_eq(v, 0n), IA.alla(P.proj([5n, 6n], t)), z2))) : {Nat.is_eq(o, g) || _ == F.flag(t, T.LocalGroup{}, g) || (Nat.is_eq(o, g) || F.flag(t, T.SyncedGroup{}, g)) : Bool}
      os(Nat.is_eq(o, g), F.flag(t, T.LocalGroup{}, g), F.flag(t, T.SyncedGroup{}, g))
    case T.MemberUser{}:
      ih(z)
    case T.MemberGroup{}:
      ih(z)
    case T.GroupManager{}:
      ih(z)
    case T.Space{}:
      ih(z)
    case T.Folder{}:
      ih(z)
    case T.Page{}:
      ih(z)
    case T.Tombstone{}:
      ih(z)
    case T.GrantUser{}:
      ih(z)
    case T.GrantGroup{}:
      ih(z)
    case T.Restricted{}:
      ih(z)
    case T.Published{}:
      ih(z)
    case T.AgentOwner{}:
      ih(z)
    case T.AgentMaximum{}:
      ih(z)
    case T.AgentScope{}:
      ih(z)
    case T.AgentBounded{}:
      ih(z)
    case T.AgentRevoked{}:
      ih(z)
    case T.LinkTarget{}:
      ih(z)
    case T.LinkCreator{}:
      ih(z)
    case T.LinkExpiry{}:
      ih(z)
    case T.LinkRevoked{}:
      ih(z)
    case T.FolderCreator{}:
      ih(z)
    case T.GrantAgent{}:
      ih(z)
    case T.RestrictGrant{}:
      ih(z)
    case T.UsedId{}:
      ih(z)
    case T.SyncedUser{}:
      ih(z)
    case T.GroupDeleted{}:
      ih(z)
    case T.SyncDisabled{}:
      ih(z)
    case T.LocalDisabled{}:
      ih(z)
    case T.UserDeleted{}:
      ih(z)

# With field-free group facts, the candidates are exactly the groups.
def cand_mem(xs: List<&2, T.Fact>, +g: Nat, z: {IA.alla(P.proj([5n, 6n], xs)) == True{} : Bool}) -> {V.listed(GV.candidates(xs), g) == F.flag(xs, T.LocalGroup{}, g) || F.flag(xs, T.SyncedGroup{}, g) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+rel, +o, +u, +v} <> +t:
      cstep(rel, o, u, v, t, g, z, x => cand_mem(t, g, x))
