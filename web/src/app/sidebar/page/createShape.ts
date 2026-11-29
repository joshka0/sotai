import { basesText } from './baseRules';
import { type Shape } from './dialogView';
import { createPageBody, createPageFooter } from './createPageView';
import { newBaseBody, newBaseFooter } from './newBaseView';
import { saveBaseBody } from './saveBaseView';
import { type Dialogs, type Model } from './model';
import { type H } from './viewTypes';

/** The title, body and footer of the New page, New base and Save as base dialogs; null for any other dialog. */
export const createShape = (h: H, model: Model, dialog: Dialogs): Shape | null => {
  const t = basesText(model.context.locale);

  switch (dialog._tag) {
    // The React dialog titled this one with fixed English.
    case 'CreatePage': return { title: 'New page', description: '', primary: '', disabled: false, body: createPageBody(h, model, dialog), footer: closeButton => createPageFooter(h, model, dialog, closeButton) };
    case 'NewBase': return { title: t('new.title'), description: '', primary: '', disabled: false, body: newBaseBody(h, model, dialog), footer: closeButton => newBaseFooter(h, model, dialog, closeButton) };
    case 'SaveBase': return { title: t('saveAs.title'), description: '', cancel: t('editor.cancel'), primary: dialog.pending ? t('saveAs.creating') : t('saveAs.create'),
      disabled: !dialog.name.trim() || dialog.pending, body: saveBaseBody(h, model, dialog) };
    default: return null;
  }
};
