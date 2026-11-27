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

def us_tail(x1: Bool, x2: Bool, x3: Bool, -x4: Bool) -> {Bool.not((x1 && False{}) || (x2 && False{}) || (x3 && False{}) || (False{} && x4)) == True{} : Bool}:
  match x1 x2 x3:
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

def kus(-k0: Bool, -k1: Bool, -k2: Bool, -k3: Bool, -k4: Bool, -k5: Bool, -k6: Bool, -k7: Bool, -k8: Bool, -k9: Bool, -k10: Bool, -k11: Bool, -k12: Bool, -k13: Bool, -k14: Bool, -k15: Bool, +x1: Bool, +x2: Bool, +x3: Bool, -x4: Bool, e0: {k0 == False{} : Bool}, e1: {k1 == False{} : Bool}, e2: {k2 == False{} : Bool}, e3: {k3 == False{} : Bool}, e4: {k4 == False{} : Bool}, e5: {k5 == False{} : Bool}, e6: {k6 == False{} : Bool}, e7: {k7 == False{} : Bool}, e8: {k8 == False{} : Bool}, e9: {k9 == False{} : Bool}, e10: {k10 == False{} : Bool}, e11: {k11 == False{} : Bool}, e12: {k12 == False{} : Bool}, e13: {k13 == False{} : Bool}, e14: {k14 == False{} : Bool}, e15: {k15 == False{} : Bool}) -> {Bool.not((x1 && (k0 || k1 || k2 || k3 || k4 || k5 || k6)) || (x2 && (k7 || k8 || k9 || k10)) || (x3 && (k11 || k12 || k13 || k14)) || (k15 && x4)) == True{} : Bool}:
  %Equal.sym(Bool, k0, False{}, e0) : {Bool.not((x1 && (_ || k1 || k2 || k3 || k4 || k5 || k6)) || (x2 && (k7 || k8 || k9 || k10)) || (x3 && (k11 || k12 || k13 || k14)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k1, False{}, e1) : {Bool.not((x1 && (False{} || _ || k2 || k3 || k4 || k5 || k6)) || (x2 && (k7 || k8 || k9 || k10)) || (x3 && (k11 || k12 || k13 || k14)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k2, False{}, e2) : {Bool.not((x1 && (False{} || False{} || _ || k3 || k4 || k5 || k6)) || (x2 && (k7 || k8 || k9 || k10)) || (x3 && (k11 || k12 || k13 || k14)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k3, False{}, e3) : {Bool.not((x1 && (False{} || False{} || False{} || _ || k4 || k5 || k6)) || (x2 && (k7 || k8 || k9 || k10)) || (x3 && (k11 || k12 || k13 || k14)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k4, False{}, e4) : {Bool.not((x1 && (False{} || False{} || False{} || False{} || _ || k5 || k6)) || (x2 && (k7 || k8 || k9 || k10)) || (x3 && (k11 || k12 || k13 || k14)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k5, False{}, e5) : {Bool.not((x1 && (False{} || False{} || False{} || False{} || False{} || _ || k6)) || (x2 && (k7 || k8 || k9 || k10)) || (x3 && (k11 || k12 || k13 || k14)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k6, False{}, e6) : {Bool.not((x1 && (False{} || False{} || False{} || False{} || False{} || False{} || _)) || (x2 && (k7 || k8 || k9 || k10)) || (x3 && (k11 || k12 || k13 || k14)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k7, False{}, e7) : {Bool.not((x1 && (False{} || False{} || False{} || False{} || False{} || False{} || False{})) || (x2 && (_ || k8 || k9 || k10)) || (x3 && (k11 || k12 || k13 || k14)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k8, False{}, e8) : {Bool.not((x1 && (False{} || False{} || False{} || False{} || False{} || False{} || False{})) || (x2 && (False{} || _ || k9 || k10)) || (x3 && (k11 || k12 || k13 || k14)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k9, False{}, e9) : {Bool.not((x1 && (False{} || False{} || False{} || False{} || False{} || False{} || False{})) || (x2 && (False{} || False{} || _ || k10)) || (x3 && (k11 || k12 || k13 || k14)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k10, False{}, e10) : {Bool.not((x1 && (False{} || False{} || False{} || False{} || False{} || False{} || False{})) || (x2 && (False{} || False{} || False{} || _)) || (x3 && (k11 || k12 || k13 || k14)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k11, False{}, e11) : {Bool.not((x1 && (False{} || False{} || False{} || False{} || False{} || False{} || False{})) || (x2 && (False{} || False{} || False{} || False{})) || (x3 && (_ || k12 || k13 || k14)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k12, False{}, e12) : {Bool.not((x1 && (False{} || False{} || False{} || False{} || False{} || False{} || False{})) || (x2 && (False{} || False{} || False{} || False{})) || (x3 && (False{} || _ || k13 || k14)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k13, False{}, e13) : {Bool.not((x1 && (False{} || False{} || False{} || False{} || False{} || False{} || False{})) || (x2 && (False{} || False{} || False{} || False{})) || (x3 && (False{} || False{} || _ || k14)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k14, False{}, e14) : {Bool.not((x1 && (False{} || False{} || False{} || False{} || False{} || False{} || False{})) || (x2 && (False{} || False{} || False{} || False{})) || (x3 && (False{} || False{} || False{} || _)) || (k15 && x4)) == True{} : Bool}
  %Equal.sym(Bool, k15, False{}, e15) : {Bool.not((x1 && (False{} || False{} || False{} || False{} || False{} || False{} || False{})) || (x2 && (False{} || False{} || False{} || False{})) || (x3 && (False{} || False{} || False{} || False{})) || (_ && x4)) == True{} : Bool}
  us_tail(x1, x2, x3, x4)

def orf(b: Bool) -> {b || False{} == b : Bool}:
  match b:
    case True{}: {==}
    case False{}: {==}

def link_us(+codes: List<&2, Nat>, h: T.Fact, +xs: List<&2, T.Fact>, +u: Nat, e0: {P.in_fact(codes, h) == True{} : Bool}, +n0: {Sub.nat_member(codes, 0n) == False{} : Bool}, +n1: {Sub.nat_member(codes, 1n) == False{} : Bool}, +n2: {Sub.nat_member(codes, 2n) == False{} : Bool}, +n3: {Sub.nat_member(codes, 3n) == False{} : Bool}, +n30: {Sub.nat_member(codes, 30n) == False{} : Bool}, +n32: {Sub.nat_member(codes, 32n) == False{} : Bool}, +n33: {Sub.nat_member(codes, 33n) == False{} : Bool}, +n14: {Sub.nat_member(codes, 14n) == False{} : Bool}, +n7: {Sub.nat_member(codes, 7n) == False{} : Bool}, +n9: {Sub.nat_member(codes, 9n) == False{} : Bool}, +n28: {Sub.nat_member(codes, 28n) == False{} : Bool}, +n18: {Sub.nat_member(codes, 18n) == False{} : Bool}, +n19: {Sub.nat_member(codes, 19n) == False{} : Bool}, +n20: {Sub.nat_member(codes, 20n) == False{} : Bool}, +n21: {Sub.nat_member(codes, 21n) == False{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}, +n35: {Sub.nat_member(codes, 35n) == False{} : Bool}) -> {Users.keep(xs, u, h) == True{} : Bool}:
  match h:
    case T.Fact{+r, +o, +w, +v}:
      +e = e0
      %Equal.sym(Bool, F.same_relation(r, T.FolderCreator{}), False{}, P.out_ne(codes, r, T.FolderCreator{}, e, n35)) : {Bool.not((Nat.is_eq(o, u) && (F.same_relation(r, T.KnownUser{}) || F.same_relation(r, T.Active{}) || F.same_relation(r, T.Admin{}) || F.same_relation(r, T.CreatorUser{}) || F.same_relation(r, T.SyncedUser{}) || F.same_relation(r, T.SyncDisabled{}) || F.same_relation(r, T.LocalDisabled{}))) || (Nat.is_eq(w, u) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.RestrictGrant{}) || _)) || (Users.owned(xs, o, u) && (F.same_relation(r, T.AgentOwner{}) || F.same_relation(r, T.AgentMaximum{}) || F.same_relation(r, T.AgentScope{}) || F.same_relation(r, T.AgentBounded{}))) || (F.same_relation(r, T.GrantAgent{}) && Users.owned(xs, w, u))) == True{} : Bool}
      %Equal.sym(Bool, (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.RestrictGrant{})) || False{}, F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.RestrictGrant{}), orf(F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.RestrictGrant{}))) : {Bool.not((Nat.is_eq(o, u) && (F.same_relation(r, T.KnownUser{}) || F.same_relation(r, T.Active{}) || F.same_relation(r, T.Admin{}) || F.same_relation(r, T.CreatorUser{}) || F.same_relation(r, T.SyncedUser{}) || F.same_relation(r, T.SyncDisabled{}) || F.same_relation(r, T.LocalDisabled{}))) || (Nat.is_eq(w, u) && _) || (Users.owned(xs, o, u) && (F.same_relation(r, T.AgentOwner{}) || F.same_relation(r, T.AgentMaximum{}) || F.same_relation(r, T.AgentScope{}) || F.same_relation(r, T.AgentBounded{}))) || (F.same_relation(r, T.GrantAgent{}) && Users.owned(xs, w, u))) == True{} : Bool}
      kus(F.same_relation(r, T.KnownUser{}), F.same_relation(r, T.Active{}), F.same_relation(r, T.Admin{}), F.same_relation(r, T.CreatorUser{}), F.same_relation(r, T.SyncedUser{}), F.same_relation(r, T.SyncDisabled{}), F.same_relation(r, T.LocalDisabled{}), F.same_relation(r, T.GrantUser{}), F.same_relation(r, T.MemberUser{}), F.same_relation(r, T.GroupManager{}), F.same_relation(r, T.RestrictGrant{}), F.same_relation(r, T.AgentOwner{}), F.same_relation(r, T.AgentMaximum{}), F.same_relation(r, T.AgentScope{}), F.same_relation(r, T.AgentBounded{}), F.same_relation(r, T.GrantAgent{}), Nat.is_eq(o, u), Nat.is_eq(w, u), Users.owned(xs, o, u), Users.owned(xs, w, u), P.out_ne(codes, r, T.KnownUser{}, e, n0), P.out_ne(codes, r, T.Active{}, e, n1), P.out_ne(codes, r, T.Admin{}, e, n2), P.out_ne(codes, r, T.CreatorUser{}, e, n3), P.out_ne(codes, r, T.SyncedUser{}, e, n30), P.out_ne(codes, r, T.SyncDisabled{}, e, n32), P.out_ne(codes, r, T.LocalDisabled{}, e, n33), P.out_ne(codes, r, T.GrantUser{}, e, n14), P.out_ne(codes, r, T.MemberUser{}, e, n7), P.out_ne(codes, r, T.GroupManager{}, e, n9), P.out_ne(codes, r, T.RestrictGrant{}, e, n28), P.out_ne(codes, r, T.AgentOwner{}, e, n18), P.out_ne(codes, r, T.AgentMaximum{}, e, n19), P.out_ne(codes, r, T.AgentScope{}, e, n20), P.out_ne(codes, r, T.AgentBounded{}, e, n21), P.out_ne(codes, r, T.GrantAgent{}, e, n27))

def proj_prune(+codes: List<&2, Nat>, scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +n0: {Sub.nat_member(codes, 0n) == False{} : Bool}, +n1: {Sub.nat_member(codes, 1n) == False{} : Bool}, +n2: {Sub.nat_member(codes, 2n) == False{} : Bool}, +n3: {Sub.nat_member(codes, 3n) == False{} : Bool}, +n30: {Sub.nat_member(codes, 30n) == False{} : Bool}, +n32: {Sub.nat_member(codes, 32n) == False{} : Bool}, +n33: {Sub.nat_member(codes, 33n) == False{} : Bool}, +n14: {Sub.nat_member(codes, 14n) == False{} : Bool}, +n7: {Sub.nat_member(codes, 7n) == False{} : Bool}, +n9: {Sub.nat_member(codes, 9n) == False{} : Bool}, +n28: {Sub.nat_member(codes, 28n) == False{} : Bool}, +n18: {Sub.nat_member(codes, 18n) == False{} : Bool}, +n19: {Sub.nat_member(codes, 19n) == False{} : Bool}, +n20: {Sub.nat_member(codes, 20n) == False{} : Bool}, +n21: {Sub.nat_member(codes, 21n) == False{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}, +n35: {Sub.nat_member(codes, 35n) == False{} : Bool}) -> {P.proj(codes, Users.prune(scan, xs, u)) == P.proj(codes, scan) : List<&2, T.Fact>}:
  match scan:
    case Nil{}:
      {==}
    case +h <> +rest:
      P.pf_step(codes, h, Users.prune(rest, xs, u), rest, Users.keep(xs, u, h), P.in_fact(codes, h), {==}, e => link_us(codes, h, xs, u, e, n0, n1, n2, n3, n30, n32, n33, n14, n7, n9, n28, n18, n19, n20, n21, n27, n35), proj_prune(codes, rest, xs, u, n0, n1, n2, n3, n30, n32, n33, n14, n7, n9, n28, n18, n19, n20, n21, n27, n35))

def proj_reserve(+codes: List<&2, Nat>, scan: List<&2, T.Fact>, +u: Nat, +acc: List<&2, T.Fact>, +n22: {Sub.nat_member(codes, 22n) == False{} : Bool}) -> {P.proj(codes, Users.reserve_agents(scan, u, acc)) == P.proj(codes, acc) : List<&2, T.Fact>}:
  match scan:
    case Nil{}:
      {==}
    case h <> +rest:
      match h:
        case T.Fact{rel, +o, +w, v}:
          match rel:
            case T.KnownUser{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.Active{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.Admin{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.CreatorUser{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.CreatorGroup{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.LocalGroup{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.SyncedGroup{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.MemberUser{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.MemberGroup{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.GroupManager{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.Space{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.Folder{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.Page{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.Tombstone{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.GrantUser{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.GrantGroup{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.Restricted{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.Published{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.AgentOwner{}:
              PG.tr(P.proj(codes, Users.reserve_agents(rest, u, Bool.pick(List<&2, T.Fact>, Nat.is_eq(w, u), F.put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), acc))), P.proj(codes, Bool.pick(List<&2, T.Fact>, Nat.is_eq(w, u), F.put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), acc)), P.proj(codes, acc), proj_reserve(codes, rest, u, Bool.pick(List<&2, T.Fact>, Nat.is_eq(w, u), F.put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), acc), n22), P.pick_proj(Nat.is_eq(w, u), codes, F.put(acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}), acc, P.proj(codes, acc), P.proj_put_out(codes, acc, T.Fact{T.AgentRevoked{}, o, 0n, 0n}, n22), {==}))
            case T.AgentMaximum{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.AgentScope{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.AgentBounded{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.AgentRevoked{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.LinkTarget{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.LinkCreator{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.LinkExpiry{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.LinkRevoked{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.FolderCreator{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.GrantAgent{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.RestrictGrant{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.UsedId{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.SyncedUser{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.GroupDeleted{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.SyncDisabled{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.LocalDisabled{}:
              proj_reserve(codes, rest, u, acc, n22)
            case T.UserDeleted{}:
              proj_reserve(codes, rest, u, acc, n22)

def proj_delete_user(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat, +n0: {Sub.nat_member(codes, 0n) == False{} : Bool}, +n1: {Sub.nat_member(codes, 1n) == False{} : Bool}, +n2: {Sub.nat_member(codes, 2n) == False{} : Bool}, +n3: {Sub.nat_member(codes, 3n) == False{} : Bool}, +n30: {Sub.nat_member(codes, 30n) == False{} : Bool}, +n32: {Sub.nat_member(codes, 32n) == False{} : Bool}, +n33: {Sub.nat_member(codes, 33n) == False{} : Bool}, +n14: {Sub.nat_member(codes, 14n) == False{} : Bool}, +n7: {Sub.nat_member(codes, 7n) == False{} : Bool}, +n9: {Sub.nat_member(codes, 9n) == False{} : Bool}, +n28: {Sub.nat_member(codes, 28n) == False{} : Bool}, +n18: {Sub.nat_member(codes, 18n) == False{} : Bool}, +n19: {Sub.nat_member(codes, 19n) == False{} : Bool}, +n20: {Sub.nat_member(codes, 20n) == False{} : Bool}, +n21: {Sub.nat_member(codes, 21n) == False{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}, +n22: {Sub.nat_member(codes, 22n) == False{} : Bool}, +n34: {Sub.nat_member(codes, 34n) == False{} : Bool}, +n35: {Sub.nat_member(codes, 35n) == False{} : Bool}) -> {P.proj(codes, Users.delete(xs, u)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  PG.tr(P.proj(codes, Users.delete(xs, u)), P.proj(codes, Users.reserve_agents(xs, u, Users.prune(xs, xs, u))), P.proj(codes, xs), P.proj_put_out(codes, Users.reserve_agents(xs, u, Users.prune(xs, xs, u)), T.Fact{T.UserDeleted{}, u, 0n, 0n}, n34), PG.tr(P.proj(codes, Users.reserve_agents(xs, u, Users.prune(xs, xs, u))), P.proj(codes, Users.prune(xs, xs, u)), P.proj(codes, xs), proj_reserve(codes, xs, u, Users.prune(xs, xs, u), n22), proj_prune(codes, xs, xs, u, n0, n1, n2, n3, n30, n32, n33, n14, n7, n9, n28, n18, n19, n20, n21, n27, n35)))
