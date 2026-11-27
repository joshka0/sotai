import { Schema } from 'effect';
import { Stars } from '../../sidebar/page/schemas';

/** What the page actions of the header send: the star, the More actions menu, Create form and Replace file. */
export const actionMessages = {
  GotStars: { stars: Schema.NullOr(Stars) },
  StarToggled: {},
  MoreToggled: {},
  MoreClosed: { restoreFocus: Schema.Boolean },
  FormRequested: {},
  FormSettled: { pageId: Schema.String, created: Schema.NullOr(Schema.String) },
  ReplaceRequested: {},
  FileChosen: { file: Schema.instanceOf(File) },
  ReplaceSettled: { pageId: Schema.String },
} as const;
