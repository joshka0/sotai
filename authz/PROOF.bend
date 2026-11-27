import Base
import ./LAWS.bend as Laws
import ./laws/progress.bend as Progress
import ./proof/subjects-groups.bend as SubjectsGroups
import ./proof/sg-admin.bend as SubjectsGroupsAdmin
import ./proof/roles-grants.bend as RolesGrants
import ./proof/anonymous-links.bend as AnonymousLinks
import ./proof/anonymous-reads.bend as AnonymousReads
import ./proof/links-revoke.bend as LinksRevoke
import ./proof/views-sessions.bend as ViewsSessionsProof
import ./proof/audits.bend as AuditsProof
import ./proof/agents.bend as AgentsProof
import ./proof/lifecycle.bend as LifecycleProof
import ./proof/tree.bend as TreeProof
import ./proof/effects.bend as EffectsProof
import ./proof/command-progress.bend as CommandProgressProof
import ./proof/admin.bend as AdminProof
import ./proof/grant-recovery.bend as GrantRecoveryProof
import ./proof/editor-create.bend as EditorCreateProof
import ./proof/admission-scope.bend as AdmissionScopeProof
import ./proof/walks.bend as WalksProof
import ./proof/admin-content.bend as AdminContentProof
import ./proof/move-policy.bend as MovePolicyProof
import ./proof/creation.bend as CreationProof
import ./proof/delete-law.bend as DeleteLawProof
import ./proof/revoke-audit.bend as RevokeAuditProof
import ./proof/du-frame.bend as DeleteUserProof
import ./proof/hidden-law.bend as HiddenLawProof
import ./proof/group-laws.bend as GroupLawsProof
import ./proof/sync-laws.bend as SyncLawsProof
import ./proof/admin-groups.bend as AdminGroupsProof
import ./proof/agent-admin2.bend as AgentAdminProof
import ./proof/rank-laws.bend as RankLawsProof
import ./proof/policy-law.bend as PolicyLawProof
import ./proof/grant-law.bend as GrantLawProof
import ./proof/foreign-law.bend as ForeignLawProof
import ./proof/user-enable.bend as UserEnableProof
import ./proof/admin-law.bend as AdminInvariantProof
import ./proof/space-creator.bend as SpaceCreatorProof
import ./proof/gl-final.bend as GrantListingProof
import ./proof/gk-law.bend as GrantKeysProof
import ./proof/rc-law.bend as RestrictionCutProof
import ./proof/sm-law.bend as SpaceManagerProof
import ./proof/ul-law.bend as UnrestrictProof
import ./proof/rk-law.bend as RestrictorProof
import ./proof/gm-law.bend as GroupMetadataProof
import ./proof/lg-law.bend as LowerGrantProof
import ./proof/lk-final.bend as LookupProof
import ./proof/ad-law.bend as DeletionProof
import ./proof/lc-law.bend as AgentLifecycleProof
import ./proof/fs-law.bend as FirstSignInProof
import ./proof/am-law.bend as AdminMembershipProof
import ./proof/mw-law.bend as MoveWidenProof
import ./proof/sa-law.bend as SpaceAuditProof
import ./proof/tm-law.bend as TransitiveMembershipProof
import ./proof/sv-law.bend as SafeMoveProof
import ./proof/uf-law.bend as SyncDeletionProof
import ./proof/sp-law.bend as ProvenanceProof
import ./proof/scim-identity.bend as ScimIdentityProof
import ./proof/scim-provision.bend as ScimProvisionProof
import ./proof/access-matrix.bend as AccessMatrixProof
import ./proof/matrix-role.bend as MatrixRoleProof
import ./proof/matrix-batch.bend as MatrixBatchProof
import ./proof/matrix-order.bend as MatrixOrderProof
import ./proof/token-sharing.bend as TokenSharingProof
import ./proof/folder-audit.bend as FolderAuditProof
import ./proof/folder-unique.bend as FolderUniqueProof
import ./proof/folder-exact.bend as FolderExactProof
import ./proof/folder-progress.bend as FolderProgressProof
import ./proof/folder-no-access.bend as FolderNoAccessProof

# Closed inputs: both case conjunctions normalize to True{}.
def Progress.original_progress():
  {==}

def Progress.revision_progress():
  {==}
