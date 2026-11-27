import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../laws/intent-folder-creator.bend as Creator
import ../laws/support.bend as S
import ./facts-lib.bend as FL
import ./rc-inh.bend as RI
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./lm-gw.bend as LG
import ./tm-snd.bend as TM
import ./tm-law.bend as TL
import ./tm-step.bend as ST
import ./outcomes.bend as O
import ./ts-lib.bend as TS
import ./ts-frame.bend as TF
import ./ap-lib.bend as AP
import ./ap-lib2.bend as AP2
import ./ph-cnt.bend as PN
import ./ph-main2.bend as PH
import ./ep-lib2.bend as EL2
import ./folder-fuel.bend as FF
import ./lm-sp.bend as LS
import ./matrix-order.bend as MO

# Erasure preserves every projection that excludes the creator relation.
def projection(+cs: List<&2, Nat>, xs: List<&2, T.Fact>, +n35: {Sub.nat_member(cs, 35n) == False{} : Bool}) -> {P.proj(cs, Creator.erase(xs)) == P.proj(cs, xs) : List<&2, T.Fact>}:
  match xs:
    case Nil{}: {==}
    case T.Fact{+r, +o, +u, +v} <> +rest:
      P.pf_step(cs, T.Fact{r, o, u, v}, Creator.erase(rest), rest, Bool.not(F.same_relation(r, T.FolderCreator{})), P.in_fact(cs, T.Fact{r, o, u, v}), {==}, h => L.not_false(F.same_relation(r, T.FolderCreator{}), P.out_ne(cs, r, T.FolderCreator{}, h, n35)), projection(cs, rest, n35))

# Group membership depends on paths, whose edges and terminal hits are unchanged.
def path(ps: List<&2, Nat>, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +g: Nat, +fr: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}) -> {TM.vp(ys, u, ps, g) == TM.vp(xs, u, ps, g) : Bool}:
  match ps:
    case Nil{}: LG.hit_eq(True{}, ys, xs, g, u, fr)
    case +h <> +rest:
      %Equal.sym(List<&2, T.Fact>, Sub.member_edges(ys, g), Sub.member_edges(xs, g), LG.me_eq(ys, xs, g, fr)) : {Sub.nat_member(Sub.group_children(_), h) && TM.vp(ys, u, rest, h) == TM.vp(xs, u, h <> rest, g) : Bool}
      %path(rest, xs, ys, u, h, fr) : {Sub.nat_member(Sub.group_children(Sub.member_edges(xs, g)), h) && TM.vp(ys, u, rest, h) == Sub.nat_member(Sub.group_children(Sub.member_edges(xs, g)), h) && _ : Bool}
      {==}

def member_forward(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +g: Nat, +fr: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, e: {Sub.member(xs, g, u) == True{} : Bool}) -> {Sub.member(ys, g, u) == True{} : Bool}:
  TM.snd(1n+List.length(&2, T.Fact, xs), xs, [g], [], u, {Sub.member(ys, g, u) == True{} : Bool}, +z => +ps => v => m => TL.top(ys, g, u, ps, Equal.trans(Bool, TM.vp(ys, u, ps, g), TM.vp(xs, u, ps, g), True{}, path(ps, xs, ys, u, g, fr), Equal.trans(Bool, TM.vp(xs, u, ps, g), TM.vp(xs, u, ps, z), True{}, Equal.cong(Nat, Bool, h => TM.vp(xs, u, ps, h), g, z, N.eq_of_is_eq(g, z, ST.orf(Nat.is_eq(g, z), False{}, {==}, m))), v))), e)

def bool_eq(a: Bool, b: Bool, ab: {a == True{} : Bool} -> {b == True{} : Bool}, ba: {b == True{} : Bool} -> {a == True{} : Bool}) -> {a == b : Bool}:
  match a b:
    case True{} True{}: {==}
    case False{} False{}: {==}
    case True{} False{}: L.absurd_ft({True{} == False{} : Bool}, ab({==}))
    case False{} True{}: L.absurd_ft({False{} == True{} : Bool}, ba({==}))

def member(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +g: Nat, +fr: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}) -> {Sub.member(ys, g, u) == Sub.member(xs, g, u) : Bool}:
  bool_eq(Sub.member(ys, g, u), Sub.member(xs, g, u), e => member_forward(ys, xs, u, g, Equal.sym(List<&2, T.Fact>, P.proj(LG.GW(), ys), P.proj(LG.GW(), xs), fr), e), e => member_forward(xs, ys, u, g, fr, e))

