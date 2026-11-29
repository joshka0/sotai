import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/users.bend as Users
import ../kernel/mutations.bend as M
import ../laws/support.bend as S
import ./logic.bend as L
import ./has.bend as H
import ./nat.bend as N
import ./proj.bend as P
import ./ts-lib.bend as TS
import ./uq-lib.bend as U
import ./uq-filt.bend as UF
import ./proj-users.bend as PU
import ./proj-delete.bend as PD

# Queries of a framed projection agree.
def frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +f: Nat, fr: {P.proj([35n], ys) == P.proj([35n], xs) : List<&2, T.Fact>}) -> {F.field(ys, T.FolderCreator{}, f) == F.field(xs, T.FolderCreator{}, f) : Maybe<&2, Nat>}:
  Equal.trans(Maybe<&2, Nat>, F.field(ys, T.FolderCreator{}, f), F.field(P.proj([35n], ys), T.FolderCreator{}, f), F.field(xs, T.FolderCreator{}, f), Equal.sym(Maybe<&2, Nat>, F.field(P.proj([35n], ys), T.FolderCreator{}, f), F.field(ys, T.FolderCreator{}, f), TS.field_proj([35n], ys, T.FolderCreator{}, f, {==})), Equal.trans(Maybe<&2, Nat>, F.field(P.proj([35n], ys), T.FolderCreator{}, f), F.field(P.proj([35n], xs), T.FolderCreator{}, f), F.field(xs, T.FolderCreator{}, f), Equal.cong(List<&2, T.Fact>, Maybe<&2, Nat>, z => F.field(z, T.FolderCreator{}, f), P.proj([35n], ys), P.proj([35n], xs), fr), TS.field_proj([35n], xs, T.FolderCreator{}, f, {==})))

def no_key(xs: List<&2, T.Fact>, +f: Nat, +u: Nat, +value: Nat, e: {U.nk(False{}, xs, T.Fact{T.FolderCreator{}, f, u, value}) == True{} : Bool}) -> {F.field(xs, T.FolderCreator{}, f) == None{} : Maybe<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case T.Fact{+r, +o, +v, +w} <> +rest:
      +ee = e
      +nh = L.and_l(Bool.not(U.sk(False{}, T.Fact{r, o, v, w}, T.Fact{T.FolderCreator{}, f, u, value})), U.nk(False{}, rest, T.Fact{T.FolderCreator{}, f, u, value}), ee)
      +ne = L.not_true(Nat.is_eq(F.relation_code(r), 35n) && Nat.is_eq(o, f) && True{}, nh)
      %H.andt(Nat.is_eq(F.relation_code(r), 35n) && Nat.is_eq(o, f)) : {Bool.pick(Unit -> Maybe<&2, Nat>, _, z => Some{v}, z => F.field(rest, T.FolderCreator{}, f))(Unit{}) == None{} : Maybe<&2, Nat>}
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 35n) && Nat.is_eq(o, f) && True{}, False{}, ne) : {Bool.pick(Unit -> Maybe<&2, Nat>, _, z => Some{v}, z => F.field(rest, T.FolderCreator{}, f))(Unit{}) == None{} : Maybe<&2, Nat>}
      no_key(rest, f, u, value, L.and_r(Bool.not(U.sk(False{}, T.Fact{r, o, v, w}, T.Fact{T.FolderCreator{}, f, u, value})), U.nk(False{}, rest, T.Fact{T.FolderCreator{}, f, u, value}), ee))

def keep(+mode: Bool, +xs: List<&2, T.Fact>, +n: Nat, +h: T.Fact) -> Bool:
  Bool.pick(Bool, mode, Users.keep(xs, n, h), M.keep_after_delete(xs, n, h))

def prune(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +n: Nat, +mode: Bool) -> List<&2, T.Fact>:
  match scan:
    case Nil{}: Nil{}
    case +h <> rest: List.filter.put(T.Fact, h, prune(rest, xs, n, mode), keep(mode, xs, n, h))

