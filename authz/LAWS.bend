import Base
import ./Kernel.bend as K
import ./laws/subjects-groups.bend as SubjectsGroups
import ./laws/roles-grants.bend as RolesGrants
import ./laws/tree-restrictions.bend as TreeRestrictions
import ./laws/admin.bend as Admin
import ./laws/agents.bend as Agents
import ./laws/anonymous-links.bend as AnonymousLinks
import ./laws/views-sessions.bend as ViewsSessions
import ./laws/progress.bend as Progress
import ./laws/command-progress.bend as CommandProgress
import ./laws/lifecycle.bend as Lifecycle
import ./laws/transition-effects.bend as TransitionEffects
import ./laws/privacy-commands.bend as PrivacyCommands
import ./laws/revocation.bend as Revocation
import ./laws/revision-cases.bend as Revision
import ./laws/progress-cases.bend as Cases
import ./laws/audits.bend as Audits
import ./laws/view-contracts.bend as ViewContracts
import ./laws/moves.bend as Moves
import ./laws/move-progress.bend as MoveProgress
import ./laws/lifecycle-invariants.bend as LifecycleInvariants
import ./laws/admin-membership.bend as AdminMembership
import ./laws/admission.bend as Admission
import ./laws/sync-identity.bend as SyncIdentity
import ./laws/access-matrix.bend as AccessMatrix
import ./laws/token-sharing.bend as TokenSharing
import ./laws/folder-creator.bend as FolderCreator
import ./laws/folder-creator-cases.bend as FolderCreatorCases

def main() -> Bool:
  Cases.main() && Revision.main() && FolderCreatorCases.main()
