import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/allocation.bend as A
import ../kernel/mutations.bend as M
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ni-lib.bend as NL
import ./ni-lib2.bend as NL2
import ./ni-cmd.bend as NC
import ../kernel/users.bend as Users

def allr_pt(+n: Nat, scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +root: Nat, e: {NL.allr(n, scan) == True{} : Bool}) -> {NL.allr(n, M.prune_subtree(scan, xs, root)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      NL.allr_fp(n, h, M.prune_subtree(t, xs, root), M.keep_after_delete(xs, root, h), L.and_l(NL.ok(n, h), NL.allr(n, t), e2), allr_pt(n, t, xs, root, L.and_r(NL.ok(n, h), NL.allr(n, t), e2)))

def tb_pick(c: Bool, +n: Nat, +acc: List<&2, T.Fact>, +o: Nat, ge: {Nat.is_ge(n, 1n+o) == True{} : Bool}, +aa: {NL.allr(n, acc) == True{} : Bool}) -> {NL.allr(n, Bool.pick(List<&2, T.Fact>, c, F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc)) == True{} : Bool}:
  match c:
    case True{}:
      NC.allr_put(n, acc, T.Fact{T.Tombstone{}, o, 0n, 0n}, ge, aa)
    case False{}:
      aa

def tstep(rel: T.Relation, +o: Nat, -u: Nat, -v: Nat, -rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +root: Nat, +n: Nat, +acc: List<&2, T.Fact>, okh: {NL.ok(n, T.Fact{rel, o, u, v}) == True{} : Bool}, +aa: {NL.allr(n, acc) == True{} : Bool}, ih: @acc2: List<&2, T.Fact> -> {NL.allr(n, acc2) == True{} : Bool} -> {NL.allr(n, M.tombstones(rest, xs, root, acc2)) == True{} : Bool}) -> {NL.allr(n, M.tombstones(T.Fact{rel, o, u, v} <> rest, xs, root, acc)) == True{} : Bool}:
  match rel:
    case T.KnownUser{}:
      ih(acc, aa)
    case T.Active{}:
      ih(acc, aa)
    case T.Admin{}:
      ih(acc, aa)
    case T.CreatorUser{}:
      ih(acc, aa)
    case T.CreatorGroup{}:
      ih(acc, aa)
    case T.LocalGroup{}:
      ih(acc, aa)
    case T.SyncedGroup{}:
      ih(acc, aa)
    case T.MemberUser{}:
      ih(acc, aa)
    case T.MemberGroup{}:
      ih(acc, aa)
    case T.GroupManager{}:
      ih(acc, aa)
    case T.Space{}:
      ih(Bool.pick(List<&2, T.Fact>, Tree.beneath(xs, root, o), F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc), tb_pick(Tree.beneath(xs, root, o), n, acc, o, okh, aa))
    case T.Folder{}:
      ih(Bool.pick(List<&2, T.Fact>, Tree.beneath(xs, root, o), F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc), tb_pick(Tree.beneath(xs, root, o), n, acc, o, okh, aa))
    case T.Page{}:
      ih(Bool.pick(List<&2, T.Fact>, Tree.beneath(xs, root, o), F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc), tb_pick(Tree.beneath(xs, root, o), n, acc, o, okh, aa))
    case T.Tombstone{}:
      ih(acc, aa)
    case T.GrantUser{}:
      ih(acc, aa)
    case T.GrantGroup{}:
      ih(acc, aa)
    case T.Restricted{}:
      ih(acc, aa)
    case T.Published{}:
      ih(acc, aa)
    case T.AgentOwner{}:
      ih(acc, aa)
    case T.AgentMaximum{}:
      ih(acc, aa)
    case T.AgentScope{}:
      ih(acc, aa)
    case T.AgentBounded{}:
      ih(acc, aa)
    case T.AgentRevoked{}:
      ih(acc, aa)
    case T.LinkTarget{}:
      ih(acc, aa)
    case T.LinkCreator{}:
      ih(acc, aa)
    case T.LinkExpiry{}:
      ih(acc, aa)
    case T.LinkRevoked{}:
      ih(acc, aa)
    case T.FolderCreator{}:
      ih(acc, aa)
    case T.GrantAgent{}:
      ih(acc, aa)
    case T.RestrictGrant{}:
      ih(acc, aa)
    case T.UsedId{}:
      ih(acc, aa)
    case T.SyncedUser{}:
      ih(acc, aa)
    case T.GroupDeleted{}:
      ih(acc, aa)
    case T.SyncDisabled{}:
      ih(acc, aa)
    case T.LocalDisabled{}:
      ih(acc, aa)
    case T.UserDeleted{}:
      ih(acc, aa)

def tomb_allr(+n: Nat, scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +root: Nat, +acc: List<&2, T.Fact>, e: {NL.allr(n, scan) == True{} : Bool}, aa: {NL.allr(n, acc) == True{} : Bool}) -> {NL.allr(n, M.tombstones(scan, xs, root, acc)) == True{} : Bool}:
  match scan:
    case Nil{}:
      aa
    case T.Fact{+rel, +o, +u, +v} <> +rest:
      +e2 = e
      tstep(rel, o, u, v, rest, xs, root, n, acc, L.and_l(NL.ok(n, T.Fact{rel, o, u, v}), NL.allr(n, rest), e2), aa, acc2 => ea => tomb_allr(n, rest, xs, root, acc2, L.and_r(NL.ok(n, T.Fact{rel, o, u, v}), NL.allr(n, rest), e2), ea))

def nid_eq(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj([29n], ys) == P.proj([29n], xs) : List<&2, T.Fact>}) -> {A.next_id(ys) == A.next_id(xs) : Nat}:
  %NL2.nid_proj([29n], ys, {==}) : {_ == A.next_id(xs) : Nat}
  %Equal.sym(List<&2, T.Fact>, P.proj([29n], ys), P.proj([29n], xs), fr) : {A.next_id(_) == A.next_id(xs) : Nat}
  NL2.nid_proj([29n], xs, {==})

def ni_same(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj([29n], ys) == P.proj([29n], xs) : List<&2, T.Fact>}, a: {NL.allr(A.next_id(xs), ys) == True{} : Bool}) -> {NL.NI(ys) == True{} : Bool}:
  %Equal.sym(Nat, A.next_id(ys), A.next_id(xs), nid_eq(xs, ys, fr)) : {NL.allr(_, ys) == True{} : Bool}
  a

