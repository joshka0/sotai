import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L

def result_stack(acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>) -> {Laws.origin_stack(K.origin_result(acc, o, done)) == K.Stack{K.without_origin(done, o), Nil{}} : K.Stack}:
  match acc:
    case K.FieldAcc{patch, skipped}: {==}

def result_counts(acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>) -> {Laws.origin_counts(K.origin_result(acc, o, done)) == (K.count_origin(done, o, True{}), K.count_origin(done, o, False{})) : Nat & Nat}:
  match acc:
    case K.FieldAcc{patch, skipped}: {==}

def kind_count(+k: K.EntryKind, local: Bool) -> {K.bool_eq(K.is_local(k), local) == Laws.kind_is(k, local) : Bool}:
  match k local:
    case K.LocalStep{} True{}: {==}
    case K.LocalStep{} False{}: {==}
    case K.BarrierStep{} True{}: {==}
    case K.BarrierStep{} False{}: {==}

def counts(done: List<&2, K.Entry>, +o: K.Origin, +local: Bool) -> {K.count_origin(done, o, local) == Laws.count(done, o, local) : Nat}:
  match done:
    case Nil{}: {==}
    case Con{K.Entry{i, +eo, t, +k, cs}, +rest}:
      %Equal.sym(Bool, K.bool_eq(K.is_local(k), local), Laws.kind_is(k, local), kind_count(k, local)) : {Bool.pick(Nat, K.origin_eq(eo, o) && _, 1n+K.count_origin(rest, o, local), K.count_origin(rest, o, local)) == Laws.count(K.Entry{i, eo, t, k, cs} <> rest, o, local) : Nat}
      Equal.cong(Nat, Nat, +x => Bool.pick(Nat, K.origin_eq(eo, o) && Laws.kind_is(k, local), 1n+x, x), K.count_origin(rest, o, local), Laws.count(rest, o, local), counts(rest, o, local))

def counts_absent(done: List<&2, K.Entry>, +o: K.Origin, +local: Bool, +h: {Laws.any_origin(done, o) == False{} : Bool}) -> {Laws.count(done, o, local) == 0n : Nat}:
  match done:
    case Nil{}: {==}
    case Con{K.Entry{i, +eo, t, +k, cs}, +rest}:
      +eq = K.origin_eq(eo, o)
      +no = L.or_f_l(eq, Laws.any_origin(rest, o), h)
      Equal.trans(Nat, Laws.count(K.Entry{i, eo, t, k, cs} <> rest, o, local), Laws.count(rest, o, local), 0n,
        L.bpick_f(Nat, 1n+Laws.count(rest, o, local), Laws.count(rest, o, local), eq && Laws.kind_is(k, local), L.and_f_l(eq, Laws.kind_is(k, local), no)),
        counts_absent(rest, o, local, L.or_f_r(eq, Laws.any_origin(rest, o), h)))
