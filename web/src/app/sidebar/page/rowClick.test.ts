import { describe, expect, it } from 'vitest';
import { Message } from './message';
import type { Model } from './model';
import { update } from './update';

const folder = { id: 'folder:tasks', kind: 'folder', title: 'Tasks', path: 'tasks', children: [] };

const state = (folderPath: string | null, expanded: string[]) => ({
  context: { space: 'one', folderPath, activeId: null },
  shown: { tree: [folder] },
  stored: { space: 'one', expanded, agentExpanded: [] },
}) as unknown as Model;

const click = (model: Model) => update(model, Message.FolderClicked({ id: folder.id, path: folder.path }));

describe('a click on a folder row', () => {
  it('opens a closed folder and its page', () => {
    const result = click(state(null, []));
    expect(result.model.stored?.expanded).toEqual([folder.id]);
    expect(result.outs).toEqual([{ _tag: 'Navigate', url: '/s/one/d/tasks' }]);
  });

  it('keeps an open folder open when its page is not the current one', () => {
    const result = click(state(null, [folder.id]));
    expect(result.model.stored?.expanded).toEqual([folder.id]);
    expect(result.outs).toEqual([{ _tag: 'Navigate', url: '/s/one/d/tasks' }]);
  });

  it('closes the current open folder and stays on its page', () => {
    const result = click(state('tasks', [folder.id]));
    expect(result.model.stored?.expanded).toEqual([]);
    expect(result.outs ?? []).toEqual([]);
  });

  it('opens the current closed folder and stays on its page', () => {
    const result = click(state('tasks', []));
    expect(result.model.stored?.expanded).toEqual([folder.id]);
    expect(result.outs ?? []).toEqual([]);
  });
});

describe('a click on a page row', () => {
  const child = { id: 'child', kind: 'doc', title: 'Child', path: 'parent/child.md', children: [] };
  const parent = { id: 'parent', kind: 'doc', title: 'Parent', path: 'parent.md', children: [child] };

  const pages = (activeId: string | null, expanded: string[], rename: { id: string } | null = null) => ({
    context: { space: 'one', folderPath: null, activeId },
    shown: { tree: [parent] },
    stored: { space: 'one', expanded, agentExpanded: [] },
    rename,
  }) as unknown as Model;

  const clickOn = (model: Model, id = parent.id) => update(model, Message.RowClicked({ id }));

  it('opens a closed parent and its page', () => {
    const result = clickOn(pages(null, []));
    expect(result.model.stored?.expanded).toEqual([parent.id]);
    expect(result.outs).toEqual([{ _tag: 'Navigate', url: '/s/one/p/parent' }]);
  });

  it('keeps an open parent open when it is not the current page', () => {
    expect(clickOn(pages(null, [parent.id])).model.stored?.expanded).toEqual([parent.id]);
  });

  it('closes the current open parent and stays on its page', () => {
    const result = clickOn(pages(parent.id, [parent.id]));
    expect(result.model.stored?.expanded).toEqual([]);
    expect(result.outs ?? []).toEqual([]);
  });

  it('leaves a parent alone while its title is being renamed', () => {
    const result = clickOn(pages(null, [], { id: parent.id }));
    expect(result.model.stored?.expanded).toEqual([]);
    expect(result.outs ?? []).toEqual([]);
  });

  it('only navigates for a page with no children', () => {
    const result = clickOn(pages(null, [parent.id]), child.id);
    expect(result.model.stored?.expanded).toEqual([parent.id]);
    expect(result.outs).toEqual([{ _tag: 'Navigate', url: '/s/one/p/child' }]);
  });
});