# Deletion only tombstones existing nodes.
def ni_del(+xs: List<&2, T.Fact>, +r: Nat, fr: {P.proj([29n], M.delete_subtree(xs, r)) == P.proj([29n], xs) : List<&2, T.Fact>}, +a: {NL.NI(xs) == True{} : Bool}) -> {NL.NI(M.delete_subtree(xs, r)) == True{} : Bool}:
  ni_same(xs, M.delete_subtree(xs, r), fr, tomb_allr(A.next_id(xs), xs, xs, r, M.prune_subtree(xs, xs, r), a, allr_pt(A.next_id(xs), xs, xs, r, a)))

def allr_pr(+n: Nat, scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, e: {NL.allr(n, scan) == True{} : Bool}) -> {NL.allr(n, Users.prune(scan, xs, u)) == True{} : Bool}:
  match scan:
    case Nil{}: {==}
    case +h <> +t:
      +eh = e
      NL.allr_fp(n, h, Users.prune(t, xs, u), Users.keep(xs, u, h), L.and_l(NL.ok(n, h), NL.allr(n, t), eh), allr_pr(n, t, xs, u, L.and_r(NL.ok(n, h), NL.allr(n, t), eh)))

def reserve_pick(c: Bool, +n: Nat, +acc: List<&2, T.Fact>, +o: Nat, e: {NL.allr(n, acc) == True{} : Bool}) -> {NL.allr(n, Bool.pick(List<&2, T.Fact>, c, F.put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), acc)) == True{} : Bool}:
  match c:
    case True{}: NC.allr_put(n, acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}, {==}, e)
    case False{}: e

