import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/views.bend as V
import ../kernel/replay.bend as R
import ../kernel/group-views.bend as GV
import ../laws/support.bend as S
import ../laws/view-contracts.bend as VC
import ../laws/lifecycle-invariants.bend as LI
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./has.bend as H
import ./proj.bend as P
import ./inv-admin.bend as IA
import ./zg-reach.bend as ZR
import ./gl-law.bend as GW
import ./gl-final.bend as GF
import ./gm-names.bend as GN
import ./gm-cand.bend as GC
import ./gm-mem1.bend as GM1
import ./gm-mem2.bend as GM2
import ./gm-mem3.bend as GM3
import ./gm-mem5.bend as GM5

def aa(a: Bool, b: Bool, c: Bool) -> {a && (b && c) == (a && b) && c : Bool}:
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

# The visible group names are exactly the groups the user may see.
def nm_eq(+xs: List<&2, T.Fact>, +u: Nat, +g: Nat, z: {IA.alla(P.proj([5n, 6n], xs)) == True{} : Bool}) -> {V.listed(GV.visible_names(Sub.fresh_ids(0n <> GV.candidates(xs), []), xs, u), g) == LI.group_name_allowed(xs, u, g) : Bool}:
  %Equal.sym(Bool, V.listed(GV.visible_names(Sub.fresh_ids(0n <> GV.candidates(xs), []), xs, u), g), V.listed(Sub.fresh_ids(0n <> GV.candidates(xs), []), g) && (Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g))), GN.vis_mem(Sub.fresh_ids(0n <> GV.candidates(xs), []), xs, u, g)) : {_ == LI.group_name_allowed(xs, u, g) : Bool}
  %Equal.sym(Bool, V.listed(Sub.fresh_ids(0n <> GV.candidates(xs), []), g), V.listed(0n <> GV.candidates(xs), g) && Bool.not(Sub.nat_member([], g)), GN.fresh_mem(0n <> GV.candidates(xs), [], g)) : {_ && (Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g))) == LI.group_name_allowed(xs, u, g) : Bool}
  %Equal.sym(Bool, (Nat.is_eq(0n, g) || V.listed(GV.candidates(xs), g)) && True{}, Nat.is_eq(0n, g) || V.listed(GV.candidates(xs), g), H.andt(Nat.is_eq(0n, g) || V.listed(GV.candidates(xs), g))) : {_ && (Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g))) == LI.group_name_allowed(xs, u, g) : Bool}
  %Equal.sym(Bool, V.listed(GV.candidates(xs), g), F.flag(xs, T.LocalGroup{}, g) || F.flag(xs, T.SyncedGroup{}, g), GC.cand_mem(xs, g, z)) : {(Nat.is_eq(0n, g) || _) && (Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g))) == LI.group_name_allowed(xs, u, g) : Bool}
  %N.is_eq_sym(g, 0n) : {(_ || (F.flag(xs, T.LocalGroup{}, g) || F.flag(xs, T.SyncedGroup{}, g))) && (Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g))) == LI.group_name_allowed(xs, u, g) : Bool}
  %Equal.sym(Bool, Nat.is_eq(g, 0n) || (F.flag(xs, T.LocalGroup{}, g) || F.flag(xs, T.SyncedGroup{}, g)), (Nat.is_eq(g, 0n) || F.flag(xs, T.LocalGroup{}, g)) || F.flag(xs, T.SyncedGroup{}, g), GC.oa(Nat.is_eq(g, 0n), F.flag(xs, T.LocalGroup{}, g), F.flag(xs, T.SyncedGroup{}, g))) : {_ && (Sub.active(xs, u) && (Sub.member(xs, g, u) || GV.manages_group(xs, u, g))) == LI.group_name_allowed(xs, u, g) : Bool}
  aa(Sub.group_exists(xs, g), Sub.active(xs, u), Sub.member(xs, g, u) || GV.manages_group(xs, u, g))

