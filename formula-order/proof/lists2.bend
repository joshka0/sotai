import Base
import ./logic.bend as L
import ./nat.bend as N

def append_nil(-A: Data, +xs: List<&2, A>) -> {List.append(&2, A, xs, Nil{}) == xs : List<&2, A>}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      %append_nil(A, t) : {h <> List.append(&2, A, t, Nil{}) == h <> _ : List<&2, A>}
      {==}

def append_assoc(-A: Data, +xs: List<&2, A>, +ys: List<&2, A>, +zs: List<&2, A>) -> {List.append(&2, A, List.append(&2, A, xs, ys), zs) == List.append(&2, A, xs, List.append(&2, A, ys, zs)) : List<&2, A>}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      %append_assoc(A, t, ys, zs) : {h <> List.append(&2, A, List.append(&2, A, t, ys), zs) == h <> _ : List<&2, A>}
      {==}

def append_snoc(-A: Data, +xs: List<&2, A>, +h: A, +acc: List<&2, A>) -> {List.append(&2, A, List.append(&2, A, xs, [h]), acc) == List.append(&2, A, xs, h <> acc) : List<&2, A>}:
  Equal.trans(List<&2, A>, List.append(&2, A, List.append(&2, A, xs, [h]), acc), List.append(&2, A, xs, List.append(&2, A, [h], acc)), List.append(&2, A, xs, h <> acc), append_assoc(A, xs, [h], acc), {==})

def rev_go(-A: Data, +xs: List<&2, A>, +acc: List<&2, A>) -> {List.reverse.go(&2, A, xs, acc) == List.append(&2, A, List.reverse.go(&2, A, xs, Nil{}), acc) : List<&2, A>}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      Equal.trans(List<&2, A>, List.reverse.go(&2, A, t, h <> acc), List.append(&2, A, List.reverse.go(&2, A, t, Nil{}), h <> acc), List.append(&2, A, List.reverse.go(&2, A, h <> t, Nil{}), acc),
        rev_go(A, t, h <> acc),
        Equal.trans(List<&2, A>, List.append(&2, A, List.reverse.go(&2, A, t, Nil{}), h <> acc), List.append(&2, A, List.append(&2, A, List.reverse.go(&2, A, t, Nil{}), [h]), acc), List.append(&2, A, List.reverse.go(&2, A, h <> t, Nil{}), acc),
          Equal.sym(List<&2, A>, List.append(&2, A, List.append(&2, A, List.reverse.go(&2, A, t, Nil{}), [h]), acc), List.append(&2, A, List.reverse.go(&2, A, t, Nil{}), h <> acc), append_snoc(A, List.reverse.go(&2, A, t, Nil{}), h, acc)),
          Equal.cong(List<&2, A>, List<&2, A>, w => List.append(&2, A, w, acc), List.append(&2, A, List.reverse.go(&2, A, t, Nil{}), [h]), List.reverse.go(&2, A, t, [h]), Equal.sym(List<&2, A>, List.reverse.go(&2, A, t, [h]), List.append(&2, A, List.reverse.go(&2, A, t, Nil{}), [h]), rev_go(A, t, [h])))))
