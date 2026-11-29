import { Option } from 'effect';
import { type ChildAttribute, type Html, type HtmlBuilder } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { modal } from '../../fk/kit/modal';
import { select } from '../../fk/kit/select';
import { Message } from './message';
import { type Model } from './model';
import { type Translate } from './viewTypes';

const NAME_ID = 'new-folder-name';

const ONLY_ME_ID = 'new-folder-only-me';

// The React dialogs drew these words as fixed English, and the language bundles are over the file size limit: they have
// no keys yet. Add keys when the bundles are split.
const errorLine = (h: HtmlBuilder<Message>, text: string): ReadonlyArray<Html> =>
  text === '' ? [] : [h.p([h.Role('alert'), h.Class('text-small text-danger')], [text])];

type Shape = Readonly<{ title: string; description: string; body: ReadonlyArray<Html>; footer: (closeButton: ReadonlyArray<ChildAttribute>) => ReadonlyArray<Html> }>;

const shapeOf = (model: Model, t: Translate, h: HtmlBuilder<Message>): Shape | null => {
  const panel = model.panel;
  const listing = model.listing;

  switch (panel._tag) {
    case 'None': return null;
    case 'NewFolder': return {
      title: 'New folder', description: '', footer: () => [],
      body: [h.div([h.Class('flex flex-col gap-2')], [
        h.label([h.For(NAME_ID), h.Class('text-body text-foreground')], ['Name']),
        h.div([h.Class('flex gap-2')], [
          h.input([
            h.Id(NAME_ID), h.Type('text'), h.Autofocus(true), h.Value(panel.name),
            h.OnInput(value => Message.ChangedName({ value })),
            h.OnKeyDownPreventDefault(key => key === 'Enter' ? Option.some(Message.Submit()) : Option.none()),
            h.Class('kit-well h-10 min-w-0 flex-1 px-3 text-body'),
          ]),
          button(h, { variant: 'primary', className: 'h-10', isDisabled: model.busy || panel.name.trim() === '', onClick: Message.Submit() }, ['Create']),
        ]),
        h.label([h.For(ONLY_ME_ID), h.Class('flex items-start gap-3 text-sm')], [
          h.input([h.Id(ONLY_ME_ID), h.Type('checkbox'), h.Attribute('role', 'switch'), h.Checked(panel.onlyMe), h.Disabled(model.busy), h.OnChange(() => Message.ToggledOnlyMe({ value: !panel.onlyMe })), h.Class('mt-0.5')]),
          h.span([h.Class('flex flex-col')], [
            h.span([h.Class('text-foreground')], ['Only me']),
            h.span([h.Class('text-xs text-muted')], ['Only you and the managers of this space can open it. Instance administrators can read it; each read is recorded.']),
          ]),
        ]),
        ...errorLine(h, model.error),
      ])],
    };
    case 'Move': return {
      title: 'Move folder', description: '',
      body: [
        select(h, {
          id: 'move-folder-destination', label: 'Destination', value: panel.destination, className: 'w-full', onChange: value => Message.ChangedDestination({ value }),
          options: (listing._tag === 'Ready' ? listing.destinations : []).map(place => ({ value: place.id, label: place.path || 'Space root' })),
        }),
        ...errorLine(h, model.error),
      ],
      footer: closeButton => [
        button(h, { variant: 'ghost', attributes: closeButton }, [t('ui.cancel')]),
        button(h, { variant: 'primary', isDisabled: model.busy, onClick: Message.Submit() }, ['Move']),
      ],
    };
    case 'Delete': return {
      title: 'Delete this folder and all its contents?',
      description: 'Every page below this folder will move to the trash. Restoring it creates fresh nodes with current access.',
      body: [...errorLine(h, model.error)],
      footer: closeButton => [
        button(h, { variant: 'ghost', attributes: closeButton }, [t('ui.cancel')]),
        button(h, { variant: 'danger', isDisabled: model.busy, onClick: Message.Submit() }, [model.busy ? t('ui.pleaseWait') : 'Delete folder']),
      ],
    };
  }
};

/** The one dialog of the screen: New folder, Move folder or the delete confirmation. Cancel, Escape and the close button leave everything as it was. */
export const dialogView = (model: Model, t: Translate, h: HtmlBuilder<Message>): Html | null => {
  const shape = shapeOf(model, t, h);

  return modal(h, {
    model: model.dialog, toParentMessage: message => Message.GotDialog({ message }), isOpen: shape !== null,
    title: shape?.title ?? '', description: shape?.description ?? '', body: shape?.body ?? [], closeLabel: t('ui.close'),
    footer: closeButton => shape ? shape.footer(closeButton) : [],
  });
};
