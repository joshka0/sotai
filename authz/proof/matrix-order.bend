import Base
import ../kernel/tree.bend as Tree
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ep-lib.bend as EL
import ./logic.bend as L
import ./sv-anc.bend as SA
import ./sa-ch.bend as SC
import ./ts-lib.bend as TS
import ./ph-cnt.bend as PN
import ./sa-ep.bend as SE
import ./sv-as0.bend as AS0
import ./proj-grants.bend as PG
import ./sv-bnd.bend as SB
import ./ad-lib.bend as AL
import ./nat.bend as N
import ./ep-lib2.bend as EL2
import ./frame.bend as FR
import ./lm-gw.bend as LG
import ./lm-role2.bend as LR
import ../kernel/views.bend as V
import ../kernel/audits.bend as AK
import ../Kernel.bend as K
import ../kernel/facts.bend as F
import ./ts-reach.bend as TR
import ./ep-reach.bend as ER
import ../kernel/types.bend as T
import ../kernel/replay.bend as R
import ../kernel/mutations.bend as M
import ../laws/access-matrix.bend as Matrix

def snapshots(changes: List<&2, T.SpaceChange>, +s: T.State, +actor: T.Actor, +at: Nat) -> {R.snapshot(Matrix.singles(changes, s, actor, at)) == R.change_grants(changes, R.snapshot(s)) : List<&2, T.Fact>}:
  match changes:
    case Nil{}: {==}
    case T.SpaceGrant{+r, +g, +v} <> +rest:
      snapshots(rest, T.Event{s, actor, T.Grant{r, g, v}, at}, actor, at)
    case T.SpaceRevoke{+r, +g} <> +rest:
      snapshots(rest, T.Event{s, actor, T.Revoke{r, g}, at}, actor, at)


def anc_pick(b: Bool, -A: Bool, -B: Bool, eq: {A == B : Bool}) -> {Bool.pick(Unit -> Bool, b, u => False{}, u => A)(Unit{}) == Bool.pick(Unit -> Bool, b, u => False{}, u => B)(Unit{}) : Bool}:
  match b:
    case True{}: {==}
    case False{}: eq

def ancestor_projection(f: Nat, +xs: List<&2, T.Fact>, +above: Nat, +id: Nat) -> {Tree.ancestor(f, P.proj(TF.TC(), xs), above, id) == Tree.ancestor(f, xs, above, id) : Bool}:
  match f:
    case 0n: {==}
    case 1n+(+p):
      %Equal.sym(Nat, Tree.parent(P.proj(TF.TC(), xs), id), Tree.parent(xs, id), EL.pan(xs, id)) : {Nat.is_eq(above, id) || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n), u => False{}, u => Tree.ancestor(p, P.proj(TF.TC(), xs), above, _))(Unit{}) == Tree.ancestor(1n+p, xs, above, id) : Bool}
      %Equal.sym(Bool, Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n), u => False{}, u => Tree.ancestor(p, P.proj(TF.TC(), xs), above, Tree.parent(xs, id)))(Unit{}), Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n), u => False{}, u => Tree.ancestor(p, xs, above, Tree.parent(xs, id)))(Unit{}), anc_pick(Nat.is_eq(id, 0n), Tree.ancestor(p, P.proj(TF.TC(), xs), above, Tree.parent(xs, id)), Tree.ancestor(p, xs, above, Tree.parent(xs, id)), ancestor_projection(p, xs, above, Tree.parent(xs, id)))) : {Nat.is_eq(above, id) || _ == Tree.ancestor(1n+p, xs, above, id) : Bool}
      {==}

