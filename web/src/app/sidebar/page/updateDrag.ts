import { computeDropPlan, type DropZone } from '../reorderPages';
import { type TreeNode } from '@shared/contracts';
import { WaitSpringOpen } from './command';
import { Message } from './message';
import { type Model } from './model';
import { ApplyDrop } from './rowCommands';
import { canEdit, locate, type Located } from './selectors';
import { withNode } from './tree';
import { type Result } from './types';

const ZONES: ReadonlyArray<DropZone> = ['before', 'into', 'after'];

/** The zones where dropping the dragged row on `target` is allowed, as a list for the row's `data-legal`. */
const legalZones = (dragged: Located, target: Located): string =>
  ZONES.filter(zone => computeDropPlan({
    dragged: dragged.node, draggedParentPath: dragged.parentPath, target: target.node, targetParentPath: target.parentPath, targetSiblings: target.siblings, zone,
  }) !== null).join(',');

const walk = (nodes: TreeNode[], visit: (node: TreeNode) => void): void => { for (const node of nodes) { visit(node); walk(node.children, visit); } };

const legalFor = (model: Model, dragged: Located): Record<string, string> => {
  const legal: Record<string, string> = {};
  const shown = model.shown;

  if (!shown) return legal;
  walk(shown.tree, node => {
    const target = locate(model, node.id);

    // Drag state is per list: a row of the other section accepts nothing.
    if (target && target.scope === dragged.scope) legal[node.id] = legalZones(dragged, target);
  });

  return legal;
};

const draggable = (model: Model, located: Located | null): located is Located =>
  located !== null && (canEdit(model) || located.scope === 'agent') && located.node.kind !== 'folder' && model.rename?.id !== located.node.id &&
  !model.localPages.some(page => page.id === located.node.id);

const cleared = (model: Model): Model => ({ ...model, drag: null, drop: null, springSequence: model.springSequence + 1 });


export const dragUpdate = (model: Model, message: Message): Result | null => {
  switch (message._tag) {
    case 'DragStarted': {
      const located = locate(model, message.id);

      if (!draggable(model, located)) return { model };

      return { model: { ...model, drag: { id: message.id, parentPath: located.parentPath, scope: located.scope, legal: legalFor(model, located) } } };
    }

    case 'DragOver': {
      const drag = model.drag;
      const target = locate(model, message.id);

      if (!drag || !target || !(drag.legal[message.id] ?? '').split(',').includes(message.zone)) {
        return model.drop ? { model: { ...model, drop: null, springSequence: model.springSequence + 1 } } : { model };
      }

      if (model.drop?.id === message.id && model.drop.zone === message.zone) return { model };
      // Spring-loaded: a closed row with children opens after a moment of hovering "into" it.
      const closed = target.node.children.length > 0 && !(model.stored?.[target.scope === 'agent' ? 'agentExpanded' : 'expanded'].includes(message.id) ?? false);
      const springs = message.zone === 'into' && closed;
      const sequence = model.springSequence + 1;

      return { model: { ...model, drop: { id: message.id, zone: message.zone }, springSequence: sequence }, commands: springs ? [WaitSpringOpen({ id: message.id, sequence })] : [] };
    }

    case 'DragLeft': return model.drop?.id === message.id ? { model: { ...model, drop: null, springSequence: model.springSequence + 1 } } : { model };
    case 'DragEnded': return { model: cleared(model) };
    case 'Dropped': {
      const drag = model.drag;
      const dragged = drag ? locate(model, drag.id) : null;
      const target = locate(model, message.id);

      const plan = drag && dragged && target && (drag.legal[message.id] ?? '').split(',').includes(message.zone)
        ? computeDropPlan({ dragged: dragged.node, draggedParentPath: drag.parentPath, target: target.node, targetParentPath: target.parentPath, targetSiblings: target.siblings, zone: message.zone })
        : null;

      const next = cleared(model);

      if (!plan || !dragged || !target) return { model: next };
      // A drop "into" a row opens it, so the page shows where it landed.
      const opened = message.zone === 'into' ? withNode(next, target.node.id, target.scope, true) : { model: next, commands: [] };

      return { model: opened.model, commands: [...opened.commands, ApplyDrop({ space: model.context.space, locale: model.context.locale, id: dragged.node.id, plan: {
        move: plan.move ? { id: plan.move.id, toParentPath: plan.move.toParentPath } : null, orders: plan.orders.map(put => ({ id: put.id, order: put.order })) } })] };
    }

    case 'SpringOpenDue': {
      const drop = model.drop;

      if (message.sequence !== model.springSequence || !drop || drop.id !== message.id || drop.zone !== 'into') return { model };
      const target = locate(model, message.id);

      return target ? withNode(model, message.id, target.scope, true) : { model };
    }

    case 'DropSettled': return { model };
    default: return null;
  }
};

