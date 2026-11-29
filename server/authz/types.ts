/** JSON encoding of authz/kernel/types.bend and Base.Maybe. */

export type Maybe<A> = {
  $: 'None';
} | {
  $: 'Some';
  value: A;
};

export type Subject = {
  $: 'User';
  id: number;
} | {
  $: 'Group';
  id: number;
} | {
  $: 'Agent';
  id: number;
} | {
  $: 'Anonymous';
};

export type Request = {
  $: 'Request';
  subject: Subject;
  now: number;
  link: Maybe<number>;
};

export type Actor = {
  $: 'Person';
  id: number;
} | {
  $: 'Token';
  id: number;
} | {
  $: 'Sync';
} | {
  $: 'SignIn';
};

export type ResourceType = {
  $: 'InstanceType';
} | {
  $: 'SpaceType';
} | {
  $: 'FolderType';
} | {
  $: 'PageType';
};

export type Action = {
  $: 'Read';
} | {
  $: 'Comment';
} | {
  $: 'Create';
} | {
  $: 'Edit';
} | {
  $: 'MoveContent';
} | {
  $: 'Delete';
} | {
  $: 'Share';
} | {
  $: 'Manage';
} | {
  $: 'Audit';
};

export type Relation = {
  $: 'KnownUser';
} | {
  $: 'Active';
} | {
  $: 'Admin';
} | {
  $: 'CreatorUser';
} | {
  $: 'CreatorGroup';
} | {
  $: 'LocalGroup';
} | {
  $: 'SyncedGroup';
} | {
  $: 'MemberUser';
} | {
  $: 'MemberGroup';
} | {
  $: 'GroupManager';
} | {
  $: 'Space';
} | {
  $: 'Folder';
} | {
  $: 'Page';
} | {
  $: 'Tombstone';
} | {
  $: 'GrantUser';
} | {
  $: 'GrantGroup';
} | {
  $: 'GrantAgent';
} | {
  $: 'RestrictGrant';
} | {
  $: 'UsedId';
} | {
  $: 'SyncedUser';
} | {
  $: 'GroupDeleted';
} | {
  $: 'SyncDisabled';
} | {
  $: 'LocalDisabled';
} | {
  $: 'UserDeleted';
} | {
  $: 'Restricted';
} | {
  $: 'Published';
} | {
  $: 'AgentOwner';
} | {
  $: 'AgentMaximum';
} | {
  $: 'AgentScope';
} | {
  $: 'AgentBounded';
} | {
  $: 'AgentRevoked';
} | {
  $: 'LinkTarget';
} | {
  $: 'LinkCreator';
} | {
  $: 'LinkExpiry';
} | {
  $: 'LinkRevoked';
} | {
  $: 'FolderCreator';
};

export type Fact = {
  $: 'Fact';
  relation: Relation;
  object: number;
  subject: number;
  value: number;
};

export type InvitationGrant = {
  $: 'InvitationGrant';
  resource: number;
  role: number;
};

export type Invitation = {
  $: 'Invitation';
  inviter: number;
  grants: InvitationGrant[];
};

export type SpaceChange = { $: 'SpaceGrant'; space: number; grantee: Subject; role: number } | { $: 'SpaceRevoke'; space: number; grantee: Subject };

export type Refusal = { $: 'Refusal'; index: number; reason: Reason };

