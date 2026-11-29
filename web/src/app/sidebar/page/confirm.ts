import { Effect } from 'effect';
import { Command } from 'foldkit';
import { type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { nextFrame } from './command';
import { Message } from './message';
import { type H } from './viewTypes';

export const CONFIRM_ID = 'sidebar-confirm';

const CANCEL_ID = 'sidebar-confirm-cancel';

/**
 * The confirmation that sits inside an open dialog. A native modal makes the page behind it inert, so a second modal
 * for "Revoke this token?" would stack two of them: the question appears at the top of the dialog instead.
 */
export const confirmPanel = (h: H, config: { title: string; body: string; confirmLabel: string; cancelLabel: string; pending: boolean }): Html => h.div([
  h.Id(CONFIRM_ID), h.Role('alertdialog'), h.AriaLabel(config.title), h.Class('rounded-xl border border-edge-control bg-band p-3.5 text-body'),
], [
  h.p([h.Class('m-0 font-semibold')], [config.title]),
  h.p([h.Class('mb-3 mt-1 text-muted')], [config.body]),
  h.div([h.Class('flex justify-end gap-2')], [
    button(h, { variant: 'ghost', isDisabled: config.pending, onClick: Message.CancelledConfirm(), attributes: [h.Id(CANCEL_ID)] }, [config.cancelLabel]),
    button(h, { variant: 'danger', isDisabled: config.pending, onClick: Message.ConfirmedConfirm() }, [config.confirmLabel]),
  ]),
]);

/** Brings the question into view and puts focus on Cancel, as the dialog may have scrolled it away. */
export const ShowConfirm = Command.define('SidebarShowConfirm', {
  messages: [Message.EffectFinished],
  execute: nextFrame.pipe(Effect.map(() => {
    document.getElementById(CONFIRM_ID)?.scrollIntoView?.({ block: 'nearest' });
    document.getElementById(CANCEL_ID)?.focus({ preventScroll: true });

    return Message.EffectFinished();
  })),
});