def pol(c: Bool, +xs: List<&2, T.Fact>, +u: Nat, +g: Nat, +fact: T.Fact, ec: {Sub.group_exists(xs, g) && GV.manages_group(xs, u, g) == c : Bool}) -> {LI.group_result_policy(Bool.pick(T.GroupAnswer, c, T.GroupDetails{GV.members(xs, xs, g), F.flag(xs, T.SyncedGroup{}, g)}, T.GroupNotFound{}), xs, u, g, fact) == True{} : Bool}:
  match c:
    case True{}:
      +rm = GM2.rm_mem(xs, xs, g, GW.allin_self(xs))
      Ox.and_true(Sub.group_exists(xs, g) && GV.manages_group(xs, u, g) && S.bool_same(F.flag(xs, T.SyncedGroup{}, g), F.flag(xs, T.SyncedGroup{}, g)) && VC.unique_facts(GV.members(xs, xs, g)) && LI.real_members(GV.members(xs, xs, g), xs, g), S.bool_same(F.has(GV.members(xs, xs, g), fact), LI.direct_member(xs, g, fact)), Ox.and_true(Sub.group_exists(xs, g) && GV.manages_group(xs, u, g) && S.bool_same(F.flag(xs, T.SyncedGroup{}, g), F.flag(xs, T.SyncedGroup{}, g)) && VC.unique_facts(GV.members(xs, xs, g)), LI.real_members(GV.members(xs, xs, g), xs, g), Ox.and_true(Sub.group_exists(xs, g) && GV.manages_group(xs, u, g) && S.bool_same(F.flag(xs, T.SyncedGroup{}, g), F.flag(xs, T.SyncedGroup{}, g)), VC.unique_facts(GV.members(xs, xs, g)), Ox.and_true(Sub.group_exists(xs, g) && GV.manages_group(xs, u, g), S.bool_same(F.flag(xs, T.SyncedGroup{}, g), F.flag(xs, T.SyncedGroup{}, g)), ec, GF.bsame(F.flag(xs, T.SyncedGroup{}, g))), GM1.uf_mem(xs, xs, g)), rm), GM5.bs_imp(F.has(GV.members(xs, xs, g), fact), LI.direct_member(xs, g, fact), h1 => GM3.mem_dm(GV.members(xs, xs, g), xs, g, fact, h1, rm), h2 => GM5.dm_has(xs, g, fact, h2)))
    case False{}:
      %Equal.sym(Bool, Sub.group_exists(xs, g) && GV.manages_group(xs, u, g), False{}, ec) : {Bool.not(_) == True{} : Bool}
      {==}

def bs_eq(+a: Bool, -b: Bool, e: {a == b : Bool}) -> {S.bool_same(a, b) == True{} : Bool}:
  %e : {S.bool_same(a, _) == True{} : Bool}
  GF.bsame(a)

def LI.group_metadata_respects_reader_authority(s, valid, u, g, fact):
  Ox.and_true(S.unique_ids(K.group_names(s, u)) && S.bool_same(V.listed(K.group_names(s, u), g), LI.group_name_allowed(R.snapshot(s), u, g)), LI.group_result_policy(K.group_info(s, u, g), R.snapshot(s), u, g, fact), Ox.and_true(S.unique_ids(K.group_names(s, u)), S.bool_same(V.listed(K.group_names(s, u), g), LI.group_name_allowed(R.snapshot(s), u, g)), GN.uniq_vis(Sub.fresh_ids(0n <> GV.candidates(R.snapshot(s)), []), R.snapshot(s), u, GN.uniq_fresh(0n <> GV.candidates(R.snapshot(s)), [])), bs_eq(V.listed(K.group_names(s, u), g), LI.group_name_allowed(R.snapshot(s), u, g), nm_eq(R.snapshot(s), u, g, ZR.reach(s, valid)))), pol(Sub.group_exists(R.snapshot(s), g) && GV.manages_group(R.snapshot(s), u, g), R.snapshot(s), u, g, fact, {==}))