def clear(+mode: Bool, +xs: List<&2, T.Fact>, +n: Nat, +f: Nat, +old: Maybe<&2, Nat>) -> Maybe<&2, Nat>:
  Bool.pick(Maybe<&2, Nat>, Bool.pick(Bool, mode, S.maybe_same(old, Some{n}), Tree.beneath(xs, n, f)), None{}, old)

def nk_prune(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +n: Nat, +mode: Bool, +f: Nat, +u: Nat, +value: Nat, e: {U.nk(False{}, scan, T.Fact{T.FolderCreator{}, f, u, value}) == True{} : Bool}) -> {U.nk(False{}, prune(scan, xs, n, mode), T.Fact{T.FolderCreator{}, f, u, value}) == True{} : Bool}:
  match scan:
    case Nil{}: {==}
    case +h <> +rest:
      +ee = e
      U.nk_fp(False{}, h, prune(rest, xs, n, mode), keep(mode, xs, n, h), T.Fact{T.FolderCreator{}, f, u, value}, L.and_l(Bool.not(U.sk(False{}, h, T.Fact{T.FolderCreator{}, f, u, value})), U.nk(False{}, rest, T.Fact{T.FolderCreator{}, f, u, value}), ee), nk_prune(rest, xs, n, mode, f, u, value, L.and_r(Bool.not(U.sk(False{}, h, T.Fact{T.FolderCreator{}, f, u, value})), U.nk(False{}, rest, T.Fact{T.FolderCreator{}, f, u, value}), ee)))

def skip(+h: T.Fact, -rest: List<&2, T.Fact>, +out: List<&2, T.Fact>, +f: Nat, k: Bool, -old: Maybe<&2, Nat>, e: {F.field(out, T.FolderCreator{}, f) == old : Maybe<&2, Nat>}, off: {F.field(h <> out, T.FolderCreator{}, f) == F.field(out, T.FolderCreator{}, f) : Maybe<&2, Nat>}) -> {F.field(List.filter.put(T.Fact, h, out, k), T.FolderCreator{}, f) == old : Maybe<&2, Nat>}:
  match k:
    case True{}: Equal.trans(Maybe<&2, Nat>, F.field(h <> out, T.FolderCreator{}, f), F.field(out, T.FolderCreator{}, f), old, off, e)
    case False{}: e

def user_shape(a: Bool, b: Bool, c: Bool) -> {Bool.not((a && False{}) || (b && True{}) || (c && False{}) || False{}) == Bool.not(b) : Bool}:
  match a b c:
    case True{} True{} _: {==}
    case True{} False{} True{}: {==}
    case True{} False{} False{}: {==}
    case False{} True{} _: {==}
    case False{} False{} True{}: {==}
    case False{} False{} False{}: {==}

def not_or_false(b: Bool) -> {Bool.not(b || False{}) == Bool.not(b) : Bool}:
  match b:
    case True{}: {==}
    case False{}: {==}

def keep_own(mode: Bool, +xs: List<&2, T.Fact>, +n: Nat, +f: Nat, +u: Nat, +v: Nat) -> {keep(mode, xs, n, T.Fact{T.FolderCreator{}, f, u, v}) == Bool.not(Bool.pick(Bool, mode, Nat.is_eq(u, n), Tree.beneath(xs, n, f))) : Bool}:
  match mode:
    case True{}: user_shape(Nat.is_eq(f, n), Nat.is_eq(u, n), Users.owned(xs, f, n))
    case False{}: not_or_false(Tree.beneath(xs, n, f))

def own_shape(c: Bool, +f: Nat, +u: Nat, +v: Nat, +out: List<&2, T.Fact>, no: {F.field(out, T.FolderCreator{}, f) == None{} : Maybe<&2, Nat>}) -> {F.field(List.filter.put(T.Fact, T.Fact{T.FolderCreator{}, f, u, v}, out, Bool.not(c)), T.FolderCreator{}, f) == Bool.pick(Maybe<&2, Nat>, c, None{}, Some{u}) : Maybe<&2, Nat>}:
  match c:
    case True{}: no
    case False{}:
      %Equal.sym(Bool, Nat.is_eq(f, f), True{}, N.is_eq_refl(f)) : {Bool.pick(Unit -> Maybe<&2, Nat>, _, z => Some{u}, z => F.field(out, T.FolderCreator{}, f))(Unit{}) == Some{u} : Maybe<&2, Nat>}
      {==}

