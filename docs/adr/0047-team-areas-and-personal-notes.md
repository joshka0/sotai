# 0047: Team areas and personal notes

Date: 2026-11-12. Status: accepted; the kernel amendment in it waits for the steps it lists. Topic: `effect-folio-team-areas`.
Builds on ADR 0002, 0036, 0038, 0044.

## Context

The owner wants places inside a space where a team keeps its pages and where people keep their notes: "spaces
within spaces".

A read-only check on 2026-11-12 (the kernel at `spec-frozen-9` / `kernel-proven-7`, the schema and both builds;
kernel, server and schema are the same on both) found:

- The tree is instance > space > folder > page (`authz/INTENT.md` rule 11). A space has no parent: `CreateSpace`
  takes none, and `parent` in `authz/kernel/tree.bend` reads only folder and page facts. Folders nest without a
  depth limit. A folder cannot sit under a page (ADR 0002).
- A grant on a node covers everything below it. A restriction on a folder or page cuts every inherited grant for
  the whole subtree (rule 20). A manager of the space keeps manager inside every restriction (rule 21). An instance
  administrator reads everything, and each such read is recorded in the audit of the space (rules 105 and 107).
- Restricting needs the manager role on the node (rule 25). The person who restricts gets a manager grant on the
  node (rule 22).
- A person with a grant on a folder, and no role on its space, sees that space as a guest with that folder only
  (ADR 0038). Templates, mentions and property types answer 404 to a guest.
- The Access dialogs add people only. ADR 0044 adds a group picker and a Published section; neither is merged.
- A space's id is its slug. The slug keys about twelve tables, every `/s/:space/...` URL and every
  `/api/spaces/:space/...` route. Templates, property types, `.agent` rules, trash and the audit view are per space.
- No personal space, owner or home exists. `spaces` has `created_by` and no kind.
- Creating a space needs the instance permission `space creator`; administrators have it and can grant it to users
  and groups, `everyone` included. The creator becomes the manager (rule 30; `creates_space` in
  `authz/kernel/delegation.bend`). An administrator grants and revokes roles on any space without holding a role
  there (rule 108). Administrators see that every space exists, with its name and managers (rule 65). Everyone
  else sees only spaces they can read (rule 40).
- The kernel's actors are a person, a token, the directory sync and a sign-in. No actor creates a space on behalf
  of a person.

## Options

**Team areas.**
1. A team area is a folder in a space, restricted, with its own people or group. No new kernel concept.
2. Nested spaces: a space under a space, with inherited access. This amends the frozen Bend kernel: the tree
   (`tree.bend`: `parent`, `space_of`, `parent_valid`), the space-manager exception (`roles.bend`), commands,
   replay, audits, the space directory and the administrator batch; INTENT rules 11, 17, 20, 21, 28, 30, 35, 52,
   54, 65, 66, 71, 88, 105 to 110 and 133; and the laws that use them. It needs new `spec-frozen` and
   `kernel-proven` tags, a cross-family proof of all laws and a `gate:authz` repin on both builds. Outside the
   kernel, the slug that keys tables, URLs and routes needs a nesting scheme and a migration.
3. Separate spaces shown under a parent in the space list, with no inherited access. No kernel change; one schema
   column and both space lists. A team then has its own templates, rules, trash and audit, and its managers are
   not the parent's managers.

**Personal notes.**
1. A restricted "My notes" folder in a team area. Managers of the space can open it (rule 21).
2. A personal space per user: a top-level space whose only manager is that person.

## Choice

Owner decisions, 2026-11-12.

- **A team area is a restricted top-level folder of a space with its own people or group, listed in a Teams
  section** (option 1). No kernel change. Nested spaces are rejected for now; a team that needs its own templates,
  agent rules or managers gets its own space.
- **Personal notes: both forms.** A restricted My notes folder whose screen says who can open it, and a personal
  space per user that the managers of team spaces cannot see.
- **Team areas show only in the Teams section, not in Published.** The Published list of ADR 0044 leaves out a
  team area's root; a share link or an audience on a node inside a team area is listed as on any other node. The
  Teams section is built on both builds, React first: new React UI on the legacy React build is allowed for it (owner
  exception, as in ADR 0044), and `main` gets the same in Foldkit.
- **Personal spaces are handed over by an administrator, in a batch**: create, grant the owner manager, revoke the
  administrator's own grant, all recorded where the owner reads.
- **A member may make their own My notes folder, through a kernel amendment** (its own part below).

### Team areas

