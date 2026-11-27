// Failing cases K01 to K17 (and K18 up) for the folder creator restrict
// amendment: INTENT rules 137 to 140, spec packet revision 3 (rule 140 added)
// (docs/design/folder-creator-restrict-kernel-amendment.md, ADR 0047).
//
// Each case pins the answer that the amended kernel must give, written from
// the rule text and the packet, not from any kernel. On today's kernel
// (spec-frozen-9, kernel-proven-7) every case is red: the creator's restrict
// is refused, or a law the amendment adds does not hold yet. rule137.ts runs
// them and says why each part is red.
//
// A part is one of:
// - a kernel call (`fn`, `rest`) on a world built from the seed state, given
//   to the oracle and to the native evaluator;
// - an oracle-only probe (`probe`) of the snapshot, the log, the earlier
//   cases, the generator or the repository.
//
// `guard: true` marks a part whose answer the packet keeps as it is today
// (a refusal that stays, validity, masking). It is green today by design and
// stays in the case so that the amendment cannot change it unnoticed. Every
// case also holds a part that the amendment newly demands, so every case is
// red today.
//
// The assistant run (rule 136, K06) reaches the kernel as the Token actor of
// the run's agent (server/authorization/identity.ts): the kernel side of K06
// is the Token parts below. Run-grant admission itself is native.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readClosedCases } from './closed-cases.ts';
import { canonical, type Value } from './encoding.ts';
import { CaseGenerator } from './generate.ts';
import { answer, apply, check, outcome, read, tag, type Projection } from './matrix-kit.ts';
import { agent, grant, group, person, request, revoke, token, user, type Obj, type Step } from './matrix-world.ts';
import type { FunctionName, Oracle } from './oracle.ts';
import { sequenceSeed } from './sequences.ts';

export interface KernelPart {
  name: string;
  world: Step[];
  fn: FunctionName;
  rest: Value[];
  pin: Value;
  project?: Projection;
  guard?: boolean;
}

// Probes get these from the runner.
export interface ProbeKit {
  // Replays a world; a refused step stops the replay and is reported.
  build(world: Step[]): { state: Value; refused?: string };
  snapshot(state: Value): Obj[];
  call(fn: FunctionName, args: Value[]): Value;
  oracle: Oracle;
  root: string;
}

// A probe answers with plain JSON data, compared by its canonical text.
export type Probed = unknown;
export interface ProbePart {
  name: string;
  probe: (kit: ProbeKit) => Probed;
  pin: Probed;
  guard?: boolean;
  // When set, a refused step of this world makes the probe red with that reason.
  world?: Step[];
}

export type Part = KernelPart | ProbePart;

export interface KCase {
  id: string;
  title: string;
  covers: string;
  parts: Part[];
}

// World ids. Seed: admin 1; users 2, 3, 4; known user 5; synced group 50.
// Space 1 (admin 1 manages it); users 2 and 3 are its editors. Person 2
// creates folder 2, person 3 creates folder 3. The next node id after BASE
// is 4. Agents count from 1 in their own id space.
export const SPACE = 1, F2 = 2, F3 = 3, NEXT = 4;
const VIEWER = 1, COMMENTER = 2, EDITOR = 3, MANAGER = 4;

const restrict = (resource: number): Obj => ({ $: 'Restrict', resource });
const unrestrict = (resource: number): Obj => ({ $: 'Unrestrict', resource });
const createFolder = (parent: number): Obj => ({ $: 'CreateFolder', parent });
const createPage = (parent: number): Obj => ({ $: 'CreatePage', parent });
const move = (id: number, destination: number): Obj => ({ $: 'MoveResource', id, destination });
const del = (id: number): Obj => ({ $: 'DeleteResource', id });
const by = (id: number, command: Obj): Step => [person(id), command];
const w = (...steps: Step[][]): Step[] => steps.flat();

export const BASE: Step[] = [
  by(1, { $: 'CreateSpace' }),
  by(1, grant(SPACE, user(2), EDITOR)),
  by(1, grant(SPACE, user(3), EDITOR)),
  by(2, createFolder(SPACE)),
  by(3, createFolder(SPACE)),
];
// The creator restrict: person 2 restricts the empty folder 2 it created.
const CREATOR_RESTRICT: Step = by(2, restrict(F2));
export const RESTRICTED = w(BASE, [CREATOR_RESTRICT]);
// Person 2 owns agent 1; admin 1 gives the agent editor on the space.
const AGENT: Step[] = [by(2, { $: 'CreateAgent', maximum: EDITOR, scopes: { $: 'None' } }), by(1, grant(SPACE, agent(1), EDITOR))];
const TOKEN_FOLDER = w(BASE, AGENT, [[token(1), createFolder(SPACE)]]);
// Folder 2 moved to the new space 4, where person 2 is editor.
const MOVED = w(BASE, [by(1, { $: 'CreateSpace' }), by(1, grant(NEXT, user(2), EDITOR)), by(2, move(F2, NEXT))]);
// A non-admin space manager 3 grants on folder 3, then moves it to space 4.
const MOVED_AUDIT = w(BASE, [by(1, grant(SPACE, user(3), MANAGER)), by(3, grant(F3, user(4), VIEWER)), by(1, { $: 'CreateSpace' }), by(1, grant(NEXT, user(3), EDITOR)), by(3, move(F3, NEXT))]);
// Every event is accepted at spec-frozen-9: a log written before the amendment.
const OLD_LOG = w(BASE, [by(1, grant(SPACE, user(3), MANAGER)), by(3, grant(F3, user(4), VIEWER)), by(3, restrict(F3))]);
const DELETED_2 = w(BASE, [by(1, { $: 'DeleteUser', user: 2 })]);

