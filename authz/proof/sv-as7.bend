import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/exposure.bend as Ex
import ../laws/move-progress.bend as MP
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./ts-lib.bend as TS
import ./ep-lib.bend as EL
import ./sv-as4.bend as AS4
import ./sv-as5.bend as G5
import ./sv-as6.bend as G6

def gl_ar(r2: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +now: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +ep1: {EL.EP(xs) == True{} : Bool}, +ep2: {EL.EP(F.set_field(xs, rel, root, d, 0n)) == True{} : Bool}, +ln: {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}, ih: {Ex.gains_links(t, xs, F.set_field(xs, rel, root, d, 0n), T.Anonymous{}, now, root) == False{} : Bool}) -> {Ex.gains_links(T.Fact{r2, o, s, v} <> t, xs, F.set_field(xs, rel, root, d, 0n), T.Anonymous{}, now, root) == False{} : Bool}:
  match r2:
    case T.KnownUser{}:
      ih
    case T.Active{}:
      ih
    case T.Admin{}:
      ih
    case T.CreatorUser{}:
      ih
    case T.CreatorGroup{}:
      ih
    case T.LocalGroup{}:
      ih
    case T.SyncedGroup{}:
      ih
    case T.MemberUser{}:
      ih
    case T.MemberGroup{}:
      ih
    case T.GroupManager{}:
      ih
    case T.Space{}:
      ih
    case T.Folder{}:
      ih
    case T.Page{}:
      ih
    case T.Tombstone{}:
      ih
    case T.GrantUser{}:
      ih
    case T.GrantGroup{}:
      ih
    case T.Restricted{}:
      ih
    case T.Published{}:
      ih
    case T.AgentOwner{}:
      ih
    case T.AgentMaximum{}:
      ih
    case T.AgentScope{}:
      ih
    case T.AgentBounded{}:
      ih
    case T.AgentRevoked{}:
      ih
    case T.LinkTarget{}:
      Ox.or_false(Ex.gains_nodes(V.candidates(xs), xs, F.set_field(xs, rel, root, d, 0n), T.Request{T.Anonymous{}, now, Some{o}}, root), Ex.gains_links(t, xs, F.set_field(xs, rel, root, d, 0n), T.Anonymous{}, now, root), G5.gn_a(V.candidates(xs), xs, rel, root, d, S, now, Some{o}, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx), ih)
    case T.LinkCreator{}:
      ih
    case T.LinkExpiry{}:
      ih
    case T.LinkRevoked{}:
      ih
    case T.FolderCreator{}:
      ih
    case T.GrantAgent{}:
      ih
    case T.RestrictGrant{}:
      ih
    case T.UsedId{}:
      ih
    case T.SyncedUser{}:
      ih
    case T.GroupDeleted{}:
      ih
    case T.SyncDisabled{}:
      ih
    case T.LocalDisabled{}:
      ih
    case T.UserDeleted{}:
      ih

