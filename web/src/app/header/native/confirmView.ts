import { type Html, type HtmlBuilder } from 'foldkit/html';
import { button } from '../../fk/kit/button';

/**
 * A question that sits inside the panel or dialog that asks it. A native modal makes the page behind it inert, so a
 * second modal for "Revoke this link?" would stack two of them. Cancel has an id, so a command can put focus on it.
 */
export const inlineConfirm = <Message>(h: HtmlBuilder<Message>, config: {
  title: string; body: string; confirmLabel: string; cancelLabel: string; busy: boolean; cancelId: string; onCancel: Message; onConfirm: Message; tone?: 'danger' | 'primary';
}): Html => h.div([h.Role('alertdialog'), h.AriaLabel(config.title), h.Class('mb-3 rounded-lg border border-border bg-band p-2.5 text-sm')], [
  h.p([h.Class('m-0 font-semibold')], [config.title]),
  h.p([h.Class('mb-2 mt-1 text-xs text-muted')], [config.body]),
  h.div([h.Class('flex justify-end gap-2')], [
    button(h, { variant: 'ghost', size: 'sm', isDisabled: config.busy, onClick: config.onCancel, attributes: [h.Id(config.cancelId)] }, [config.cancelLabel]),
    button(h, { variant: config.tone ?? 'danger', size: 'sm', isDisabled: config.busy, onClick: config.onConfirm }, [config.confirmLabel]),
  ]),
]);
