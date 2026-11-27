import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ../kernel/admission.bend as Adm
import ../laws/intent-admission.bend as IA
import ./logic.bend as L
import ./nat.bend as N
import ./has.bend as H
import ./facts-lib.bend as FL

def kk(x: Bool, y: Bool, z: Bool, e: {x && z == False{} : Bool}) -> {Bool.not(x && y && z) == True{} : Bool}:
  match x y z:
    case True{} True{} True{}:
      L.absurd({Bool.not(True{} && True{} && True{}) == True{} : Bool}, e)
    case True{} True{} False{}:
      {==}
    case True{} False{} True{}:
      L.absurd({Bool.not(True{} && False{} && True{}) == True{} : Bool}, e)
    case True{} False{} False{}:
      {==}
    case False{} True{} True{}:
      {==}
    case False{} True{} False{}:
      {==}
    case False{} False{} True{}:
      {==}
    case False{} False{} False{}:
      {==}

def btr(-a: Bool, -b: Bool, -c: Bool, e1: {a == b : Bool}, e2: {b == c : Bool}) -> {a == c : Bool}:
  %e2 : {a == _ : Bool}
  e1

# A drop by a grant key of the new user keeps every non-admission fact.
def kd_gu(+fa: T.Relation, +fb: Nat, +fc: Nat, +fd: Nat, +u: Nat, +rp: Nat, +rank: Nat, af: {IA.admission_fact(T.Fact{fa, fb, fc, fd}, u) == False{} : Bool}) -> {H.keep_dk(T.Fact{T.GrantUser{}, rp, u, rank}, T.Fact{fa, fb, fc, fd}) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(14n, F.relation_code(fa)), Nat.is_eq(F.relation_code(fa), 14n), N.is_eq_sym(14n, F.relation_code(fa))) : {Bool.not(_ && Nat.is_eq(rp, fb) && Nat.is_eq(u, fc)) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(u, fc), Nat.is_eq(fc, u), N.is_eq_sym(u, fc)) : {Bool.not(Nat.is_eq(F.relation_code(fa), 14n) && Nat.is_eq(rp, fb) && _) == True{} : Bool}
  kk(Nat.is_eq(F.relation_code(fa), 14n), Nat.is_eq(rp, fb), Nat.is_eq(fc, u), L.or_false_r(Nat.is_eq(fb, u) && (F.same_relation(fa, T.KnownUser{}) || F.same_relation(fa, T.Active{}) || F.same_relation(fa, T.SyncedUser{})), F.same_relation(fa, T.GrantUser{}) && Nat.is_eq(fc, u), af))

def kd_rg(+fa: T.Relation, +fb: Nat, +fc: Nat, +fd: Nat, +u: Nat, +rp: Nat, rf: {F.same_relation(fa, T.RestrictGrant{}) && Nat.is_eq(fc, u) == False{} : Bool}) -> {H.keep_dk(T.Fact{T.RestrictGrant{}, rp, u, 0n}, T.Fact{fa, fb, fc, fd}) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(28n, F.relation_code(fa)), Nat.is_eq(F.relation_code(fa), 28n), N.is_eq_sym(28n, F.relation_code(fa))) : {Bool.not(_ && Nat.is_eq(rp, fb) && Nat.is_eq(u, fc)) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(u, fc), Nat.is_eq(fc, u), N.is_eq_sym(u, fc)) : {Bool.not(Nat.is_eq(F.relation_code(fa), 28n) && Nat.is_eq(rp, fb) && _) == True{} : Bool}
  kk(Nat.is_eq(F.relation_code(fa), 28n), Nat.is_eq(rp, fb), Nat.is_eq(fc, u), rf)

def at_adm(+g: T.Fact, +f: T.Fact, +u: Nat, eq: {g == f : T.Fact}, ag: {IA.admission_fact(g, u) == True{} : Bool}) -> {IA.admission_fact(f, u) == True{} : Bool}:
  %eq : {IA.admission_fact(_, u) == True{} : Bool}
  ag