// The control of a negative case: the creator clause holds, so the amended
// kernel accepts. Red today because the restrict is refused.
const control = (world: Step[], name = 'control: the creator clause holds, person 2 restricts folder 2'): KernelPart => ({
  name,
  world,
  fn: 'apply',
  rest: apply(person(2), restrict(F2)),
  pin: 'Accepted',
  project: outcome,
});
const restrictBy = (name: string, world: Step[], actor: Obj, resource: number, pin: string, guard?: boolean): KernelPart => ({
  name,
  world,
  fn: 'apply',
  rest: apply(actor, restrict(resource)),
  pin,
  project: outcome,
  guard,
});
const can = (name: string, world: Step[], u: number, a: string, resource: number, pin: boolean, guard?: boolean): KernelPart => ({
  name,
  world,
  fn: 'check',
  rest: check(read(u), a, resource),
  pin,
  guard,
});
const finds = (name: string, world: Step[], subject: Obj, resource: number, pin: string, guard?: boolean): KernelPart => ({
  name,
  world,
  fn: 'readAnswer',
  rest: answer(request(subject), resource),
  pin,
  project: tag,
  guard,
});
// The user grants on a resource as [user, role] pairs, as admin 1 lists them.
const userGrants = (name: string, world: Step[], resource: number, pin: Value): KernelPart => ({
  name,
  world,
  fn: 'listGrants',
  rest: answer(request(user(1)), resource),
  pin,
  project: (v) => (((v as Obj).grants as Obj[] | undefined) ?? []).filter((f) => (f.relation as Obj).$ === 'GrantUser').map((f) => [f.subject, f.value]),
});

// Facts of one relation in a snapshot, as [object, subject] pairs.
const pairs = (facts: Obj[], relation: string): [number, number][] =>
  facts.filter((f) => (f.relation as Obj).$ === relation).map((f) => [f.object as number, f.subject as number]);
const creatorsIn = (kit: ProbeKit, world: Step[]): [number, number][] => pairs(kit.snapshot(kit.build(world).state), 'FolderCreator');
const creators = (name: string, world: Step[], folder: number, pin: number[]): ProbePart => ({
  name,
  world,
  probe: (kit) => creatorsIn(kit, world).filter(([o]) => o === folder).map(([, s]) => s),
  pin,
});

// The entries of an audit, as "Person 2: Restrict 2" lines.
const auditLines = (v: Value): string[] =>
  (v as Obj[]).map((e) => {
    const a = e.actor as Obj | undefined;
    const c = e.command as Obj | undefined;
    if (!a || !c) return e.$;
    const to = c.grantee === undefined ? '' : ` ${(c.grantee as Obj).$} ${(c.grantee as Obj).id ?? ''}`.trimEnd();
    return `${a.$}${a.id === undefined ? '' : ` ${a.id}`}: ${c.$}${c.resource === undefined ? '' : ` ${c.resource}`}${to}${c.role === undefined ? '' : ` role ${c.role}`}`;
  });
const auditCount = (name: string, world: Step[], line: string, pin: number, space = SPACE, reader = 1, guard?: boolean): KernelPart => ({
  name,
  world,
  fn: 'audit',
  rest: answer(read(reader), space),
  pin,
  project: (v) => auditLines(v).filter((l) => l === line).length,
  guard,
});
const audits = (name: string, world: Step[], line: string): KernelPart => ({
  name,
  world,
  fn: 'audit',
  rest: answer(read(1), SPACE),
  pin: true,
  project: (v) => auditLines(v).includes(line),
});

