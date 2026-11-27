import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./facts-lib.bend as FL
import ./has.bend as H
import ./proj.bend as P
import ./proj-groups.bend as PGr
import ./inv-groups.bend as G
import ./outcomes.bend as Ox

def keep_obj(+g: Nat, h: T.Fact) -> Bool:
  match h:
    case T.Fact{r, o, s, v}:
      Bool.not(Nat.is_eq(o, g))

def drop_obj(xs: List<&2, T.Fact>, +g: Nat) -> List<&2, T.Fact>:
  match xs:
    case Nil{}:
      Nil{}
    case +h <> t:
      List.filter.put(T.Fact, h, drop_obj(t, g), keep_obj(g, h))

def comm_out(+h: T.Fact, -D: List<&2, T.Fact>, -DR: List<&2, T.Fact>, ih: {P.proj(G.gcodes(), D) == DR : List<&2, T.Fact>}, ein: {P.in_fact(G.gcodes(), h) == False{} : Bool}, K: Bool) -> {P.proj(G.gcodes(), List.filter.put(T.Fact, h, D, K)) == DR : List<&2, T.Fact>}:
  match K:
    case True{}:
      %Equal.sym(Bool, P.in_fact(G.gcodes(), h), False{}, ein) : {List.filter.put(T.Fact, h, P.proj(G.gcodes(), D), _) == DR : List<&2, T.Fact>}
      ih
    case False{}:
      ih

def comm_in(+g: Nat, +o: Nat, +R: T.Relation, +u: Nat, +v: Nat, -D: List<&2, T.Fact>, -DR: List<&2, T.Fact>, ih: {P.proj(G.gcodes(), D) == DR : List<&2, T.Fact>}, ein: {P.in_fact(G.gcodes(), T.Fact{R, o, u, v}) == True{} : Bool}, c: Bool, ec: {Nat.is_eq(o, g) == c : Bool}) -> {P.proj(G.gcodes(), List.filter.put(T.Fact, T.Fact{R, o, u, v}, D, Bool.not(Nat.is_eq(o, g) || False{}))) == List.filter.put(T.Fact, T.Fact{R, o, u, v}, DR, Bool.not(Nat.is_eq(o, g))) : List<&2, T.Fact>}:
  match c:
    case True{}:
      %Equal.sym(Bool, Nat.is_eq(o, g), True{}, ec) : {P.proj(G.gcodes(), List.filter.put(T.Fact, T.Fact{R, o, u, v}, D, Bool.not(_ || False{}))) == List.filter.put(T.Fact, T.Fact{R, o, u, v}, DR, Bool.not(_)) : List<&2, T.Fact>}
      ih
    case False{}:
      %Equal.sym(Bool, Nat.is_eq(o, g), False{}, ec) : {P.proj(G.gcodes(), List.filter.put(T.Fact, T.Fact{R, o, u, v}, D, Bool.not(_ || False{}))) == List.filter.put(T.Fact, T.Fact{R, o, u, v}, DR, Bool.not(_)) : List<&2, T.Fact>}
      %Equal.sym(Bool, P.in_fact(G.gcodes(), T.Fact{R, o, u, v}), True{}, ein) : {List.filter.put(T.Fact, T.Fact{R, o, u, v}, P.proj(G.gcodes(), D), _) == T.Fact{R, o, u, v} <> DR : List<&2, T.Fact>}
      %ih : {T.Fact{R, o, u, v} <> P.proj(G.gcodes(), D) == T.Fact{R, o, u, v} <> _ : List<&2, T.Fact>}
      {==}

