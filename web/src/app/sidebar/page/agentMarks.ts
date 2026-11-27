// Spike (malleable UI): marks on the controls that send a message an agent tool also sends, so a guided tour
// can point at them. `data-msg` holds the key of the equivalent tool message (`messageKey`); a text input
// holds the tag key of its typing message (`data-msg-tag`). Marks carry no data beyond what the control sends.
import { messageKey, tagKey } from '../../fk/agentSurface/tour.pure';
import { type Message } from './message';
import { type H } from './viewTypes';

export const msgMark = (h: H, message: Message) => h.DataAttribute('msg', messageKey('sidebar', message));

/** A control that sends `message` on click, marked with it, so the click and the tour's mark cannot differ. */
export const clickAndMark = (h: H, message: Message) => [h.OnClick(message), msgMark(h, message)] as const;

export const typingMark = (h: H, tag: Message['_tag']) => h.DataAttribute('msg-tag', tagKey('sidebar', tag));