export const CASES: KCase[] = [
  {
    id: 'K01',
    title: 'An editor restricts an empty folder they created, and is its manager afterwards',
    covers: 'creator_restricts_empty_folder, restrictor_keeps_manager (rules 137, 22, 139)',
    parts: [
      restrictBy('editor 2 restricts the empty folder 2 it created', BASE, person(2), F2, 'Accepted'),
      can('after the creator restrict, person 2 manages folder 2 (rule 22)', RESTRICTED, 2, 'Manage', F2, true),
      can('after the creator restrict, person 2 can share folder 2', RESTRICTED, 2, 'Share', F2, true),
      {
        name: 'person 2, the new manager, grants user 4 viewer on folder 2',
        world: RESTRICTED,
        fn: 'apply',
        rest: apply(person(2), grant(F2, user(4), VIEWER)),
        pin: 'Accepted',
        project: outcome,
      },
      can('user 4 reads folder 2 with no space role (rule 139)', w(RESTRICTED, [by(2, grant(F2, user(4), VIEWER))]), 4, 'Read', F2, true),
      can('user 4 still cannot read the space', w(RESTRICTED, [by(2, grant(F2, user(4), VIEWER))]), 4, 'Read', SPACE, false),
      can('editor 3, an unrelated member of the space, no longer reads folder 2', RESTRICTED, 3, 'Read', F2, false),
      can('space manager 1 keeps the manager role on folder 2 (rule 21)', RESTRICTED, 1, 'Manage', F2, true),
    ],
  },
  {
    id: 'K02',
    title: 'An editor restricts a folder that another person created',
    covers: 'policy_needs_manager, amended (rules 137, 20, 25)',
    parts: [
      restrictBy('editor 2 restricts folder 3, which person 3 created: refused', BASE, person(2), F3, 'Forbidden', true),
      restrictBy('control: person 3 restricts its own folder 3', BASE, person(3), F3, 'Accepted'),
    ],
  },
  {
    id: 'K03',
    title: 'A creator who is not manager restricts a folder with a live child',
    covers: 'policy_needs_manager, creator_restricts_empty_folder',
    parts: [
      restrictBy('folder 2 holds a page of person 2: refused', w(BASE, [by(2, createPage(F2))]), person(2), F2, 'Forbidden', true),
      restrictBy('folder 2 holds a folder of person 2: refused', w(BASE, [by(2, createFolder(F2))]), person(2), F2, 'Forbidden', true),
      restrictBy('folder 2 holds a page of person 3: refused', w(BASE, [by(3, createPage(F2))]), person(2), F2, 'Forbidden', true),
      restrictBy(
        'folder 2 holds page 4 that person 2 cannot see (manager 1 restricted it): refused',
        w(BASE, [by(3, createPage(F2)), by(1, restrict(NEXT))]),
        person(2),
        F2,
        'Forbidden',
        true,
      ),
      can('(setup of the line above) person 2 cannot read that page 4', w(BASE, [by(3, createPage(F2)), by(1, restrict(NEXT))]), 2, 'Read', NEXT, false, true),
      restrictBy('folder 2 held page 4, now deleted: accepted', w(BASE, [by(2, createPage(F2)), by(2, del(NEXT))]), person(2), F2, 'Accepted'),
      restrictBy('folder 2 held folder 4, now moved out to the space: accepted', w(BASE, [by(2, createFolder(F2)), by(2, move(NEXT, SPACE))]), person(2), F2, 'Accepted'),
      restrictBy('manager 1 still restricts folder 2 with a child', w(BASE, [by(2, createPage(F2))]), person(1), F2, 'Accepted', true),
      control(BASE),
    ],
  },
  {
    id: 'K04',
    title: 'A creator who is not manager and has no Create in the parent restricts the folder',
    covers: 'policy_needs_manager; rule 137 (Create in the current parent, from current state)',
    parts: [
      restrictBy('person 2 is commenter of the space now: refused', w(BASE, [by(1, grant(SPACE, user(2), COMMENTER))]), person(2), F2, 'Forbidden', true),
      restrictBy('person 2 is viewer of the space now: refused', w(BASE, [by(1, grant(SPACE, user(2), VIEWER))]), person(2), F2, 'Forbidden', true),
      restrictBy('person 2 lost every role on the space: the folder is hidden, NotFound', w(BASE, [by(1, revoke(SPACE, user(2)))]), person(2), F2, 'NotFoundReason', true),
      restrictBy(
        'person 2 is viewer of the space and editor on folder 2 itself: refused (Edit on the folder is not Create in the parent)',
        w(BASE, [by(1, grant(F2, user(2), EDITOR)), by(1, grant(SPACE, user(2), VIEWER))]),
        person(2),
        F2,
        'Forbidden',
        true,
      ),
      can('(every variant above) person 2 does not manage folder 2', w(BASE, [by(1, grant(F2, user(2), EDITOR)), by(1, grant(SPACE, user(2), VIEWER))]), 2, 'Manage', F2, false, true),
      control(w(BASE, [by(1, grant(SPACE, user(2), COMMENTER)), by(1, grant(SPACE, user(2), EDITOR))]), 'control: person 2 was commenter and is editor again: the current state counts'),
    ],
  },
  {
    id: 'K05',
    title: 'A creator who is not manager restricts a page',
    covers: 'policy_needs_manager (rule 137: pages are not covered)',
    parts: [
      restrictBy('editor 2 restricts the empty page 4 it created: refused', w(BASE, [by(2, createPage(SPACE))]), person(2), NEXT, 'Forbidden', true),
      control(w(BASE, [by(2, createPage(SPACE))])),
    ],
  },
  {
    id: 'K06',
    title: 'A token or an assistant run of the creator restricts the folder',
    covers: 'actor-scope allowlist law (authz/laws/agents.bend); folder_creator_exact; rules 33, 134, 138 b',
    parts: [
      restrictBy("the token of person 2's agent restricts folder 2: refused", w(BASE, AGENT), token(1), F2, 'Forbidden', true),
      restrictBy(
        "the token of person 2's agent with manager on the space restricts folder 2: refused",
        w(BASE, [by(2, { $: 'CreateAgent', maximum: MANAGER, scopes: { $: 'None' } }), by(1, grant(SPACE, agent(1), MANAGER))]),
        token(1),
        F2,
        'Forbidden',
        true,
      ),
      restrictBy('person 2 restricts folder 4, which its token (an assistant run) created: refused, no creator', TOKEN_FOLDER, person(2), NEXT, 'Forbidden', true),
      restrictBy('the token restricts folder 4, which it created: refused', TOKEN_FOLDER, token(1), NEXT, 'Forbidden', true),
      creators('folder 4, created by the token, records no creator; the owner is not its creator', TOKEN_FOLDER, NEXT, []),
      creators('(same world) folder 2 records person 2 as creator', TOKEN_FOLDER, F2, [2]),
      control(w(BASE, AGENT), 'control: person 2 itself restricts folder 2 in the same world'),
    ],
  },
  {
    id: 'K07',
    title: 'A space manager is manager inside, and admin reads are classified right',
    covers: 'space_manager_crosses_restriction, creator_gives_no_access; rules 21, 105, 106, 112',
    parts: [
      can('after the creator restrict, space manager 1 manages folder 2 (rule 21)', RESTRICTED, 1, 'Manage', F2, true),
      can('person 3, made space manager after the creator restrict, manages folder 2', w(RESTRICTED, [by(1, grant(SPACE, user(3), MANAGER))]), 3, 'Manage', F2, true),
      restrictBy(
        'person 2 is an admin and only viewer of the space: refused (admin read gives no Create)',
        w(BASE, [by(1, { $: 'AddAdmin', user: 2 }), by(1, grant(SPACE, user(2), VIEWER))]),
        person(2),
        F2,
        'Forbidden',
        true,
      ),
      control(w(BASE, [by(1, { $: 'AddAdmin', user: 2 })]), 'control: person 2 is an admin and editor of the space: accepted by the clause'),
      finds('admin 4 without a role reads folder 2 as FoundByAdminRead (audited, rule 112)', w(RESTRICTED, [by(1, { $: 'AddAdmin', user: 4 })]), user(4), F2, 'FoundByAdminRead'),
      finds('admin 1, space manager, reads folder 2 as Found (no admin-read entry)', RESTRICTED, user(1), F2, 'Found'),
      finds(
        "the agent of admin 4 gets no admin read of folder 2",
        w(RESTRICTED, [by(1, { $: 'AddAdmin', user: 4 }), by(4, { $: 'CreateAgent', maximum: EDITOR, scopes: { $: 'None' } })]),
        agent(1),
        F2,
        'NotFound',
      ),
      finds('editor 3 does not find folder 2 after the creator restrict', RESTRICTED, user(3), F2, 'NotFound'),
    ],
  },
  {
    id: 'K08',
    title: 'Unrestrict removes the rule 22 grant, and inherited access returns',
    covers: 'existing rule 60 and 67 laws, proved again',
    parts: [
      restrictBy('person 2 unrestricts folder 2 after the creator restrict', RESTRICTED, person(2), F2, 'Accepted'),
      can('no earlier direct grant: after the unrestrict person 2 does not manage folder 2', w(RESTRICTED, [by(2, unrestrict(F2))]), 2, 'Manage', F2, false),
      userGrants('no earlier direct grant: after the unrestrict folder 2 has no user grant', w(RESTRICTED, [by(2, unrestrict(F2))]), F2, []),
      can('after the unrestrict, editor 3 reads folder 2 again', w(RESTRICTED, [by(2, unrestrict(F2))]), 3, 'Read', F2, true),
      userGrants(
        'an earlier direct editor grant of person 2 on folder 2 is restored by the unrestrict (rule 60)',
        w(BASE, [by(1, grant(F2, user(2), EDITOR)), CREATOR_RESTRICT, by(2, unrestrict(F2))]),
        F2,
        [[2, EDITOR]],
      ),
      userGrants(
        'a grant changed after the restrict stays: manager 1 sets person 2 to editor, then unrestricts (rule 67)',
        w(RESTRICTED, [by(1, grant(F2, user(2), EDITOR)), by(1, unrestrict(F2))]),
        F2,
        [[2, EDITOR]],
      ),
      {
        name: 'person 3 with a viewer grant on folder 2 unrestricts it: refused (Unrestrict needs manager)',
        world: w(RESTRICTED, [by(2, grant(F2, user(3), VIEWER))]),
        fn: 'apply',
        rest: apply(person(3), unrestrict(F2)),
        pin: 'Forbidden',
        project: outcome,
      },
    ],
  },
  {
    id: 'K09',
    title: 'The restrict, or a grant by the new manager, is missing from the space audit',
    covers: 'space_audit_contents_are_exact (with the amended required_entry), person_access_change_is_audited (rule 140)',
    parts: [
      audits('the space audit lists "Person 2: Restrict 2"', RESTRICTED, 'Person 2: Restrict 2'),
      audits('the outside grant of K01 is in the space audit', w(RESTRICTED, [by(2, grant(F2, user(4), VIEWER))]), 'Person 2: Grant 2 User 4 role 1'),
      audits('an unrestrict by the creator-manager appears', w(RESTRICTED, [by(2, unrestrict(F2))]), 'Person 2: Unrestrict 2'),
      audits('a revoke by the creator-manager appears', w(RESTRICTED, [by(2, grant(F2, user(4), VIEWER)), by(2, revoke(F2, user(4)))]), 'Person 2: Revoke 2 User 4'),
      auditCount('a repeat that changes nothing (rule 63) is an entry of its own: two "Person 2: Restrict 2"', w(RESTRICTED, [CREATOR_RESTRICT]), 'Person 2: Restrict 2', 2),
      audits('without the clause: non-admin space manager 3 grants on folder 3, and it appears', w(BASE, [by(1, grant(SPACE, user(3), MANAGER)), by(3, grant(F3, user(4), VIEWER))]), 'Person 3: Grant 3 User 4 role 1'),
      audits('without the clause: non-admin space manager 3 restricts folder 3, and it appears', w(BASE, [by(1, grant(SPACE, user(3), MANAGER)), by(3, restrict(F3))]), 'Person 3: Restrict 3'),
      auditCount('admin 1 grants on folder 2: one entry, not two', w(BASE, [by(1, grant(F2, user(4), VIEWER))]), 'Person 1: Grant 2 User 4 role 1', 1, SPACE, 1, true),
      auditCount(
        'non-admin space manager 3 grants on the space itself: no entry (rule 108, R6)',
        w(BASE, [by(1, grant(SPACE, user(3), MANAGER)), by(3, grant(SPACE, user(4), VIEWER))]),
        'Person 3: Grant 1 User 4 role 1',
        0,
        SPACE,
        1,
        true,
      ),
      auditCount('a publish by the creator-manager is not an entry (R7)', w(RESTRICTED, [by(2, { $: 'Publish', resource: F2 })]), 'Person 2: Publish 2', 0),
    ],
  },
  {
    id: 'K10',
    title: 'Folders from before the amendment, and folders a token made, follow rule 138',
    covers: 'folder_creator_exact (rule 138 a, b); native upgrade test',
    parts: [
      creators('replay of a log from before the amendment (BASE) gives folder 2 the creator person 2', BASE, F2, [2]),
      creators('and folder 3 the creator person 3', BASE, F3, [3]),
      creators('an old token-created folder 4 gets no creator', TOKEN_FOLDER, NEXT, []),
      {
        name: 'every recorded creator is the person actor of the accepted CreateFolder that allocated the folder',
        world: w(TOKEN_FOLDER, [by(2, createFolder(F2))]),
        probe: (kit) => creatorEventsMatch(kit, w(TOKEN_FOLDER, [by(2, createFolder(F2))])),
        pin: { folders: 4, creators: 3, unmatched: [] },
      },
      can('the record gives no role: person 2 as viewer of the space cannot edit folder 2', w(BASE, [by(1, grant(SPACE, user(2), VIEWER))]), 2, 'Edit', F2, false, true),
      can('the record gives no role: person 2 as editor does not manage folder 2', BASE, 2, 'Manage', F2, false, true),
      control(BASE, 'person 2 restricts folder 2 of the replayed old log (rule 138 a)'),
    ],
  },
  {
    id: 'K11',
    title: 'A history the amendment does not touch changes a result',
    covers: 'the differential gate on the earlier case set; the named intended changes',
    parts: [
      {
        name: 'every earlier closed case (the calls in e2e/authz/rule137-baseline.json, by digest) is still extracted and keeps its spec-frozen-9 answer, except the named creator restricts and the rule 140 audits; calls added later are not earlier cases',
        probe: (kit) => earlierCasesChanged(kit),
        pin: [],
        guard: true,
      },
      {
        name: 'the named intended change: earlier closed cases where a creator restricts under the clause are Accepted',
        probe: (kit) => exceptionCases(kit).filter((c) => c.answer !== 'Accepted').map((c) => c.file),
        pin: [],
        guard: true,
      },
      {
        name: 'the second named change (rule 140): 5 earlier closed audit calls (in authz/laws/revision-cases.bend at spec-frozen-9) have a log with a person access change on a folder or page',
        probe: (kit) => widenedAudits(kit).length,
        pin: 5,
        guard: true,
      },
      control(BASE, 'the intended change in a fresh world: Forbidden at spec-frozen-9, Accepted after'),
    ],
  },
  {
    id: 'K12',
    title: 'Native evaluator and Bend model disagree on a generated case',
    covers: 'gate:authz with creator facts in the generator',
    parts: [
      {
        name: 'the gate generator (seed 20261020, 24 sequences of 40 steps) reaches creator facts, accepted creator restricts, moved and deleted folders, and token-created folders',
        probe: (kit) => generatorReach(kit),
        pin: { creatorFacts: true, creatorRestricts: true, movedFolders: true, deletedFolders: true, tokenFolders: true },
      },
      {
        name: 'the native evaluator gives the pinned answer on every kernel part of these cases',
        probe: () => 'computed by the runner',
        pin: 'all agree',
      },
    ],
  },
  {
    id: 'K13',
    title: 'A deleted creator leaves a creator fact, or anyone but a manager restricts that folder',
    covers: 'folder_creator_exact, policy_needs_manager (Users.delete)',
    parts: [
      restrictBy('person 2 was deleted; editor 3 restricts folder 2: refused', DELETED_2, person(3), F2, 'Forbidden', true),
      {
        name: 'after DeleteUser 2 no creator fact names person 2; person 3 stays creator of folder 3',
        world: DELETED_2,
        probe: (kit) => {
          const facts = creatorsIn(kit, DELETED_2);
          return { naming2: facts.filter(([, s]) => s === 2).length, folder3: facts.filter(([o]) => o === F3).map(([, s]) => s) };
        },
        pin: { naming2: 0, folder3: [3] },
      },
      restrictBy('control: in the same world person 3 restricts its own folder 3', DELETED_2, person(3), F3, 'Accepted'),
      restrictBy('person 2 is disabled: refused (masked: a disabled person sees nothing, NotFound)', w(BASE, [by(1, { $: 'DisableUser', user: 2 })]), person(2), F2, 'NotFoundReason', true),
      creators('a disabled creator keeps the record', w(BASE, [by(1, { $: 'DisableUser', user: 2 })]), F2, [2]),
      control(w(BASE, [by(1, { $: 'DisableUser', user: 2 }), by(1, { $: 'EnableUser', user: 2 })]), 'a disabled, then enabled, creator keeps the right'),
    ],
  },
  {
    id: 'K14',
    title: "A moved folder's creator right does not follow the current parent",
    covers: 'folder_creator_exact, policy_needs_manager, creator_restricts_empty_folder (rule 137, current parent)',
    parts: [
      restrictBy(
        'folder 2 moved to space 4, where person 2 is now viewer: refused, although person 2 is editor of the old space',
        w(MOVED, [by(1, grant(NEXT, user(2), VIEWER))]),
        person(2),
        F2,
        'Forbidden',
        true,
      ),
      creators('the move keeps the recorded creator', MOVED, F2, [2]),
      control(MOVED, 'folder 2 moved to space 4, where person 2 is editor: accepted'),
      control(w(MOVED, [by(1, grant(SPACE, user(2), VIEWER))]), 'accepted with Create in the new parent, also after losing Create in the old one'),
      restrictBy(
        'folder 2 moved into folder 3, which manager 1 then restricts: person 2 cannot see folder 2, NotFound',
        w(BASE, [by(2, move(F2, F3)), by(1, restrict(F3))]),
        person(2),
        F2,
        'NotFoundReason',
        true,
      ),
    ],
  },
  {
    id: 'K15',
    title: 'A law is admitted without proof, or the gate runs against another tag',
    covers: 'the proof gate; ORACLE_TAG in e2e/authz/gate.ts',
    parts: [
      { name: 'ORACLE_TAG in e2e/authz/gate.ts is kernel-proven-8', probe: (kit) => oracleTag(kit.root), pin: 'kernel-proven-8' },
      { name: 'the four new laws are stated in authz/laws/', probe: (kit) => missingLaws(kit.root, 'laws'), pin: [] },
      { name: 'each new law has a proof def in authz/proof/', probe: (kit) => missingLaws(kit.root, 'proof'), pin: [] },
      {
        name: 'policy_needs_manager is amended: its Restrict part is excused only by the creator clause of an intent projection in authz/laws/, written out there and not read from the kernel',
        probe: (kit) => policyAmended(kit.root),
        pin: [],
      },
      { name: 'authz/laws/ states 105 laws', probe: (kit) => lawCount(kit.root), pin: 105 },
      { name: 'the independent projection required_entry (authz/laws/intent-audits.bend) has the Restrict and Unrestrict cases of rule 140', probe: (kit) => requiredEntryAmended(kit.root), pin: true },
      { name: 'no @unsafe, ?TODO, ?hole, trust or law in PROOF.bend or authz/proof/', probe: (kit) => admittedMarks(kit.root), pin: [], guard: true },
    ],
  },
  {
    id: 'K16',
    title: 'A creator who is not manager repeats a restrict on a restricted folder',
    covers: 'policy_needs_manager; rule 63',
    parts: [
      restrictBy(
        'visible: manager 1 restricted folder 2 and gave person 2 editor on it; person 2 restricts: Forbidden',
        w(BASE, [by(1, restrict(F2)), by(1, grant(F2, user(2), EDITOR))]),
        person(2),
        F2,
        'Forbidden',
        true,
      ),
      restrictBy('hidden: manager 1 restricted folder 2; person 2 restricts: NotFound', w(BASE, [by(1, restrict(F2))]), person(2), F2, 'NotFoundReason', true),
      restrictBy("a manager's repeat: person 2 restricts folder 2 again after its creator restrict: accepted", RESTRICTED, person(2), F2, 'Accepted'),
      {
        name: "the manager's repeat changes nothing: the snapshot after it equals the snapshot before",
        world: w(RESTRICTED, [CREATOR_RESTRICT]),
        probe: (kit) => sameSnapshot(kit, RESTRICTED, w(RESTRICTED, [CREATOR_RESTRICT])),
        pin: true,
      },
      restrictBy("manager 1 repeats its own restrict: accepted", w(BASE, [by(1, restrict(F2))]), person(1), F2, 'Accepted', true),
    ],
  },
  {
    id: 'K17',
    title: 'The space audit is readable by the wrong person, or loses history',
    covers: 'space_audit_reader_policy, space_audit_contents_are_exact (rule 140, rule 72); native upgrade test',
    parts: [
      {
        name: 'the creator-manager of folder 2, not a space manager, reads no entries of the space audit',
        world: w(RESTRICTED, [by(2, grant(F2, user(4), VIEWER))]),
        fn: 'audit',
        rest: answer(read(2), SPACE),
        pin: [],
        project: auditLines,
      },
      {
        name: 'and none when it asks for the audit of folder 2',
        world: w(RESTRICTED, [by(2, grant(F2, user(4), VIEWER))]),
        fn: 'audit',
        rest: answer(read(2), F2),
        pin: [],
        project: auditLines,
      },
      auditCount(
        'a space manager reads the entry, and only once (control of the two lines above)',
        w(RESTRICTED, [by(2, grant(F2, user(4), VIEWER))]),
        'Person 2: Grant 2 User 4 role 1',
        1,
      ),
      auditCount(
        'folder 3 is moved to space 4 after manager 3 granted on it: the entry stays with space 1',
        MOVED_AUDIT,
        'Person 3: Grant 3 User 4 role 1',
        1,
      ),
      auditCount('and it is not in the audit of space 4', MOVED_AUDIT, 'Person 3: Grant 3 User 4 role 1', 0, NEXT, 1, true),
      {
        name: 'a log from before the amendment (all events accepted at spec-frozen-9) shows its folder grant and restrict at once',
        world: OLD_LOG,
        fn: 'audit',
        rest: answer(read(1), SPACE),
        pin: ['Person 3: Restrict 3', 'Person 3: Grant 3 User 4 role 1'],
        project: (v) => auditLines(v).filter((l) => l.startsWith('Person 3:')),
      },
    ],
  },
  // Cases the list misses.
  {
    id: 'K18',
    title: 'Replay order: restrict, unrestrict and restrict again',
    covers: 'creator_restricts_empty_folder, restrictor_keeps_manager over a longer log',
    parts: [
      restrictBy('person 2 restricts folder 2 again after its own unrestrict', w(RESTRICTED, [by(2, unrestrict(F2))]), person(2), F2, 'Accepted'),
      can('after restrict, unrestrict, restrict, person 2 manages folder 2', w(RESTRICTED, [by(2, unrestrict(F2)), CREATOR_RESTRICT]), 2, 'Manage', F2, true),
      can('after restrict, unrestrict, restrict, editor 3 does not read folder 2', w(RESTRICTED, [by(2, unrestrict(F2)), CREATOR_RESTRICT]), 3, 'Read', F2, false),
      restrictBy('manager 1 restricted and unrestricted folder 2 first; then its creator restricts it', w(BASE, [by(1, restrict(F2)), by(1, unrestrict(F2))]), person(2), F2, 'Accepted'),
    ],
  },
  {
    id: 'K19',
    title: 'Validity and masking stay as they are',
    covers: 'Restrict validity and outer masking unchanged',
    parts: [
      restrictBy('person 2 restricts its deleted folder 2: NotFound, as today', w(BASE, [by(2, del(F2))]), person(2), F2, 'NotFoundReason', true),
      restrictBy('person 2 restricts the space: Invalid', BASE, person(2), SPACE, 'Invalid', true),
      restrictBy('user 4 without a role restricts folder 2: NotFound', BASE, person(4), F2, 'NotFoundReason', true),
      restrictBy('Sync restricts folder 2: refused (masked, NotFound)', BASE, { $: 'Sync' }, F2, 'NotFoundReason', true),
      control(BASE),
    ],
  },
  {
    id: 'K20',
    title: 'The accepted creator restrict is the same event as a manager restrict',
    covers: 'packet: "Exactly an Event with the predecessor state, actor Person{u}, command Restrict{r}"',
    parts: [
      {
        name: 'apply at time 7 returns Accepted{Event{BASE state, Person 2, Restrict 2, 7}}',
        world: BASE,
        fn: 'apply',
        rest: [person(2), restrict(F2), 7],
        pin: 'Event(Person 2, Restrict 2, 7) on the predecessor state',
        project: (v) => {
          const out = v as Obj;
          if (out.$ !== 'Accepted') return `${out.$} ${((out.reason as Obj)?.$ ?? '')}`.trim();
          const e = out.state as Obj;
          const ok = e.$ === 'Event' && canonical(e.actor) === canonical(person(2)) && canonical(e.command) === canonical(restrict(F2)) && e.now === 7;
          return ok ? 'Event(Person 2, Restrict 2, 7) on the predecessor state' : canonical(e).slice(0, 200);
        },
      },
      { name: 'the state after the creator restrict is reachable', world: RESTRICTED, fn: 'reachable', rest: [], pin: true },
    ],
  },
  {
    id: 'K21',
    title: 'A creator whose editor role comes from a group restricts',
    covers: 'creator_restricts_empty_folder (Create in the parent from any source)',
    parts: [
      restrictBy('everyone (group 0) is editor of the space; user 4 creates folder 4 and restricts it', w(BASE, [by(1, grant(SPACE, group(0), EDITOR)), by(4, createFolder(SPACE))]), person(4), NEXT, 'Accepted'),
      can(
        'after that restrict, editor 2 of the space does not read folder 4',
        w(BASE, [by(1, grant(SPACE, group(0), EDITOR)), by(4, createFolder(SPACE)), by(4, restrict(NEXT))]),
        2,
        'Read',
        NEXT,
        false,
      ),
    ],
  },
  {
    id: 'K22',
    title: 'A nested folder: the creator restricts a sub-folder of an unrestricted folder',
    covers: 'creator_restricts_empty_folder with a folder parent',
    parts: [
      restrictBy('person 3 creates folder 4 in folder 2 and restricts it', w(BASE, [by(3, createFolder(F2))]), person(3), NEXT, 'Accepted'),
      restrictBy('person 2 cannot restrict folder 2 while folder 4 is inside', w(BASE, [by(3, createFolder(F2))]), person(2), F2, 'Forbidden', true),
    ],
  },
  {
    id: 'K23',
    title: 'The My notes flow: create, restrict, then add pages',
    covers: 'rule 137 with rule 22 (the manager creates inside)',
    parts: [
      { name: 'after the creator restrict, person 2 creates a page in folder 2', world: RESTRICTED, fn: 'apply', rest: apply(person(2), createPage(F2)), pin: 'Accepted', project: outcome },
      can('editor 3 does not read page 4 in the restricted folder 2', w(RESTRICTED, [by(2, createPage(F2))]), 3, 'Read', NEXT, false),
    ],
  },
];

