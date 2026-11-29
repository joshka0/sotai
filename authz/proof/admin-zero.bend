import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/users.bend as Users
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./inv-admin.bend as IA

def zs_h(+h: T.Fact, -P0: List<&2, T.Fact>, IN: Bool, z: {IA.alla(List.filter.put(T.Fact, h, P0, IN)) == True{} : Bool}) -> {IA.alla(List.filter.put(T.Fact, h, Nil{}, IN)) == True{} : Bool}:
  match IN:
    case True{}:
      Ox.and_true(IA.aok(h), True{}, L.and_l(IA.aok(h), IA.alla(P0), z), {==})
    case False{}:
      {==}

def zs_t(+h: T.Fact, -P0: List<&2, T.Fact>, IN: Bool, z: {IA.alla(List.filter.put(T.Fact, h, P0, IN)) == True{} : Bool}) -> {IA.alla(P0) == True{} : Bool}:
  match IN:
    case True{}:
      L.and_r(IA.aok(h), IA.alla(P0), z)
    case False{}:
      z

def zf_in(+h: T.Fact, -P0: List<&2, T.Fact>, IN: Bool, zh: {IA.alla(List.filter.put(T.Fact, h, Nil{}, IN)) == True{} : Bool}, z0: {IA.alla(P0) == True{} : Bool}) -> {IA.alla(List.filter.put(T.Fact, h, P0, IN)) == True{} : Bool}:
  match IN:
    case True{}:
      Ox.and_true(IA.aok(h), IA.alla(P0), L.and_l(IA.aok(h), True{}, zh), z0)
    case False{}:
      z0

def zf(+c: List<&2, Nat>, +h: T.Fact, -D: List<&2, T.Fact>, K: Bool, zh: {IA.alla(List.filter.put(T.Fact, h, Nil{}, P.in_fact(c, h))) == True{} : Bool}, zd: {IA.alla(P.proj(c, D)) == True{} : Bool}) -> {IA.alla(P.proj(c, List.filter.put(T.Fact, h, D, K))) == True{} : Bool}:
  match K:
    case True{}:
      zf_in(h, P.proj(c, D), P.in_fact(c, h), zh, zd)
    case False{}:
      zd

# Removing facts keeps admin facts field-free.
def z_rm(+c: List<&2, Nat>, xs: List<&2, T.Fact>, +g: T.Fact, z: {IA.alla(P.proj(c, xs)) == True{} : Bool}) -> {IA.alla(P.proj(c, F.remove(xs, g))) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +z2 = z
      zf(c, h, F.remove(t, g), Bool.not(F.fact_eq(h, g)), zs_h(h, P.proj(c, t), P.in_fact(c, h), z2), z_rm(c, t, g, zs_t(h, P.proj(c, t), P.in_fact(c, h), z2)))

def z_pr(+c: List<&2, Nat>, scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +v: Nat, z: {IA.alla(P.proj(c, scan)) == True{} : Bool}) -> {IA.alla(P.proj(c, Users.prune(scan, xs, v))) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case +h <> +t:
      +z2 = z
      zf(c, h, Users.prune(t, xs, v), Users.keep(xs, v, h), zs_h(h, P.proj(c, t), P.in_fact(c, h), z2), z_pr(c, t, xs, v, zs_t(h, P.proj(c, t), P.in_fact(c, h), z2)))
