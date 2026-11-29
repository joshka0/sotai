import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/users.bend as Users
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./has.bend as H
import ./proj.bend as P
import ./inv-groups-del.bend as GD
import ./inv-users.bend as U

def kshape(a1: Bool, a2: Bool, a3: Bool) -> {Bool.not((a1 && True{}) || (a2 && False{}) || (a3 && False{}) || False{}) == Bool.not(a1) : Bool}:
  match a1 a2 a3:
    case True{} _ _:
      {==}
    case False{} True{} True{}:
      {==}
    case False{} True{} False{}:
      {==}
    case False{} False{} True{}:
      {==}
    case False{} False{} False{}:
      {==}

def comm_k(+codes: List<&2, Nat>, +h: T.Fact, -D: List<&2, T.Fact>, -DR: List<&2, T.Fact>, ih: {P.proj(codes, D) == DR : List<&2, T.Fact>}, ein: {P.in_fact(codes, h) == True{} : Bool}, K: Bool, c: Bool, ek: {K == Bool.not(c) : Bool}) -> {P.proj(codes, List.filter.put(T.Fact, h, D, K)) == List.filter.put(T.Fact, h, DR, Bool.not(c)) : List<&2, T.Fact>}:
  match K c:
    case True{} False{}:
      %Equal.sym(Bool, P.in_fact(codes, h), True{}, ein) : {List.filter.put(T.Fact, h, P.proj(codes, D), _) == h <> DR : List<&2, T.Fact>}
      %ih : {h <> P.proj(codes, D) == h <> _ : List<&2, T.Fact>}
      {==}
    case False{} True{}:
      ih
    case True{} True{}:
      L.absurd({P.proj(codes, List.filter.put(T.Fact, h, D, True{})) == List.filter.put(T.Fact, h, DR, False{}) : List<&2, T.Fact>}, ek)
    case False{} False{}:
      L.absurd_ft({P.proj(codes, D) == h <> DR : List<&2, T.Fact>}, ek)

def comm_out2(+codes: List<&2, Nat>, +h: T.Fact, -D: List<&2, T.Fact>, -DR: List<&2, T.Fact>, ih: {P.proj(codes, D) == DR : List<&2, T.Fact>}, ein: {P.in_fact(codes, h) == False{} : Bool}, K: Bool) -> {P.proj(codes, List.filter.put(T.Fact, h, D, K)) == DR : List<&2, T.Fact>}:
  match K:
    case True{}:
      %Equal.sym(Bool, P.in_fact(codes, h), False{}, ein) : {List.filter.put(T.Fact, h, P.proj(codes, D), _) == DR : List<&2, T.Fact>}
      ih
    case False{}:
      ih