// ---- probes over the log, the earlier cases, the generator and the repository ----

export const NEW_LAWS = ['creator_restricts_empty_folder', 'folder_creator_exact', 'person_access_change_is_audited', 'creator_gives_no_access'];

// The events of a state, oldest first.
function events(state: Value): Obj[] {
  const out: Obj[] = [];
  let s = state as Obj;
  while (s.$ === 'Event') {
    out.push(s);
    s = s.before as Obj;
  }
  return out.reverse();
}

// The actor of the accepted CreateFolder that allocated each folder, from the log.
function createdBy(kit: ProbeKit, state: Value): Map<number, Obj> {
  const out = new Map<number, Obj>();
  for (const e of events(state)) {
    if ((e.command as Obj).$ !== 'CreateFolder') continue;
    const before = new Set(pairs(kit.snapshot(e.before), 'Folder').map(([o]) => o));
    for (const [o] of pairs(kit.snapshot(e), 'Folder')) if (!before.has(o)) out.set(o, e.actor as Obj);
  }
  return out;
}

function creatorEventsMatch(kit: ProbeKit, world: Step[]): Probed {
  const state = kit.build(world).state;
  const made = createdBy(kit, state);
  const facts = pairs(kit.snapshot(state), 'FolderCreator');
  const unmatched = facts.filter(([f, u]) => {
    const actor = made.get(f);
    return !actor || actor.$ !== 'Person' || actor.id !== u;
  });
  const missing = [...made].filter(([f, a]) => a.$ === 'Person' && !facts.some(([o, s]) => o === f && s === a.id));
  return { folders: made.size, creators: facts.length, unmatched: [...unmatched.map(([f, u]) => `${f} by ${u}`), ...missing.map(([f, a]) => `${f} missing ${a.id}`)] };
}