- **Create.** A manager of the space chooses a name, the people (and, once ADR 0044's picker exists, a group) and
  their role. The server applies existing commands in one authorization transaction: create the folder, restrict
  it, add the grants. The folder is restricted before it gets its name and content, so a person outside the team
  never reads the name. The creator keeps manager through rule 22.
- **Marker.** That a folder is a team area is application state, not a kernel fact: it changes what the interface
  shows and nothing about access. Where it is stored is for the implementation (a forward-only migration if a new
  column or table is needed).
- **Teams section.** In the sidebar, beside Starred: the team areas of the space that the viewer can read. An area
  the viewer cannot read contributes no name and no count.
- **Who sees inside.** The team, the managers of the space and, by audited read, instance administrators. The
  create dialog says so.
- **Members outside the space** are folder guests (ADR 0038) with that view's limits.
- **Tokens.** `share_node` (ADR 0036) works on a team area as on any folder, within the owner's rights. An
  assistant run never shares.
- **What a team area does not have:** its own templates, property types, appearance, `.agent` rules, assistant
  key, trash, audit view or public site. Search inside it uses the `in:folder/` operator.

### My notes folder

- A folder named for the member inside a team area: restricted, with the member as its manager.
- **Kernel check:** restricting needs manager on the folder (`authz/kernel/commands.bend:88`), so under
  `spec-frozen-9` a member with the editor role cannot make this folder alone.
- **Until the amendment ships,** a manager of the team area or of the space creates it for the member: create the
  folder, restrict it, grant the member manager, then revoke the creator's own rule 22 grant.
- **After the amendment,** the member makes it: the server creates the folder and restricts it in one
  authorization transaction, as the member. Rule 22 makes the member its manager.
- A manager of the space reaches the folder through rule 21 in both cases.
- **The screen says who can open it:** you, the managers of this space and, by recorded read, instance
  administrators. The owner's wording was "you and space managers"; administrators are added because the
  invariant that an administrator can read every live resource holds here too.

### Personal space

- A top-level space with one manager, its owner. Managers of other spaces have no role in it and do not see that
  it exists (rule 40). This is what the owner asked for: team-space managers cannot see it.
- **Kernel check: a personal space per user needs no kernel change**, as long as a person or an administrator
  creates it. It is an ordinary space to the kernel. Three paths exist:
  1. *An administrator hands it over.* The administrator creates the space (and becomes its manager, rule 30),
     grants the owner manager, and revokes their own grant (rule 108). All three commands exist, and each is
     recorded in the audit of that space, which its owner reads. No permission is widened.
  2. *The person creates it.* The person needs `space creator`. Granting that to `everyone` also lets everyone
     create ordinary spaces; the kernel has no narrower right. The server could refuse ordinary creation for those
     people, but that rule would sit outside the proven kernel.
  3. *The system creates it at first sign-in.* No kernel actor can do this. It **needs a kernel amendment**: a new
     command or a new right for the sign-in actor, with new rules, laws, tags, a cross-family proof and a
     `gate:authz` repin.
- **Chosen: path 1, as a batch.** An administrator action creates a personal space for each active person who has
  none. Per person it applies the three commands in one authorization transaction; a person whose step is refused
  gets no space, and the answer names them. A person who joins later gets theirs at the next batch.
- **What "personal" cannot mean under the frozen kernel.** An instance administrator sees that the space exists
  (name and managers), reads its content with a recorded read, and can grant roles on it; each grant is recorded
  where the owner reads it. The owner, as manager, can share and publish like any space manager. The interface may
  refuse to publish a personal space; that is an application rule, narrower than the kernel.
- **Schema.** `spaces` gets a kind and an owner (forward-only migration), with at most one personal space per
  person. The slug must not come from the username, which can change; the slug is immutable.
- **Lists.** The owner sees it in the space list under its own heading. The administrator lists group personal
  spaces apart from the others.
- **Removed owner.** The space is left without a manager, which rule 26 allows; an administrator deletes or
  reassigns it. The user-removal fence (`tla/user-removal-fence`) is checked against a personal space before this
  ships.

## Kernel amendment: the creator of a folder may restrict it

Owner decision, 2026-11-12: members make their own My notes folder, and the kernel is amended for it. This part is
the policy the amendment starts from. It changes nothing until every step below is done; `spec-frozen-9` and
`kernel-proven-7` stay the oracle until then.

### The rule today

`authz/kernel/commands.bend:88`: a person may `Restrict` a live folder or page only when they manage it (rules 20
and 25). `CreateFolder` (`authz/kernel/replay.bend`) records the folder and its parent, not who created it.

### The proposed rule

New INTENT rule (number 137, the next free one):

> A person who created a folder may restrict it without being its manager, while (a) the folder has no folder or
> page below it and (b) the person can still create in the folder's parent. Rule 22 applies: the restrict adds a
> manager grant for them. The kernel records the creator of a folder for this. Pages are not covered. Tokens and
> agents do not get this right. Unrestrict is unchanged: it needs manager, and rule 60 removes the grant that the
> restrict added.

Why each condition:

- *Creator only.* Without it, any editor could restrict, and so take over, an empty folder that someone else made.
- *Empty.* Without it, a creator could wait until others add pages and then hide those pages from their authors.
- *Can still create in the parent.* A person whose role was lowered keeps no right from an old folder.
- *Folders only, no tokens, no agents.* The need is My notes; the amendment stays as small as that. Tokens never
  acquire manager (rule 33 and the ADR 0036 rules stay).

### What it widens

The owner should read this before the GO:

- The kernel does not know team areas. The right holds for **every editor in every space**: an editor can make a
  folder that the other members of the space cannot see.
- Through rule 22 that editor becomes **manager of the folder**. A manager grants roles, also to people outside the
  space (who then enter as folder guests, ADR 0038), and may publish under rule 35 (the route refuses to publish a
  folder since ADR 0044 Q5). Today an editor can only create share links.
- What does not change: managers of the space keep manager inside the folder (rule 21) and read every grant in the
  space audit; an instance administrator reads it with a recorded read (rules 105, 107).

### Changes

- `authz/INTENT.md`: rule 137; a note at rules 20 and 25.
- `authz/kernel/types.bend`: a relation for the creator of a folder.
- `authz/kernel/replay.bend`: `CreateFolder` by a person also records the creator; deleting a folder and removing
  a user drop the fact.
- `authz/kernel/commands.bend:88`: `Restrict` by a person is valid when the person manages the node, or the node
  is a folder, the person is its recorded creator, it has no live child, and the person can `Create` in its
  parent. The token decision is unchanged and keeps refusing.
- `authz/laws/`: new laws for the accepted case and for each refusal (not the creator, not empty, lost the role in
  the parent, a page, a token), and that rules 21 and 22 hold for a folder restricted this way. Every existing law
  is proved again against the amended definitions.
- Native port: `server/authz/` follows the Bend definitions; `authz/EVALUATOR-CONTRACT.md` gets a section.
- To settle in the spec review: **earlier events.** Kernel state is replayed from the authorization log. Either
  the new `CreateFolder` effect applies to earlier events too (an existing empty folder becomes restrictable by
  the person who made it), or only to events after the amendment. The second is the cautious reading.

### Required steps

The same procedure as the ADR 0036 amendment (`docs/design/share-node-kernel-amendment.md`,
`authz/EVALUATOR-CONTRACT.md`). None may be skipped, and their order holds:

1. Owner GO on the policy above, including "What it widens". Given on 2026-11-12.
2. The INTENT rules and the spec packet in prose (`docs/design/folder-creator-restrict-kernel-amendment.md`); a
   cross-family review of the packet. That review decides the reading for earlier events.
3. An independent author writes the failing cases K01 to K15, and the subcases the review adds, before any
   implementation.
4. The formal files: the Bend definitions, the laws and their reading.
5. A cross-family review of those exact files, with the closed laws run against the definitions. The review of
   the prose packet does not replace it.
6. Owner approval of the definitions and laws together; tag `spec-frozen-10`. The proof target is frozen before
   the proof starts.
7. A proof of **all** laws by another model family than the spec author, with no admitted law; the proof gate;
   then a separate owner approval and the tag `kernel-proven-8`.
8. The native port against the frozen oracle; the repin of `ORACLE_TAG` in `e2e/authz/gate.ts` to
   `kernel-proven-8`, and the contract digests of the gates that pin the kernel.
9. `gate:authz` green on **both builds** against the new oracle, with generated cases that include creator facts.
10. Only then the My notes self-service flow in the interface, React first.

Corrected on 2026-11-12 after the cross-family review of the packet: the first version of this list had one
owner approval for both tags and put the definitions before their own review. The freeze and the proof are two
approvals.

### Failure cases of the amendment

The amendment fails when:

| Id | Case |
|---|---|
| K01 | An editor cannot restrict an empty folder they created, or is not its manager afterwards |
| K02 | An editor restricts a folder that another person created |
| K03 | A creator who is not manager restricts a folder that has a live folder or page below it |
| K04 | A creator whose role in the parent fell below editor restricts the folder |
| K05 | A creator who is not manager restricts a page |
| K06 | A token or an assistant run of the creator restricts the folder |
| K07 | A manager of the space is not manager inside the folder, or an administrator's read of it writes no audit entry |
| K08 | Unrestrict by that person leaves the rule 22 manager grant, or does not bring the inherited access back |
| K09 | The restrict, or a grant the new manager makes, is missing from the audit of the space |
| K10 | A folder created before the amendment, or by a token, behaves against the reading chosen for earlier events |
| K11 | Any earlier `gate:authz` case changes its answer: a manager's restrict, a non-manager's restrict on a folder they did not create |
| K12 | The native evaluator and the Bend model disagree on a generated case, on either build |
| K13 | After the creator is removed from the instance, anyone but a manager can restrict that folder |
| K14 | A moved folder lets its creator restrict it without create rights in the new parent |
| K15 | A law is admitted without proof, or the gate runs against a tag other than `kernel-proven-8` |

## Consequences

- Kernel and proofs: no Bend change for team areas, for a My notes folder that a manager makes, or for personal
  spaces handed over by an administrator. `gate:authz` stays pinned for those. A member's own My notes folder
  waits for the kernel amendment above and its full procedure.
- The create flows are sequences of existing commands inside one authorization transaction, with no new
  concurrent protocol. If the implementation adds one (for example personal spaces created in the background),
  it gets a Quint model under the house rule.
- Any pure decision that is not trivial (which folders the Teams section lists, whether a person may create a
  personal space) lives in a gated `*.pure.ts`.
- Groups as team members depend on the ADR 0044 group picker.
- Docs: `AGENTS.md`, `docs/FEATURES.md` and `docs/LIMITATIONS.md` say a page restriction does not reach child
  pages. The kernel restricts the whole subtree. ADR 0044 already records the correction; team areas rely on it.
- An independent author writes the cases of the failure list first; the React build first, then `main`.

## Failure list

The feature fails when:

| Id | Case |
|---|---|
| A01 | After create, the team area is not restricted, the creator is not manager, or a chosen person lacks the chosen role |
| A02 | A space member outside the team finds the area in tree, search, quick switcher, backlinks, graph, tags, MCP, export or collaborative editing |
| A03 | A team member outside the space does not get the guest view, or sees anything else in the space |
| A04 | The create dialog does not state that managers of the space and instance administrators can open the area |
| A05 | A removed person, or a person who left the group, still reads on the next request |
| A06 | The Teams section shows a name or a count of an area the viewer cannot read |
| A07 | The name of an area is readable by a person outside the team at any step of the create flow, also after a failed create |
| A08 | A page moved out of an area becomes readable by more people without the existing warning |
| A09 | A share link inside an area stops working, or the Published section contradicts the answer to open question 1 |
| A10 | A token creates or changes an area beyond its owner's rights, or an assistant run shares |
| A11 | Removing the team marker changes grants or the restriction, or deleting an area skips the trash |
| A12 | A string is missing in one of `UI_LANGUAGES`, or the two builds behave differently |
| A13 | The docs still say a restriction does not reach child pages |
| N01 | Another team member, or the manager who created it and is not a manager of the space, can open a My notes folder |
| N02 | The My notes screen does not name who can open it: the member, the managers of the space, instance administrators |
| N03 | A member's own My notes folder exists unrestricted at any moment, or the flow is offered before the amendment ships |
| P01 | A manager of another space sees that a personal space exists: space list, search, quick switcher, links, mentions, MCP |
| P02 | After a hand-over, the administrator who created the space still holds a role in it |
| P03 | A hand-over step is missing from the audit that the owner reads |
| P04 | A person gets a second personal space |
| P05 | An administrator's read of a personal space writes no audit entry |
| P06 | The interface claims that nobody else can read a personal space |
| P07 | A personal space can be published against the application rule, if that rule is chosen |
| P09 | A refused step in the batch leaves a half-made space, or the answer does not name the person |
| P08 | Removing the owner leaves a personal space that no administrator can find and delete |

## Answered on 2026-11-12

The four questions this ADR first carried, with the owner's answers:

1. Team areas in the Published section: no, Teams section only.
2. Teams section as new React UI on the legacy React build: yes, built on both builds, React first.
3. Personal space creation: administrator hand-over in a batch.
4. A member makes their own My notes folder: yes, through the kernel amendment above.

## Open

- The amendment's remaining steps 2 to 10. The owner GO on its policy was given on 2026-11-12; the review of the
  packet chose the reading for earlier events (a creator for every folder, by replay of the log).
- Whether the interface refuses to publish a personal space (case P07).

2026-11-14 Sotai rename: Current MCP tool names: `sotai_share_node`. Historical text above is unchanged.
