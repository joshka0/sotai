/**
 * Sentences for the entries of a space audit (`GET /api/nodes/<space id>/audit`), for the Access history list of
 * the space's Access dialog (ADR 0047). Pure: the caller supplies the names of people and of folders and pages.
 */
export interface HistoryNames {
    /** A person's name by user id; undefined for a removed person. */
    person: (id: string) => string | undefined;
    /** A folder's or page's name by node id; undefined when it is deleted or not in the reader's tree. */
    node: (id: string) => string | undefined;
}

export interface HistoryLine {
    /** Who did it. */
    actor: string;
    /** What they did, as the rest of the sentence. */
    text: string;
    /** When it happened: the time of the entry's event in the log, or of the recorded read. */
    time?: string;
}

const ROLE_WORD = ['Viewer', 'Commenter', 'Editor', 'Manager'];

const FORMER = 'Former member';

const GONE = 'a folder or page that is no longer here';

type Obj = Record<string, unknown>;

const obj = (v: unknown): Obj | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : undefined);

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

function subject(v: unknown, names: HistoryNames): string {
    const s = obj(v), id = str(s?.id);

    if (s?.$ === 'User') return (id && names.person(id)) || FORMER;

    if (s?.$ === 'Group') return id === 'everyone' ? 'Everyone' : `the group ${id ?? ''}`.trim();

    if (s?.$ === 'Agent') return 'an agent';

    return 'someone';
}

function actorName(entry: Obj, names: HistoryNames): string {
    const label = str(entry.actorLabel);

    if (label) return label;
    const a = obj(entry.actor), id = str(a?.id);

    if (a?.$ === 'Person') return (id && names.person(id)) || FORMER;

    if (a?.$ === 'Token') return 'A token';

    if (a?.$ === 'Sync') return 'The directory sync';

    if (a?.$ === 'SignIn') return 'A sign-in';

    return 'Someone';
}

function where(id: unknown, names: HistoryNames): string {
    const node = str(id), name = node ? names.node(node) : undefined;

    return name ? `"${name}"` : GONE;
}

/** A command name such as `MoveResource` as words: "move resource". */
const words = (name: string): string => name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();

/** One audit entry as a line. Every entry gives a line: an unknown kind is named, never dropped. */
export function historyLine(entry: unknown, names: HistoryNames): HistoryLine {
    const e = obj(entry) ?? {};

    if (e.$ === 'AdminRead') {
        const id = str(e.actor), path = str(e.path);

        return { actor: (id && names.person(id)) || FORMER, text: `read ${path ? `"${path}"` : where(e.resource, names)} as an administrator`, time: str(e.time) };
    }

    const actor = actorName(e, names), cmd = obj(e.command);
    const time = str(e.time);

    if (!cmd) return { actor, time, text: `made a change (${words(str(e.$) ?? 'entry')})` };

    switch (cmd.$) {
        case 'Grant': {
            const role = typeof cmd.role === 'number' ? ROLE_WORD[cmd.role - 1] : undefined;

            return { actor, time, text: `made ${subject(cmd.grantee, names)} ${role ?? 'a member'} of ${where(cmd.resource, names)}` };
        }

        case 'Revoke': return { actor, time, text: `removed the access of ${subject(cmd.grantee, names)} to ${where(cmd.resource, names)}` };
        case 'Restrict': return { actor, time, text: `limited ${where(cmd.resource, names)} to the people added there` };
        case 'Unrestrict': return { actor, time, text: `opened ${where(cmd.resource, names)} to the space again` };
        case 'CreateSpace': return { actor, time, text: 'created this space' };
        case 'DeleteResource': return { actor, time, text: `deleted ${where(cmd.id, names)}` };
        default: return { actor, time, text: `made a change (${words(str(cmd.$) ?? 'entry')})` };
    }
}
