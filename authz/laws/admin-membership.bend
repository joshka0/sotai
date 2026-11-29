import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/replay.bend as R
import ../kernel/admin-membership-audit.bend as Audit
import ./intent-admin-membership.bend as Intent

# R85-87: exact command-free entries, actors, promotion snapshots, and readers.
law admin_membership_log_is_exact_and_private:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +q: T.Request
  {(Audit.events(s), K.admin_membership_audit(s, q)) == (Intent.history(s), Bool.pick(List<&2, T.AdminMembershipEntry>, Intent.reader(R.snapshot(s), q), Intent.history(s), Nil{})) : List<&2, T.AdminMembershipEntry> & List<&2, T.AdminMembershipEntry>}