def gl_a(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +now: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +ep1: {EL.EP(xs) == True{} : Bool}, +ep2: {EL.EP(F.set_field(xs, rel, root, d, 0n)) == True{} : Bool}, +ln: {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}) -> {Ex.gains_links(scan, xs, F.set_field(xs, rel, root, d, 0n), T.Anonymous{}, now, root) == False{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r2, +o, +s, +v} <> +t:
      gl_ar(r2, o, s, v, t, xs, rel, root, d, S, now, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx, gl_a(t, xs, rel, root, d, S, now, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx))

def gs_u(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +u: Nat, +now: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +ep1: {EL.EP(xs) == True{} : Bool}, +ep2: {EL.EP(F.set_field(xs, rel, root, d, 0n)) == True{} : Bool}, +ln: {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}) -> {Ex.gains_subject(xs, F.set_field(xs, rel, root, d, 0n), T.User{u}, now, root) == False{} : Bool}:
  Ox.or_false(Ex.gains_nodes(V.candidates(xs), xs, F.set_field(xs, rel, root, d, 0n), T.Request{T.User{u}, now, None{}}, root), Ex.gains_links(xs, xs, F.set_field(xs, rel, root, d, 0n), T.User{u}, now, root), G5.gn_u(V.candidates(xs), xs, rel, root, d, S, u, now, None{}, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx), G6.gl_u(xs, xs, rel, root, d, S, u, now, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx))

def gssr(r2: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +now: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +ep1: {EL.EP(xs) == True{} : Bool}, +ep2: {EL.EP(F.set_field(xs, rel, root, d, 0n)) == True{} : Bool}, +ln: {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}, ih: {Ex.gains_subjects(t, xs, F.set_field(xs, rel, root, d, 0n), now, root) == False{} : Bool}) -> {Ex.gains_subjects(T.Fact{r2, o, s, v} <> t, xs, F.set_field(xs, rel, root, d, 0n), now, root) == False{} : Bool}:
  match r2:
    case T.KnownUser{}:
      Ox.or_false(Ex.gains_subject(xs, F.set_field(xs, rel, root, d, 0n), T.User{o}, now, root), Ex.gains_subjects(t, xs, F.set_field(xs, rel, root, d, 0n), now, root), gs_u(xs, rel, root, d, S, o, now, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx), ih)
    case T.Active{}:
      ih
    case T.Admin{}:
      ih
    case T.CreatorUser{}:
      ih
    case T.CreatorGroup{}:
      ih
    case T.LocalGroup{}:
      ih
    case T.SyncedGroup{}:
      ih
    case T.MemberUser{}:
      ih
    case T.MemberGroup{}:
      ih
    case T.GroupManager{}:
      ih
    case T.Space{}:
      ih
    case T.Folder{}:
      ih
    case T.Page{}:
      ih
    case T.Tombstone{}:
      ih
    case T.GrantUser{}:
      ih
    case T.GrantGroup{}:
      ih
    case T.Restricted{}:
      ih
    case T.Published{}:
      ih
    case T.AgentOwner{}:
      ih
    case T.AgentMaximum{}:
      ih
    case T.AgentScope{}:
      ih
    case T.AgentBounded{}:
      ih
    case T.AgentRevoked{}:
      ih
    case T.LinkTarget{}:
      ih
    case T.LinkCreator{}:
      ih
    case T.LinkExpiry{}:
      ih
    case T.LinkRevoked{}:
      ih
    case T.FolderCreator{}:
      ih
    case T.GrantAgent{}:
      ih
    case T.RestrictGrant{}:
      ih
    case T.UsedId{}:
      ih
    case T.SyncedUser{}:
      ih
    case T.GroupDeleted{}:
      ih
    case T.SyncDisabled{}:
      ih
    case T.LocalDisabled{}:
      ih
    case T.UserDeleted{}:
      ih

def gss(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +now: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +ep1: {EL.EP(xs) == True{} : Bool}, +ep2: {EL.EP(F.set_field(xs, rel, root, d, 0n)) == True{} : Bool}, +ln: {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}) -> {Ex.gains_subjects(scan, xs, F.set_field(xs, rel, root, d, 0n), now, root) == False{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r2, +o, +s, +v} <> +t:
      gssr(r2, o, s, v, t, xs, rel, root, d, S, now, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx, gss(t, xs, rel, root, d, S, now, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx))

# A move within one space along neutral chains widens no reader.
def nw(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +now: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +ep1: {EL.EP(xs) == True{} : Bool}, +ep2: {EL.EP(F.set_field(xs, rel, root, d, 0n)) == True{} : Bool}, +ln: {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}) -> {Ex.gains_subject(xs, F.set_field(xs, rel, root, d, 0n), T.Anonymous{}, now, root) || Ex.gains_subjects(xs, xs, F.set_field(xs, rel, root, d, 0n), now, root) == False{} : Bool}:
  Ox.or_false(Ex.gains_subject(xs, F.set_field(xs, rel, root, d, 0n), T.Anonymous{}, now, root), Ex.gains_subjects(xs, xs, F.set_field(xs, rel, root, d, 0n), now, root), Ox.or_false(Ex.gains_nodes(V.candidates(xs), xs, F.set_field(xs, rel, root, d, 0n), T.Request{T.Anonymous{}, now, None{}}, root), Ex.gains_links(xs, xs, F.set_field(xs, rel, root, d, 0n), T.Anonymous{}, now, root), G5.gn_a(V.candidates(xs), xs, rel, root, d, S, now, None{}, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx), gl_a(xs, xs, rel, root, d, S, now, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx)), gss(xs, xs, rel, root, d, S, now, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx))
