// Marks on the header controls that send a message an agent tool also sends, so a guided tour can ring them
// (ADR 0050). `data-msg` holds the key of the equivalent tool message (`messageKey`); a text input holds the tag key
// of its typing message (`data-msg-tag`). The same as the sidebar's (`sidebar/page/agentMarks.ts`).
import { type HtmlBuilder } from 'foldkit/html';
import { messageKey, tagKey } from '../../fk/agentSurface/tour.pure';
import { type Message } from './message';

type H = HtmlBuilder<Message>;

/** A control that sends `message` on click, marked with it, so the click and the tour's mark cannot differ. */
export const clickAndMark = (h: H, message: Message) => [h.OnClick(message), h.DataAttribute('msg', messageKey('header', message))] as const;

export const typingMark = (h: H, tag: Message['_tag']) => h.DataAttribute('msg-tag', tagKey('header', tag));