export type Command = { $: 'AdminBatch'; changes: SpaceChange[] } | {
  $: 'FirstSignIn';
  user: number;
  synced: boolean;
  invitation: Maybe<Invitation>;
} | {
  $: 'Grant';
  resource: number;
  grantee: Subject;
  role: number;
} | {
  $: 'Revoke';
  resource: number;
  grantee: Subject;
} | {
  $: 'Restrict';
  resource: number;
} | {
  $: 'Unrestrict';
  resource: number;
} | {
  $: 'Publish';
  resource: number;
} | {
  $: 'Unpublish';
  resource: number;
} | {
  $: 'CreateLink';
  resource: number;
  expiry: Maybe<number>;
} | {
  $: 'RevokeLink';
  id: number;
} | {
  $: 'CreateSpace';
} | {
  $: 'CreateFolder';
  parent: number;
} | {
  $: 'CreatePage';
  parent: number;
} | {
  $: 'DeleteResource';
  id: number;
} | {
  $: 'MoveResource';
  id: number;
  destination: number;
} | {
  $: 'CreateGroup';
  id: number;
  synced: boolean;
} | {
  $: 'RenameGroup';
  group: number;
  name: string;
} | {
  $: 'DeleteGroup';
  group: number;
} | {
  $: 'SetMembers';
  group: number;
  members: Subject[];
} | {
  $: 'AddMember';
  group: number;
  member: Subject;
} | {
  $: 'RemoveMember';
  group: number;
  member: Subject;
} | {
  $: 'AppointManager';
  group: number;
  user: number;
} | {
  $: 'RemoveManager';
  group: number;
  user: number;
} | {
  $: 'EnableUser';
  user: number;
} | {
  $: 'DisableUser';
  user: number;
} | {
  $: 'DeleteUser';
  user: number;
} | {
  $: 'AddAdmin';
  user: number;
} | {
  $: 'RemoveAdmin';
  user: number;
} | {
  $: 'GrantCreator';
  grantee: Subject;
} | {
  $: 'RevokeCreator';
  grantee: Subject;
} | {
  $: 'CreateAgent';
  maximum: number;
  scopes: Maybe<number[]>;
} | {
  $: 'EditAgent';
  id: number;
  maximum: number;
  scopes: Maybe<number[]>;
} | {
  $: 'RevokeAgent';
  id: number;
} | {
  $: 'ProvisionUser';
  user: number;
  active: boolean;
} | {
  $: 'ConvertUser';
  user: number;
};

export type State = {
  $: 'Genesis';
  admin: number;
  directory: number[];
  seed: Fact[];
} | {
  $: 'Event';
  before: State;
  actor: Actor;
  command: Command;
  now: number;
};

export type Reason = {
  $: 'Forbidden';
} | {
  $: 'Invalid';
} | {
  $: 'LastAdmin';
} | {
  $: 'Cycle';
} | {
  $: 'SystemGroup';
} | {
  $: 'SyncOnly';
} | {
  $: 'NotFoundReason';
} | {
  $: 'BatchRefused';
  refusals: Refusal[];
};

export type Decision = {
  $: 'Permit';
} | {
  $: 'Reject';
  reason: Reason;
};

export type Outcome = {
  $: 'Accepted';
  state: State;
} | {
  $: 'Rejected';
  reason: Reason;
};

export type ReadAnswer = {
  $: 'FoundByAdminRead';
} | {
  $: 'Found';
} | {
  $: 'NotFound';
};

export type AuditEntry = {
  $: 'AuditEntry';
  actor: Actor;
  command: Command;
} | {
  $: 'InvitationGrantDropped';
  inviter: number;
  user: number;
  resource: number;
  role: number;
} | {
  $: 'MovedAdminGrants';
  actor: Actor;
  item: number;
  grants: Fact[];
};

export type LiveSession = {
  $: 'LiveSession';
  request: Request;
  resource: number;
  rank: number;
};

export type LiveOutcome = {
  $: 'AcceptedLive';
  state: State;
  sessions: LiveSession[];
} | {
  $: 'RejectedLive';
  reason: Reason;
  sessions: LiveSession[];
};

export type LookupAnswer = {
  $: 'Results';
  resources: number[];
} | {
  $: 'LookupNotFound';
};

export type GrantAnswer = {
  $: 'GrantResults';
  grants: Fact[];
} | {
  $: 'GrantsNotFound';
};

export type SpaceInfo = {
  $: 'SpaceInfo';
  resource: number;
  managers: Fact[];
};

export type GroupAnswer = {
  $: 'GroupDetails';
  members: Fact[];
  synced: boolean;
} | {
  $: 'GroupNotFound';
};

export type AdminGroupState = {
  $: 'AdminGroupState';
  group: number;
  member: boolean;
  manager: boolean;
};

export type AdminMembershipEntry = {
  $: 'AdminGroupChanged';
  admin: number;
  group: number;
  was_member: boolean;
  member: boolean;
  was_manager: boolean;
  manager: boolean;
  actor: Actor;
} | {
  $: 'AdminPromoted';
  admin: number;
  groups: AdminGroupState[];
  actor: Actor;
};
