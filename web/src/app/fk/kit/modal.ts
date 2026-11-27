import * as Dialog from '@foldkit/ui/dialog';
import { type ChildAttribute, type Html, type HtmlBuilder } from 'foldkit/html';

export type ModalConfig<Message> = Readonly<{
  model: Dialog.Model;
  toParentMessage: (message: Dialog.Message) => Message;
  isOpen: boolean;
  title: string;
  description: string;
  /** Fields under the description, such as a typed confirmation. */
  body?: ReadonlyArray<Html | string>;
  closeLabel: string;
  /** The widest the panel gets; the default is the width of a form. */
  size?: 'md' | 'lg' | 'xl';
  /** Receives the attributes that make a button close the dialog (Cancel). */
  footer: (closeButton: ReadonlyArray<ChildAttribute>) => ReadonlyArray<Html | string>;
}>;

const closeIcon = <Message>(h: HtmlBuilder<Message>): Html =>
  h.svg([h.AriaHidden(true), h.Class('size-4'), h.ViewBox('0 0 24 24'), h.Fill('none'), h.Stroke('currentColor'), h.StrokeWidth('2'), h.StrokeLinecap('round')], [
    h.path([h.D('M18 6 6 18')], []), h.path([h.D('m6 6 12 12')], []),
  ]);

const SIZE_CLASS = { md: 'max-w-[34rem]', lg: 'max-w-3xl', xl: 'max-w-6xl' } as const;

/** The kit modal: HeroUI's look on Foldkit's native dialog (focus trap, Escape, focus return). A footer with no content leaves out the band. */
export const modal = <Message>(h: HtmlBuilder<Message>, config: ModalConfig<Message>): Html | null =>
  h.submodel({
    slotId: config.model.id,
    model: config.model,
    view: Dialog.view,
    toParentMessage: config.toParentMessage,
    viewInputs: {
      hasDescription: true,
      toView: ({ dialog, backdrop, panel, title, description, closeButton, isVisible }) => {
        const footer = isVisible && config.isOpen ? config.footer(closeButton) : [];

        return h.dialog([...dialog, h.Class('kit-modal')], isVisible && config.isOpen ? [
          h.div([...backdrop, h.Class('modal__backdrop modal__backdrop--opaque')], []),
          h.div([h.Class('modal__container kit-modal__container sm:w-full'), h.DataAttribute('placement', 'auto')], [
            h.div([...panel, h.DataAttribute('placement', 'auto'), h.Class(`modal__dialog modal__dialog--scroll-inside modal__dialog--md ${SIZE_CLASS[config.size ?? 'md']} gap-0 overflow-hidden rounded-2xl border border-edge bg-dialog p-0 shadow-dialog`)], [
              h.button([...closeButton, h.AriaLabel(config.closeLabel), h.Class('close-button close-button--default modal__close-trigger')], [closeIcon(h)]),
              h.div([h.Class('modal__header px-5 pt-[18px] pr-14')], [
                h.h2([...title, h.Class('modal__heading text-dialog-title font-[650] text-foreground')], [config.title]),
              ]),
              h.div([h.Class('modal__body modal__body--scroll-inside px-5 py-4 text-body text-foreground')], [h.p([...description], [config.description]), ...(config.body ?? [])]),
              ...(footer.length === 0 ? [] : [h.div([h.Class('modal__footer border-t border-edge bg-band px-5 py-3')], footer)]),
            ]),
          ]),
        ] : []);
      },
    },
  });
