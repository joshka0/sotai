import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/subjects.bend as Sub
import ../kernel/anonymous.bend as Anon
import ../laws/intent-folder-creator.bend as Creator
import ./proj.bend as P
import ./ts-lib.bend as TS
import ./ph-cnt.bend as PN
import ./lm-gw.bend as LG
import ./folder-erasure.bend as E
import ./folder-access.bend as A

def creator_role(+xs: List<&2, T.Fact>, +l: Nat, +target: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}) -> {Anon.link_creator_role(Creator.erase(xs), l, target) == Anon.link_creator_role(xs, l, target) : Nat}:
  %Equal.sym(Maybe<&2, Nat>, F.field(Creator.erase(xs), T.LinkCreator{}, l), F.field(xs, T.LinkCreator{}, l), E.field(xs, T.LinkCreator{}, l, [24n], {==}, {==})) : {Roles.private_role(Creator.erase(xs), F.number(_), target) == Anon.link_creator_role(xs, l, target) : Nat}
  A.private(xs, F.number(F.field(xs, T.LinkCreator{}, l)), target, ts, bd)

def link_creator(+xs: List<&2, T.Fact>, +l: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}) -> {Anon.link_creator_role(Creator.erase(xs), l, F.number(F.field(Creator.erase(xs), T.LinkTarget{}, l))) == Anon.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))) : Nat}:
  %Equal.sym(Maybe<&2, Nat>, F.field(Creator.erase(xs), T.LinkTarget{}, l), F.field(xs, T.LinkTarget{}, l), E.field(xs, T.LinkTarget{}, l, [23n], {==}, {==})) : {Anon.link_creator_role(Creator.erase(xs), l, F.number(_)) == Anon.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))) : Nat}
  creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l)), ts, bd)

def link_target(+xs: List<&2, T.Fact>, +l: Nat, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, a: {Tree.alive(xs, id) == True{} : Bool}) -> {Anon.link_path(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), F.number(F.field(Creator.erase(xs), T.LinkTarget{}, l)), id) == Anon.link_path(1n+List.length(&2, T.Fact, xs), xs, F.number(F.field(xs, T.LinkTarget{}, l)), id) : Bool}:
  %Equal.sym(Maybe<&2, Nat>, F.field(Creator.erase(xs), T.LinkTarget{}, l), F.field(xs, T.LinkTarget{}, l), E.field(xs, T.LinkTarget{}, l, [23n], {==}, {==})) : {Anon.link_path(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), F.number(_), id) == Anon.link_path(1n+List.length(&2, T.Fact, xs), xs, F.number(F.field(xs, T.LinkTarget{}, l)), id) : Bool}
  A.link_path(xs, F.number(F.field(xs, T.LinkTarget{}, l)), id, ts, bd, a)

def bits(+ex: Bool, +rev: Bool, +cr: Nat, +deadline: Maybe<&2, Nat>, +now: Nat, +path: Bool) -> Bool:
  ex && Bool.not(rev) && Nat.is_ge(cr, 3n) && Anon.unexpired(deadline, now) && path

def bits_eq(+ex1: Bool, +ex2: Bool, +rev1: Bool, +rev2: Bool, +cr1: Nat, +cr2: Nat, +dl1: Maybe<&2, Nat>, +dl2: Maybe<&2, Nat>, +now: Nat, +path1: Bool, +path2: Bool, he: {ex1 == ex2 : Bool}, hr: {rev1 == rev2 : Bool}, hc: {cr1 == cr2 : Nat}, hd: {dl1 == dl2 : Maybe<&2, Nat>}, hp: {path1 == path2 : Bool}) -> {bits(ex1, rev1, cr1, dl1, now, path1) == bits(ex2, rev2, cr2, dl2, now, path2) : Bool}:
  %he : {bits(ex1, rev1, cr1, dl1, now, path1) == bits(_, rev2, cr2, dl2, now, path2) : Bool}
  %hr : {bits(ex1, rev1, cr1, dl1, now, path1) == bits(ex1, _, cr2, dl2, now, path2) : Bool}
  %hc : {bits(ex1, rev1, cr1, dl1, now, path1) == bits(ex1, rev1, _, dl2, now, path2) : Bool}
  %hd : {bits(ex1, rev1, cr1, dl1, now, path1) == bits(ex1, rev1, cr1, _, now, path2) : Bool}
  %hp : {bits(ex1, rev1, cr1, dl1, now, path1) == bits(ex1, rev1, cr1, dl1, now, _) : Bool}
  {==}

