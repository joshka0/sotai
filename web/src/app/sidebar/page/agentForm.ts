// Spike (malleable UI): the sidebar's agent host configuration and its one fillable form, the Confluence import.
// The agent fills fields and the token through the surface; the person submits, keeps or reverts.
import { type HostConfig } from '../../fk/agentSurface/host.pure';
import { type FormPolicy } from '../../fk/agentSurface/stage.pure';
import { Message } from './message';
import { Predicate, Schema } from 'effect';
import { ConfluenceFormPatch } from './model';
import { confluenceForm } from './updateConfluence';
import { CONFLUENCE_TOKEN_INPUT } from './confluenceCommand';
import { sidebarPolicy } from './agentPolicy';
import { locate } from './selectors';
import { sidebarRecordPolicy, sidebarTourPolicy, sidebarUi } from './agentRecord';
import { type Model, type SidebarUi } from './model';

/**
 * The Confluence import form: `form` is null unless that dialog is open and neither pending nor running a job.
 * Fields: pageUrl, authKind, email, saveForNextTime, target, existingSpace, newSpaceName, targetPath,
 * includeChildren. Field tags: EditedConfluenceField, PickedAuthKind, ToggledConfluenceFlag,
 * PickedConfluenceTarget, PickedConfluenceSpace, PickedConfluencePath. Secret: TypedConfluenceToken
 * (target CONFLUENCE_TOKEN_INPUT, cleared TypedConfluenceToken({ filled: false })). Restore: RestoredForm.
 */
export const sidebarFormPolicy = (): FormPolicy<Model, Message> => {
  return {
    form: confluenceForm,
    fieldTags: new Set(['EditedConfluenceField', 'PickedAuthKind', 'ToggledConfluenceFlag', 'PickedConfluenceTarget', 'PickedConfluenceSpace', 'PickedConfluencePath']),
    restore: (_model, id, patch) => {
      if (id !== 'ConfluenceImport') throw new Error('unknown sidebar form');

      return Message.RestoredForm({ form: id, patch: Schema.decodeUnknownSync(ConfluenceFormPatch)(patch) });
    },
    secrets: { TypedConfluenceToken: { target: CONFLUENCE_TOKEN_INPUT, cleared: Message.TypedConfluenceToken({ filled: false }) } },
  };
};

/** The sidebar's open rows: folders, tag rows and agent rows. Unordered sets; the layout's section order is not one. */
export const SIDEBAR_SETS: ReadonlySet<string> = new Set(['expanded', 'tagsExpanded', 'agentExpanded']);

/** The host configuration of the sidebar: surface, record, tour, `sidebarUi`, RestoredUi, scope = open space, form. */
export const sidebarHostConfig = (): HostConfig<Model, Message, SidebarUi> => {
  return {
    surface: sidebarPolicy, record: sidebarRecordPolicy, tour: sidebarTourPolicy(), ui: sidebarUi, sets: SIDEBAR_SETS,
    restore: (model, patch) => Message.RestoredUi({ space: model.context.space, patch }),
    scope: model => model.context.space, form: sidebarFormPolicy(),
    // A star toggle is a server step with an inverse: the same toggle, guarded by the star as the step left it.
    inverseOf: (before, message) => {
      // Only a star of a page in the tree or a space in the list can be inverted; anything else stays a barrier.
      if (!Predicate.isTagged(message, 'ToggledStar') || !isKnown(before, message.kind, message.id)) return null;
      const key = starFact(message.kind, message.id);
      const now = isStarred(before, message.kind, message.id);
      const toggle = Message.ToggledStar({ kind: message.kind, id: message.id });

      return { undo: toggle, redo: toggle, before: { [key]: now }, after: { [key]: !now } };
    },
    serverFact: (model, key) => {
      const [, kind, id] = /^star:(space|page):(.+)$/.exec(key) ?? [];

      return (kind === 'space' || kind === 'page') && id !== undefined ? isStarred(model, kind, id) : null;
    },
  };
};

/** The server fact of one star: `star:<kind>:<id>`, true while it is starred. */
const starFact = (kind: 'space' | 'page', id: string): string => `star:${kind}:${id}`;

const isKnown = (model: Model, kind: 'space' | 'page', id: string): boolean =>
  kind === 'page' ? locate(model, id) !== null : (model.spaces ?? []).some(space => space.slug === id);

const isStarred = (model: Model, kind: 'space' | 'page', id: string): boolean =>
  ((kind === 'space' ? model.stars?.spaces : model.stars?.pages) ?? []).includes(id);
