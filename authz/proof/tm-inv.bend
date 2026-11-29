import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./nat.bend as N

# Some member edge names x as its child group.
def es(xs: List<&2, T.Fact>, +x: Nat) -> Bool:
  match xs:
    case Nil{}:
      False{}
    case T.Fact{+r, o, +s, v} <> t:
      (Nat.is_eq(F.relation_code(r), 8n) && Nat.is_eq(x, s)) || es(t, x)

def alles(zs: List<&2, Nat>, +xs: List<&2, T.Fact>) -> Bool:
  match zs:
    case Nil{}:
      True{}
    case +z <> t:
      es(xs, z) && alles(t, xs)

def allns(zs: List<&2, Nat>, +S: List<&2, Nat>) -> Bool:
  match zs:
    case Nil{}:
      True{}
    case +z <> t:
      Bool.not(Sub.nat_member(S, z)) && allns(t, S)

def allnh(zs: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat) -> Bool:
  match zs:
    case Nil{}:
      True{}
    case +z <> t:
      Bool.not(Sub.group_hit(xs, z, u, True{})) && allnh(t, xs, u)

# Every listed id is seen or waiting in the frontier.
def sub(cs: List<&2, Nat>, +A: List<&2, Nat>, +B: List<&2, Nat>) -> Bool:
  match cs:
    case Nil{}:
      True{}
    case +c <> t:
      (Sub.nat_member(A, c) || Sub.nat_member(B, c)) && sub(t, A, B)

# The children of every scanned group are seen or waiting.
def closed(scan: List<&2, Nat>, +xs: List<&2, T.Fact>, +A: List<&2, Nat>, +B: List<&2, Nat>) -> Bool:
  match scan:
    case Nil{}:
      True{}
    case +z <> t:
      sub(Sub.group_children(Sub.member_edges(xs, z)), A, B) && closed(t, xs, A, B)


def at_nh(b: Bool, +h: Nat, +t: List<&2, Nat>, +x: Nat, +xs: List<&2, T.Fact>, +u: Nat, eb: {Nat.is_eq(h, x) == b : Bool}, a: {Bool.not(Sub.group_hit(xs, h, u, True{})) && allnh(t, xs, u) == True{} : Bool}, m: {b || Sub.nat_member(t, x) == True{} : Bool}, ih: {allnh(t, xs, u) == True{} : Bool} -> {Sub.nat_member(t, x) == True{} : Bool} -> {Bool.not(Sub.group_hit(xs, x, u, True{})) == True{} : Bool}) -> {Bool.not(Sub.group_hit(xs, x, u, True{})) == True{} : Bool}:
  match b:
    case True{}:
      %N.eq_of_is_eq(h, x, eb) : {Bool.not(Sub.group_hit(xs, _, u, True{})) == True{} : Bool}
      L.and_l(Bool.not(Sub.group_hit(xs, h, u, True{})), allnh(t, xs, u), a)
    case False{}:
      ih(L.and_r(Bool.not(Sub.group_hit(xs, h, u, True{})), allnh(t, xs, u), a), m)

def g_nh(zs: List<&2, Nat>, +x: Nat, +xs: List<&2, T.Fact>, +u: Nat, a: {allnh(zs, xs, u) == True{} : Bool}, m: {Sub.nat_member(zs, x) == True{} : Bool}) -> {Bool.not(Sub.group_hit(xs, x, u, True{})) == True{} : Bool}:
  match zs:
    case Nil{}:
      L.absurd_ft({Bool.not(Sub.group_hit(xs, x, u, True{})) == True{} : Bool}, m)
    case +h <> +t:
      at_nh(Nat.is_eq(h, x), h, t, x, xs, u, {==}, a, m, y => w => g_nh(t, x, xs, u, y, w))