def fe_b(fe: Bool, +g: T.Fact, +f: T.Fact, +u: Nat, efe: {F.fact_eq(g, f) == fe : Bool}, ag: {IA.admission_fact(g, u) == True{} : Bool}, af: {IA.admission_fact(f, u) == False{} : Bool}) -> {fe == False{} : Bool}:
  match fe:
    case True{}:
      L.clash({True{} == False{} : Bool}, IA.admission_fact(f, u), at_adm(g, f, u, FL.fact_eq_eq(g, f, efe), ag), af)
    case False{}:
      {==}

def fe_b2(fe: Bool, +g: T.Fact, +f: T.Fact, +u: Nat, efe: {F.fact_eq(f, g) == fe : Bool}, ag: {IA.admission_fact(g, u) == True{} : Bool}, af: {IA.admission_fact(f, u) == False{} : Bool}) -> {fe == False{} : Bool}:
  match fe:
    case True{}:
      L.clash({True{} == False{} : Bool}, IA.admission_fact(f, u), at_adm(g, f, u, Equal.sym(T.Fact, f, g, FL.fact_eq_eq(f, g, efe)), ag), af)
    case False{}:
      {==}

# Putting an admission fact keeps every other fact.
def hp_o(+Y: List<&2, T.Fact>, +g: T.Fact, +f: T.Fact, +u: Nat, +ag: {IA.admission_fact(g, u) == True{} : Bool}, +af: {IA.admission_fact(f, u) == False{} : Bool}) -> {F.has(F.put(Y, g), f) == F.has(Y, f) : Bool}:
  H.has_put_other(Y, g, f, fe_b(F.fact_eq(g, f), g, f, u, {==}, ag, af), fe_b2(F.fact_eq(f, g), g, f, u, {==}, ag, af))

def ad_ku(+u: Nat) -> {IA.admission_fact(T.Fact{T.KnownUser{}, u, 0n, 0n}, u) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(u, u), True{}, N.is_eq_refl(u)) : {(_ && (True{} || False{} || False{})) || (False{} && Nat.is_eq(0n, u)) == True{} : Bool}
  {==}

def ad_ac(+u: Nat) -> {IA.admission_fact(T.Fact{T.Active{}, u, 0n, 0n}, u) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(u, u), True{}, N.is_eq_refl(u)) : {(_ && (False{} || True{} || False{})) || (False{} && Nat.is_eq(0n, u)) == True{} : Bool}
  {==}

def ad_su(+u: Nat) -> {IA.admission_fact(T.Fact{T.SyncedUser{}, u, 0n, 0n}, u) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(u, u), True{}, N.is_eq_refl(u)) : {(_ && (False{} || False{} || True{})) || (False{} && Nat.is_eq(0n, u)) == True{} : Bool}
  {==}

def ad_gu(+u: Nat, +rp: Nat, +rank: Nat) -> {IA.admission_fact(T.Fact{T.GrantUser{}, rp, u, rank}, u) == True{} : Bool}:
  L.or_true_r2(Nat.is_eq(rp, u) && (False{} || False{} || False{}), True{} && Nat.is_eq(u, u), N.is_eq_refl(u))

# The base state of a sign-in changes only admission facts.
def hb(sy: Bool, +xs: List<&2, T.Fact>, +u: Nat, +f: T.Fact, +af: {IA.admission_fact(f, u) == False{} : Bool}) -> {F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), f) == F.has(xs, f) : Bool}:
  match sy:
    case True{}:
      btr(F.has(F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), f), F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), f), F.has(xs, f), hp_o(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, f, u, ad_su(u), af), btr(F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), f), F.has(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), f), F.has(xs, f), hp_o(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}, f, u, ad_ac(u), af), hp_o(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, f, u, ad_ku(u), af)))
    case False{}:
      btr(F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), f), F.has(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), f), F.has(xs, f), hp_o(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}, f, u, ad_ac(u), af), hp_o(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, f, u, ad_ku(u), af))
