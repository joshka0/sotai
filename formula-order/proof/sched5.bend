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
import ./sched1.bend as P1
import ./sched4.bend as F

def pcid(+e: K.PlanColumn) -> Nat:
  match e:
    case K.PlanColumn{id, deps, fixed}:
      id

def pcdeps(+e: K.PlanColumn) -> List<&2, Nat>:
  match e:
    case K.PlanColumn{id, deps, fixed}:
      deps

def place_append(+pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +e: K.PlanColumn, +st: List<&2, Nat>) -> {F.place(List.append(&2, K.PlanColumn, pre, e <> post), st) == F.place(post, pcid(e) <> F.place(pre, st)) : List<&2, Nat>}:
  match pre:
    case Nil{}:
      match e:
        case K.PlanColumn{+id, +deps, +fixed}:
          {==}
    case K.PlanColumn{+id, deps, fixed} <> +rest:
      place_append(rest, post, e, id <> st)

def ord_split(+pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +e: K.PlanColumn, +rs: List<&2, K.Reach>, +st: List<&2, Nat>, +h: {F.ord(List.append(&2, K.PlanColumn, pre, e <> post), rs, st) == True{} : Bool}) -> {K.ready(pcdeps(e), pcid(e), rs, F.place(pre, st)) == True{} : Bool}:
  match pre:
    case Nil{}:
      match e:
        case K.PlanColumn{+id, +deps, +fixed}:
          L.and_l(K.ready(deps, id, rs, st), F.ord(post, rs, id <> st), h)
    case K.PlanColumn{+id, +deps, fixed} <> +rest:
      ord_split(rest, post, e, rs, id <> st, L.and_r(K.ready(deps, id, rs, st), F.ord(List.append(&2, K.PlanColumn, rest, e <> post), rs, id <> st), h))

def place_unique_tail(+pl: List<&2, K.PlanColumn>, +st: List<&2, Nat>, +u: {K.unique(F.place(pl, st)) == True{} : Bool}) -> {K.unique(st) == True{} : Bool}:
  match pl:
    case Nil{}:
      u
    case K.PlanColumn{+id, deps, fixed} <> +rest:
      C.unique_tail(id, st, place_unique_tail(rest, id <> st, u))

def plan_clash(+id: Nat, +x: Nat, +st: List<&2, Nat>, +y: {Nat.is_eq(id, x) == True{} : Bool}, +h: {K.has(st, x) == True{} : Bool}, +nm: {K.has(st, id) == False{} : Bool}) -> {True{} == False{} : Bool}:
  L.clash({True{} == False{} : Bool}, K.has(st, id), L.subst(Nat, x, id, w => {K.has(st, w) == True{} : Bool}, Equal.sym(Nat, id, x, N.eq_of_is_eq(id, x, y)), h), nm)

def place_disj(+pl: List<&2, K.PlanColumn>, +st: List<&2, Nat>, +x: Nat, +u: {K.unique(F.place(pl, st)) == True{} : Bool}, +h: {K.has(st, x) == True{} : Bool}) -> {K.has(Laws.plan_ids(pl), x) == False{} : Bool}:
  match pl:
    case Nil{}:
      {==}
    case K.PlanColumn{+id, +deps, fixed} <> +rest:
      N.eq_dec({K.has(id <> Laws.plan_ids(rest), x) == False{} : Bool}, id, x,
        +y => L.absurd({K.has(id <> Laws.plan_ids(rest), x) == False{} : Bool}, plan_clash(id, x, st, y, h, C.unique_head(id, st, place_unique_tail(rest, id <> st, u)))),
        +n => Equal.trans(Bool, K.has(id <> Laws.plan_ids(rest), x), K.has(Laws.plan_ids(rest), x), False{}, S.has_skip(id, Laws.plan_ids(rest), x, n), place_disj(rest, id <> st, x, u, S.has_there(id, st, x, h))))
