import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./lists2.bend as M
import ./sets.bend as T
import ./card.bend as C
import ./reachtab.bend as RT
import ./sched3.bend as H3
import ./sched4.bend as F
import ./sched6.bend as Y
import ./sched7.bend as Z
import ./runat5.bend as G
import ./dep.bend as DP
import ./dep2.bend as DQ

def has_append_r(+a: List<&2, Nat>, +b: List<&2, Nat>, +x: Nat, +h: {K.has(b, x) == True{} : Bool}) -> {K.has(List.append(&2, Nat, a, b), x) == True{} : Bool}:
  match a:
    case Nil{}:
      h
    case +k <> +t:
      S.has_there(k, List.append(&2, Nat, t, b), x, has_append_r(t, b, x, h))

def plan_ids_append(+pre: List<&2, K.PlanColumn>, +rest: List<&2, K.PlanColumn>) -> {Laws.plan_ids(List.append(&2, K.PlanColumn, pre, rest)) == List.append(&2, Nat, Laws.plan_ids(pre), Laws.plan_ids(rest)) : List<&2, Nat>}:
  match pre:
    case Nil{}:
      {==}
    case K.PlanColumn{+id, deps, fixed} <> +t:
      %plan_ids_append(t, rest) : {id <> Laws.plan_ids(List.append(&2, K.PlanColumn, t, rest)) == id <> _ : List<&2, Nat>}
      {==}

def before_ins(+a: List<&2, Nat>, +b: List<&2, Nat>, +dep: Nat, +id: Nat, +hdep: {K.has(a, dep) == True{} : Bool}, +hid: {K.has(a, id) == False{} : Bool}) -> {Laws.before(List.append(&2, Nat, a, id <> b), dep, id) == True{} : Bool}:
  match a:
    case Nil{}:
      L.absurd_ft({Laws.before(id <> b, dep, id) == True{} : Bool}, hdep)
    case +x <> +t:
      Equal.trans(Bool, Laws.before(x <> List.append(&2, Nat, t, id <> b), dep, id), Bool.pick(Unit -> Bool, Nat.is_eq(x, dep), v => K.has(List.append(&2, Nat, t, id <> b), id), v => Laws.before(List.append(&2, Nat, t, id <> b), dep, id))(Unit{}), True{},
        L.pick_f(Bool, False{}, Bool.pick(Unit -> Bool, Nat.is_eq(x, dep), v => K.has(List.append(&2, Nat, t, id <> b), id), v => Laws.before(List.append(&2, Nat, t, id <> b), dep, id))(Unit{}), Nat.is_eq(x, id), C.not_has_head(x, t, id, hid)),
        N.eq_dec({Bool.pick(Unit -> Bool, Nat.is_eq(x, dep), v => K.has(List.append(&2, Nat, t, id <> b), id), v => Laws.before(List.append(&2, Nat, t, id <> b), dep, id))(Unit{}) == True{} : Bool}, x, dep,
          +y => Equal.trans(Bool, Bool.pick(Unit -> Bool, Nat.is_eq(x, dep), v => K.has(List.append(&2, Nat, t, id <> b), id), v => Laws.before(List.append(&2, Nat, t, id <> b), dep, id))(Unit{}), K.has(List.append(&2, Nat, t, id <> b), id), True{}, L.pick_t(Bool, K.has(List.append(&2, Nat, t, id <> b), id), Laws.before(List.append(&2, Nat, t, id <> b), dep, id), Nat.is_eq(x, dep), y), has_append_r(t, id <> b, id, S.has_here(id, b, id, N.is_eq_refl(id)))),
          +n => Equal.trans(Bool, Bool.pick(Unit -> Bool, Nat.is_eq(x, dep), v => K.has(List.append(&2, Nat, t, id <> b), id), v => Laws.before(List.append(&2, Nat, t, id <> b), dep, id))(Unit{}), Laws.before(List.append(&2, Nat, t, id <> b), dep, id), True{}, L.pick_f(Bool, K.has(List.append(&2, Nat, t, id <> b), id), Laws.before(List.append(&2, Nat, t, id <> b), dep, id), Nat.is_eq(x, dep), n), before_ins(t, b, dep, id, S.has_split_tail(x, t, dep, n, hdep), C.not_has_tail(x, t, id, hid)))))

