import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/mutations.bend as M
import ../kernel/users.bend as Users
import ../kernel/replay.bend as R
import ./logic.bend as L
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./revoke-audit.bend as RA

def kdg(-a: Bool, -b: Bool, -c: Bool, -d: Bool, -ee: Bool, -f: Bool, -gg: Bool, -x: Bool, -y: Bool, e0: {a == False{} : Bool}, e1: {b == False{} : Bool}, e2: {c == False{} : Bool}, e3: {d == False{} : Bool}, e4: {ee == False{} : Bool}, e5: {f == False{} : Bool}, e6: {gg == False{} : Bool}) -> {Bool.not(((a || b || c || d || ee || f) && x) || ((gg || f) && y)) == True{} : Bool}:
  %Equal.sym(Bool, a, False{}, e0) : {Bool.not(((_ || b || c || d || ee || f) && x) || ((gg || f) && y)) == True{} : Bool}
  %Equal.sym(Bool, b, False{}, e1) : {Bool.not(((False{} || _ || c || d || ee || f) && x) || ((gg || f) && y)) == True{} : Bool}
  %Equal.sym(Bool, c, False{}, e2) : {Bool.not(((False{} || False{} || _ || d || ee || f) && x) || ((gg || f) && y)) == True{} : Bool}
  %Equal.sym(Bool, d, False{}, e3) : {Bool.not(((False{} || False{} || False{} || _ || ee || f) && x) || ((gg || f) && y)) == True{} : Bool}
  %Equal.sym(Bool, ee, False{}, e4) : {Bool.not(((False{} || False{} || False{} || False{} || _ || f) && x) || ((gg || f) && y)) == True{} : Bool}
  %Equal.sym(Bool, f, False{}, e5) : {Bool.not(((False{} || False{} || False{} || False{} || False{} || _) && x) || ((gg || _) && y)) == True{} : Bool}
  %Equal.sym(Bool, gg, False{}, e6) : {Bool.not(((False{} || False{} || False{} || False{} || False{} || False{}) && x) || ((_ || False{}) && y)) == True{} : Bool}
  {==}

