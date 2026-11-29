import { Schema } from 'effect';
import { HeaderInfo } from '../../fk/shell/model';
import { Stars } from '../../sidebar/page/schemas';
import { Access, initAccess } from './accessModel';
import { Export, initExport } from './exportModel';
import { History, initHistory } from './historyModel';
import { initShare, Share } from './shareModel';

export { Placement, controlId } from './placement';

/** The page the header actions belong to: a page on the server, in the header of the route that shows it. */
export const ActionsTarget = Schema.Struct({
  space: Schema.String,
  pageId: Schema.String,
  pagePath: Schema.String,
  title: Schema.String,
  canEdit: Schema.Boolean,
  table: HeaderInfo.fields.table,
  fileActions: Schema.Boolean,
  routeLifetime: Schema.Number,
});

export type ActionsTarget = typeof ActionsTarget.Type;

export const Actions = Schema.Struct({
  /** The person's starred spaces and pages, as the shared cache holds them. */
  stars: Schema.NullOr(Stars),
  more: Schema.Boolean,
  creatingForm: Schema.Boolean,
  replacing: Schema.Boolean,
  exports: Export,
  share: Share,
  history: History,
  access: Access,
});

export type Actions = typeof Actions.Type;

export const initActions: Actions = { stars: null, more: false, creatingForm: false, replacing: false, exports: initExport, share: initShare, history: initHistory, access: initAccess };