def ready_has(+ds: List<&2, Nat>, +id: Nat, +rs: List<&2, K.Reach>, +st: List<&2, Nat>, +d: Nat, +rdy: {K.ready(ds, id, rs, st) == True{} : Bool}, +hd: {K.has(ds, d) == True{} : Bool}) -> {K.has(st, d) || K.same_loop(rs, id, d) == True{} : Bool}:
  match ds:
    case Nil{}:
      L.absurd_ft({K.has(st, d) || K.same_loop(rs, id, d) == True{} : Bool}, hd)
    case +k <> +t:
      S.has_split({K.has(st, d) || K.same_loop(rs, id, d) == True{} : Bool}, k, t, d, hd,
        +y => L.subst(Nat, k, d, w => {K.has(st, w) || K.same_loop(rs, id, w) == True{} : Bool}, N.eq_of_is_eq(k, d, y), L.and_l(K.has(st, k) || K.same_loop(rs, id, k), K.ready(t, id, rs, st), rdy)),
        +r => ready_has(t, id, rs, st, d, L.and_r(K.has(st, k) || K.same_loop(rs, id, k), K.ready(t, id, rs, st), rdy), r))

def outside_pb(+g: List<&2, K.Column>, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +dep: Nat, +ld: {K.has(K.ids(g), dep) == True{} : Bool}, +hd: {K.has(deps, dep) == True{} : Bool}, +out: {K.has(K.reachable(g, dep), id) == False{} : Bool}, +pbx: Z.PB(g, id, deps, own)) -> {Laws.before(Laws.plan_ids(K.planColumns(g)), dep, id) == True{} : Bool}:
  match pbx:
    case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, rdy}}}}:
      L.subst(List<&2, Nat>, List.append(&2, Nat, Laws.plan_ids(pre), id <> Laws.plan_ids(post)), Laws.plan_ids(K.planColumns(g)), w => {Laws.before(w, dep, id) == True{} : Bool},
        Equal.sym(List<&2, Nat>, Laws.plan_ids(K.planColumns(g)), List.append(&2, Nat, Laws.plan_ids(pre), id <> Laws.plan_ids(post)),
          Equal.trans(List<&2, Nat>, Laws.plan_ids(K.planColumns(g)), Laws.plan_ids(List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, Y.fx(g, id, own)} <> post)), List.append(&2, Nat, Laws.plan_ids(pre), id <> Laws.plan_ids(post)),
            Equal.cong(List<&2, K.PlanColumn>, List<&2, Nat>, w => Laws.plan_ids(w), K.planColumns(g), List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, Y.fx(g, id, own)} <> post), eq),
            plan_ids_append(pre, K.PlanColumn{id, deps, Y.fx(g, id, own)} <> post))),
        before_ins(Laws.plan_ids(pre), Laws.plan_ids(post), dep, id,
          L.or_cases({K.has(Laws.plan_ids(pre), dep) == True{} : Bool}, K.has(Laws.plan_ids(pre), dep), K.has(Nil{}, dep), Z.place_has(pre, Nil{}, dep, DQ.or_t_nf(K.has(F.place(pre, Nil{}), dep), K.same_loop(K.reach_table(g, g), id, dep), ready_has(deps, id, K.reach_table(g, g), F.place(pre, Nil{}), dep, rdy, hd), RT.outside_not_same(g, id, dep, ld, out))),
            +l => l,
            +r => L.absurd_ft({K.has(Laws.plan_ids(pre), dep) == True{} : Bool}, r)),
          G.pre_not_has(pre, post, id, uq)))

def outside_s(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +dep: Nat, +dependency: {K.has(K.deps_of(g, id), dep) == True{} : Bool}, +out: {K.has(K.reachable(g, dep), id) == False{} : Bool}, +ex: Sigma<&2, &2, List<&2, Nat>, d => Sigma<&2, &2, Maybe<&2, K.Error>, o => {Laws.input_column(g, id) == Some{K.Column{id, d, o}} : Maybe<&2, K.Column>}>>) -> {Laws.before(Laws.plan_ids(K.planColumns(g)), dep, id) == True{} : Bool}:
  match ex:
    case Tuple{deps, Tuple{own, hin}}:
      outside_pb(g, id, deps, own, dep, RT.dep_listed(g, v, id, dep, lid, dependency), L.subst(List<&2, Nat>, K.deps_of(g, id), deps, w => {K.has(w, dep) == True{} : Bool}, H3.deps_of_input(g, id, deps, own, hin), dependency), out, Z.plan_bundle(g, v, id, deps, own, hin))

def outside_top(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +dep: Nat, +dependency: {K.has(K.deps_of(g, id), dep) == True{} : Bool}, +out: {K.has(K.reachable(g, dep), id) == False{} : Bool}) -> {Laws.before(Laws.plan_ids(K.planColumns(g)), dep, id) == True{} : Bool}:
  outside_s(g, v, id, lid, dep, dependency, out, DP.input_of_ids(g, id, lid))

def Laws.dependencies_outside_loop_come_first(graph, valid, id, listed, dep, dependency, outside):
  outside_top(graph, valid, id, listed, dep, dependency, outside)
