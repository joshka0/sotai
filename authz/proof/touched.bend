import Base
import ../kernel/types.bend as T

# Relation codes each command may write.
def touched(cmd: T.Command) -> List<&2, Nat>:
  match cmd:
    case T.FirstSignIn{nu, sy, inv}:
      [0n, 1n, 30n, 14n, 15n, 27n, 28n]
    case T.Grant{r, g, v}:
      [14n, 15n, 27n, 28n]
    case T.Revoke{r, g}:
      [14n, 15n, 27n, 28n]
    case T.Restrict{r}:
      [16n, 14n, 15n, 27n, 28n]
    case T.Unrestrict{r}:
      [16n, 14n, 15n, 27n, 28n]
    case T.Publish{r}:
      [17n]
    case T.Unpublish{r}:
      [17n]
    case T.CreateLink{r, e}:
      [29n, 23n, 24n, 25n]
    case T.RevokeLink{l}:
      [26n]
    case T.CreateSpace{}:
      [29n, 10n, 14n, 15n, 27n, 28n]
    case T.CreateFolder{p}:
      [29n, 11n, 35n]
    case T.CreatePage{p}:
      [29n, 12n]
    case T.DeleteResource{r}:
      [14n, 15n, 27n, 16n, 28n, 17n, 23n, 24n, 25n, 26n, 13n, 35n]
    case T.MoveResource{r, d}:
      [11n, 12n]
    case T.CreateGroup{g, sy}:
      [5n, 6n]
    case T.RenameGroup{g, name}:
      []
    case T.DeleteGroup{g}:
      [5n, 6n, 9n, 4n, 7n, 8n, 15n, 31n]
    case T.SetMembers{g, ms}:
      [7n, 8n]
    case T.AddMember{g, m}:
      [7n, 8n]
    case T.RemoveMember{g, m}:
      [7n, 8n]
    case T.AppointManager{g, v}:
      [9n]
    case T.RemoveManager{g, v}:
      [9n]
    case T.EnableUser{v}:
      [1n, 32n, 33n]
    case T.DisableUser{v}:
      [32n, 33n]
    case T.DeleteUser{v}:
      [0n, 1n, 2n, 3n, 30n, 32n, 33n, 14n, 7n, 9n, 28n, 18n, 19n, 20n, 21n, 27n, 22n, 34n, 35n]
    case T.AddAdmin{v}:
      [2n]
    case T.RemoveAdmin{v}:
      [2n]
    case T.GrantCreator{g}:
      [3n, 4n]
    case T.RevokeCreator{g}:
      [3n, 4n]
    case T.CreateAgent{mx, sc}:
      [18n, 19n, 20n, 21n]
    case T.EditAgent{a, mx, sc}:
      [19n, 20n, 21n]
    case T.RevokeAgent{a}:
      [27n, 22n]
    case T.ProvisionUser{u, active}:
      [0n, 1n, 30n, 32n]
    case T.ConvertUser{u}:
      [30n]
    case T.AdminBatch{changes}:
      [14n, 15n, 27n, 28n]