function sameSnapshot(kit: ProbeKit, a: Step[], b: Step[]): boolean | string {
  const sa = kit.build(a), sb = kit.build(b);
  if (sa.refused || sb.refused) return `world refused: ${sa.refused ?? sb.refused}`;
  const key = (facts: Obj[]) => facts.map((f) => canonical(f)).sort().join('\n');
  return key(kit.snapshot(sa.state)) === key(kit.snapshot(sb.state));
}

// The creator clause of the packet (step 3), computed from the log and today's views.
function clauseHolds(kit: ProbeKit, state: Value, u: number, r: number): boolean {
  const facts = kit.snapshot(state);
  const folder = facts.find((f) => (f.relation as Obj).$ === 'Folder' && f.object === r);
  if (!folder) return false;
  const actor = createdBy(kit, state).get(r);
  if (!actor || actor.$ !== 'Person' || actor.id !== u) return false;
  const dead = new Set(pairs(facts, 'Tombstone').map(([o]) => o));
  if (dead.has(r) || pairs(facts, 'UserDeleted').some(([o]) => o === u)) return false;
  if (pairs(facts, 'Restricted').some(([o]) => o === r)) return false;
  if (facts.some((f) => ['Folder', 'Page'].includes((f.relation as Obj).$) && f.subject === r && !dead.has(f.object as number))) return false;
  return kit.call('check', [state, request(user(u)), { $: 'Create' }, folder.subject]) === true;
}