# User deletion acts on the user projection as an object filter.
def comm_prune(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +v: Nat) -> {P.proj(U.ucodes(), Users.prune(scan, xs, v)) == GD.drop_obj(P.proj(U.ucodes(), scan), v) : List<&2, T.Fact>}:
  match scan:
    case Nil{}:
      {==}
    case h <> +rest:
      match h:
        case T.Fact{r, +o, +w, +k}:
          match r:
            case T.KnownUser{}:
              comm_k(U.ucodes(), T.Fact{T.KnownUser{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.KnownUser{}, o, w, k}), Nat.is_eq(o, v), kshape(Nat.is_eq(o, v), Nat.is_eq(w, v), Users.owned(xs, o, v)))
            case T.Active{}:
              comm_out2(U.ucodes(), T.Fact{T.Active{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.Active{}, o, w, k}))
            case T.Admin{}:
              comm_out2(U.ucodes(), T.Fact{T.Admin{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.Admin{}, o, w, k}))
            case T.CreatorUser{}:
              comm_out2(U.ucodes(), T.Fact{T.CreatorUser{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.CreatorUser{}, o, w, k}))
            case T.CreatorGroup{}:
              comm_out2(U.ucodes(), T.Fact{T.CreatorGroup{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.CreatorGroup{}, o, w, k}))
            case T.LocalGroup{}:
              comm_out2(U.ucodes(), T.Fact{T.LocalGroup{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.LocalGroup{}, o, w, k}))
            case T.SyncedGroup{}:
              comm_out2(U.ucodes(), T.Fact{T.SyncedGroup{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.SyncedGroup{}, o, w, k}))
            case T.MemberUser{}:
              comm_out2(U.ucodes(), T.Fact{T.MemberUser{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.MemberUser{}, o, w, k}))
            case T.MemberGroup{}:
              comm_out2(U.ucodes(), T.Fact{T.MemberGroup{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.MemberGroup{}, o, w, k}))
            case T.GroupManager{}:
              comm_out2(U.ucodes(), T.Fact{T.GroupManager{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.GroupManager{}, o, w, k}))
            case T.Space{}:
              comm_out2(U.ucodes(), T.Fact{T.Space{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.Space{}, o, w, k}))
            case T.Folder{}:
              comm_out2(U.ucodes(), T.Fact{T.Folder{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.Folder{}, o, w, k}))
            case T.Page{}:
              comm_out2(U.ucodes(), T.Fact{T.Page{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.Page{}, o, w, k}))
            case T.Tombstone{}:
              comm_out2(U.ucodes(), T.Fact{T.Tombstone{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.Tombstone{}, o, w, k}))
            case T.GrantUser{}:
              comm_out2(U.ucodes(), T.Fact{T.GrantUser{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.GrantUser{}, o, w, k}))
            case T.GrantGroup{}:
              comm_out2(U.ucodes(), T.Fact{T.GrantGroup{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.GrantGroup{}, o, w, k}))
            case T.Restricted{}:
              comm_out2(U.ucodes(), T.Fact{T.Restricted{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.Restricted{}, o, w, k}))
            case T.Published{}:
              comm_out2(U.ucodes(), T.Fact{T.Published{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.Published{}, o, w, k}))
            case T.AgentOwner{}:
              comm_out2(U.ucodes(), T.Fact{T.AgentOwner{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.AgentOwner{}, o, w, k}))
            case T.AgentMaximum{}:
              comm_out2(U.ucodes(), T.Fact{T.AgentMaximum{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.AgentMaximum{}, o, w, k}))
            case T.AgentScope{}:
              comm_out2(U.ucodes(), T.Fact{T.AgentScope{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.AgentScope{}, o, w, k}))
            case T.AgentBounded{}:
              comm_out2(U.ucodes(), T.Fact{T.AgentBounded{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.AgentBounded{}, o, w, k}))
            case T.AgentRevoked{}:
              comm_out2(U.ucodes(), T.Fact{T.AgentRevoked{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.AgentRevoked{}, o, w, k}))
            case T.LinkTarget{}:
              comm_out2(U.ucodes(), T.Fact{T.LinkTarget{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.LinkTarget{}, o, w, k}))
            case T.LinkCreator{}:
              comm_out2(U.ucodes(), T.Fact{T.LinkCreator{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.LinkCreator{}, o, w, k}))
            case T.LinkExpiry{}:
              comm_out2(U.ucodes(), T.Fact{T.LinkExpiry{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.LinkExpiry{}, o, w, k}))
            case T.LinkRevoked{}:
              comm_out2(U.ucodes(), T.Fact{T.LinkRevoked{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.LinkRevoked{}, o, w, k}))
            case T.FolderCreator{}:
              comm_out2(U.ucodes(), T.Fact{T.FolderCreator{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.FolderCreator{}, o, w, k}))
            case T.GrantAgent{}:
              comm_out2(U.ucodes(), T.Fact{T.GrantAgent{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.GrantAgent{}, o, w, k}))
            case T.RestrictGrant{}:
              comm_out2(U.ucodes(), T.Fact{T.RestrictGrant{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.RestrictGrant{}, o, w, k}))
            case T.UsedId{}:
              comm_out2(U.ucodes(), T.Fact{T.UsedId{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.UsedId{}, o, w, k}))
            case T.SyncedUser{}:
              comm_k(U.ucodes(), T.Fact{T.SyncedUser{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.SyncedUser{}, o, w, k}), Nat.is_eq(o, v), kshape(Nat.is_eq(o, v), Nat.is_eq(w, v), Users.owned(xs, o, v)))
            case T.GroupDeleted{}:
              comm_out2(U.ucodes(), T.Fact{T.GroupDeleted{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.GroupDeleted{}, o, w, k}))
            case T.SyncDisabled{}:
              comm_out2(U.ucodes(), T.Fact{T.SyncDisabled{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.SyncDisabled{}, o, w, k}))
            case T.LocalDisabled{}:
              comm_out2(U.ucodes(), T.Fact{T.LocalDisabled{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.LocalDisabled{}, o, w, k}))
            case T.UserDeleted{}:
              comm_out2(U.ucodes(), T.Fact{T.UserDeleted{}, o, w, k}, Users.prune(rest, xs, v), GD.drop_obj(P.proj(U.ucodes(), rest), v), comm_prune(rest, xs, v), {==}, Users.keep(xs, v, T.Fact{T.UserDeleted{}, o, w, k}))

