import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/mutations.bend as M
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ./logic.bend as L
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./proj-delete.bend as PD
import ./proj-users.bend as PU
import ./proj-agents.bend as PA
import ./touched.bend as TC

def proj_creatorf(+codes: List<&2, Nat>, +Y: List<&2, T.Fact>, +l: Nat, owner: Maybe<&2, Nat>, +n24: {Sub.nat_member(codes, 24n) == False{} : Bool}) -> {P.proj(codes, F.add_optional(Y, R.creator_fact(l, owner))) == P.proj(codes, Y) : List<&2, T.Fact>}:
  match owner:
    case None{}:
      {==}
    case Some{+u}:
      P.proj_put_out(codes, Y, T.Fact{T.LinkCreator{}, l, u, 0n}, n24)

def proj_expiry(+codes: List<&2, Nat>, +Y: List<&2, T.Fact>, +l: Nat, ex: Maybe<&2, Nat>, +n25: {Sub.nat_member(codes, 25n) == False{} : Bool}) -> {P.proj(codes, F.add_optional(Y, R.expiry_fact(l, ex))) == P.proj(codes, Y) : List<&2, T.Fact>}:
  match ex:
    case None{}:
      {==}
    case Some{+d}:
      P.proj_put_out(codes, Y, T.Fact{T.LinkExpiry{}, l, d, 0n}, n25)

def fr_link(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +actor: T.Actor, +r: Nat, +e: Maybe<&2, Nat>, +ok: {P.outs(codes, TC.touched(T.CreateLink{r, e})) == True{} : Bool}) -> {P.proj(codes, R.evolve(xs, actor, T.CreateLink{r, e})) == P.proj(codes, xs) : List<&2, T.Fact>}:
  PG.tr(P.proj(codes, F.add_optional(F.add_optional(F.put(A.reserve(xs), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), R.creator_fact(A.next_id(xs), R.actor_user(xs, actor))), R.expiry_fact(A.next_id(xs), e))), P.proj(codes, F.add_optional(F.put(A.reserve(xs), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), R.creator_fact(A.next_id(xs), R.actor_user(xs, actor)))), P.proj(codes, xs), proj_expiry(codes, F.add_optional(F.put(A.reserve(xs), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), R.creator_fact(A.next_id(xs), R.actor_user(xs, actor))), A.next_id(xs), e, P.out_of(codes, TC.touched(T.CreateLink{r, e}), 25n, ok, {==})), PG.tr(P.proj(codes, F.add_optional(F.put(A.reserve(xs), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), R.creator_fact(A.next_id(xs), R.actor_user(xs, actor)))), P.proj(codes, F.put(A.reserve(xs), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n})), P.proj(codes, xs), proj_creatorf(codes, F.put(A.reserve(xs), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}), A.next_id(xs), R.actor_user(xs, actor), P.out_of(codes, TC.touched(T.CreateLink{r, e}), 24n, ok, {==})), PG.tr(P.proj(codes, F.put(A.reserve(xs), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n})), P.proj(codes, A.reserve(xs)), P.proj(codes, xs), P.proj_put_out(codes, A.reserve(xs), T.Fact{T.LinkTarget{}, A.next_id(xs), r, 0n}, P.out_of(codes, TC.touched(T.CreateLink{r, e}), 23n, ok, {==})), P.proj_put_out(codes, xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, P.out_of(codes, TC.touched(T.CreateLink{r, e}), 29n, ok, {==})))))

def fr_space(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +actor: T.Actor, +ok: {P.outs(codes, TC.touched(T.CreateSpace{})) == True{} : Bool}) -> {P.proj(codes, R.evolve(xs, actor, T.CreateSpace{})) == P.proj(codes, xs) : List<&2, T.Fact>}:
  PG.tr(P.proj(codes, M.manager_grant(F.put(A.reserve(xs), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), R.actor_user(xs, actor), A.next_id(xs), False{})), P.proj(codes, F.put(A.reserve(xs), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n})), P.proj(codes, xs), PG.proj_manager_grant(codes, F.put(A.reserve(xs), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}), R.actor_user(xs, actor), A.next_id(xs), False{}, P.out_of(codes, TC.touched(T.CreateSpace{}), 14n, ok, {==}), P.out_of(codes, TC.touched(T.CreateSpace{}), 15n, ok, {==}), P.out_of(codes, TC.touched(T.CreateSpace{}), 27n, ok, {==}), P.out_of(codes, TC.touched(T.CreateSpace{}), 28n, ok, {==})), PG.tr(P.proj(codes, F.put(A.reserve(xs), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n})), P.proj(codes, A.reserve(xs)), P.proj(codes, xs), P.proj_put_out(codes, A.reserve(xs), T.Fact{T.Space{}, A.next_id(xs), 0n, 0n}, P.out_of(codes, TC.touched(T.CreateSpace{}), 10n, ok, {==})), P.proj_put_out(codes, xs, T.Fact{T.UsedId{}, A.next_id(xs), 0n, 0n}, P.out_of(codes, TC.touched(T.CreateSpace{}), 29n, ok, {==}))))