interface Earlier {
  file: string;
  answer: string;
}

// Earlier closed cases where a person who does not manage the folder restricts
// it under the creator clause: the intended change of K11.
function exceptionCases(kit: ProbeKit): (Earlier & { key: string })[] {
  const out: (Earlier & { key: string })[] = [];
  for (const { c, key } of earlierCases(kit)) {
    if (c.fn !== 'apply') continue;
    const [state, actor, command] = c.args as [Value, Obj, Obj];
    if (actor.$ !== 'Person' || command.$ !== 'Restrict') continue;
    const u = actor.id as number, r = command.resource as number;
    if (kit.call('check', [state, request(user(u)), { $: 'Manage' }, r]) === true) continue;
    if (!clauseHolds(kit, state, u, r)) continue;
    out.push({ file: c.file, key, answer: outcome(kit.call('apply', c.args)) as string });
  }
  return out;
}

// Rule 140, the second intended change of K11: an audit whose log holds an
// accepted Restrict, Unrestrict, Grant or Revoke by a person on a folder or page.
const ACCESS_CHANGES = ['Restrict', 'Unrestrict', 'Grant', 'Revoke'];
export function auditWidened(kit: ProbeKit, state: Value): boolean {
  return events(state).some((e) => {
    const c = e.command as Obj;
    if ((e.actor as Obj).$ !== 'Person' || !ACCESS_CHANGES.includes(c.$)) return false;
    const nodes = kit.snapshot(e.before).filter((f) => ['Folder', 'Page'].includes((f.relation as Obj).$));
    return nodes.some((f) => f.object === c.resource);
  });
}
export function widenedAudits(kit: ProbeKit): string[] {
  return earlierCases(kit).filter(({ c }) => c.fn === 'audit' && auditWidened(kit, c.args[0])).map(({ c }) => c.file);
}