def space_stable_case(z: Bool, k: Bool, +p: Nat, +q: Nat, +xs: List<&2, T.Fact>, +id: Nat, +ez: {Nat.is_eq(id, 0n) == z : Bool}, +ek: {Nat.is_eq(Tree.node_kind(xs, id), 2n) == k : Bool}, +a: {Tree.alive_path(1n+p, P.proj(TF.TC(), xs), id) == True{} : Bool}, +b: {Tree.alive_path(1n+q, P.proj(TF.TC(), xs), id) == True{} : Bool}, ih: {Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, id)) == True{} : Bool} -> {Tree.alive_path(q, P.proj(TF.TC(), xs), Tree.parent(xs, id)) == True{} : Bool} -> {Tree.space_of(p, xs, Tree.parent(xs, id)) == Tree.space_of(q, xs, Tree.parent(xs, id)) : Nat}) -> {Tree.space_of(1n+p, xs, id) == Tree.space_of(1n+q, xs, id) : Nat}:
  match z k:
    case True{} True{}:
      %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(xs, id), 2n), True{}, ek) : {Bool.pick(Unit -> Nat, _ || Nat.is_eq(id, 0n), u => id, u => Tree.space_of(p, xs, Tree.parent(xs, id)))(Unit{}) == Bool.pick(Unit -> Nat, _ || Nat.is_eq(id, 0n), u => id, u => Tree.space_of(q, xs, Tree.parent(xs, id)))(Unit{}) : Nat}
      {==}
    case True{} False{}:
      %Equal.sym(Bool, Nat.is_eq(id, 0n), True{}, ez) : {Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, id), 2n) || _, u => id, u => Tree.space_of(p, xs, Tree.parent(xs, id)))(Unit{}) == Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, id), 2n) || _, u => id, u => Tree.space_of(q, xs, Tree.parent(xs, id)))(Unit{}) : Nat}
      %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(xs, id), 2n), False{}, ek) : {Bool.pick(Unit -> Nat, _ || True{}, u => id, u => Tree.space_of(p, xs, Tree.parent(xs, id)))(Unit{}) == Bool.pick(Unit -> Nat, _ || True{}, u => id, u => Tree.space_of(q, xs, Tree.parent(xs, id)))(Unit{}) : Nat}
      {==}
    case False{} True{}:
      %Equal.sym(Bool, Nat.is_eq(id, 0n), False{}, ez) : {Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, id), 2n) || _, u => id, u => Tree.space_of(p, xs, Tree.parent(xs, id)))(Unit{}) == Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, id), 2n) || _, u => id, u => Tree.space_of(q, xs, Tree.parent(xs, id)))(Unit{}) : Nat}
      %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(xs, id), 2n), True{}, ek) : {Bool.pick(Unit -> Nat, _ || False{}, u => id, u => Tree.space_of(p, xs, Tree.parent(xs, id)))(Unit{}) == Bool.pick(Unit -> Nat, _ || False{}, u => id, u => Tree.space_of(q, xs, Tree.parent(xs, id)))(Unit{}) : Nat}
      {==}
    case False{} False{}:
      %Equal.sym(Bool, Nat.is_eq(id, 0n), False{}, ez) : {Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, id), 2n) || _, u => id, u => Tree.space_of(p, xs, Tree.parent(xs, id)))(Unit{}) == Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, id), 2n) || _, u => id, u => Tree.space_of(q, xs, Tree.parent(xs, id)))(Unit{}) : Nat}
      %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(xs, id), 2n), False{}, ek) : {Bool.pick(Unit -> Nat, _ || False{}, u => id, u => Tree.space_of(p, xs, Tree.parent(xs, id)))(Unit{}) == Bool.pick(Unit -> Nat, _ || False{}, u => id, u => Tree.space_of(q, xs, Tree.parent(xs, id)))(Unit{}) : Nat}
      ih(SA.nt_step(xs, id, p, a, ez, ek), SA.nt_step(xs, id, q, b, ez, ek))

def space_stable(p: Nat, q: Nat, +xs: List<&2, T.Fact>, +id: Nat, a: {Tree.alive_path(p, P.proj(TF.TC(), xs), id) == True{} : Bool}, b: {Tree.alive_path(q, P.proj(TF.TC(), xs), id) == True{} : Bool}) -> {Tree.space_of(p, xs, id) == Tree.space_of(q, xs, id) : Nat}:
  match p q:
    case 0n _:
      L.absurd_ft({Tree.space_of(0n, xs, id) == Tree.space_of(q, xs, id) : Nat}, a)
    case 1n+pp 0n:
      L.absurd_ft({Tree.space_of(1n+pp, xs, id) == Tree.space_of(0n, xs, id) : Nat}, b)
    case 1n+(+pp) 1n+(+qq):
      space_stable_case(Nat.is_eq(id, 0n), Nat.is_eq(Tree.node_kind(xs, id), 2n), pp, qq, xs, id, {==}, {==}, a, b, x => y => space_stable(pp, qq, xs, Tree.parent(xs, id), x, y))

def ancestor_stable(+p: Nat, +q: Nat, +xs: List<&2, T.Fact>, +space: Nat, +id: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +sk: {Nat.is_eq(Tree.node_kind(xs, space), 2n) == True{} : Bool}, +a: {Tree.alive_path(p, P.proj(TF.TC(), xs), id) == True{} : Bool}, +b: {Tree.alive_path(q, P.proj(TF.TC(), xs), id) == True{} : Bool}) -> {Tree.ancestor(p, xs, space, id) == Tree.ancestor(q, xs, space, id) : Bool}:
  %Equal.sym(Bool, Tree.ancestor(p, xs, space, id), Nat.is_eq(Tree.space_of(p, xs, id), space), SC.ch(p, xs, id, space, ts, sk, a)) : {_ == Tree.ancestor(q, xs, space, id) : Bool}
  %Equal.sym(Bool, Tree.ancestor(q, xs, space, id), Nat.is_eq(Tree.space_of(q, xs, id), space), SC.ch(q, xs, id, space, ts, sk, b)) : {Nat.is_eq(Tree.space_of(p, xs, id), space) == _ : Bool}
  %Equal.sym(Nat, Tree.space_of(p, xs, id), Tree.space_of(q, xs, id), space_stable(p, q, xs, id, a, b)) : {Nat.is_eq(_, space) == Nat.is_eq(Tree.space_of(q, xs, id), space) : Bool}
  {==}