def keep_dg(+g: Nat, +h: T.Fact) -> Bool:
  match h:
    case T.Fact{r, o, u, v}:
      Bool.not(((F.same_relation(r, T.LocalGroup{}) || F.same_relation(r, T.SyncedGroup{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.CreatorGroup{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{})) && Nat.is_eq(o, g)) || ((F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.MemberGroup{})) && Nat.is_eq(u, g)))

def link_dg(+codes: List<&2, Nat>, h: T.Fact, +g: Nat, e0: {P.in_fact(codes, h) == True{} : Bool}, +n5: {Sub.nat_member(codes, 5n) == False{} : Bool}, +n6: {Sub.nat_member(codes, 6n) == False{} : Bool}, +n9: {Sub.nat_member(codes, 9n) == False{} : Bool}, +n4: {Sub.nat_member(codes, 4n) == False{} : Bool}, +n7: {Sub.nat_member(codes, 7n) == False{} : Bool}, +n8: {Sub.nat_member(codes, 8n) == False{} : Bool}, +n15: {Sub.nat_member(codes, 15n) == False{} : Bool}) -> {keep_dg(g, h) == True{} : Bool}:
  match h:
    case T.Fact{+r, +o, +u, +v}:
      +e = e0
      kdg(F.same_relation(r, T.LocalGroup{}), F.same_relation(r, T.SyncedGroup{}), F.same_relation(r, T.GroupManager{}), F.same_relation(r, T.CreatorGroup{}), F.same_relation(r, T.MemberUser{}), F.same_relation(r, T.MemberGroup{}), F.same_relation(r, T.GrantGroup{}), Nat.is_eq(o, g), Nat.is_eq(u, g), P.out_ne(codes, r, T.LocalGroup{}, e, n5), P.out_ne(codes, r, T.SyncedGroup{}, e, n6), P.out_ne(codes, r, T.GroupManager{}, e, n9), P.out_ne(codes, r, T.CreatorGroup{}, e, n4), P.out_ne(codes, r, T.MemberUser{}, e, n7), P.out_ne(codes, r, T.MemberGroup{}, e, n8), P.out_ne(codes, r, T.GrantGroup{}, e, n15))

def proj_delete_group(+codes: List<&2, Nat>, xs: List<&2, T.Fact>, +g: Nat, +n5: {Sub.nat_member(codes, 5n) == False{} : Bool}, +n6: {Sub.nat_member(codes, 6n) == False{} : Bool}, +n9: {Sub.nat_member(codes, 9n) == False{} : Bool}, +n4: {Sub.nat_member(codes, 4n) == False{} : Bool}, +n7: {Sub.nat_member(codes, 7n) == False{} : Bool}, +n8: {Sub.nat_member(codes, 8n) == False{} : Bool}, +n15: {Sub.nat_member(codes, 15n) == False{} : Bool}, +n31: {Sub.nat_member(codes, 31n) == False{} : Bool}) -> {P.proj(codes, M.delete_group(xs, g)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match xs:
    case Nil{}:
      %Equal.sym(Bool, Sub.nat_member(codes, 31n), False{}, n31) : {List.filter.put(T.Fact, T.Fact{T.GroupDeleted{}, g, 0n, 0n}, Nil{}, _) == Nil{} : List<&2, T.Fact>}
      {==}
    case T.Fact{+r, +o, +u, +v} <> +rest:
      P.pf_step(codes, T.Fact{r, o, u, v}, M.delete_group(rest, g), rest, keep_dg(g, T.Fact{r, o, u, v}), P.in_fact(codes, T.Fact{r, o, u, v}), {==}, e => link_dg(codes, T.Fact{r, o, u, v}, g, e, n5, n6, n9, n4, n7, n8, n15), proj_delete_group(codes, rest, g, n5, n6, n9, n4, n7, n8, n15, n31))

def proj_add_mem(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +g: Nat, who: T.Subject, +n7: {Sub.nat_member(codes, 7n) == False{} : Bool}, +n8: {Sub.nat_member(codes, 8n) == False{} : Bool}) -> {P.proj(codes, F.add_optional(xs, R.membership_fact(g, who))) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match who:
    case T.User{+u}:
      P.proj_put_out(codes, xs, T.Fact{T.MemberUser{}, g, u, 0n}, n7)
    case T.Group{+h}:
      P.proj_put_out(codes, xs, T.Fact{T.MemberGroup{}, g, h, 0n}, n8)
    case T.Agent{a}:
      {==}
    case T.Anonymous{}:
      {==}

def proj_rem_mem(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +g: Nat, who: T.Subject, +n7: {Sub.nat_member(codes, 7n) == False{} : Bool}, +n8: {Sub.nat_member(codes, 8n) == False{} : Bool}) -> {P.proj(codes, F.remove_optional(xs, R.membership_fact(g, who))) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match who:
    case T.User{+u}:
      P.proj_remove_out(codes, xs, T.Fact{T.MemberUser{}, g, u, 0n}, n7)
    case T.Group{+h}:
      P.proj_remove_out(codes, xs, T.Fact{T.MemberGroup{}, g, h, 0n}, n8)
    case T.Agent{a}:
      {==}
    case T.Anonymous{}:
      {==}

def proj_members(+codes: List<&2, Nat>, entries: List<&2, T.Subject>, +xs: List<&2, T.Fact>, +g: Nat, +n7: {Sub.nat_member(codes, 7n) == False{} : Bool}, +n8: {Sub.nat_member(codes, 8n) == False{} : Bool}) -> {P.proj(codes, R.members(entries, xs, g)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match entries:
    case Nil{}:
      {==}
    case +h <> +rest:
      PG.tr(P.proj(codes, R.members(rest, F.add_optional(xs, R.membership_fact(g, h)), g)), P.proj(codes, F.add_optional(xs, R.membership_fact(g, h))), P.proj(codes, xs), proj_members(codes, rest, F.add_optional(xs, R.membership_fact(g, h)), g, n7, n8), proj_add_mem(codes, xs, g, h, n7, n8))

def proj_set_members(+codes: List<&2, Nat>, +entries: List<&2, T.Subject>, +xs: List<&2, T.Fact>, +g: Nat, +n7: {Sub.nat_member(codes, 7n) == False{} : Bool}, +n8: {Sub.nat_member(codes, 8n) == False{} : Bool}) -> {P.proj(codes, R.members(entries, M.group_edges(xs, g), g)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  PG.tr(P.proj(codes, R.members(entries, M.group_edges(xs, g), g)), P.proj(codes, M.group_edges(xs, g)), P.proj(codes, xs), proj_members(codes, entries, M.group_edges(xs, g), g, n7, n8), PG.tr(P.proj(codes, M.group_edges(xs, g)), P.proj(codes, F.drop_field(xs, T.MemberUser{}, g)), P.proj(codes, xs), P.proj_drop_field_out(codes, F.drop_field(xs, T.MemberUser{}, g), T.MemberGroup{}, g, n8), P.proj_drop_field_out(codes, xs, T.MemberUser{}, g, n7)))

def proj_creator(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, who: T.Subject, add: Bool, +n3: {Sub.nat_member(codes, 3n) == False{} : Bool}, +n4: {Sub.nat_member(codes, 4n) == False{} : Bool}) -> {P.proj(codes, Bool.pick(List<&2, T.Fact>, add, F.add_optional(xs, R.creator_permission(who)), F.remove_optional(xs, R.creator_permission(who)))) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match who add:
    case T.User{+u} True{}:
      P.proj_put_out(codes, xs, T.Fact{T.CreatorUser{}, u, 0n, 0n}, n3)
    case T.User{+u} False{}:
      P.proj_remove_out(codes, xs, T.Fact{T.CreatorUser{}, u, 0n, 0n}, n3)
    case T.Group{+h} True{}:
      P.proj_put_out(codes, xs, T.Fact{T.CreatorGroup{}, h, 0n, 0n}, n4)
    case T.Group{+h} False{}:
      P.proj_remove_out(codes, xs, T.Fact{T.CreatorGroup{}, h, 0n, 0n}, n4)
    case T.Agent{a} True{}:
      {==}
    case T.Agent{a} False{}:
      {==}
    case T.Anonymous{} True{}:
      {==}
    case T.Anonymous{} False{}:
      {==}