def count_step(rel: T.Relation, +o: Nat, +u: Nat, +v: Nat, +rest: List<&2, T.Fact>, ih: {PN.cnt(Creator.erase(rest)) == PN.cnt(rest) : Nat}) -> {PN.cnt(Creator.erase(T.Fact{rel, o, u, v} <> rest)) == PN.cnt(T.Fact{rel, o, u, v} <> rest) : Nat}:
  match rel:
    case T.KnownUser{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.KnownUser{}), 11n) || Nat.is_eq(F.relation_code(T.KnownUser{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.Active{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.Active{}), 11n) || Nat.is_eq(F.relation_code(T.Active{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.Admin{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.Admin{}), 11n) || Nat.is_eq(F.relation_code(T.Admin{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.CreatorUser{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.CreatorUser{}), 11n) || Nat.is_eq(F.relation_code(T.CreatorUser{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.CreatorGroup{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.CreatorGroup{}), 11n) || Nat.is_eq(F.relation_code(T.CreatorGroup{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.LocalGroup{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.LocalGroup{}), 11n) || Nat.is_eq(F.relation_code(T.LocalGroup{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.SyncedGroup{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.SyncedGroup{}), 11n) || Nat.is_eq(F.relation_code(T.SyncedGroup{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.MemberUser{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.MemberUser{}), 11n) || Nat.is_eq(F.relation_code(T.MemberUser{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.MemberGroup{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.MemberGroup{}), 11n) || Nat.is_eq(F.relation_code(T.MemberGroup{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.GroupManager{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.GroupManager{}), 11n) || Nat.is_eq(F.relation_code(T.GroupManager{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.Space{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.Space{}), 11n) || Nat.is_eq(F.relation_code(T.Space{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.Folder{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.Folder{}), 11n) || Nat.is_eq(F.relation_code(T.Folder{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.Page{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.Page{}), 11n) || Nat.is_eq(F.relation_code(T.Page{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.Tombstone{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.Tombstone{}), 11n) || Nat.is_eq(F.relation_code(T.Tombstone{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.GrantUser{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.GrantUser{}), 11n) || Nat.is_eq(F.relation_code(T.GrantUser{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.GrantGroup{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.GrantGroup{}), 11n) || Nat.is_eq(F.relation_code(T.GrantGroup{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.Restricted{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.Restricted{}), 11n) || Nat.is_eq(F.relation_code(T.Restricted{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.Published{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.Published{}), 11n) || Nat.is_eq(F.relation_code(T.Published{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.AgentOwner{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.AgentOwner{}), 11n) || Nat.is_eq(F.relation_code(T.AgentOwner{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.AgentMaximum{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.AgentMaximum{}), 11n) || Nat.is_eq(F.relation_code(T.AgentMaximum{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.AgentScope{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.AgentScope{}), 11n) || Nat.is_eq(F.relation_code(T.AgentScope{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.AgentBounded{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.AgentBounded{}), 11n) || Nat.is_eq(F.relation_code(T.AgentBounded{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.AgentRevoked{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.AgentRevoked{}), 11n) || Nat.is_eq(F.relation_code(T.AgentRevoked{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.LinkTarget{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.LinkTarget{}), 11n) || Nat.is_eq(F.relation_code(T.LinkTarget{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.LinkCreator{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.LinkCreator{}), 11n) || Nat.is_eq(F.relation_code(T.LinkCreator{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.LinkExpiry{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.LinkExpiry{}), 11n) || Nat.is_eq(F.relation_code(T.LinkExpiry{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.LinkRevoked{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.LinkRevoked{}), 11n) || Nat.is_eq(F.relation_code(T.LinkRevoked{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.GrantAgent{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.GrantAgent{}), 11n) || Nat.is_eq(F.relation_code(T.GrantAgent{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.RestrictGrant{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.RestrictGrant{}), 11n) || Nat.is_eq(F.relation_code(T.RestrictGrant{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.UsedId{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.UsedId{}), 11n) || Nat.is_eq(F.relation_code(T.UsedId{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.SyncedUser{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.SyncedUser{}), 11n) || Nat.is_eq(F.relation_code(T.SyncedUser{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.GroupDeleted{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.GroupDeleted{}), 11n) || Nat.is_eq(F.relation_code(T.GroupDeleted{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.SyncDisabled{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.SyncDisabled{}), 11n) || Nat.is_eq(F.relation_code(T.SyncDisabled{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.LocalDisabled{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.LocalDisabled{}), 11n) || Nat.is_eq(F.relation_code(T.LocalDisabled{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.UserDeleted{}: Equal.cong(Nat, Nat, n => (Bool.pick(Nat, Nat.is_eq(F.relation_code(T.UserDeleted{}), 11n) || Nat.is_eq(F.relation_code(T.UserDeleted{}), 12n), 1n, 0n) + n : Nat), PN.cnt(Creator.erase(rest)), PN.cnt(rest), ih)
    case T.FolderCreator{}: ih

def count(xs: List<&2, T.Fact>) -> {PN.cnt(Creator.erase(xs)) == PN.cnt(xs) : Nat}:
  match xs:
    case Nil{}: {==}
    case T.Fact{+rel, +o, +u, +v} <> +rest:
      count_step(rel, o, u, v, rest, count(rest))

def bound(+xs: List<&2, T.Fact>) -> {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), PN.cnt(xs)) == True{} : Bool}:
  %count(xs) : {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), _) == True{} : Bool}
  PN.cnt_len(Creator.erase(xs))

def alive_forward(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +r: Nat, fr: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, bd: {Nat.is_ge(List.length(&2, T.Fact, ys), PN.cnt(xs)) == True{} : Bool}, a: {Tree.alive(xs, r) == True{} : Bool}) -> {Tree.alive(ys, r) == True{} : Bool}:
  Equal.trans(Bool, Tree.alive(ys, r), Tree.alive_path(1n+List.length(&2, T.Fact, ys), xs, r), True{}, AP2.ap_eq(1n+List.length(&2, T.Fact, ys), ys, xs, r, fr), PH.ph(1n+List.length(&2, T.Fact, xs), List.length(&2, T.Fact, ys), xs, r, bd, a))

def reverse_bound(+xs: List<&2, T.Fact>) -> {Nat.is_ge(List.length(&2, T.Fact, xs), PN.cnt(Creator.erase(xs))) == True{} : Bool}:
  %Equal.sym(Nat, PN.cnt(Creator.erase(xs)), PN.cnt(xs), count(xs)) : {Nat.is_ge(List.length(&2, T.Fact, xs), _) == True{} : Bool}
  PN.cnt_len(xs)

def alive(+xs: List<&2, T.Fact>, +r: Nat) -> {Tree.alive(Creator.erase(xs), r) == Tree.alive(xs, r) : Bool}:
  bool_eq(Tree.alive(Creator.erase(xs), r), Tree.alive(xs, r), e => alive_forward(Creator.erase(xs), xs, r, Equal.sym(List<&2, T.Fact>, P.proj(AP.TRC(), Creator.erase(xs)), P.proj(AP.TRC(), xs), projection(AP.TRC(), xs, {==})), reverse_bound(xs), e), e => alive_forward(xs, Creator.erase(xs), r, projection(AP.TRC(), xs, {==}), bound(xs), e))

def direct_head(+rel: T.Relation, +o: Nat, +who: Nat, +v: Nat, +rest: List<&2, T.Fact>, +out: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, ih: {Roles.direct(out, Creator.erase(xs), u, id) == Roles.direct(rest, xs, u, id) : Nat}) -> {Roles.direct(T.Fact{rel, o, who, v} <> out, Creator.erase(xs), u, id) == Roles.direct(T.Fact{rel, o, who, v} <> rest, xs, u, id) : Nat}:
  %Equal.sym(Bool, Sub.member(Creator.erase(xs), who, u), Sub.member(xs, who, u), member(xs, Creator.erase(xs), u, who, projection(LG.GW(), xs, {==}))) : {Nat.max(Bool.pick(Nat, Nat.is_eq(o, id) && ((F.same_relation(rel, T.GrantUser{}) && Nat.is_eq(who, u)) || (F.same_relation(rel, T.GrantGroup{}) && _)), v, 0n), Roles.direct(out, Creator.erase(xs), u, id)) == Roles.direct(T.Fact{rel, o, who, v} <> rest, xs, u, id) : Nat}
  %ih : {Nat.max(Bool.pick(Nat, Nat.is_eq(o, id) && ((F.same_relation(rel, T.GrantUser{}) && Nat.is_eq(who, u)) || (F.same_relation(rel, T.GrantGroup{}) && Sub.member(xs, who, u))), v, 0n), Roles.direct(out, Creator.erase(xs), u, id)) == Nat.max(Bool.pick(Nat, Nat.is_eq(o, id) && ((F.same_relation(rel, T.GrantUser{}) && Nat.is_eq(who, u)) || (F.same_relation(rel, T.GrantGroup{}) && Sub.member(xs, who, u))), v, 0n), _) : Nat}
  {==}

def direct_step(rel: T.Relation, +o: Nat, +who: Nat, +v: Nat, +rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, ih: {Roles.direct(Creator.erase(rest), Creator.erase(xs), u, id) == Roles.direct(rest, xs, u, id) : Nat}) -> {Roles.direct(Creator.erase(T.Fact{rel, o, who, v} <> rest), Creator.erase(xs), u, id) == Roles.direct(T.Fact{rel, o, who, v} <> rest, xs, u, id) : Nat}:
  match rel:
    case T.KnownUser{}:
      direct_head(T.KnownUser{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.Active{}:
      direct_head(T.Active{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.Admin{}:
      direct_head(T.Admin{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.CreatorUser{}:
      direct_head(T.CreatorUser{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.CreatorGroup{}:
      direct_head(T.CreatorGroup{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.LocalGroup{}:
      direct_head(T.LocalGroup{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.SyncedGroup{}:
      direct_head(T.SyncedGroup{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.MemberUser{}:
      direct_head(T.MemberUser{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.MemberGroup{}:
      direct_head(T.MemberGroup{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.GroupManager{}:
      direct_head(T.GroupManager{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.Space{}:
      direct_head(T.Space{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.Folder{}:
      direct_head(T.Folder{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.Page{}:
      direct_head(T.Page{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.Tombstone{}:
      direct_head(T.Tombstone{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.GrantUser{}:
      direct_head(T.GrantUser{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.GrantGroup{}:
      direct_head(T.GrantGroup{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.Restricted{}:
      direct_head(T.Restricted{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.Published{}:
      direct_head(T.Published{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.AgentOwner{}:
      direct_head(T.AgentOwner{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.AgentMaximum{}:
      direct_head(T.AgentMaximum{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.AgentScope{}:
      direct_head(T.AgentScope{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.AgentBounded{}:
      direct_head(T.AgentBounded{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.AgentRevoked{}:
      direct_head(T.AgentRevoked{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.LinkTarget{}:
      direct_head(T.LinkTarget{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.LinkCreator{}:
      direct_head(T.LinkCreator{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.LinkExpiry{}:
      direct_head(T.LinkExpiry{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.LinkRevoked{}:
      direct_head(T.LinkRevoked{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.GrantAgent{}:
      direct_head(T.GrantAgent{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.RestrictGrant{}:
      direct_head(T.RestrictGrant{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.UsedId{}:
      direct_head(T.UsedId{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.SyncedUser{}:
      direct_head(T.SyncedUser{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.GroupDeleted{}:
      direct_head(T.GroupDeleted{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.SyncDisabled{}:
      direct_head(T.SyncDisabled{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.LocalDisabled{}:
      direct_head(T.LocalDisabled{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.UserDeleted{}:
      direct_head(T.UserDeleted{}, o, who, v, rest, Creator.erase(rest), xs, u, id, ih)
    case T.FolderCreator{}:
      %Equal.sym(Bool, Nat.is_eq(o, id) && False{}, False{}, L.and_false_r(Nat.is_eq(o, id), False{}, {==})) : {Roles.direct(Creator.erase(rest), Creator.erase(xs), u, id) == Nat.max(Bool.pick(Nat, _, v, 0n), Roles.direct(rest, xs, u, id)) : Nat}
      ih

def direct(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat) -> {Roles.direct(Creator.erase(scan), Creator.erase(xs), u, id) == Roles.direct(scan, xs, u, id) : Nat}:
  match scan:
    case Nil{}: {==}
    case T.Fact{+rel, +o, +who, +v} <> +rest:
      direct_step(rel, o, who, v, rest, xs, u, id, direct(rest, xs, u, id))

# The administrator invariant supplies one retained non-node record in every state.
def spare_user(+xs: List<&2, T.Fact>, +u: Nat, active: {Sub.active(xs, u) == True{} : Bool}) -> {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}:
  +known = L.and_l(F.flag(xs, T.KnownUser{}, u), F.flag(xs, T.Active{}, u), L.and_l(F.flag(xs, T.KnownUser{}, u) && F.flag(xs, T.Active{}, u), Bool.not(F.flag(xs, T.SyncDisabled{}, u) || F.flag(xs, T.LocalDisabled{}, u)), active))
  +kept = Equal.trans(Bool, F.flag(Creator.erase(xs), T.KnownUser{}, u), F.flag(xs, T.KnownUser{}, u), True{}, LG.has_eq([0n], Creator.erase(xs), xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, {==}, projection([0n], xs, {==})), known)
  %count(xs) : {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+_) == True{} : Bool}
  FF.spare_known(Creator.erase(xs), u, kept)

def spare_admin(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, e: {S.has_admin(scan, xs) == True{} : Bool}) -> {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, e)
    case T.Fact{+rel, +o, +u, +v} <> +rest:
      FL.or_elim(Nat.is_eq(F.relation_code(rel), 2n) && Sub.active(xs, o), S.has_admin(rest, xs), {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, e, h => spare_user(xs, o, L.and_r(Nat.is_eq(F.relation_code(rel), 2n), Sub.active(xs, o), h)), h => spare_admin(rest, xs, h))

def inherited(f: Nat, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat) -> {Roles.inherited(f, Creator.erase(xs), u, id) == Roles.inherited(f, xs, u, id) : Nat}:
  match f:
    case 0n: {==}
    case 1n+(+p):
      %Equal.sym(Nat, Roles.direct(Creator.erase(xs), Creator.erase(xs), u, id), Roles.direct(xs, xs, u, id), direct(xs, xs, u, id)) : {Nat.max(_, Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.flag(Creator.erase(xs), T.Restricted{}, id), z => 0n, z => Roles.inherited(p, Creator.erase(xs), u, Tree.parent(Creator.erase(xs), id)))(Unit{})) == Roles.inherited(1n+p, xs, u, id) : Nat}
      %Equal.sym(Bool, F.flag(Creator.erase(xs), T.Restricted{}, id), F.flag(xs, T.Restricted{}, id), LG.has_eq([16n], Creator.erase(xs), xs, T.Fact{T.Restricted{}, id, 0n, 0n}, {==}, projection([16n], xs, {==}))) : {Nat.max(Roles.direct(xs, xs, u, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || _, z => 0n, z => Roles.inherited(p, Creator.erase(xs), u, Tree.parent(Creator.erase(xs), id)))(Unit{})) == Roles.inherited(1n+p, xs, u, id) : Nat}
      %Equal.sym(Nat, Tree.parent(Creator.erase(xs), id), Tree.parent(xs, id), AP.pa_eq(Creator.erase(xs), xs, id, projection(AP.TRC(), xs, {==}))) : {Nat.max(Roles.direct(xs, xs, u, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), z => 0n, z => Roles.inherited(p, Creator.erase(xs), u, _))(Unit{})) == Roles.inherited(1n+p, xs, u, id) : Nat}
      %inherited(p, xs, u, Tree.parent(xs, id)) : {Nat.max(Roles.direct(xs, xs, u, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), z => 0n, z => Roles.inherited(p, Creator.erase(xs), u, Tree.parent(xs, id)))(Unit{})) == Nat.max(Roles.direct(xs, xs, u, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), z => 0n, z => _)(Unit{})) : Nat}
      {==}

def length_step(k: Bool, -h: T.Fact, +n: Nat, +rest: List<&2, T.Fact>, e: {Nat.is_ge(n, List.length(&2, T.Fact, rest)) == True{} : Bool}) -> {Nat.is_ge(1n+n, List.length(&2, T.Fact, List.filter.put(T.Fact, h, rest, k))) == True{} : Bool}:
  match k:
    case True{}: e
    case False{}: N.ge_trans(1n+n, n, List.length(&2, T.Fact, rest), RI.ge_s1(n), e)

def length(xs: List<&2, T.Fact>) -> {Nat.is_ge(List.length(&2, T.Fact, xs), List.length(&2, T.Fact, Creator.erase(xs))) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case T.Fact{+rel, +o, +u, +v} <> +rest:
      length_step(Bool.not(F.same_relation(rel, T.FolderCreator{})), T.Fact{rel, o, u, v}, List.length(&2, T.Fact, rest), Creator.erase(rest), length(rest))

def field(+xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +cs: List<&2, Nat>, +inn: {Sub.nat_member(cs, F.relation_code(rel)) == True{} : Bool}, n35: {Sub.nat_member(cs, 35n) == False{} : Bool}) -> {F.field(Creator.erase(xs), rel, id) == F.field(xs, rel, id) : Maybe<&2, Nat>}:
  Equal.trans(Maybe<&2, Nat>, F.field(Creator.erase(xs), rel, id), F.field(P.proj(cs, Creator.erase(xs)), rel, id), F.field(xs, rel, id), Equal.sym(Maybe<&2, Nat>, F.field(P.proj(cs, Creator.erase(xs)), rel, id), F.field(Creator.erase(xs), rel, id), TS.field_proj(cs, Creator.erase(xs), rel, id, inn)), Equal.trans(Maybe<&2, Nat>, F.field(P.proj(cs, Creator.erase(xs)), rel, id), F.field(P.proj(cs, xs), rel, id), F.field(xs, rel, id), Equal.cong(List<&2, T.Fact>, Maybe<&2, Nat>, z => F.field(z, rel, id), P.proj(cs, Creator.erase(xs)), P.proj(cs, xs), projection(cs, xs, n35)), TS.field_proj(cs, xs, rel, id, inn)))
