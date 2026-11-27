import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as R
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./proj.bend as P
import ./inv-users.bend as U
import ./inv-users-new.bend as UN

import ./listlib.bend as LL

import ./inv-users-gen.bend as UG1

# Seeds name synced users only if they are already known.
def gen_u(scan: List<&2, T.Fact>, +all: List<&2, T.Fact>, +admin: Nat, +users: List<&2, Nat>, e: {Seed.seed_valid(scan, all, admin, users) == True{} : Bool}) -> {U.allu(P.proj(U.ucodes(), scan)) && U.uex(P.proj(U.ucodes(), scan), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case h <> +rest:
      match h:
        case T.Fact{r, +o, +z, +v}:
          match r:
            case T.KnownUser{}:
              +e2 = e
              LL.comb(U.uok(T.Fact{T.KnownUser{}, o, z, v}), U.allu(P.proj(U.ucodes(), rest)), U.uclause(T.Fact{T.KnownUser{}, o, z, v}, T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))), U.uex(P.proj(U.ucodes(), rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))), L.and_r(Nat.is_gt(o, 0n), Nat.is_eq(z, 0n) && Nat.is_eq(v, 0n), LL.Ox_assoc(Nat.is_gt(o, 0n), Nat.is_eq(z, 0n), Nat.is_eq(v, 0n), L.and_l(Seed.seed_fact(all, admin, users, T.Fact{T.KnownUser{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e2))), {==}, gen_u(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.KnownUser{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e2)))
            case T.Active{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.Active{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.Active{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.Admin{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.Admin{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.Admin{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.CreatorUser{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.CreatorUser{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.CreatorUser{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.CreatorGroup{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.CreatorGroup{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.CreatorGroup{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.LocalGroup{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.LocalGroup{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.LocalGroup{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.SyncedGroup{}:
              gen_u(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.SyncedGroup{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e))
            case T.MemberUser{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.MemberUser{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.MemberUser{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.MemberGroup{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.MemberGroup{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.MemberGroup{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.GroupManager{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.GroupManager{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.GroupManager{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.Space{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.Space{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.Space{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.Folder{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.Folder{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.Folder{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.Page{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.Page{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.Page{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.Tombstone{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.Tombstone{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.Tombstone{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.GrantUser{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.GrantUser{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.GrantUser{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.GrantGroup{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.GrantGroup{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.GrantGroup{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.Restricted{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.Restricted{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.Restricted{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.Published{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.Published{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.Published{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.AgentOwner{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.AgentOwner{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.AgentOwner{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.AgentMaximum{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.AgentMaximum{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.AgentMaximum{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.AgentScope{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.AgentScope{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.AgentScope{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.AgentBounded{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.AgentBounded{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.AgentBounded{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.AgentRevoked{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.AgentRevoked{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.AgentRevoked{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.LinkTarget{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.LinkTarget{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.LinkTarget{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.LinkCreator{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.LinkCreator{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.LinkCreator{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.LinkExpiry{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.LinkExpiry{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.LinkExpiry{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.LinkRevoked{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.LinkRevoked{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.LinkRevoked{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.FolderCreator{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.FolderCreator{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.FolderCreator{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.GrantAgent{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.GrantAgent{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.GrantAgent{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.RestrictGrant{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.RestrictGrant{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.RestrictGrant{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.UsedId{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.UsedId{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.UsedId{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.SyncedUser{}:
              +e2 = e
              +hs = L.and_l(Seed.seed_fact(all, admin, users, T.Fact{T.SyncedUser{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e2)
              LL.comb(U.uok(T.Fact{T.SyncedUser{}, o, z, v}), U.allu(P.proj(U.ucodes(), rest)), U.uclause(T.Fact{T.SyncedUser{}, o, z, v}, T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))), U.uex(P.proj(U.ucodes(), rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))), L.and_r(Seed.seed_user(admin, users, all, o), Nat.is_eq(z, 0n) && Nat.is_eq(v, 0n), LL.Ox_assoc(Seed.seed_user(admin, users, all, o), Nat.is_eq(z, 0n), Nat.is_eq(v, 0n), hs)), UG1.seed_known(admin, users, all, o, L.and_l(Seed.seed_user(admin, users, all, o), Nat.is_eq(z, 0n), L.and_l(Seed.seed_user(admin, users, all, o) && Nat.is_eq(z, 0n), Nat.is_eq(v, 0n), hs))), gen_u(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.SyncedUser{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e2)))
            case T.GroupDeleted{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.GroupDeleted{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.GroupDeleted{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
            case T.SyncDisabled{}:
              gen_u(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.SyncDisabled{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e))
            case T.LocalDisabled{}:
              gen_u(rest, all, admin, users, L.and_r(Seed.seed_fact(all, admin, users, T.Fact{T.LocalDisabled{}, o, z, v}), Seed.seed_valid(rest, all, admin, users), e))
            case T.UserDeleted{}:
              L.absurd_ft({U.allu(P.proj(U.ucodes(), T.Fact{T.UserDeleted{}, o, z, v} <> rest)) && U.uex(P.proj(U.ucodes(), T.Fact{T.UserDeleted{}, o, z, v} <> rest), T.Fact{T.KnownUser{}, admin, 0n, 0n} <> List.append(&2, T.Fact, P.proj(U.ucodes(), R.directory_facts(users)), P.proj(U.ucodes(), all))) == True{} : Bool}, e)