# Group deletion acts on the group projection as an object filter.
def comm(xs: List<&2, T.Fact>, +g: Nat) -> {P.proj(G.gcodes(), M.delete_group(xs, g)) == drop_obj(P.proj(G.gcodes(), xs), g) : List<&2, T.Fact>}:
  match xs:
    case Nil{}:
      {==}
    case h <> +rest:
      match h:
        case T.Fact{r, +o, +u, +v}:
          match r:
            case T.KnownUser{}:
              comm_out(T.Fact{T.KnownUser{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.KnownUser{}, o, u, v}))
            case T.Active{}:
              comm_out(T.Fact{T.Active{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.Active{}, o, u, v}))
            case T.Admin{}:
              comm_out(T.Fact{T.Admin{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.Admin{}, o, u, v}))
            case T.CreatorUser{}:
              comm_out(T.Fact{T.CreatorUser{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.CreatorUser{}, o, u, v}))
            case T.CreatorGroup{}:
              comm_out(T.Fact{T.CreatorGroup{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.CreatorGroup{}, o, u, v}))
            case T.LocalGroup{}:
              comm_in(g, o, T.LocalGroup{}, u, v, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, Nat.is_eq(o, g), {==})
            case T.SyncedGroup{}:
              comm_in(g, o, T.SyncedGroup{}, u, v, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, Nat.is_eq(o, g), {==})
            case T.MemberUser{}:
              comm_out(T.Fact{T.MemberUser{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.MemberUser{}, o, u, v}))
            case T.MemberGroup{}:
              comm_out(T.Fact{T.MemberGroup{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.MemberGroup{}, o, u, v}))
            case T.GroupManager{}:
              comm_out(T.Fact{T.GroupManager{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.GroupManager{}, o, u, v}))
            case T.Space{}:
              comm_out(T.Fact{T.Space{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.Space{}, o, u, v}))
            case T.Folder{}:
              comm_out(T.Fact{T.Folder{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.Folder{}, o, u, v}))
            case T.Page{}:
              comm_out(T.Fact{T.Page{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.Page{}, o, u, v}))
            case T.Tombstone{}:
              comm_out(T.Fact{T.Tombstone{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.Tombstone{}, o, u, v}))
            case T.GrantUser{}:
              comm_out(T.Fact{T.GrantUser{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.GrantUser{}, o, u, v}))
            case T.GrantGroup{}:
              comm_out(T.Fact{T.GrantGroup{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.GrantGroup{}, o, u, v}))
            case T.Restricted{}:
              comm_out(T.Fact{T.Restricted{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.Restricted{}, o, u, v}))
            case T.Published{}:
              comm_out(T.Fact{T.Published{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.Published{}, o, u, v}))
            case T.AgentOwner{}:
              comm_out(T.Fact{T.AgentOwner{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.AgentOwner{}, o, u, v}))
            case T.AgentMaximum{}:
              comm_out(T.Fact{T.AgentMaximum{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.AgentMaximum{}, o, u, v}))
            case T.AgentScope{}:
              comm_out(T.Fact{T.AgentScope{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.AgentScope{}, o, u, v}))
            case T.AgentBounded{}:
              comm_out(T.Fact{T.AgentBounded{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.AgentBounded{}, o, u, v}))
            case T.AgentRevoked{}:
              comm_out(T.Fact{T.AgentRevoked{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.AgentRevoked{}, o, u, v}))
            case T.LinkTarget{}:
              comm_out(T.Fact{T.LinkTarget{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.LinkTarget{}, o, u, v}))
            case T.LinkCreator{}:
              comm_out(T.Fact{T.LinkCreator{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.LinkCreator{}, o, u, v}))
            case T.LinkExpiry{}:
              comm_out(T.Fact{T.LinkExpiry{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.LinkExpiry{}, o, u, v}))
            case T.LinkRevoked{}:
              comm_out(T.Fact{T.LinkRevoked{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.LinkRevoked{}, o, u, v}))
            case T.FolderCreator{}:
              comm_out(T.Fact{T.FolderCreator{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.FolderCreator{}, o, u, v}))
            case T.GrantAgent{}:
              comm_out(T.Fact{T.GrantAgent{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.GrantAgent{}, o, u, v}))
            case T.RestrictGrant{}:
              comm_out(T.Fact{T.RestrictGrant{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.RestrictGrant{}, o, u, v}))
            case T.UsedId{}:
              comm_out(T.Fact{T.UsedId{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.UsedId{}, o, u, v}))
            case T.SyncedUser{}:
              comm_out(T.Fact{T.SyncedUser{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.SyncedUser{}, o, u, v}))
            case T.GroupDeleted{}:
              comm_out(T.Fact{T.GroupDeleted{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.GroupDeleted{}, o, u, v}))
            case T.SyncDisabled{}:
              comm_out(T.Fact{T.SyncDisabled{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.SyncDisabled{}, o, u, v}))
            case T.LocalDisabled{}:
              comm_out(T.Fact{T.LocalDisabled{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.LocalDisabled{}, o, u, v}))
            case T.UserDeleted{}:
              comm_out(T.Fact{T.UserDeleted{}, o, u, v}, M.delete_group(rest, g), drop_obj(P.proj(G.gcodes(), rest), g), comm(rest, g), {==}, PGr.keep_dg(g, T.Fact{T.UserDeleted{}, o, u, v}))