def own(+mode: Bool, +xs: List<&2, T.Fact>, +n: Nat, +f: Nat, +u: Nat, +v: Nat, +out: List<&2, T.Fact>, no: {F.field(out, T.FolderCreator{}, f) == None{} : Maybe<&2, Nat>}) -> {F.field(List.filter.put(T.Fact, T.Fact{T.FolderCreator{}, f, u, v}, out, keep(mode, xs, n, T.Fact{T.FolderCreator{}, f, u, v})), T.FolderCreator{}, f) == clear(mode, xs, n, f, Some{u}) : Maybe<&2, Nat>}:
  %Equal.sym(Bool, keep(mode, xs, n, T.Fact{T.FolderCreator{}, f, u, v}), Bool.not(Bool.pick(Bool, mode, Nat.is_eq(u, n), Tree.beneath(xs, n, f))), keep_own(mode, xs, n, f, u, v)) : {F.field(List.filter.put(T.Fact, T.Fact{T.FolderCreator{}, f, u, v}, out, _), T.FolderCreator{}, f) == clear(mode, xs, n, f, Some{u}) : Maybe<&2, Nat>}
  own_shape(Bool.pick(Bool, mode, Nat.is_eq(u, n), Tree.beneath(xs, n, f)), f, u, v, out, no)