def fr_restrict(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +actor: T.Actor, +r: Nat, +ok: {P.outs(codes, TC.touched(T.Restrict{r})) == True{} : Bool}) -> {P.proj(codes, R.evolve(xs, actor, T.Restrict{r})) == P.proj(codes, xs) : List<&2, T.Fact>}:
  P.pick_proj(F.flag(xs, T.Restricted{}, r), codes, xs, M.manager_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), R.actor_user(xs, actor), r, True{}), P.proj(codes, xs), {==}, PG.tr(P.proj(codes, M.manager_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), R.actor_user(xs, actor), r, True{})), P.proj(codes, F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n})), P.proj(codes, xs), PG.proj_manager_grant(codes, F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), R.actor_user(xs, actor), r, True{}, P.out_of(codes, TC.touched(T.Restrict{r}), 14n, ok, {==}), P.out_of(codes, TC.touched(T.Restrict{r}), 15n, ok, {==}), P.out_of(codes, TC.touched(T.Restrict{r}), 27n, ok, {==}), P.out_of(codes, TC.touched(T.Restrict{r}), 28n, ok, {==})), P.proj_put_out(codes, xs, T.Fact{T.Restricted{}, r, 0n, 0n}, P.out_of(codes, TC.touched(T.Restrict{r}), 16n, ok, {==}))))

def fr_agent(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +actor: T.Actor, +mx: Nat, +sc: Maybe<&2, List<&2, Nat>>, +ok: {P.outs(codes, TC.touched(T.CreateAgent{mx, sc})) == True{} : Bool}) -> {P.proj(codes, R.evolve(xs, actor, T.CreateAgent{mx, sc})) == P.proj(codes, xs) : List<&2, T.Fact>}:
  PG.tr(P.proj(codes, R.agent_owner(R.agent_ceiling(xs, A.next_agent(xs), mx, sc), A.next_agent(xs), R.actor_user(xs, actor))), P.proj(codes, R.agent_ceiling(xs, A.next_agent(xs), mx, sc)), P.proj(codes, xs), PA.proj_owner(codes, R.agent_ceiling(xs, A.next_agent(xs), mx, sc), A.next_agent(xs), R.actor_user(xs, actor), P.out_of(codes, TC.touched(T.CreateAgent{mx, sc}), 18n, ok, {==})), PA.proj_ceiling(codes, xs, A.next_agent(xs), mx, sc, P.out_of(codes, TC.touched(T.CreateAgent{mx, sc}), 19n, ok, {==}), P.out_of(codes, TC.touched(T.CreateAgent{mx, sc}), 20n, ok, {==}), P.out_of(codes, TC.touched(T.CreateAgent{mx, sc}), 21n, ok, {==})))

def fr_deluser(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +actor: T.Actor, +v: Nat, +ok: {P.outs(codes, TC.touched(T.DeleteUser{v})) == True{} : Bool}) -> {P.proj(codes, R.evolve(xs, actor, T.DeleteUser{v})) == P.proj(codes, xs) : List<&2, T.Fact>}:
  PU.proj_delete_user(codes, xs, v, P.out_of(codes, TC.touched(T.DeleteUser{v}), 0n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 1n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 2n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 3n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 30n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 32n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 33n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 14n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 7n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 9n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 28n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 18n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 19n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 20n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 21n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 27n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 22n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 34n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteUser{v}), 35n, ok, {==}))

def fr_delres(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +actor: T.Actor, +r: Nat, +ok: {P.outs(codes, TC.touched(T.DeleteResource{r})) == True{} : Bool}) -> {P.proj(codes, R.evolve(xs, actor, T.DeleteResource{r})) == P.proj(codes, xs) : List<&2, T.Fact>}:
  PD.proj_delete_subtree(codes, xs, r, P.out_of(codes, TC.touched(T.DeleteResource{r}), 14n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteResource{r}), 15n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteResource{r}), 27n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteResource{r}), 16n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteResource{r}), 28n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteResource{r}), 17n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteResource{r}), 23n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteResource{r}), 24n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteResource{r}), 25n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteResource{r}), 26n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteResource{r}), 13n, ok, {==}), P.out_of(codes, TC.touched(T.DeleteResource{r}), 35n, ok, {==}))

def fr_signin(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +actor: T.Actor, +nu: Nat, +sy: Bool, +inv: Maybe<&2, T.Invitation>, +ok: {P.outs(codes, TC.touched(T.FirstSignIn{nu, sy, inv})) == True{} : Bool}) -> {P.proj(codes, R.evolve(xs, actor, T.FirstSignIn{nu, sy, inv})) == P.proj(codes, xs) : List<&2, T.Fact>}:
  PG.proj_admit(codes, xs, nu, sy, inv, P.out_of(codes, TC.touched(T.FirstSignIn{nu, sy, inv}), 0n, ok, {==}), P.out_of(codes, TC.touched(T.FirstSignIn{nu, sy, inv}), 1n, ok, {==}), P.out_of(codes, TC.touched(T.FirstSignIn{nu, sy, inv}), 30n, ok, {==}), P.out_of(codes, TC.touched(T.FirstSignIn{nu, sy, inv}), 14n, ok, {==}), P.out_of(codes, TC.touched(T.FirstSignIn{nu, sy, inv}), 15n, ok, {==}), P.out_of(codes, TC.touched(T.FirstSignIn{nu, sy, inv}), 27n, ok, {==}), P.out_of(codes, TC.touched(T.FirstSignIn{nu, sy, inv}), 28n, ok, {==}))
