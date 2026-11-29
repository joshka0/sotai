import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./cu-lib.bend as CL

def cp(r: T.Relation, +o: Nat, -s: Nat, -v: Nat, +PT: List<&2, T.Fact>, -t: List<&2, T.Fact>, ih: {V.candidates(PT) == V.candidates(t) : List<&2, Nat>}) -> {V.candidates(List.filter.put(T.Fact, T.Fact{r, o, s, v}, PT, Sub.nat_member(TF.TC(), F.relation_code(r)))) == V.candidates(T.Fact{r, o, s, v} <> t) : List<&2, Nat>}:
  match r:
    case T.KnownUser{}:
      ih
    case T.Active{}:
      ih
    case T.Admin{}:
      ih
    case T.CreatorUser{}:
      ih
    case T.CreatorGroup{}:
      ih
    case T.LocalGroup{}:
      ih
    case T.SyncedGroup{}:
      ih
    case T.MemberUser{}:
      ih
    case T.MemberGroup{}:
      ih
    case T.GroupManager{}:
      ih
    case T.Space{}:
      %ih : {o <> V.candidates(PT) == o <> _ : List<&2, Nat>}
      {==}
    case T.Folder{}:
      %ih : {o <> V.candidates(PT) == o <> _ : List<&2, Nat>}
      {==}
    case T.Page{}:
      %ih : {o <> V.candidates(PT) == o <> _ : List<&2, Nat>}
      {==}
    case T.Tombstone{}:
      ih
    case T.GrantUser{}:
      ih
    case T.GrantGroup{}:
      ih
    case T.Restricted{}:
      ih
    case T.Published{}:
      ih
    case T.AgentOwner{}:
      ih
    case T.AgentMaximum{}:
      ih
    case T.AgentScope{}:
      ih
    case T.AgentBounded{}:
      ih
    case T.AgentRevoked{}:
      ih
    case T.LinkTarget{}:
      ih
    case T.LinkCreator{}:
      ih
    case T.LinkExpiry{}:
      ih
    case T.LinkRevoked{}:
      ih
    case T.FolderCreator{}:
      ih
    case T.GrantAgent{}:
      ih
    case T.RestrictGrant{}:
      ih
    case T.UsedId{}:
      ih
    case T.SyncedUser{}:
      ih
    case T.GroupDeleted{}:
      ih
    case T.SyncDisabled{}:
      ih
    case T.LocalDisabled{}:
      ih
    case T.UserDeleted{}:
      ih

# Candidates depend on space, folder and page facts only.
def cu_proj(xs: List<&2, T.Fact>) -> {V.candidates(P.proj(TF.TC(), xs)) == V.candidates(xs) : List<&2, Nat>}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      cp(r, o, s, v, P.proj(TF.TC(), t), t, cu_proj(t))

def cu_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj(TF.TC(), ys) == P.proj(TF.TC(), xs) : List<&2, T.Fact>}, e: {CL.CU(xs) == True{} : Bool}) -> {CL.CU(ys) == True{} : Bool}:
  %cu_proj(ys) : {S.unique_ids(0n <> _) == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(TF.TC(), ys), P.proj(TF.TC(), xs), fr) : {S.unique_ids(0n <> V.candidates(_)) == True{} : Bool}
  %Equal.sym(List<&2, Nat>, V.candidates(P.proj(TF.TC(), xs)), V.candidates(xs), cu_proj(xs)) : {S.unique_ids(0n <> _) == True{} : Bool}
  e
