import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/admission.bend as Adm
import ../kernel/admission-audit.bend as AA
import ../laws/intent-admission.bend as IA
import ./logic.bend as L
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ts-lib.bend as TS
import ./pz-lib.bend as Z
import ./inv-rank.bend as IR
import ./fs-cg.bend as CG
import ./ep-lib.bend as EL
import ./ep-mv2.bend as MV2
import ./sa-ch.bend as SC
import ./sa-ep.bend as SE

def fpk(I: Bool, -e2: T.AuditEntry, -P2: List<&2, T.AuditEntry>) -> {List.filter.put(T.AuditEntry, e2, P2, I) == Bool.pick(List<&2, T.AuditEntry>, I, e2 <> P2, P2) : List<&2, T.AuditEntry>}:
  match I:
    case True{}:
      {==}
    case False{}:
      {==}

# A kept-or-dropped audit entry agrees with the intent's choice.
def fpp(+K: Bool, +I: Bool, -e1: T.AuditEntry, -e2: T.AuditEntry, -P1: List<&2, T.AuditEntry>, -P2: List<&2, T.AuditEntry>, ek: {K == I : Bool}, ee: {e1 == e2 : T.AuditEntry}, ep: {P1 == P2 : List<&2, T.AuditEntry>}) -> {List.filter.put(T.AuditEntry, e1, P1, K) == Bool.pick(List<&2, T.AuditEntry>, I, e2 <> P2, P2) : List<&2, T.AuditEntry>}:
  %Equal.sym(Bool, K, I, ek) : {List.filter.put(T.AuditEntry, e1, P1, _) == Bool.pick(List<&2, T.AuditEntry>, I, e2 <> P2, P2) : List<&2, T.AuditEntry>}
  %Equal.sym(T.AuditEntry, e1, e2, ee) : {List.filter.put(T.AuditEntry, _, P1, I) == Bool.pick(List<&2, T.AuditEntry>, I, e2 <> P2, P2) : List<&2, T.AuditEntry>}
  %Equal.sym(List<&2, T.AuditEntry>, P1, P2, ep) : {List.filter.put(T.AuditEntry, e2, _, I) == Bool.pick(List<&2, T.AuditEntry>, I, e2 <> P2, P2) : List<&2, T.AuditEntry>}
  fpk(I, e2, P2)

def at(b: Bool) -> {b == b && True{} : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}

def k2nz(b1: Bool, -R: Nat, k: {Nat.is_ge(Bool.pick(Nat, b1, 1n, R), 2n) == True{} : Bool}) -> {b1 == False{} : Bool}:
  match b1:
    case True{}:
      L.absurd_ft({True{} == False{} : Bool}, k)
    case False{}:
      {==}

def ceb(b: Bool, +xs: List<&2, T.Fact>, +r: Nat, +space: Nat, eb: {Nat.is_eq(Tree.node_kind(xs, space), 2n) == b : Bool}, +iv: {Z.allz(xs) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +a: {Tree.alive_path(1n+List.length(&2, T.Fact, xs), P.proj(TF.TC(), xs), r) == True{} : Bool}, nz: {Nat.is_eq(r, 0n) == False{} : Bool}) -> {Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space) == Tree.beneath(xs, space, r) && b : Bool}:
  match b:
    case True{}:
      %Equal.sym(Bool, Tree.beneath(xs, space, r), Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space), SC.ch(1n+List.length(&2, T.Fact, xs), xs, r, space, ts, eb, a)) : {Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space) == _ && True{} : Bool}
      at(Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space))
    case False{}:
      MV2.tb(Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space), False{}, Tree.beneath(xs, space, r) && False{}, SC.txb(Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space), xs, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space, {==}, SC.ch2(1n+List.length(&2, T.Fact, xs), xs, r, iv, a, nz), eb), Equal.sym(Bool, Tree.beneath(xs, space, r) && False{}, False{}, L.and_false_r(Tree.beneath(xs, space, r), False{}, {==})))

# An invitation target is audited in a space exactly when it lies beneath it.
def ceq(+xs: List<&2, T.Fact>, +r: Nat, +space: Nat, +iv: {Z.allz(xs) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +e: {EL.EP(xs) == True{} : Bool}, +k: {Nat.is_ge(Tree.node_kind(xs, r), 2n) == True{} : Bool}) -> {Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space) == Tree.beneath(xs, space, r) && Nat.is_eq(Tree.node_kind(xs, space), 2n) : Bool}:
  ceb(Nat.is_eq(Tree.node_kind(xs, space), 2n), xs, r, space, {==}, iv, ts, SE.ep_at(xs, r, e, k), k2nz(Nat.is_eq(r, 0n), Bool.pick(Nat, F.exists(F.field(xs, T.Space{}, r)), 2n, Bool.pick(Nat, F.exists(F.field(xs, T.Folder{}, r)), 3n, Bool.pick(Nat, F.exists(F.field(xs, T.Page{}, r)), 4n, 0n))), k))

