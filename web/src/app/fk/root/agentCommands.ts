// Spike (malleable UI): the agent host's browser work, as commands of the root.
import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { Message } from './message';

const REGION = 'sotai-agent-announcer';

/**
 * Says a sentence in a polite live region, after ui-sdk's `announce`. One shared region, made on first use and
 * visually hidden. The text is cleared first and set on the next frame, so the same sentence twice is said twice.
 */
export const Announce = Command.define('AgentAnnounce', {
  args: { text: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ text }) => Effect.sync(() => {
    let region = document.getElementById(REGION);

    if (!region) {
      region = document.createElement('div');
      region.id = REGION;
      region.setAttribute('aria-live', 'polite');
      region.setAttribute('role', 'status');
      region.className = 'sr-only';
      document.body.append(region);
    }

    const target = region;
    target.textContent = '';
    requestAnimationFrame(() => { target.textContent = text; });

    return Message.EffectFinished();
  }),
});

/** Empties secret fields the agent filled, when the person reverts its proposal. The value is never read. */
export const ClearSecrets = Command.define('AgentClearSecrets', {
  args: { ids: Schema.Array(Schema.String) },
  messages: [Message.EffectFinished],
  execute: ({ ids }) => Effect.sync(() => {
    for (const id of ids) {
      const field = document.getElementById(id);

      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.value = '';
    }

    return Message.EffectFinished();
  }),
});

/**
 * Reads the agent marks drawn now (JOS-39): the `data-msg` of each control that sends a message on click, and the
 * `data-msg-tag` of each typing control. Read only, when the person hovers or focuses the chip.
 */
export const ReadAgentMarks = Command.define('AgentReadMarks', {
  args: { generation: Schema.Number },
  messages: [Message.AgentMarks],
  execute: ({ generation }) => Effect.sync(() => {
    const values = (attribute: string) => [...new Set([...document.querySelectorAll(`[${attribute}]`)].map(element => element.getAttribute(attribute) ?? ''))];

    return Message.AgentMarks({ generation, clicks: values('data-msg'), typing: values('data-msg-tag') });
  }),
});
