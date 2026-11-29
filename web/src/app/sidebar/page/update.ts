import { getTemplatePages, getTopLevelNodes } from '../treeUtils';
import { RefetchTree } from './command';
import { init, resetForSpace } from './init';
import { Message } from './message';
import { type Model } from './model';
import { dialogUpdate } from './updateDialogs';
import { syncSettings } from './updateSettings';
import { dragUpdate } from './updateDrag';
import { rowUpdate } from './updateRows';
import { sectionUpdate } from './updateSections';
import { layoutUpdate } from './updateLayout';
import { restoreUpdate } from './updateRestore';
import { locate } from './selectors';
import { join, type Result } from './types';
import { loadMissingStarred, serveReveal, withNode, withTree } from './tree';

export { init };

/** Templates come from the space's endpoint; when it fails, from the `_templates` folder of the tree. */
const withTemplates = (model: Model): Model => {
  const fromTree = model.shown ? getTemplatePages(getTopLevelNodes(model.shown)).map(node => ({ id: node.id, title: node.title })) : [];
  const templates = model.templatesFromEndpoint ?? fromTree;

  return JSON.stringify(templates) === JSON.stringify(model.templates) ? model : { ...model, templates };
};

/** After the tree or the star list changed: starred pages to fetch, templates to derive, a reveal to serve. */
const afterData = (model: Model): Result => {
  const base = withTemplates(withTree(model));
  const stars = loadMissingStarred(base);
  const reveal = serveReveal(stars.model);

  return { model: reveal.model, commands: [...stars.commands, ...reveal.commands] };
};

export const update = (model: Model, message: Message): Result => {
  switch (message._tag) {
    case 'Synced': {
      const context = message.context;

      if (JSON.stringify(context) === JSON.stringify(model.context)) return { model };

      if (context.space !== model.context.space) return resetForSpace(model, context);

      return { model: syncSettings({ ...model, context }, model.context) };
    }

    case 'GotTree': {
      if (message.space !== model.context.space) return { model };
      const failed = message.status === 'error' || (message.status === 'ready' && message.tree === null);
      const tree = message.tree ?? model.tree;
      const next: Model = { ...model, tree, treeStatus: tree ? 'ready' : failed ? 'error' : 'loading' };

      return afterData(next);
    }

    case 'GotLocalPages': return afterData({ ...model, localPages: message.pages });
    case 'GotSpaces': return { model: { ...model, spaces: message.spaces ?? model.spaces } };
    case 'GotMyAccess': return message.space === model.context.space ? { model: { ...model, guestEntries: message.entries ?? model.guestEntries } } : { model };
    case 'GotAssistantAccess': return { model: { ...model, assistantAccess: message.allowed } };
    case 'GotStars': return afterData({ ...model, stars: message.stars ?? model.stars });
    case 'GotTags': return { model: { ...model, tags: message.tags } };
    case 'GotChanges': return { model: { ...model, changes: message.changes ?? model.changes } };
    case 'GotTemplates': return afterData({ ...model, templatesFromEndpoint: message.templates });
    case 'GotReveal': {
      const next = { ...model, reveal: message.reveal };
      const served = serveReveal(next);

      return { model: served.model, commands: served.commands };
    }

    case 'LoadedStored': {
      if (message.stored.space !== model.context.space) return { model };
      const served = serveReveal({ ...model, stored: message.stored });

      return { model: served.model, commands: served.commands };
    }

    case 'LoadedStarredPage': return { model: { ...model, starredPages: { ...model.starredPages, [message.id]: message.page } } };
    case 'RetriedTree': return { model: { ...model, treeStatus: 'loading' }, commands: [RefetchTree({ space: model.context.space })] };
    case 'RowToggled': {
      const located = locate(model, message.id);

      return located ? join(model, withNode(model, message.id, located.scope, 'toggle')) : { model };
    }

    case 'RestoredUi': return restoreUpdate(model, message);
    case 'EffectFinished': return { model };
    default: return rowUpdate(model, message) ?? dragUpdate(model, message) ?? sectionUpdate(model, message) ?? layoutUpdate(model, message) ?? dialogUpdate(model, message) ?? { model };
  }
};
