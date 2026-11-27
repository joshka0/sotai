import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./nat.bend as N
import ./logic.bend as L

def and_eq(+a: Bool, +b: Bool, +c: Bool, +d: Bool, +h1: {a == b : Bool}, +h2: {c == d : Bool}) -> {a && c == b && d : Bool}:
  Equal.trans(Bool, a && c, b && c, b && d, Equal.cong(Bool, Bool, x => x && c, a, b, h1), Equal.cong(Bool, Bool, x => b && x, c, d, h2))

def origin_sym(a: K.Origin, b: K.Origin) -> {K.origin_eq(a, b) == K.origin_eq(b, a) : Bool}:
  match a b:
    case K.Person{} K.Person{}: {==}
    case K.Person{} K.Agent{}: {==}
    case K.Person{} K.System{}: {==}
    case K.Agent{} K.Person{}: {==}
    case K.Agent{} K.Agent{}: {==}
    case K.Agent{} K.System{}: {==}
    case K.System{} K.Person{}: {==}
    case K.System{} K.Agent{}: {==}
    case K.System{} K.System{}: {==}

def nats_sym(xs: List<&2, Nat>, ys: List<&2, Nat>) -> {K.nats_eq(xs, ys) == K.nats_eq(ys, xs) : Bool}:
  match xs ys:
    case Nil{} Nil{}: {==}
    case Nil{} Con{y, yt}: {==}
    case Con{x, xt} Nil{}: {==}
    case Con{+x, +xt} Con{+y, +yt}: and_eq(Nat.is_eq(x, y), Nat.is_eq(y, x), K.nats_eq(xt, yt), K.nats_eq(yt, xt), N.is_eq_sym(x, y), nats_sym(xt, yt))

def value_sym(a: K.Value, b: K.Value) -> {K.value_eq(a, b) == K.value_eq(b, a) : Bool}:
  match a b:
    case K.Tok{x} K.Tok{y}: N.is_eq_sym(x, y)
    case K.Tok{x} K.Arr{ys}: {==}
    case K.Arr{xs} K.Tok{y}: {==}
    case K.Arr{xs} K.Arr{ys}: nats_sym(xs, ys)

def change_of(cs: List<&2, K.Change>, +f: Nat) -> {K.change_of(cs, f) == Laws.change_at(cs, f) : Maybe<&2, K.Change>}:
  match cs:
    case Nil{}: {==}
    case Con{K.Change{+g, +b, +a}, +rest}:
      Equal.cong(Maybe<&2, K.Change>, Maybe<&2, K.Change>, x => Bool.pick(Unit -> Maybe<&2, K.Change>, Nat.is_eq(f, g), u => Some{K.Change{g, b, a}}, u => x)(Unit{}), K.change_of(rest, f), Laws.change_at(rest, f), change_of(rest, f))

def nats_refl(xs: List<&2, Nat>) -> {K.nats_eq(xs, xs) == True{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}: and_eq(Nat.is_eq(x, x), True{}, K.nats_eq(rest, rest), True{}, N.is_eq_refl(x), nats_refl(rest))

def value_refl(v: K.Value) -> {K.value_eq(v, v) == True{} : Bool}:
  match v:
    case K.Tok{x}: N.is_eq_refl(x)
    case K.Arr{xs}: nats_refl(xs)

def nats_reflect(xs: List<&2, Nat>, ys: List<&2, Nat>, +h: {K.nats_eq(xs, ys) == True{} : Bool}) -> {xs == ys : List<&2, Nat>}:
  match xs ys:
    case Nil{} Nil{}: {==}
    case Nil{} Con{+y, +yt}: L.absurd_ft({Nil{} == y <> yt : List<&2, Nat>}, h)
    case Con{+x, +xt} Nil{}: L.absurd_ft({x <> xt == Nil{} : List<&2, Nat>}, h)
    case Con{+x, +xt} Con{+y, +yt}:
      +he = N.eq_of_is_eq(x, y, L.and_l(Nat.is_eq(x, y), K.nats_eq(xt, yt), h))
      +ht = nats_reflect(xt, yt, L.and_r(Nat.is_eq(x, y), K.nats_eq(xt, yt), h))
      Equal.trans(List<&2, Nat>, x <> xt, y <> xt, y <> yt, Equal.cong(Nat, List<&2, Nat>, z => z <> xt, x, y, he), Equal.cong(List<&2, Nat>, List<&2, Nat>, z => y <> z, xt, yt, ht))

def value_reflect(a: K.Value, b: K.Value, +h: {K.value_eq(a, b) == True{} : Bool}) -> {a == b : K.Value}:
  match a b:
    case K.Tok{+x} K.Tok{+y}: Equal.cong(Nat, K.Value, z => K.Tok{z}, x, y, N.eq_of_is_eq(x, y, h))
    case K.Tok{+x} K.Arr{+ys}: L.absurd_ft({K.Tok{x} == K.Arr{ys} : K.Value}, h)
    case K.Arr{+xs} K.Tok{+y}: L.absurd_ft({K.Arr{xs} == K.Tok{y} : K.Value}, h)
    case K.Arr{+xs} K.Arr{+ys}: Equal.cong(List<&2, Nat>, K.Value, z => K.Arr{z}, xs, ys, nats_reflect(xs, ys, h))
