import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import type { TreeNode } from '@shared/contracts';
import { api } from '../../api';
import { authorization } from '../../authorization';
import { historyLine } from '../../historyLine';
import { QueryStore } from '../../sidebar/page/store';
import { GrantKind, Role } from './accessModel';
import { Message } from './message';
import { attempt } from '../../fk/attempt';

export const Change = Schema.Union([
  Schema.Struct({ _tag: Schema.Literal('EmailGrant'), email: Schema.String, role: Role }),
  Schema.Struct({ _tag: Schema.Literal('Grant'), kind: GrantKind, subject: Schema.String, role: Role, added: Schema.Boolean }),
  Schema.Struct({ _tag: Schema.Literal('Revoke'), kind: GrantKind, subject: Schema.String }),
  Schema.Struct({ _tag: Schema.Literal('Restrict'), on: Schema.Boolean }),
]);

export type Change = typeof Change.Type;

/**
 * One change to the access of a node. Every query reads again after it: the list, the counts and the button of the page
 * all show it. A refusal is the words of the server, which the dialog shows in an alert and keeps open.
 */
export const ChangeAccess = Command.define('HeaderChangeAccess', {
  args: { id: Schema.String, change: Change },
  messages: [Message.AccessChanged],
  execute: ({ id, change }) => attempt(() => change._tag === 'EmailGrant' ? authorization.shareEmail(id, change.email, change.role) : change._tag === 'Grant' ? authorization.grant(id, change.kind, change.subject, change.role)
    : change._tag === 'Revoke' ? authorization.revoke(id, change.kind, change.subject) : authorization.restrict(id, change.on)).pipe(
    Effect.andThen(() => Effect.flatMap(QueryStore, store => Effect.promise(() => store.client().invalidateQueries()))),
    Effect.map(() => Message.AccessChanged({ id, error: null, added: change._tag === 'EmailGrant' || (change._tag === 'Grant' && change.added) })),
    Effect.catch(error => Effect.succeed(Message.AccessChanged({ id, error: error instanceof Error ? error.message : String(error), added: false }))),
  ),
});

const titles = (nodes: ReadonlyArray<TreeNode>, into: Map<string, string>): Map<string, string> => {
  for (const node of nodes) {
    into.set(node.id, node.title);
    titles(node.children, into);
  }

  return into;
};

/**
 * The access history of a space, for its managers: the audit of the space as lines, newest first. The names of
 * folders and pages come from the reader's own tree, so a node the reader cannot see is never named.
 */
export const LoadAccessHistory = Command.define('HeaderLoadAccessHistory', {
  args: { id: Schema.String },
  messages: [Message.GotAccessHistory],
  execute: ({ id }) => attempt(async () => {
    const [audit, tree] = await Promise.all([authorization.audit(id), api.getTree(id)]);
    const people = new Map((audit.people ?? []).map(person => [person.id, person.name]));
    const nodes = titles(tree.tree, new Map());

    return audit.entries.map(entry => {
      const line = historyLine(entry, { person: who => people.get(who), node: node => nodes.get(node) });

      return { actor: line.actor, text: line.text, time: line.time ?? null };
    });
  }).pipe(
    Effect.map(lines => Message.GotAccessHistory({ id, ok: true, lines })),
    Effect.catch(() => Effect.succeed(Message.GotAccessHistory({ id, ok: false, lines: [] }))),
  ),
});