def ancestor_bounded(+xs: List<&2, T.Fact>, +space: Nat, +id: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +ep: {EL.EP(xs) == True{} : Bool}, +sk: {Nat.is_eq(Tree.node_kind(xs, space), 2n) == True{} : Bool}, +k: {Nat.is_ge(Tree.node_kind(xs, id), 2n) == True{} : Bool}) -> {Tree.ancestor(1n+List.length(&2, T.Fact, xs), xs, space, id) == Tree.ancestor(1n+PN.cnt(P.proj(TF.TC(), xs)), xs, space, id) : Bool}:
  ancestor_stable(1n+List.length(&2, T.Fact, xs), 1n+PN.cnt(P.proj(TF.TC(), xs)), xs, space, id, ts, sk, SE.ep_at(xs, id, ep, k), AS0.ebx_of(xs, id, ep, k))

def ancestor_frame_known(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +space: Nat, +id: Nat, +fr: {P.proj(TF.TC(), ys) == P.proj(TF.TC(), xs) : List<&2, T.Fact>}, +tsx: {TS.ts(xs, xs) == True{} : Bool}, +tsy: {TS.ts(ys, ys) == True{} : Bool}, +epx: {EL.EP(xs) == True{} : Bool}, +epy: {EL.EP(ys) == True{} : Bool}, +skx: {Nat.is_eq(Tree.node_kind(xs, space), 2n) == True{} : Bool}, +sky: {Nat.is_eq(Tree.node_kind(ys, space), 2n) == True{} : Bool}, +kx: {Nat.is_ge(Tree.node_kind(xs, id), 2n) == True{} : Bool}, +ky: {Nat.is_ge(Tree.node_kind(ys, id), 2n) == True{} : Bool}) -> {Tree.beneath(ys, space, id) == Tree.beneath(xs, space, id) : Bool}:
  %Equal.sym(Bool, Tree.beneath(ys, space, id), Tree.ancestor(1n+PN.cnt(P.proj(TF.TC(), ys)), ys, space, id), ancestor_bounded(ys, space, id, tsy, epy, sky, ky)) : {_ == Tree.beneath(xs, space, id) : Bool}
  %Equal.sym(Bool, Tree.beneath(xs, space, id), Tree.ancestor(1n+PN.cnt(P.proj(TF.TC(), xs)), xs, space, id), ancestor_bounded(xs, space, id, tsx, epx, skx, kx)) : {Tree.ancestor(1n+PN.cnt(P.proj(TF.TC(), ys)), ys, space, id) == _ : Bool}
  %ancestor_projection(1n+PN.cnt(P.proj(TF.TC(), ys)), ys, space, id) : {_ == Tree.ancestor(1n+PN.cnt(P.proj(TF.TC(), xs)), xs, space, id) : Bool}
  %ancestor_projection(1n+PN.cnt(P.proj(TF.TC(), xs)), xs, space, id) : {Tree.ancestor(1n+PN.cnt(P.proj(TF.TC(), ys)), P.proj(TF.TC(), ys), space, id) == _ : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(TF.TC(), ys), P.proj(TF.TC(), xs), fr) : {Tree.ancestor(1n+PN.cnt(_), _, space, id) == Tree.ancestor(1n+PN.cnt(P.proj(TF.TC(), xs)), P.proj(TF.TC(), xs), space, id) : Bool}
  {==}

def parent_zero_case(z: Bool, +xs: List<&2, T.Fact>, +id: Nat, +nz: {Nat.is_eq(id, 0n) == False{} : Bool}, +nk: {Nat.is_ge(Tree.node_kind(xs, id), 2n) == False{} : Bool}, ez: {Nat.is_eq(Tree.parent(xs, id), 0n) == z : Bool}) -> {Nat.is_eq(Tree.parent(xs, id), 0n) == True{} : Bool}:
  match z:
    case True{}: ez
    case False{}:
      L.clash({Nat.is_eq(Tree.parent(xs, id), 0n) == True{} : Bool}, Nat.is_ge(Tree.node_kind(xs, id), 2n), SB.kp2(xs, id, nz, ez), nk)