def link_access(+xs: List<&2, T.Fact>, +now: Nat, link: Maybe<&2, Nat>, +id: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, +a: {Tree.alive(xs, id) == True{} : Bool}) -> {Anon.link_access(Creator.erase(xs), now, link, id) == Anon.link_access(xs, now, link, id) : Bool}:
  match link:
    case None{}: {==}
    case Some{+l}:
      +ys = Creator.erase(xs)
      bits_eq(F.exists(F.field(ys, T.LinkTarget{}, l)), F.exists(F.field(xs, T.LinkTarget{}, l)), F.flag(ys, T.LinkRevoked{}, l), F.flag(xs, T.LinkRevoked{}, l), Anon.link_creator_role(ys, l, F.number(F.field(ys, T.LinkTarget{}, l))), Anon.link_creator_role(xs, l, F.number(F.field(xs, T.LinkTarget{}, l))), F.field(ys, T.LinkExpiry{}, l), F.field(xs, T.LinkExpiry{}, l), now, Anon.link_path(1n+List.length(&2, T.Fact, ys), ys, F.number(F.field(ys, T.LinkTarget{}, l)), id), Anon.link_path(1n+List.length(&2, T.Fact, xs), xs, F.number(F.field(xs, T.LinkTarget{}, l)), id), Equal.cong(Maybe<&2, Nat>, Bool, m => F.exists(m), F.field(ys, T.LinkTarget{}, l), F.field(xs, T.LinkTarget{}, l), E.field(xs, T.LinkTarget{}, l, [23n], {==}, {==})), LG.has_eq([26n], ys, xs, T.Fact{T.LinkRevoked{}, l, 0n, 0n}, {==}, E.projection([26n], xs, {==})), link_creator(xs, l, ts, bd), E.field(xs, T.LinkExpiry{}, l, [25n], {==}, {==}), link_target(xs, l, id, ts, bd, a))

def public_gate(+xs: List<&2, T.Fact>, +now: Nat, +link: Maybe<&2, Nat>, +id: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, a: Bool, ea: {Tree.alive(xs, id) == a : Bool}) -> {Bool.pick(Nat, a && (Anon.public_path(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), id) || Anon.link_access(Creator.erase(xs), now, link, id)), 1n, 0n) == Anon.public_role(xs, now, link, id) : Nat}:
  match a:
    case False{}:
      %Equal.sym(Bool, Tree.alive(xs, id), False{}, ea) : {0n == Bool.pick(Nat, _ && (Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, id) || Anon.link_access(xs, now, link, id)), 1n, 0n) : Nat}
      {==}
    case True{}:
      +aa = ea
      %Equal.sym(Bool, Tree.alive(xs, id), True{}, aa) : {Bool.pick(Nat, True{} && (Anon.public_path(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), id) || Anon.link_access(Creator.erase(xs), now, link, id)), 1n, 0n) == Bool.pick(Nat, _ && (Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, id) || Anon.link_access(xs, now, link, id)), 1n, 0n) : Nat}
      %A.public_path(xs, id, ts, bd, aa) : {Bool.pick(Nat, Anon.public_path(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), id) || Anon.link_access(Creator.erase(xs), now, link, id), 1n, 0n) == Bool.pick(Nat, _ || Anon.link_access(xs, now, link, id), 1n, 0n) : Nat}
      %link_access(xs, now, link, id, ts, bd, aa) : {Bool.pick(Nat, Anon.public_path(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), id) || Anon.link_access(Creator.erase(xs), now, link, id), 1n, 0n) == Bool.pick(Nat, Anon.public_path(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), id) || _, 1n, 0n) : Nat}
      {==}

def public_role(+xs: List<&2, T.Fact>, +now: Nat, +link: Maybe<&2, Nat>, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}) -> {Anon.public_role(Creator.erase(xs), now, link, id) == Anon.public_role(xs, now, link, id) : Nat}:
  %Equal.sym(Bool, Tree.alive(Creator.erase(xs), id), Tree.alive(xs, id), E.alive(xs, id)) : {Bool.pick(Nat, _ && (Anon.public_path(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), id) || Anon.link_access(Creator.erase(xs), now, link, id)), 1n, 0n) == Anon.public_role(xs, now, link, id) : Nat}
  public_gate(xs, now, link, id, ts, bd, Tree.alive(xs, id), {==})

def user_role(+xs: List<&2, T.Fact>, +u: Nat, +now: Nat, +link: Maybe<&2, Nat>, +id: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}) -> {Anon.user_role(Creator.erase(xs), u, now, link, id) == Anon.user_role(xs, u, now, link, id) : Nat}:
  %Equal.sym(Bool, Sub.active(Creator.erase(xs), u), Sub.active(xs, u), LG.act_eq(Creator.erase(xs), xs, u, E.projection(LG.GW(), xs, {==}))) : {Bool.pick(Nat, _, Nat.max(Roles.private_role(Creator.erase(xs), u, id), Anon.public_role(Creator.erase(xs), now, link, id)), 0n) == Anon.user_role(xs, u, now, link, id) : Nat}
  %Equal.sym(Nat, Roles.private_role(Creator.erase(xs), u, id), Roles.private_role(xs, u, id), A.private(xs, u, id, ts, bd)) : {Bool.pick(Nat, Sub.active(xs, u), Nat.max(_, Anon.public_role(Creator.erase(xs), now, link, id)), 0n) == Anon.user_role(xs, u, now, link, id) : Nat}
  %public_role(xs, now, link, id, ts, bd) : {Bool.pick(Nat, Sub.active(xs, u), Nat.max(Roles.private_role(xs, u, id), Anon.public_role(Creator.erase(xs), now, link, id)), 0n) == Bool.pick(Nat, Sub.active(xs, u), Nat.max(Roles.private_role(xs, u, id), _), 0n) : Nat}
  {==}
