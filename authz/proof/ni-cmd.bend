import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./has.bend as H
import ./proj-grants.bend as PG
import ./ni-lib.bend as NL
import ./ni-lib2.bend as NL2
import ./ni-lib3.bend as NL3
import ./frame.bend as FR

def ge_s(n: Nat) -> {Nat.is_ge(1n+n, n) == True{} : Bool}:
  match n:
    case 0n:
      {==}
    case 1n+p:
      ge_s(p)

def allr_put(+n: Nat, +xs: List<&2, T.Fact>, +f: T.Fact, okf: {NL.ok(n, f) == True{} : Bool}, a: {NL.allr(n, xs) == True{} : Bool}) -> {NL.allr(n, F.put(xs, f)) == True{} : Bool}:
  Ox.and_true(NL.ok(n, f), NL.allr(n, F.remove(xs, f)), okf, NL.allr_rm(n, xs, f, a))

# Reserving the next id and adding a fact above it keeps every bound.
def ni_pp(+xs: List<&2, T.Fact>, +f: T.Fact, +m: Nat, +ge: {Nat.is_ge(m, 1n+A.next_id(xs)) == True{} : Bool}, okf: {NL.ok(m, f) == True{} : Bool}, a: {NL.NI(xs) == True{} : Bool}) -> {NL.allr(m, F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), f)) == True{} : Bool}:
  allr_put(m, F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), f, okf, allr_put(m, xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, ge, NL.allr_mono(A.next_id(xs), m, xs, N.ge_trans(m, 1n+A.next_id(xs), A.next_id(xs), ge, ge_s(A.next_id(xs))), a)))

def used_pp(+xs: List<&2, T.Fact>, +f: T.Fact) -> {Nat.is_ge(A.next_id(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), f)), 1n+A.next_id(xs)) == True{} : Bool}:
  NL3.nid_has(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), f), A.next_id(xs), H.put_mono(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), f, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, H.put_self(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n})))

def ni_node(+xs: List<&2, T.Fact>, +f: T.Fact, okf: {NL.ok(A.next_id(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), f)), f) == True{} : Bool}, a: {NL.NI(xs) == True{} : Bool}) -> {NL.NI(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), f)) == True{} : Bool}:
  ni_pp(xs, f, A.next_id(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), f)), used_pp(xs, f), okf, a)

def ni_folder(+xs: List<&2, T.Fact>, +p: Nat, a: {NL.NI(xs) == True{} : Bool}) -> {NL.NI(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Folder{}, A.next_id(xs), p, 0n})) == True{} : Bool}:
  ni_node(xs, T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, used_pp(xs, T.Fact{T.Folder{}, A.next_id(xs), p, 0n}), a)

def ni_folder_creator(+xs: List<&2, T.Fact>, +p: Nat, actor: T.Actor, +a: {NL.NI(xs) == True{} : Bool}) -> {NL.NI(R.evolve(xs, actor, T.CreateFolder{p})) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      +base = F.put(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n})
      +after = F.put(base, T.Fact{T.FolderCreator{}, A.next_id(xs), u, 0n})
      +ge = NL3.nid_has(after, A.next_id(xs), H.put_mono(base, T.Fact{T.FolderCreator{}, A.next_id(xs), u, 0n}, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, H.put_mono(A.reserve(xs), T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, H.put_self(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}))))
      allr_put(A.next_id(after), base, T.Fact{T.FolderCreator{}, A.next_id(xs), u, 0n}, ge, ni_pp(xs, T.Fact{T.Folder{}, A.next_id(xs), p, 0n}, A.next_id(after), ge, ge, a))
    case T.Token{agent}: ni_folder(xs, p, a)
    case T.Sync{}: ni_folder(xs, p, a)
    case T.SignIn{}: ni_folder(xs, p, a)