def creator_step(+o: Nat, +u: Nat, +v: Nat, +rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +n: Nat, +mode: Bool, +f: Nat, c: Bool, +ec: {Nat.is_eq(o, f) == c : Bool}, +nk: {U.nk(False{}, rest, T.Fact{T.FolderCreator{}, o, u, v}) == True{} : Bool}, ih: {F.field(prune(rest, xs, n, mode), T.FolderCreator{}, f) == clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)) : Maybe<&2, Nat>}) -> {F.field(prune(T.Fact{T.FolderCreator{}, o, u, v} <> rest, xs, n, mode), T.FolderCreator{}, f) == clear(mode, xs, n, f, F.field(T.Fact{T.FolderCreator{}, o, u, v} <> rest, T.FolderCreator{}, f)) : Maybe<&2, Nat>}:
  match c:
    case True{}:
      %N.eq_of_is_eq(o, f, ec) : {F.field(prune(T.Fact{T.FolderCreator{}, o, u, v} <> rest, xs, n, mode), T.FolderCreator{}, _) == clear(mode, xs, n, _, F.field(T.Fact{T.FolderCreator{}, o, u, v} <> rest, T.FolderCreator{}, _)) : Maybe<&2, Nat>}
      %Equal.sym(Bool, Nat.is_eq(o, o), True{}, N.is_eq_refl(o)) : {F.field(prune(T.Fact{T.FolderCreator{}, o, u, v} <> rest, xs, n, mode), T.FolderCreator{}, o) == clear(mode, xs, n, o, Bool.pick(Unit -> Maybe<&2, Nat>, _, z => Some{u}, z => F.field(rest, T.FolderCreator{}, o))(Unit{})) : Maybe<&2, Nat>}
      own(mode, xs, n, o, u, v, prune(rest, xs, n, mode), no_key(prune(rest, xs, n, mode), o, u, v, nk_prune(rest, xs, n, mode, o, u, v, nk)))
    case False{}:
      %Equal.sym(Bool, Nat.is_eq(o, f), False{}, ec) : {F.field(List.filter.put(T.Fact, T.Fact{T.FolderCreator{}, o, u, v}, prune(rest, xs, n, mode), keep(mode, xs, n, T.Fact{T.FolderCreator{}, o, u, v})), T.FolderCreator{}, f) == clear(mode, xs, n, f, Bool.pick(Unit -> Maybe<&2, Nat>, _, z => Some{u}, z => F.field(rest, T.FolderCreator{}, f))(Unit{})) : Maybe<&2, Nat>}
      skip(T.Fact{T.FolderCreator{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.FolderCreator{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, Equal.cong(Bool, Maybe<&2, Nat>, b => Bool.pick(Unit -> Maybe<&2, Nat>, b, z => Some{u}, z => F.field(prune(rest, xs, n, mode), T.FolderCreator{}, f))(Unit{}), Nat.is_eq(o, f), False{}, ec))

def step(rel: T.Relation, +o: Nat, +u: Nat, +v: Nat, +rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +n: Nat, +mode: Bool, +f: Nat, uq: {U.uq(False{}, [35n], T.Fact{rel, o, u, v} <> rest) == True{} : Bool}, ih: {F.field(prune(rest, xs, n, mode), T.FolderCreator{}, f) == clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)) : Maybe<&2, Nat>}) -> {F.field(prune(T.Fact{rel, o, u, v} <> rest, xs, n, mode), T.FolderCreator{}, f) == clear(mode, xs, n, f, F.field(T.Fact{rel, o, u, v} <> rest, T.FolderCreator{}, f)) : Maybe<&2, Nat>}:
  match rel:
    case T.KnownUser{}:
      skip(T.Fact{T.KnownUser{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.KnownUser{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.Active{}:
      skip(T.Fact{T.Active{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.Active{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.Admin{}:
      skip(T.Fact{T.Admin{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.Admin{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.CreatorUser{}:
      skip(T.Fact{T.CreatorUser{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.CreatorUser{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.CreatorGroup{}:
      skip(T.Fact{T.CreatorGroup{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.CreatorGroup{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.LocalGroup{}:
      skip(T.Fact{T.LocalGroup{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.LocalGroup{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.SyncedGroup{}:
      skip(T.Fact{T.SyncedGroup{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.SyncedGroup{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.MemberUser{}:
      skip(T.Fact{T.MemberUser{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.MemberUser{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.MemberGroup{}:
      skip(T.Fact{T.MemberGroup{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.MemberGroup{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.GroupManager{}:
      skip(T.Fact{T.GroupManager{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.GroupManager{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.Space{}:
      skip(T.Fact{T.Space{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.Space{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.Folder{}:
      skip(T.Fact{T.Folder{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.Folder{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.Page{}:
      skip(T.Fact{T.Page{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.Page{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.Tombstone{}:
      skip(T.Fact{T.Tombstone{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.Tombstone{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.GrantUser{}:
      skip(T.Fact{T.GrantUser{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.GrantUser{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.GrantGroup{}:
      skip(T.Fact{T.GrantGroup{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.GrantGroup{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.Restricted{}:
      skip(T.Fact{T.Restricted{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.Restricted{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.Published{}:
      skip(T.Fact{T.Published{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.Published{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.AgentOwner{}:
      skip(T.Fact{T.AgentOwner{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.AgentOwner{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.AgentMaximum{}:
      skip(T.Fact{T.AgentMaximum{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.AgentMaximum{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.AgentScope{}:
      skip(T.Fact{T.AgentScope{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.AgentScope{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.AgentBounded{}:
      skip(T.Fact{T.AgentBounded{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.AgentBounded{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.AgentRevoked{}:
      skip(T.Fact{T.AgentRevoked{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.AgentRevoked{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.LinkTarget{}:
      skip(T.Fact{T.LinkTarget{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.LinkTarget{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.LinkCreator{}:
      skip(T.Fact{T.LinkCreator{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.LinkCreator{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.LinkExpiry{}:
      skip(T.Fact{T.LinkExpiry{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.LinkExpiry{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.LinkRevoked{}:
      skip(T.Fact{T.LinkRevoked{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.LinkRevoked{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.GrantAgent{}:
      skip(T.Fact{T.GrantAgent{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.GrantAgent{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.RestrictGrant{}:
      skip(T.Fact{T.RestrictGrant{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.RestrictGrant{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.UsedId{}:
      skip(T.Fact{T.UsedId{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.UsedId{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.SyncedUser{}:
      skip(T.Fact{T.SyncedUser{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.SyncedUser{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.GroupDeleted{}:
      skip(T.Fact{T.GroupDeleted{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.GroupDeleted{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.SyncDisabled{}:
      skip(T.Fact{T.SyncDisabled{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.SyncDisabled{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.LocalDisabled{}:
      skip(T.Fact{T.LocalDisabled{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.LocalDisabled{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.UserDeleted{}:
      skip(T.Fact{T.UserDeleted{}, o, u, v}, rest, prune(rest, xs, n, mode), f, keep(mode, xs, n, T.Fact{T.UserDeleted{}, o, u, v}), clear(mode, xs, n, f, F.field(rest, T.FolderCreator{}, f)), ih, {==})
    case T.FolderCreator{}:
      creator_step(o, u, v, rest, xs, n, mode, f, Nat.is_eq(o, f), {==}, L.and_l(U.nk(False{}, rest, T.Fact{T.FolderCreator{}, o, u, v}), U.uq(False{}, [35n], rest), uq), ih)

def none_pick(b: Bool) -> {Bool.pick(Maybe<&2, Nat>, b, None{}, None{}) == None{} : Maybe<&2, Nat>}:
  match b:
    case True{}: {==}
    case False{}: {==}

def field_prune(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +n: Nat, +mode: Bool, +f: Nat, uq: {U.uq(False{}, [35n], scan) == True{} : Bool}) -> {F.field(prune(scan, xs, n, mode), T.FolderCreator{}, f) == clear(mode, xs, n, f, F.field(scan, T.FolderCreator{}, f)) : Maybe<&2, Nat>}:
  match scan:
    case Nil{}:
      Equal.sym(Maybe<&2, Nat>, clear(mode, xs, n, f, None{}), None{}, none_pick(Bool.pick(Bool, mode, False{}, Tree.beneath(xs, n, f))))
    case T.Fact{+rel, +o, +u, +v} <> +rest:
      +ee = uq
      step(rel, o, u, v, rest, xs, n, mode, f, ee, field_prune(rest, xs, n, mode, f, L.and_r(Bool.not(P.in_fact([35n], T.Fact{rel, o, u, v})) || U.nk(False{}, rest, T.Fact{rel, o, u, v}), U.uq(False{}, [35n], rest), ee)))

def prune_user(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat) -> {prune(scan, xs, u, True{}) == Users.prune(scan, xs, u) : List<&2, T.Fact>}:
  match scan:
    case Nil{}: {==}
    case +h <> +rest:
      %prune_user(rest, xs, u) : {List.filter.put(T.Fact, h, prune(rest, xs, u, True{}), Users.keep(xs, u, h)) == List.filter.put(T.Fact, h, _, Users.keep(xs, u, h)) : List<&2, T.Fact>}
      {==}

def prune_tree(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat) -> {prune(scan, xs, u, False{}) == M.prune_subtree(scan, xs, u) : List<&2, T.Fact>}:
  match scan:
    case Nil{}: {==}
    case +h <> +rest:
      %prune_tree(rest, xs, u) : {List.filter.put(T.Fact, h, prune(rest, xs, u, False{}), M.keep_after_delete(xs, u, h)) == List.filter.put(T.Fact, h, _, M.keep_after_delete(xs, u, h)) : List<&2, T.Fact>}
      {==}

def user_delete(+xs: List<&2, T.Fact>, +u: Nat, +f: Nat, uq: {U.uq(False{}, [35n], xs) == True{} : Bool}) -> {F.field(Users.delete(xs, u), T.FolderCreator{}, f) == clear(True{}, xs, u, f, F.field(xs, T.FolderCreator{}, f)) : Maybe<&2, Nat>}:
  +base = Users.prune(xs, xs, u)
  +reserved = Users.reserve_agents(xs, u, base)
  +pfr = Equal.trans(List<&2, T.Fact>, P.proj([35n], Users.delete(xs, u)), P.proj([35n], reserved), P.proj([35n], base), P.proj_put_out([35n], reserved, T.Fact{T.UserDeleted{}, u, 0n, 0n}, {==}), PU.proj_reserve([35n], xs, u, base, {==}))
  Equal.trans(Maybe<&2, Nat>, F.field(Users.delete(xs, u), T.FolderCreator{}, f), F.field(base, T.FolderCreator{}, f), clear(True{}, xs, u, f, F.field(xs, T.FolderCreator{}, f)), frame(base, Users.delete(xs, u), f, pfr), Equal.trans(Maybe<&2, Nat>, F.field(base, T.FolderCreator{}, f), F.field(prune(xs, xs, u, True{}), T.FolderCreator{}, f), clear(True{}, xs, u, f, F.field(xs, T.FolderCreator{}, f)), Equal.cong(List<&2, T.Fact>, Maybe<&2, Nat>, z => F.field(z, T.FolderCreator{}, f), base, prune(xs, xs, u, True{}), Equal.sym(List<&2, T.Fact>, prune(xs, xs, u, True{}), base, prune_user(xs, xs, u))), field_prune(xs, xs, u, True{}, f, uq)))

def tree_delete(+xs: List<&2, T.Fact>, +u: Nat, +f: Nat, uq: {U.uq(False{}, [35n], xs) == True{} : Bool}) -> {F.field(M.delete_subtree(xs, u), T.FolderCreator{}, f) == clear(False{}, xs, u, f, F.field(xs, T.FolderCreator{}, f)) : Maybe<&2, Nat>}:
  +base = M.prune_subtree(xs, xs, u)
  Equal.trans(Maybe<&2, Nat>, F.field(M.delete_subtree(xs, u), T.FolderCreator{}, f), F.field(base, T.FolderCreator{}, f), clear(False{}, xs, u, f, F.field(xs, T.FolderCreator{}, f)), frame(base, M.delete_subtree(xs, u), f, PD.proj_tombstones([35n], xs, xs, u, base, {==})), Equal.trans(Maybe<&2, Nat>, F.field(base, T.FolderCreator{}, f), F.field(prune(xs, xs, u, False{}), T.FolderCreator{}, f), clear(False{}, xs, u, f, F.field(xs, T.FolderCreator{}, f)), Equal.cong(List<&2, T.Fact>, Maybe<&2, Nat>, z => F.field(z, T.FolderCreator{}, f), base, prune(xs, xs, u, False{}), Equal.sym(List<&2, T.Fact>, prune(xs, xs, u, False{}), base, prune_tree(xs, xs, u))), field_prune(xs, xs, u, False{}, f, uq)))

# No matching key implies removing its tuple changes nothing.
def remove_no_key(xs: List<&2, T.Fact>, +f: Nat, +u: Nat, +value: Nat, e: {U.nk(False{}, xs, T.Fact{T.FolderCreator{}, f, u, value}) == True{} : Bool}) -> {F.remove(xs, T.Fact{T.FolderCreator{}, f, u, value}) == xs : List<&2, T.Fact>}:
  match xs:
    case Nil{}: {==}
    case T.Fact{+r, +o, +v, +w} <> +rest:
      +ee = e
      +ab = Nat.is_eq(F.relation_code(r), 35n) && Nat.is_eq(o, f)
      +off = Equal.trans(Bool, ab, ab && True{}, False{}, Equal.sym(Bool, ab && True{}, ab, H.andt(ab)), L.not_true(ab && True{}, L.and_l(Bool.not(ab && True{}), U.nk(False{}, rest, T.Fact{T.FolderCreator{}, f, u, value}), ee)))
      +fe = L.and_false_l(ab && Nat.is_eq(v, u), Nat.is_eq(w, value), L.and_false_l(ab, Nat.is_eq(v, u), off))
      %Equal.sym(Bool, F.fact_eq(T.Fact{r, o, v, w}, T.Fact{T.FolderCreator{}, f, u, value}), False{}, fe) : {List.filter.put(T.Fact, T.Fact{r, o, v, w}, F.remove(rest, T.Fact{T.FolderCreator{}, f, u, value}), Bool.not(_)) == T.Fact{r, o, v, w} <> rest : List<&2, T.Fact>}
      %remove_no_key(rest, f, u, value, L.and_r(Bool.not(U.sk(False{}, T.Fact{r, o, v, w}, T.Fact{T.FolderCreator{}, f, u, value})), U.nk(False{}, rest, T.Fact{T.FolderCreator{}, f, u, value}), ee)) : {T.Fact{r, o, v, w} <> F.remove(rest, T.Fact{T.FolderCreator{}, f, u, value}) == T.Fact{r, o, v, w} <> _ : List<&2, T.Fact>}
      {==}