def parent_zero(+xs: List<&2, T.Fact>, +id: Nat, nz: {Nat.is_eq(id, 0n) == False{} : Bool}, nk: {Nat.is_ge(Tree.node_kind(xs, id), 2n) == False{} : Bool}) -> {Nat.is_eq(Tree.parent(xs, id), 0n) == True{} : Bool}:
  parent_zero_case(Nat.is_eq(Tree.parent(xs, id), 0n), xs, id, nz, nk, {==})

def anc_missing(+p: Nat, +xs: List<&2, T.Fact>, +space: Nat, +id: Nat, nz: {Nat.is_eq(id, 0n) == False{} : Bool}, sk: {Nat.is_eq(space, 0n) == False{} : Bool}, pk: {Nat.is_eq(Tree.parent(xs, id), 0n) == True{} : Bool}) -> {Tree.ancestor(1n+p, xs, space, id) == Nat.is_eq(space, id) : Bool}:
  %Equal.sym(Bool, Nat.is_eq(id, 0n), False{}, nz) : {Nat.is_eq(space, id) || Bool.pick(Unit -> Bool, _, u => False{}, u => Tree.ancestor(p, xs, space, Tree.parent(xs, id)))(Unit{}) == Nat.is_eq(space, id) : Bool}
  %Equal.sym(Nat, Tree.parent(xs, id), 0n, N.eq_of_is_eq(Tree.parent(xs, id), 0n, pk)) : {Nat.is_eq(space, id) || Tree.ancestor(p, xs, space, _) == Nat.is_eq(space, id) : Bool}
  %Equal.sym(Bool, Tree.ancestor(p, xs, space, 0n), False{}, AL.az(p, xs, space, sk)) : {Nat.is_eq(space, id) || _ == Nat.is_eq(space, id) : Bool}
  SC.ofs(Nat.is_eq(space, id))

def kind_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +id: Nat, fr: {P.proj(TF.TC(), ys) == P.proj(TF.TC(), xs) : List<&2, T.Fact>}) -> {Tree.node_kind(ys, id) == Tree.node_kind(xs, id) : Nat}:
  %EL.kdn(ys, id) : {_ == Tree.node_kind(xs, id) : Nat}
  %EL.kdn(xs, id) : {Tree.node_kind(P.proj(TF.TC(), ys), id) == _ : Nat}
  %Equal.sym(List<&2, T.Fact>, P.proj(TF.TC(), ys), P.proj(TF.TC(), xs), fr) : {Tree.node_kind(_, id) == Tree.node_kind(P.proj(TF.TC(), xs), id) : Nat}
  {==}

def kind_ge_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +id: Nat, +fr: {P.proj(TF.TC(), ys) == P.proj(TF.TC(), xs) : List<&2, T.Fact>}, +v: Bool, e: {Nat.is_ge(Tree.node_kind(xs, id), 2n) == v : Bool}) -> {Nat.is_ge(Tree.node_kind(ys, id), 2n) == v : Bool}:
  %Equal.sym(Nat, Tree.node_kind(ys, id), Tree.node_kind(xs, id), kind_frame(xs, ys, id, fr)) : {Nat.is_ge(_, 2n) == v : Bool}
  e

def kind_space_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +space: Nat, +fr: {P.proj(TF.TC(), ys) == P.proj(TF.TC(), xs) : List<&2, T.Fact>}, e: {Nat.is_eq(Tree.node_kind(xs, space), 2n) == True{} : Bool}) -> {Nat.is_eq(Tree.node_kind(ys, space), 2n) == True{} : Bool}:
  %Equal.sym(Nat, Tree.node_kind(ys, space), Tree.node_kind(xs, space), kind_frame(xs, ys, space, fr)) : {Nat.is_eq(_, 2n) == True{} : Bool}
  e

def ancestor_absent_zero(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +space: Nat, +id: Nat, iz: {Nat.is_eq(id, 0n) == True{} : Bool}, +snz: {Nat.is_eq(space, 0n) == False{} : Bool}) -> {Tree.beneath(ys, space, id) == Tree.beneath(xs, space, id) : Bool}:
  %Equal.sym(Nat, id, 0n, N.eq_of_is_eq(id, 0n, iz)) : {Tree.beneath(ys, space, _) == Tree.beneath(xs, space, _) : Bool}
  %Equal.sym(Bool, Tree.ancestor(1n+List.length(&2, T.Fact, ys), ys, space, 0n), False{}, AL.az(1n+List.length(&2, T.Fact, ys), ys, space, snz)) : {_ == Tree.ancestor(1n+List.length(&2, T.Fact, xs), xs, space, 0n) : Bool}
  Equal.sym(Bool, Tree.ancestor(1n+List.length(&2, T.Fact, xs), xs, space, 0n), False{}, AL.az(1n+List.length(&2, T.Fact, xs), xs, space, snz))

