import Base
import ../kernel/types.bend as T
import ../kernel/commands.bend as C
import ./outcomes.bend as Ox

# The Bool skeleton of C.token_grant: Share gate, owner decision, grantee check.
def tg_dec(c: Bool, -g: T.Subject, -rv: Bool, d: T.Decision, e: {Bool.pick(T.Decision, c, C.token_grant_finish(g, rv, d), T.Reject{T.Forbidden{}}) == T.Permit{} : T.Decision}) -> {d == T.Permit{} : T.Decision}:
  match c:
    case True{}:
      match d:
        case T.Permit{}:
          {==}
        case T.Reject{reason}:
          Ox.rp_absurd({T.Reject{reason} == T.Permit{} : T.Decision}, reason, e)
    case False{}:
      Ox.rp_absurd({d == T.Permit{} : T.Decision}, T.Forbidden{}, e)

def tg_share(c: Bool, -g: T.Subject, -rv: Bool, -d: T.Decision, e: {Bool.pick(T.Decision, c, C.token_grant_finish(g, rv, d), T.Reject{T.Forbidden{}}) == T.Permit{} : T.Decision}) -> {c == True{} : Bool}:
  match c:
    case True{}:
      {==}
    case False{}:
      Ox.rp_absurd({False{} == True{} : Bool}, T.Forbidden{}, e)

def fin_grantee(rv: Bool, g: T.Subject, d: T.Decision, e: {C.token_grant_finish(g, rv, d) == T.Permit{} : T.Decision}) -> {rv || C.space_grantee(g) == True{} : Bool}:
  match rv:
    case True{}:
      {==}
    case False{}:
      match g:
        case T.User{u}:
          {==}
        case T.Group{h}:
          {==}
        case T.Agent{x}:
          match d:
            case T.Reject{reason}:
              Ox.rp_absurd({False{} == True{} : Bool}, reason, e)
            case T.Permit{}:
              Ox.rp_absurd({False{} == True{} : Bool}, T.Invalid{}, e)
        case T.Anonymous{}:
          match d:
            case T.Reject{reason}:
              Ox.rp_absurd({False{} == True{} : Bool}, reason, e)
            case T.Permit{}:
              Ox.rp_absurd({False{} == True{} : Bool}, T.Invalid{}, e)

def tg_grantee(c: Bool, g: T.Subject, rv: Bool, d: T.Decision, e: {Bool.pick(T.Decision, c, C.token_grant_finish(g, rv, d), T.Reject{T.Forbidden{}}) == T.Permit{} : T.Decision}) -> {rv || C.space_grantee(g) == True{} : Bool}:
  match c:
    case True{}:
      fin_grantee(rv, g, d, e)
    case False{}:
      Ox.rp_absurd({rv || C.space_grantee(g) == True{} : Bool}, T.Forbidden{}, e)