// The answers at spec-frozen-9 of every earlier closed case, by digest.
export const BASELINE = 'e2e/authz/rule137-baseline.json';
const digest = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 20);
export function baselineAnswers(kit: ProbeKit): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of readClosedCases()) out[digest(canonical([c.fn, c.args]))] = digest(canonical(kit.call(c.fn, c.args)));
  return out;
}

// The earlier case set is the set of calls in the baseline, keyed by the
// digest of the call. Calls that closed-cases.json gains later (a case file
// that the amendment adds, such as folder-creator-cases.bend) are not earlier
// cases and are not compared. The key, not the file name, decides: the
// extractor keeps a call that several files make under the first file in name
// order, so a new file can take over the name of an earlier call.
const readBaseline = (kit: ProbeKit) => JSON.parse(readFileSync(join(kit.root, BASELINE), 'utf8')) as Record<string, string>;
function earlierCases(kit: ProbeKit): { c: ReturnType<typeof readClosedCases>[number]; key: string }[] {
  const base = readBaseline(kit);
  const seen = new Set<string>();
  const out: { c: ReturnType<typeof readClosedCases>[number]; key: string }[] = [];
  for (const c of readClosedCases()) {
    const key = digest(canonical([c.fn, c.args]));
    if (base[key] === undefined || seen.has(key)) continue;
    seen.add(key);
    out.push({ c, key });
  }
  return out;
}

function earlierCasesChanged(kit: ProbeKit): string[] {
  const base = readBaseline(kit);
  const earlier = earlierCases(kit);
  const exceptions = new Set(exceptionCases(kit).map((c) => c.key));
  const changed: string[] = [];
  const present = new Set(earlier.map(({ key }) => key));
  const missing = Object.keys(base).filter((key) => !present.has(key));
  if (missing.length > 0) changed.push(`${missing.length} earlier call(s) no longer in closed-cases.json: ${missing.slice(0, 5).join(', ')}`);
  for (const { c, key } of earlier) {
    if (base[key] === digest(canonical(kit.call(c.fn, c.args)))) continue;
    if (exceptions.has(key) || (c.fn === 'audit' && auditWidened(kit, c.args[0]))) continue;
    changed.push(`${c.file}: ${c.fn} ${key}`);
  }
  return changed;
}