def ancestor_frame_case(k: Bool, z: Bool, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +space: Nat, +id: Nat, +ek: {Nat.is_ge(Tree.node_kind(xs, id), 2n) == k : Bool}, +ez: {Nat.is_eq(id, 0n) == z : Bool}, +fr: {P.proj(TF.TC(), ys) == P.proj(TF.TC(), xs) : List<&2, T.Fact>}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +ep: {EL.EP(xs) == True{} : Bool}, +sk: {Nat.is_eq(Tree.node_kind(xs, space), 2n) == True{} : Bool}) -> {Tree.beneath(ys, space, id) == Tree.beneath(xs, space, id) : Bool}:
  match k z:
    case True{} _:
      ancestor_frame_known(xs, ys, space, id, fr, ts, TF.ts_frame(xs, ys, fr, ts), ep, EL2.ep_frame(xs, ys, fr, ep), sk, kind_space_frame(xs, ys, space, fr, sk), ek, kind_ge_frame(xs, ys, id, fr, True{}, ek))
    case False{} True{}:
      ancestor_absent_zero(xs, ys, space, id, ez, SC.s0(xs, space, sk))
    case False{} False{}:
      %Equal.sym(Bool, Tree.beneath(ys, space, id), Nat.is_eq(space, id), anc_missing(List.length(&2, T.Fact, ys), ys, space, id, ez, SC.s0(xs, space, sk), parent_zero(ys, id, ez, kind_ge_frame(xs, ys, id, fr, False{}, ek)))) : {_ == Tree.beneath(xs, space, id) : Bool}
      Equal.sym(Bool, Tree.beneath(xs, space, id), Nat.is_eq(space, id), anc_missing(List.length(&2, T.Fact, xs), xs, space, id, ez, SC.s0(xs, space, sk), parent_zero(xs, id, ez, ek)))

def ancestor_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +space: Nat, +id: Nat, +fr: {P.proj(TF.TC(), ys) == P.proj(TF.TC(), xs) : List<&2, T.Fact>}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +ep: {EL.EP(xs) == True{} : Bool}, sk: {Nat.is_eq(Tree.node_kind(xs, space), 2n) == True{} : Bool}) -> {Tree.beneath(ys, space, id) == Tree.beneath(xs, space, id) : Bool}:
  ancestor_frame_case(Nat.is_ge(Tree.node_kind(xs, id), 2n), Nat.is_eq(id, 0n), xs, ys, space, id, {==}, {==}, fr, ts, ep, sk)

def route_bool(a: Bool, k: Bool, +x: Bool, +y: Bool, eq: {k == True{} : Bool} -> {x == y : Bool}) -> {(a && k) && x == (a && k) && y : Bool}:
  match a k:
    case True{} True{}: eq({==})
    case True{} False{}: {==}
    case False{} _: {==}

def actor_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, actor: T.Actor, +fg: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fa: {P.proj([2n], ys) == P.proj([2n], xs) : List<&2, T.Fact>}) -> {V.admin_actor(ys, actor) == V.admin_actor(xs, actor) : Bool}:
  match actor:
    case T.Person{+u}: LR.admin_eq(xs, ys, u, fg, fa)
    case T.Token{a}: {==}
    case T.Sync{}: {==}
    case T.SignIn{}: {==}

def route_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +actor: T.Actor, +space: Nat, +id: Nat, +ft: {P.proj(TF.TC(), ys) == P.proj(TF.TC(), xs) : List<&2, T.Fact>}, +fg: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fa: {P.proj([2n], ys) == P.proj([2n], xs) : List<&2, T.Fact>}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +ep: {EL.EP(xs) == True{} : Bool}) -> {(V.admin_actor(ys, actor) && Nat.is_eq(Tree.node_kind(ys, space), 2n)) && Tree.beneath(ys, space, id) == (V.admin_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n)) && Tree.beneath(xs, space, id) : Bool}:
  %Equal.sym(Bool, V.admin_actor(ys, actor), V.admin_actor(xs, actor), actor_frame(xs, ys, actor, fg, fa)) : {(_ && Nat.is_eq(Tree.node_kind(ys, space), 2n)) && Tree.beneath(ys, space, id) == (V.admin_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n)) && Tree.beneath(xs, space, id) : Bool}
  %Equal.sym(Nat, Tree.node_kind(ys, space), Tree.node_kind(xs, space), kind_frame(xs, ys, space, ft)) : {(V.admin_actor(xs, actor) && Nat.is_eq(_, 2n)) && Tree.beneath(ys, space, id) == (V.admin_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n)) && Tree.beneath(xs, space, id) : Bool}
  route_bool(V.admin_actor(xs, actor), Nat.is_eq(Tree.node_kind(xs, space), 2n), Tree.beneath(ys, space, id), Tree.beneath(xs, space, id), x => ancestor_frame(xs, ys, space, id, ft, ts, ep, x))