def same_ko(+h: T.Fact, +x: T.Fact, +g: Nat, e: {F.fact_eq(h, x) == True{} : Bool}) -> {keep_obj(g, h) == keep_obj(g, x) : Bool}:
  %Equal.sym(T.Fact, h, x, FL.fact_eq_eq(h, x, e)) : {keep_obj(g, _) == keep_obj(g, x) : Bool}
  {==}

def has_drop_obj(xs: List<&2, T.Fact>, +g: Nat, +x: T.Fact) -> {F.has(drop_obj(xs, g), x) == F.has(xs, x) && keep_obj(g, x) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      H.fstep(h, drop_obj(t, g), x, keep_obj(g, h), F.fact_eq(h, x), F.has(t, x), keep_obj(g, x), {==}, has_drop_obj(t, g, x), e => same_ko(h, x, g, e))

def ag_step(K: Bool, -h: T.Fact, -D: List<&2, T.Fact>, e1: {G.gok(h) == True{} : Bool}, e2: {G.allg(D) == True{} : Bool}) -> {G.allg(List.filter.put(T.Fact, h, D, K)) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(G.gok(h), G.allg(D), e1, e2)
    case False{}:
      e2

def allg_drop(xs: List<&2, T.Fact>, +g: Nat, e: {G.allg(xs) == True{} : Bool}) -> {G.allg(drop_obj(xs, g)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      ag_step(keep_obj(g, h), h, drop_obj(t, g), L.and_l(G.gok(h), G.allg(t), e2), allg_drop(t, g, L.and_r(G.gok(h), G.allg(t), e2)))

def clm(nl: Bool, hl: Bool, k: Bool, e: {nl || Bool.not(hl) == True{} : Bool}) -> {nl || Bool.not(hl && k) == True{} : Bool}:
  match nl hl k:
    case True{} _ _:
      {==}
    case False{} True{} True{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case False{} True{} False{}:
      {==}
    case False{} False{} _:
      {==}

def cl_drop(h: T.Fact, +L0: List<&2, T.Fact>, +g: Nat, e: {G.clause(h, L0) == True{} : Bool}) -> {G.clause(h, drop_obj(L0, g)) == True{} : Bool}:
  match h:
    case T.Fact{+r, +o, s, v}:
      %Equal.sym(Bool, F.has(drop_obj(L0, g), T.Fact{T.SyncedGroup{}, o, 0n, 0n}), F.has(L0, T.Fact{T.SyncedGroup{}, o, 0n, 0n}) && keep_obj(g, T.Fact{T.SyncedGroup{}, o, 0n, 0n}), has_drop_obj(L0, g, T.Fact{T.SyncedGroup{}, o, 0n, 0n})) : {Bool.not(F.same_relation(r, T.LocalGroup{})) || Bool.not(_) == True{} : Bool}
      clm(Bool.not(F.same_relation(r, T.LocalGroup{})), F.has(L0, T.Fact{T.SyncedGroup{}, o, 0n, 0n}), Bool.not(Nat.is_eq(o, g)), e)

def ex_step(K: Bool, -h: T.Fact, -D: List<&2, T.Fact>, -DL: List<&2, T.Fact>, e1: {G.clause(h, DL) == True{} : Bool}, e2: {G.excl(D, DL) == True{} : Bool}) -> {G.excl(List.filter.put(T.Fact, h, D, K), DL) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(G.clause(h, DL), G.excl(D, DL), e1, e2)
    case False{}:
      e2

def excl_drop(xs: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +g: Nat, e: {G.excl(xs, L0) == True{} : Bool}) -> {G.excl(drop_obj(xs, g), drop_obj(L0, g)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      ex_step(keep_obj(g, h), h, drop_obj(t, g), drop_obj(L0, g), cl_drop(h, L0, g, L.and_l(G.clause(h, L0), G.excl(t, L0), e2)), excl_drop(t, L0, g, L.and_r(G.clause(h, L0), G.excl(t, L0), e2)))