def eeq(+xs: List<&2, T.Fact>, +inv: Nat, +u: Nat, +r: Nat, +rank: Nat, ir: {IR.IR(xs) == True{} : Bool}) -> {Bool.pick(T.AuditEntry, Adm.can_give(xs, inv, r, rank), T.AuditEntry{T.Person{inv}, T.Grant{r, T.User{u}, rank}}, T.InvitationGrantDropped{inv, u, r, rank}) == Bool.pick(T.AuditEntry, IA.grant_allowed(xs, inv, r, rank), T.AuditEntry{T.Person{inv}, T.Grant{r, T.User{u}, rank}}, T.InvitationGrantDropped{inv, u, r, rank}) : T.AuditEntry}:
  %Equal.sym(Bool, Adm.can_give(xs, inv, r, rank), IA.grant_allowed(xs, inv, r, rank), CG.cg_eq(xs, inv, r, rank, ir)) : {Bool.pick(T.AuditEntry, _, T.AuditEntry{T.Person{inv}, T.Grant{r, T.User{u}, rank}}, T.InvitationGrantDropped{inv, u, r, rank}) == Bool.pick(T.AuditEntry, IA.grant_allowed(xs, inv, r, rank), T.AuditEntry{T.Person{inv}, T.Grant{r, T.User{u}, rank}}, T.InvitationGrantDropped{inv, u, r, rank}) : T.AuditEntry}
  {==}

def inv_eq(gs: List<&2, T.InvitationGrant>, +xs: List<&2, T.Fact>, +inv: Nat, +u: Nat, +space: Nat, +acc: List<&2, T.AuditEntry>, +iv: {Z.allz(xs) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +e: {EL.EP(xs) == True{} : Bool}, +ir: {IR.IR(xs) == True{} : Bool}, ev: {Adm.entries_valid(xs, gs) == True{} : Bool}) -> {AA.entries(xs, inv, u, gs, space, acc) == IA.audit_entries(gs, xs, inv, u, space, acc) : List<&2, T.AuditEntry>}:
  match gs:
    case Nil{}:
      {==}
    case T.InvitationGrant{+r, +rank} <> +rest:
      +ev2 = ev
      %Equal.sym(List<&2, T.AuditEntry>, List.filter.put(T.AuditEntry, Bool.pick(T.AuditEntry, Adm.can_give(xs, inv, r, rank), T.AuditEntry{T.Person{inv}, T.Grant{r, T.User{u}, rank}}, T.InvitationGrantDropped{inv, u, r, rank}), acc, Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space)), Bool.pick(List<&2, T.AuditEntry>, Tree.beneath(xs, space, r) && Nat.is_eq(Tree.node_kind(xs, space), 2n), Bool.pick(T.AuditEntry, IA.grant_allowed(xs, inv, r, rank), T.AuditEntry{T.Person{inv}, T.Grant{r, T.User{u}, rank}}, T.InvitationGrantDropped{inv, u, r, rank}) <> acc, acc), fpp(Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), space), Tree.beneath(xs, space, r) && Nat.is_eq(Tree.node_kind(xs, space), 2n), Bool.pick(T.AuditEntry, Adm.can_give(xs, inv, r, rank), T.AuditEntry{T.Person{inv}, T.Grant{r, T.User{u}, rank}}, T.InvitationGrantDropped{inv, u, r, rank}), Bool.pick(T.AuditEntry, IA.grant_allowed(xs, inv, r, rank), T.AuditEntry{T.Person{inv}, T.Grant{r, T.User{u}, rank}}, T.InvitationGrantDropped{inv, u, r, rank}), acc, acc, ceq(xs, r, space, iv, ts, e, L.and_l(Nat.is_ge(Tree.node_kind(xs, r), 2n), Nat.is_ge(rank, T.viewer()), L.and_l(Nat.is_ge(Tree.node_kind(xs, r), 2n) && Nat.is_ge(rank, T.viewer()), Nat.is_le(rank, T.manager()), L.and_l(Nat.is_ge(Tree.node_kind(xs, r), 2n) && Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()), Adm.entries_valid(xs, rest), ev2)))), eeq(xs, inv, u, r, rank, ir), {==})) : {AA.entries(xs, inv, u, rest, space, _) == IA.audit_entries(rest, xs, inv, u, space, Bool.pick(List<&2, T.AuditEntry>, Tree.beneath(xs, space, r) && Nat.is_eq(Tree.node_kind(xs, space), 2n), Bool.pick(T.AuditEntry, IA.grant_allowed(xs, inv, r, rank), T.AuditEntry{T.Person{inv}, T.Grant{r, T.User{u}, rank}}, T.InvitationGrantDropped{inv, u, r, rank}) <> acc, acc)) : List<&2, T.AuditEntry>}
      inv_eq(rest, xs, inv, u, space, Bool.pick(List<&2, T.AuditEntry>, Tree.beneath(xs, space, r) && Nat.is_eq(Tree.node_kind(xs, space), 2n), Bool.pick(T.AuditEntry, IA.grant_allowed(xs, inv, r, rank), T.AuditEntry{T.Person{inv}, T.Grant{r, T.User{u}, rank}}, T.InvitationGrantDropped{inv, u, r, rank}) <> acc, acc), iv, ts, e, ir, L.and_r(Nat.is_ge(Tree.node_kind(xs, r), 2n) && Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()), Adm.entries_valid(xs, rest), ev2))

# A first sign-in audits the same invitation entries as the intent.
def hist_eq(invite: Maybe<&2, T.Invitation>, +xs: List<&2, T.Fact>, +u: Nat, +space: Nat, +acc: List<&2, T.AuditEntry>, +iv: {Z.allz(xs) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +e: {EL.EP(xs) == True{} : Bool}, +ir: {IR.IR(xs) == True{} : Bool}, valid: {Adm.invitation_valid(xs, invite) == True{} : Bool}) -> {AA.history(xs, u, invite, space, acc) == IA.audit_history(xs, invite, u, space, acc) : List<&2, T.AuditEntry>}:
  match invite:
    case None{}:
      {==}
    case Some{T.Invitation{+inv, +gs}}:
      inv_eq(gs, xs, inv, u, space, acc, iv, ts, e, ir, L.and_r(Nat.is_gt(inv, 0n), Adm.entries_valid(xs, gs), valid))