def role_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, actor: T.Actor, +fg: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fa: {P.proj([2n], ys) == P.proj([2n], xs) : List<&2, T.Fact>}) -> {AK.role_change_actor(ys, actor) == AK.role_change_actor(xs, actor) : Bool}:
  match actor:
    case T.Person{+u}: actor_frame(xs, ys, T.Person{u}, fg, fa)
    case T.Token{+a}: {==}
    case T.Sync{}: {==}
    case T.SignIn{}: {==}

def route_frame_rc(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +actor: T.Actor, +space: Nat, +id: Nat, +ft: {P.proj(TF.TC(), ys) == P.proj(TF.TC(), xs) : List<&2, T.Fact>}, +fg: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fa: {P.proj([2n], ys) == P.proj([2n], xs) : List<&2, T.Fact>}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +ep: {EL.EP(xs) == True{} : Bool}) -> {(AK.role_change_actor(ys, actor) && Nat.is_eq(Tree.node_kind(ys, space), 2n)) && Tree.beneath(ys, space, id) == (AK.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n)) && Tree.beneath(xs, space, id) : Bool}:
  %Equal.sym(Bool, AK.role_change_actor(ys, actor), AK.role_change_actor(xs, actor), role_frame(xs, ys, actor, fg, fa)) : {(_ && Nat.is_eq(Tree.node_kind(ys, space), 2n)) && Tree.beneath(ys, space, id) == (AK.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n)) && Tree.beneath(xs, space, id) : Bool}
  %Equal.sym(Nat, Tree.node_kind(ys, space), Tree.node_kind(xs, space), kind_frame(xs, ys, space, ft)) : {(AK.role_change_actor(xs, actor) && Nat.is_eq(_, 2n)) && Tree.beneath(ys, space, id) == (AK.role_change_actor(xs, actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n)) && Tree.beneath(xs, space, id) : Bool}
  route_bool(AK.role_change_actor(xs, actor), Nat.is_eq(Tree.node_kind(xs, space), 2n), Tree.beneath(ys, space, id), Tree.beneath(xs, space, id), x => ancestor_frame(xs, ys, space, id, ft, ts, ep, x))