// What the default gate:authz sequences reach.
function generatorReach(kit: ProbeKit): Probed {
  const reach = { creatorFacts: false, creatorRestricts: false, movedFolders: false, deletedFolders: false, tokenFolders: false };
  for (let i = 0; i < 24; i++) {
    const generator = new CaseGenerator(kit.oracle, sequenceSeed(20261020, i), true);
    for (const c of generator.sequence(i, 40, 0)) {
      if (c.fn !== 'apply' || (c.expected as Obj).$ !== 'Accepted') continue;
      const [state, actor, command] = c.args as [Value, Obj, Obj];
      const folders = new Set(pairs(kit.snapshot(state), 'Folder').map(([o]) => o));
      if (command.$ === 'CreateFolder' && actor.$ === 'Token') reach.tokenFolders = true;
      if (command.$ === 'MoveResource' && folders.has(command.id as number)) reach.movedFolders = true;
      if (command.$ === 'DeleteResource' && folders.has(command.id as number)) reach.deletedFolders = true;
      if (command.$ === 'CreateFolder' && actor.$ === 'Person' && pairs(kit.snapshot((c.expected as Obj).state), 'FolderCreator').length > 0) reach.creatorFacts = true;
      if (actor.$ === 'Person' && command.$ === 'Restrict' && kit.call('check', [state, request(user(actor.id as number)), { $: 'Manage' }, command.resource]) !== true) reach.creatorRestricts = true;
    }
  }
  return reach;
}

function oracleTag(root: string): string {
  return /const ORACLE_TAG = '([^']+)'/.exec(readFileSync(join(root, 'e2e/authz/gate.ts'), 'utf8'))?.[1] ?? 'none';
}

function bendFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.bend')).map((f) => join(dir, f));
}
const lawText = (root: string) => bendFiles(join(root, 'authz/laws')).map((f) => readFileSync(f, 'utf8')).join('\n');

function missingLaws(root: string, where: 'laws' | 'proof'): string[] {
  const text = where === 'laws' ? lawText(root) : bendFiles(join(root, 'authz/proof')).map((f) => readFileSync(f, 'utf8')).join('\n');
  return NEW_LAWS.filter((name) => !(where === 'laws' ? new RegExp(`^law ${name}:`, 'm') : new RegExp(`^def [\\w.]*\\b${name}\\(`, 'm')).test(text));
}

// Packet revision 3, "One existing law changes its text": the Restrict part
// of policy_needs_manager holds unless the creator clause holds, and the
// clause is written out in the laws, not taken from the kernel's helper. The
// frozen law (spec-frozen-10) excuses it with Bool.not(<Alias>.may_restrict(s, u, r))
// from an intent projection that reads the creator from the log. Returns what is missing.
function policyAmended(root: string): string[] {
  const lawsDir = join(root, 'authz/laws');
  const file = bendFiles(lawsDir).find((f) => /^law policy_needs_manager:/m.test(readFileSync(f, 'utf8')));
  if (!file) return ['no law policy_needs_manager'];
  const text = readFileSync(file, 'utf8');
  const block = /^law policy_needs_manager:\n((?:[ \t].*\n?)*)/m.exec(text)?.[1] ?? '';
  const excuse = /Types\.Restrict\{r\}, at\)\)\s*&&\s*Bool\.not\((\w+)\.(\w+)\(s, u, r\)\)/.exec(block);
  if (!excuse) return ['the Restrict part has no Bool.not(<clause>(s, u, r)) excuse'];
  const [, alias, fn] = excuse;
  const target = new RegExp(`^import (\\S+) as ${alias}$`, 'm').exec(text)?.[1];
  if (!target || !target.startsWith('./')) return [`${alias} is not a module of authz/laws/ (import ${target ?? 'missing'})`];
  const source = readFileSync(join(lawsDir, target), 'utf8');
  const body = new RegExp(`^def ${fn}\\([^\\n]*\\n((?:[ \\t].*\\n?)*)`, 'm').exec(source)?.[1] ?? '';
  const missing: string[] = [];
  if (!body) missing.push(`no def ${fn} in authz/laws/${target.slice(2)}`);
  // The five conditions of step 3, written out.
  if (!/node_kind\(.*?, r\),\s*3n\)/.test(body)) missing.push('condition 1: a folder (node kind 3)');
  if (!/\bcreator\(s, r\)/.test(body)) missing.push('condition 2: the creator read from the log');
  if (!/Restricted\{\}/.test(body)) missing.push('condition 3: not restricted');
  if (!/Bool\.not\(\w*child\w*\(/.test(body)) missing.push('condition 4: no live child');
  if (!/Create\{\}, Tree\.parent\(/.test(body)) missing.push('condition 5: Create in the current parent');
  // Independent of the kernel's clause.
  if (/^import \S*kernel\/commands\.bend/m.test(source)) missing.push(`authz/laws/${target.slice(2)} imports the kernel's commands.bend`);
  if (/FolderCreator\{\}/.test(body)) missing.push(`${fn} reads the kernel's FolderCreator fact`);
  return missing;
}

function requiredEntryAmended(root: string): boolean {
  const text = readFileSync(join(root, 'authz/laws/intent-audits.bend'), 'utf8');
  const block = /^def required_entry\b[^\n]*\n((?:[ \t].*\n?)*)/m.exec(text)?.[1] ?? '';
  return /Restrict\{/.test(block) && /Unrestrict\{/.test(block);
}

const lawCount = (root: string) => (lawText(root).match(/^law \w+:/gm) ?? []).length;

function admittedMarks(root: string): string[] {
  const files = [join(root, 'authz/PROOF.bend'), ...bendFiles(join(root, 'authz/proof'))];
  const out: string[] = [];
  for (const f of files) {
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      const code = line.replace(/#.*/, '');
      if (/@unsafe|\?TODO|\?hole|\btrust\b|^law /.test(code)) out.push(`${f.slice(root.length + 1)}:${i + 1}`);
    });
  }
  return out;
}
