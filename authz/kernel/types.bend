import Base

def viewer() -> Nat: 1n
def commenter() -> Nat: 2n
def editor() -> Nat: 3n
def manager() -> Nat: 4n

type Subject is Data:
  User{id: Nat}
  Group{id: Nat}
  Agent{id: Nat}
  Anonymous{}

type Request is Data:
  Request{subject: Subject, now: Nat, link: Maybe<&2, Nat>}

type Actor is Data:
  Person{id: Nat}
  Token{id: Nat}
  Sync{}
  SignIn{}

type ResourceType is Data:
  InstanceType{}
  SpaceType{}
  FolderType{}
  PageType{}

type Action is Data:
  Read{}
  Comment{}
  Create{}
  Edit{}
  MoveContent{}
  Delete{}
  Share{}
  Manage{}
  Audit{}

type Relation is Data:
  KnownUser{}
  Active{}
  Admin{}
  CreatorUser{}
  CreatorGroup{}
  LocalGroup{}
  SyncedGroup{}
  MemberUser{}
  MemberGroup{}
  GroupManager{}
  Space{}
  Folder{}
  Page{}
  Tombstone{}
  GrantUser{}
  GrantGroup{}
  GrantAgent{}
  RestrictGrant{}
  UsedId{}
  SyncedUser{}
  GroupDeleted{}
  SyncDisabled{}
  LocalDisabled{}
  UserDeleted{}
  Restricted{}
  Published{}
  AgentOwner{}
  AgentMaximum{}
  AgentScope{}
  AgentBounded{}
  AgentRevoked{}
  LinkTarget{}
  LinkCreator{}
  LinkExpiry{}
  LinkRevoked{}
  FolderCreator{}

# A relation tuple. Value distinguishes roles and carries a link's deadline.
type Fact is Data:
  Fact{relation: Relation, object: Nat, subject: Nat, value: Nat}

# The native sign-in adapter authenticates identity and verifies the invitation.
type InvitationGrant is Data:
  InvitationGrant{resource: Nat, role: Nat}

type Invitation is Data:
  Invitation{inviter: Nat, grants: List<&2, InvitationGrant>}

# Rule 108: one space-level change of an instance admin's batch.
type SpaceChange is Data:
  SpaceGrant{space: Nat, grantee: Subject, role: Nat}
  SpaceRevoke{space: Nat, grantee: Subject}

type Command is Data:
  FirstSignIn{user: Nat, synced: Bool, invitation: Maybe<&2, Invitation>}
  Grant{resource: Nat, grantee: Subject, role: Nat}
  Revoke{resource: Nat, grantee: Subject}
  Restrict{resource: Nat}
  Unrestrict{resource: Nat}
  Publish{resource: Nat}
  Unpublish{resource: Nat}
  CreateLink{resource: Nat, expiry: Maybe<&2, Nat>}
  RevokeLink{id: Nat}
  CreateSpace{}
  CreateFolder{parent: Nat}
  CreatePage{parent: Nat}
  DeleteResource{id: Nat}
  MoveResource{id: Nat, destination: Nat}
  CreateGroup{id: Nat, synced: Bool}
  RenameGroup{group: Nat, name: String}
  DeleteGroup{group: Nat}
  SetMembers{group: Nat, members: List<&2, Subject>}
  AddMember{group: Nat, member: Subject}
  RemoveMember{group: Nat, member: Subject}
  AppointManager{group: Nat, user: Nat}
  RemoveManager{group: Nat, user: Nat}
  EnableUser{user: Nat}
  DisableUser{user: Nat}
  DeleteUser{user: Nat}
  AddAdmin{user: Nat}
  RemoveAdmin{user: Nat}
  GrantCreator{grantee: Subject}
  RevokeCreator{grantee: Subject}
  CreateAgent{maximum: Nat, scopes: Maybe<&2, List<&2, Nat>>}
  EditAgent{id: Nat, maximum: Nat, scopes: Maybe<&2, List<&2, Nat>>}
  RevokeAgent{id: Nat}
  ProvisionUser{user: Nat, active: Bool}
  ConvertUser{user: Nat}
  AdminBatch{changes: List<&2, SpaceChange>}

# Genesis imports authenticated users, sync markers, and one bootstrap admin.
type State is Data:
  Genesis{admin: Nat, directory: List<&2, Nat>, seed: List<&2, Fact>}
  Event{before: State, actor: Actor, command: Command, now: Nat}

type Reason is Data:
  Forbidden{}
  Invalid{}
  LastAdmin{}
  Cycle{}
  SystemGroup{}
  SyncOnly{}
  NotFoundReason{}
  BatchRefused{refusals: List<&2, Refusal>}

# Index counts from 0 in the batch's change list.
type Refusal is Data:
  Refusal{index: Nat, reason: Reason}

type Decision is Data:
  Permit{}
  Reject{reason: Reason}

type Outcome is Data:
  Accepted{state: State}
  Rejected{reason: Reason}

# Rule 112: the application audits a read that only rule 105 allows.
type ReadAnswer is Data:
  Found{}
  FoundByAdminRead{}
  NotFound{}

type AuditEntry is Data:
  AuditEntry{actor: Actor, command: Command}
  InvitationGrantDropped{inviter: Nat, user: Nat, resource: Nat, role: Nat}
  MovedAdminGrants{actor: Actor, item: Nat, grants: List<&2, Fact>}

type LiveSession is Data:
  LiveSession{request: Request, resource: Nat, rank: Nat}

type LiveOutcome is Data:
  AcceptedLive{state: State, sessions: List<&2, LiveSession>}
  RejectedLive{reason: Reason, sessions: List<&2, LiveSession>}

type LookupAnswer is Data:
  Results{resources: List<&2, Nat>}
  LookupNotFound{}

type GrantAnswer is Data:
  GrantResults{grants: List<&2, Fact>}
  GrantsNotFound{}

# Names are native data; these ids authorize only space name/manager metadata.
type SpaceInfo is Data:
  SpaceInfo{resource: Nat, managers: List<&2, Fact>}

# The native adapter resolves these authorized ids to group names.
type GroupAnswer is Data:
  GroupDetails{members: List<&2, Fact>, synced: Bool}
  GroupNotFound{}

# One promotion records a complete membership snapshot, including an empty one.
type AdminGroupState is Data:
  AdminGroupState{group: Nat, member: Bool, manager: Bool}

type AdminMembershipEntry is Data:
  AdminGroupChanged{admin: Nat, group: Nat, was_member: Bool, member: Bool, was_manager: Bool, manager: Bool, actor: Actor}
  AdminPromoted{admin: Nat, groups: List<&2, AdminGroupState>, actor: Actor}