def content_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +actor: T.Actor, +space: Nat, +id: Nat, +ft: {P.proj(TF.TC(), ys) == P.proj(TF.TC(), xs) : List<&2, T.Fact>}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +ep: {EL.EP(xs) == True{} : Bool}) -> {AK.content_change(ys, actor, space, id) == AK.content_change(xs, actor, space, id) : Bool}:
  %Equal.sym(Nat, Tree.node_kind(ys, space), Tree.node_kind(xs, space), kind_frame(xs, ys, space, ft)) : {AK.person_actor(actor) && Nat.is_eq(_, 2n) && Tree.beneath(ys, space, id) && Nat.is_ge(Tree.node_kind(ys, id), 3n) == AK.content_change(xs, actor, space, id) : Bool}
  %Equal.sym(Nat, Tree.node_kind(ys, id), Tree.node_kind(xs, id), kind_frame(xs, ys, id, ft)) : {AK.person_actor(actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(ys, space, id) && Nat.is_ge(_, 3n) == AK.content_change(xs, actor, space, id) : Bool}
  Equal.cong(Bool, Bool, b => b && Nat.is_ge(Tree.node_kind(xs, id), 3n), AK.person_actor(actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(ys, space, id), AK.person_actor(actor) && Nat.is_eq(Tree.node_kind(xs, space), 2n) && Tree.beneath(xs, space, id), route_bool(AK.person_actor(actor), Nat.is_eq(Tree.node_kind(xs, space), 2n), Tree.beneath(ys, space, id), Tree.beneath(xs, space, id), x => ancestor_frame(xs, ys, space, id, ft, ts, ep, x)))

def route_access_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +actor: T.Actor, +space: Nat, +id: Nat, +ft: {P.proj(TF.TC(), ys) == P.proj(TF.TC(), xs) : List<&2, T.Fact>}, +fg: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fa: {P.proj([2n], ys) == P.proj([2n], xs) : List<&2, T.Fact>}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +ep: {EL.EP(xs) == True{} : Bool}) -> {AK.space_entry(ys, actor, T.Revoke{id, T.Anonymous{}}, space) == AK.space_entry(xs, actor, T.Revoke{id, T.Anonymous{}}, space) : Bool}:
  %route_frame_rc(xs, ys, actor, space, id, ft, fg, fa, ts, ep) : {(AK.role_change_actor(ys, actor) && Nat.is_eq(Tree.node_kind(ys, space), 2n) && Tree.beneath(ys, space, id)) || AK.content_change(ys, actor, space, id) == _ || AK.content_change(xs, actor, space, id) : Bool}
  %content_frame(xs, ys, actor, space, id, ft, ts, ep) : {(AK.role_change_actor(ys, actor) && Nat.is_eq(Tree.node_kind(ys, space), 2n) && Tree.beneath(ys, space, id)) || AK.content_change(ys, actor, space, id) == (AK.role_change_actor(ys, actor) && Nat.is_eq(Tree.node_kind(ys, space), 2n) && Tree.beneath(ys, space, id)) || _ : Bool}
  {==}

def entry_frame(c: T.SpaceChange, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +actor: T.Actor, +space: Nat, +ft: {P.proj(TF.TC(), ys) == P.proj(TF.TC(), xs) : List<&2, T.Fact>}, +fg: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fa: {P.proj([2n], ys) == P.proj([2n], xs) : List<&2, T.Fact>}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +ep: {EL.EP(xs) == True{} : Bool}) -> {AK.space_entry(ys, actor, R.change_command(c), space) == AK.space_entry(xs, actor, R.change_command(c), space) : Bool}:
  match c:
    case T.SpaceGrant{+r, g, v}: route_access_frame(xs, ys, actor, space, r, ft, fg, fa, ts, ep)
    case T.SpaceRevoke{+r, g}: route_access_frame(xs, ys, actor, space, r, ft, fg, fa, ts, ep)

def step_frame(c: T.SpaceChange, +codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +actor: T.Actor, +fr: {P.proj(codes, ys) == P.proj(codes, xs) : List<&2, T.Fact>}, +ok: {P.outs(codes, [14n, 15n, 27n, 28n]) == True{} : Bool}) -> {P.proj(codes, R.evolve(ys, actor, R.change_command(c))) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match c:
    case T.SpaceGrant{+r, +g, +v}:
      PG.tr(P.proj(codes, R.evolve(ys, actor, T.Grant{r, g, v})), P.proj(codes, ys), P.proj(codes, xs), FR.frame(codes, ys, actor, T.Grant{r, g, v}, ok), fr)
    case T.SpaceRevoke{+r, +g}:
      PG.tr(P.proj(codes, R.evolve(ys, actor, T.Revoke{r, g})), P.proj(codes, ys), P.proj(codes, xs), FR.frame(codes, ys, actor, T.Revoke{r, g}, ok), fr)

def audit_history(changes: List<&2, T.SpaceChange>, +xs: List<&2, T.Fact>, +s: T.State, +actor: T.Actor, +at: Nat, +space: Nat, +ft: {P.proj(TF.TC(), R.snapshot(s)) == P.proj(TF.TC(), xs) : List<&2, T.Fact>}, +fg: {P.proj(LG.GW(), R.snapshot(s)) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fa: {P.proj([2n], R.snapshot(s)) == P.proj([2n], xs) : List<&2, T.Fact>}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +ep: {EL.EP(xs) == True{} : Bool}) -> {AK.change_entries(changes, xs, actor, space, AK.space_events(s, space)) == AK.space_events(Matrix.singles(changes, s, actor, at), space) : List<&2, T.AuditEntry>}:
  match changes:
    case Nil{}: {==}
    case T.SpaceGrant{+r, +g, +v} <> +rest:
      %entry_frame(T.SpaceGrant{r, g, v}, xs, R.snapshot(s), actor, space, ft, fg, fa, ts, ep) : {AK.change_entries(rest, xs, actor, space, List.filter.put(T.AuditEntry, T.AuditEntry{actor, T.Grant{r, g, v}}, AK.space_events(s, space), _)) == AK.space_events(Matrix.singles(rest, T.Event{s, actor, T.Grant{r, g, v}, at}, actor, at), space) : List<&2, T.AuditEntry>}
      audit_history(rest, xs, T.Event{s, actor, T.Grant{r, g, v}, at}, actor, at, space, step_frame(T.SpaceGrant{r, g, v}, TF.TC(), xs, R.snapshot(s), actor, ft, {==}), step_frame(T.SpaceGrant{r, g, v}, LG.GW(), xs, R.snapshot(s), actor, fg, {==}), step_frame(T.SpaceGrant{r, g, v}, [2n], xs, R.snapshot(s), actor, fa, {==}), ts, ep)
    case T.SpaceRevoke{+r, +g} <> +rest:
      %entry_frame(T.SpaceRevoke{r, g}, xs, R.snapshot(s), actor, space, ft, fg, fa, ts, ep) : {AK.change_entries(rest, xs, actor, space, List.filter.put(T.AuditEntry, T.AuditEntry{actor, T.Revoke{r, g}}, AK.space_events(s, space), _)) == AK.space_events(Matrix.singles(rest, T.Event{s, actor, T.Revoke{r, g}, at}, actor, at), space) : List<&2, T.AuditEntry>}
      audit_history(rest, xs, T.Event{s, actor, T.Revoke{r, g}, at}, actor, at, space, step_frame(T.SpaceRevoke{r, g}, TF.TC(), xs, R.snapshot(s), actor, ft, {==}), step_frame(T.SpaceRevoke{r, g}, LG.GW(), xs, R.snapshot(s), actor, fg, {==}), step_frame(T.SpaceRevoke{r, g}, [2n], xs, R.snapshot(s), actor, fa, {==}), ts, ep)

def audit_result(+s: T.State, +valid: {K.reachable(s) == True{} : Bool}, +actor: T.Actor, +changes: List<&2, T.SpaceChange>, +at: Nat, +q: T.Request, +space: Nat) -> {K.audit(T.Event{s, actor, T.AdminBatch{changes}, at}, q, space) == K.audit(Matrix.singles(changes, s, actor, at), q, space) : List<&2, T.AuditEntry>}:
  %Equal.sym(List<&2, T.Fact>, R.snapshot(Matrix.singles(changes, s, actor, at)), R.change_grants(changes, R.snapshot(s)), snapshots(changes, s, actor, at)) : {K.audit(T.Event{s, actor, T.AdminBatch{changes}, at}, q, space) == Bool.pick(List<&2, T.AuditEntry>, V.can(_, q, T.Audit{}, space) || (Nat.is_eq(Tree.node_kind(_, space), 2n) && F.flag(_, T.Tombstone{}, space) && AK.request_admin(_, q)), AK.space_events(Matrix.singles(changes, s, actor, at), space), Nil{}) : List<&2, T.AuditEntry>}
  %Equal.sym(List<&2, T.AuditEntry>, AK.change_entries(changes, R.snapshot(s), actor, space, AK.space_events(s, space)), AK.space_events(Matrix.singles(changes, s, actor, at), space), audit_history(changes, R.snapshot(s), s, actor, at, space, {==}, {==}, {==}, TR.reach(s, valid), ER.reach(s, valid))) : {Bool.pick(List<&2, T.AuditEntry>, V.can(R.change_grants(changes, R.snapshot(s)), q, T.Audit{}, space) || (Nat.is_eq(Tree.node_kind(R.change_grants(changes, R.snapshot(s)), space), 2n) && F.flag(R.change_grants(changes, R.snapshot(s)), T.Tombstone{}, space) && AK.request_admin(R.change_grants(changes, R.snapshot(s)), q)), _, Nil{}) == Bool.pick(List<&2, T.AuditEntry>, V.can(R.change_grants(changes, R.snapshot(s)), q, T.Audit{}, space) || (Nat.is_eq(Tree.node_kind(R.change_grants(changes, R.snapshot(s)), space), 2n) && F.flag(R.change_grants(changes, R.snapshot(s)), T.Tombstone{}, space) && AK.request_admin(R.change_grants(changes, R.snapshot(s)), q)), AK.space_events(Matrix.singles(changes, s, actor, at), space), Nil{}) : List<&2, T.AuditEntry>}
  {==}

def Matrix.admin_batch_applies_changes_in_order(s, valid, actor, changes, at, q, space):
  %Equal.sym(List<&2, T.Fact>, R.snapshot(Matrix.singles(changes, s, actor, at)), R.change_grants(changes, R.snapshot(s)), snapshots(changes, s, actor, at)) : {(R.change_grants(changes, R.snapshot(s)), K.audit(T.Event{s, actor, T.AdminBatch{changes}, at}, q, space)) == (_, K.audit(Matrix.singles(changes, s, actor, at), q, space)) : List<&2, T.Fact> & List<&2, T.AuditEntry>}
  %Equal.sym(List<&2, T.AuditEntry>, K.audit(T.Event{s, actor, T.AdminBatch{changes}, at}, q, space), K.audit(Matrix.singles(changes, s, actor, at), q, space), audit_result(s, valid, actor, changes, at, q, space)) : {(R.change_grants(changes, R.snapshot(s)), _) == (R.change_grants(changes, R.snapshot(s)), K.audit(Matrix.singles(changes, s, actor, at), q, space)) : List<&2, T.Fact> & List<&2, T.AuditEntry>}
  {==}