def ni_page(+xs: List<&2, T.Fact>, +p: Nat, a: {NL.NI(xs) == True{} : Bool}) -> {NL.NI(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Page{}, A.next_id(xs), p, 0n})) == True{} : Bool}:
  ni_node(xs, T.Fact{T.Page{}, A.next_id(xs), p, 0n}, used_pp(xs, T.Fact{T.Page{}, A.next_id(xs), p, 0n}), a)

def ni_space(+xs: List<&2, T.Fact>, +owner: Maybe<&2, Nat>, a: {NL.NI(xs) == True{} : Bool}) -> {NL.NI(M.manager_grant(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), owner, A.next_id(xs), False{})) == True{} : Bool}:
  NL2.ni_frame(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), M.manager_grant(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), owner, A.next_id(xs), False{}), PG.proj_manager_grant(NL.NC(), F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), owner, A.next_id(xs), False{}, {==}, {==}, {==}, {==}), ni_node(xs, T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, used_pp(xs, T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), a))

def lc(+m: Nat, +Z: List<&2, T.Fact>, +l: Nat, ow: Maybe<&2, Nat>, a: {NL.allr(m, Z) == True{} : Bool}) -> {NL.allr(m, F.add_optional(Z, R.creator_fact(l, ow))) == True{} : Bool}:
  match ow:
    case None{}:
      a
    case Some{+u}:
      allr_put(m, Z, T.Fact{T.LinkCreator{}, l, u, 0n}, {==}, a)

def le(+m: Nat, +Z: List<&2, T.Fact>, +l: Nat, ex: Maybe<&2, Nat>, a: {NL.allr(m, Z) == True{} : Bool}) -> {NL.allr(m, F.add_optional(Z, R.expiry_fact(l, ex))) == True{} : Bool}:
  match ex:
    case None{}:
      a
    case Some{+d}:
      allr_put(m, Z, T.Fact{T.LinkExpiry{}, l, d, 0n}, {==}, a)

def ao_has(+Z: List<&2, T.Fact>, mf: Maybe<&2, T.Fact>, +x: T.Fact, e: {F.has(Z, x) == True{} : Bool}) -> {F.has(F.add_optional(Z, mf), x) == True{} : Bool}:
  match mf:
    case None{}:
      e
    case Some{+f}:
      H.put_mono(Z, f, x, e)

def ni_link(+xs: List<&2, T.Fact>, +r: Nat, +ow: Maybe<&2, Nat>, +ex: Maybe<&2, Nat>, a: {NL.NI(xs) == True{} : Bool}) -> {NL.NI(F.add_optional(F.add_optional(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), R.creator_fact(A.next_id(xs), ow)), R.expiry_fact(A.next_id(xs), ex))) == True{} : Bool}:
  +ge = NL3.nid_has(F.add_optional(F.add_optional(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), R.creator_fact(A.next_id(xs), ow)), R.expiry_fact(A.next_id(xs), ex)), A.next_id(xs), ao_has(F.add_optional(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), R.creator_fact(A.next_id(xs), ow)), R.expiry_fact(A.next_id(xs), ex), T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, ao_has(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), R.creator_fact(A.next_id(xs), ow), T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, H.put_mono(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, H.put_self(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n})))))
  le(A.next_id(F.add_optional(F.add_optional(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), R.creator_fact(A.next_id(xs), ow)), R.expiry_fact(A.next_id(xs), ex))), F.add_optional(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), R.creator_fact(A.next_id(xs), ow)), A.next_id(xs), ex, lc(A.next_id(F.add_optional(F.add_optional(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), R.creator_fact(A.next_id(xs), ow)), R.expiry_fact(A.next_id(xs), ex))), F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), A.next_id(xs), ow, ni_pp(xs, T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}, A.next_id(F.add_optional(F.add_optional(F.put(F.put(xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), R.creator_fact(A.next_id(xs), ow)), R.expiry_fact(A.next_id(xs), ex))), ge, {==}, a)))