def at_cl(b: Bool, +h: Nat, +t: List<&2, Nat>, +x: Nat, +xs: List<&2, T.Fact>, +A: List<&2, Nat>, +B: List<&2, Nat>, eb: {Nat.is_eq(h, x) == b : Bool}, a: {sub(Sub.group_children(Sub.member_edges(xs, h)), A, B) && closed(t, xs, A, B) == True{} : Bool}, m: {b || Sub.nat_member(t, x) == True{} : Bool}, ih: {closed(t, xs, A, B) == True{} : Bool} -> {Sub.nat_member(t, x) == True{} : Bool} -> {sub(Sub.group_children(Sub.member_edges(xs, x)), A, B) == True{} : Bool}) -> {sub(Sub.group_children(Sub.member_edges(xs, x)), A, B) == True{} : Bool}:
  match b:
    case True{}:
      %N.eq_of_is_eq(h, x, eb) : {sub(Sub.group_children(Sub.member_edges(xs, _)), A, B) == True{} : Bool}
      L.and_l(sub(Sub.group_children(Sub.member_edges(xs, h)), A, B), closed(t, xs, A, B), a)
    case False{}:
      ih(L.and_r(sub(Sub.group_children(Sub.member_edges(xs, h)), A, B), closed(t, xs, A, B), a), m)

def g_cl(zs: List<&2, Nat>, +x: Nat, +xs: List<&2, T.Fact>, +A: List<&2, Nat>, +B: List<&2, Nat>, a: {closed(zs, xs, A, B) == True{} : Bool}, m: {Sub.nat_member(zs, x) == True{} : Bool}) -> {sub(Sub.group_children(Sub.member_edges(xs, x)), A, B) == True{} : Bool}:
  match zs:
    case Nil{}:
      L.absurd_ft({sub(Sub.group_children(Sub.member_edges(xs, x)), A, B) == True{} : Bool}, m)
    case +h <> +t:
      at_cl(Nat.is_eq(h, x), h, t, x, xs, A, B, {==}, a, m, y => w => g_cl(t, x, xs, A, B, y, w))


def at_sb(b: Bool, +h: Nat, +t: List<&2, Nat>, +x: Nat, +A: List<&2, Nat>, +B: List<&2, Nat>, eb: {Nat.is_eq(h, x) == b : Bool}, a: {(Sub.nat_member(A, h) || Sub.nat_member(B, h)) && sub(t, A, B) == True{} : Bool}, m: {b || Sub.nat_member(t, x) == True{} : Bool}, ih: {sub(t, A, B) == True{} : Bool} -> {Sub.nat_member(t, x) == True{} : Bool} -> {(Sub.nat_member(A, x) || Sub.nat_member(B, x)) == True{} : Bool}) -> {(Sub.nat_member(A, x) || Sub.nat_member(B, x)) == True{} : Bool}:
  match b:
    case True{}:
      %N.eq_of_is_eq(h, x, eb) : {(Sub.nat_member(A, _) || Sub.nat_member(B, _)) == True{} : Bool}
      L.and_l((Sub.nat_member(A, h) || Sub.nat_member(B, h)), sub(t, A, B), a)
    case False{}:
      ih(L.and_r((Sub.nat_member(A, h) || Sub.nat_member(B, h)), sub(t, A, B), a), m)

def g_sb(zs: List<&2, Nat>, +x: Nat, +A: List<&2, Nat>, +B: List<&2, Nat>, a: {sub(zs, A, B) == True{} : Bool}, m: {Sub.nat_member(zs, x) == True{} : Bool}) -> {(Sub.nat_member(A, x) || Sub.nat_member(B, x)) == True{} : Bool}:
  match zs:
    case Nil{}:
      L.absurd_ft({(Sub.nat_member(A, x) || Sub.nat_member(B, x)) == True{} : Bool}, m)
    case +h <> +t:
      at_sb(Nat.is_eq(h, x), h, t, x, A, B, {==}, a, m, y => w => g_sb(t, x, A, B, y, w))