def au_step(K: Bool, -h: T.Fact, -D: List<&2, T.Fact>, e1: {U.uok(h) == True{} : Bool}, e2: {U.allu(D) == True{} : Bool}) -> {U.allu(List.filter.put(T.Fact, h, D, K)) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(U.uok(h), U.allu(D), e1, e2)
    case False{}:
      e2

def allu_drop(xs: List<&2, T.Fact>, +v: Nat, e: {U.allu(xs) == True{} : Bool}) -> {U.allu(GD.drop_obj(xs, v)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      au_step(GD.keep_obj(v, h), h, GD.drop_obj(t, v), L.and_l(U.uok(h), U.allu(t), e2), allu_drop(t, v, L.and_r(U.uok(h), U.allu(t), e2)))

def ucl_shape(nl: Bool, hl: Bool, k: Bool, e: {nl || hl == True{} : Bool}, ek: {k == True{} : Bool}) -> {nl || (hl && k) == True{} : Bool}:
  match nl hl k:
    case True{} _ _:
      {==}
    case False{} True{} True{}:
      {==}
    case False{} True{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, ek)
    case False{} False{} _:
      L.absurd_ft({False{} || (False{} && k) == True{} : Bool}, e)

def ucl_drop(h: T.Fact, +L0: List<&2, T.Fact>, +v: Nat, e: {U.uclause(h, L0) == True{} : Bool}, k: {GD.keep_obj(v, h) == True{} : Bool}) -> {U.uclause(h, GD.drop_obj(L0, v)) == True{} : Bool}:
  match h:
    case T.Fact{+r, +o, s, w}:
      %Equal.sym(Bool, F.has(GD.drop_obj(L0, v), T.Fact{T.KnownUser{}, o, 0n, 0n}), F.has(L0, T.Fact{T.KnownUser{}, o, 0n, 0n}) && GD.keep_obj(v, T.Fact{T.KnownUser{}, o, 0n, 0n}), GD.has_drop_obj(L0, v, T.Fact{T.KnownUser{}, o, 0n, 0n})) : {Bool.not(F.same_relation(r, T.SyncedUser{})) || _ == True{} : Bool}
      ucl_shape(Bool.not(F.same_relation(r, T.SyncedUser{})), F.has(L0, T.Fact{T.KnownUser{}, o, 0n, 0n}), Bool.not(Nat.is_eq(o, v)), e, k)

def ux_step(K: Bool, -h: T.Fact, -D: List<&2, T.Fact>, -DL: List<&2, T.Fact>, e1: {K == True{} : Bool} -> {U.uclause(h, DL) == True{} : Bool}, e2: {U.uex(D, DL) == True{} : Bool}) -> {U.uex(List.filter.put(T.Fact, h, D, K), DL) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(U.uclause(h, DL), U.uex(D, DL), e1({==}), e2)
    case False{}:
      e2

def uex_drop(xs: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +v: Nat, e: {U.uex(xs, L0) == True{} : Bool}) -> {U.uex(GD.drop_obj(xs, v), GD.drop_obj(L0, v)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      ux_step(GD.keep_obj(v, h), h, GD.drop_obj(t, v), GD.drop_obj(L0, v), kk => ucl_drop(h, L0, v, L.and_l(U.uclause(h, L0), U.uex(t, L0), e2), kk), uex_drop(t, L0, v, L.and_r(U.uclause(h, L0), U.uex(t, L0), e2)))