def allr_reserve(scan: List<&2, T.Fact>, +u: Nat, +n: Nat, +acc: List<&2, T.Fact>, e: {NL.allr(n, acc) == True{} : Bool}) -> {NL.allr(n, Users.reserve_agents(scan, u, acc)) == True{} : Bool}:
  match scan:
    case Nil{}: e
    case T.Fact{rel, +o, +who, v} <> +rest:
      match rel:
        case T.KnownUser{}:
          allr_reserve(rest, u, n, acc, e)
        case T.Active{}:
          allr_reserve(rest, u, n, acc, e)
        case T.Admin{}:
          allr_reserve(rest, u, n, acc, e)
        case T.CreatorUser{}:
          allr_reserve(rest, u, n, acc, e)
        case T.CreatorGroup{}:
          allr_reserve(rest, u, n, acc, e)
        case T.LocalGroup{}:
          allr_reserve(rest, u, n, acc, e)
        case T.SyncedGroup{}:
          allr_reserve(rest, u, n, acc, e)
        case T.MemberUser{}:
          allr_reserve(rest, u, n, acc, e)
        case T.MemberGroup{}:
          allr_reserve(rest, u, n, acc, e)
        case T.GroupManager{}:
          allr_reserve(rest, u, n, acc, e)
        case T.Space{}:
          allr_reserve(rest, u, n, acc, e)
        case T.Folder{}:
          allr_reserve(rest, u, n, acc, e)
        case T.Page{}:
          allr_reserve(rest, u, n, acc, e)
        case T.Tombstone{}:
          allr_reserve(rest, u, n, acc, e)
        case T.GrantUser{}:
          allr_reserve(rest, u, n, acc, e)
        case T.GrantGroup{}:
          allr_reserve(rest, u, n, acc, e)
        case T.GrantAgent{}:
          allr_reserve(rest, u, n, acc, e)
        case T.RestrictGrant{}:
          allr_reserve(rest, u, n, acc, e)
        case T.UsedId{}:
          allr_reserve(rest, u, n, acc, e)
        case T.SyncedUser{}:
          allr_reserve(rest, u, n, acc, e)
        case T.GroupDeleted{}:
          allr_reserve(rest, u, n, acc, e)
        case T.SyncDisabled{}:
          allr_reserve(rest, u, n, acc, e)
        case T.LocalDisabled{}:
          allr_reserve(rest, u, n, acc, e)
        case T.UserDeleted{}:
          allr_reserve(rest, u, n, acc, e)
        case T.Restricted{}:
          allr_reserve(rest, u, n, acc, e)
        case T.Published{}:
          allr_reserve(rest, u, n, acc, e)
        case T.AgentOwner{}:
          allr_reserve(rest, u, n, Bool.pick(List<&2, T.Fact>, Nat.is_eq(who, u), F.put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), acc), reserve_pick(Nat.is_eq(who, u), n, acc, o, e))
        case T.AgentMaximum{}:
          allr_reserve(rest, u, n, acc, e)
        case T.AgentScope{}:
          allr_reserve(rest, u, n, acc, e)
        case T.AgentBounded{}:
          allr_reserve(rest, u, n, acc, e)
        case T.AgentRevoked{}:
          allr_reserve(rest, u, n, acc, e)
        case T.LinkTarget{}:
          allr_reserve(rest, u, n, acc, e)
        case T.LinkCreator{}:
          allr_reserve(rest, u, n, acc, e)
        case T.LinkExpiry{}:
          allr_reserve(rest, u, n, acc, e)
        case T.LinkRevoked{}:
          allr_reserve(rest, u, n, acc, e)
        case T.FolderCreator{}:
          allr_reserve(rest, u, n, acc, e)

def ni_user(+xs: List<&2, T.Fact>, +u: Nat, fr: {P.proj([29n], Users.delete(xs, u)) == P.proj([29n], xs) : List<&2, T.Fact>}, a: {NL.NI(xs) == True{} : Bool}) -> {NL.NI(Users.delete(xs, u)) == True{} : Bool}:
  ni_same(xs, Users.delete(xs, u), fr, NC.allr_put(A.next_id(xs), Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), T.Fact{T.UserDeleted{}, u, 0n, 0n}, {==}, allr_reserve(xs, u, A.next_id(xs), Users.prune(xs, xs, u), allr_pr(A.next_id(xs), xs, xs, u, a))))
