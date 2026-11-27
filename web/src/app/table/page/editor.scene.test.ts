// Scene tests for the cell editor's markup and pointer path (GR-27, GR-38, GR-39, GR-41): what the person sees and clicks while an edit is open.
import { describe, expect, test } from 'vitest';
import { Command, click, expect as check, findAll, given, role, scene, tap, textContent, type, within } from 'foldkit/scene';
import { ApplyPatches, FocusGrid } from './command';
import { Message } from './message';
import { OWNER, STATUS, at, editing, gridScene, makeDoc, mounts, readyModel, rowId, run, attribute, key } from './acceptance.steps';

const base = () => readyModel(makeDoc(10));

const optionNames = (sim: Parameters<typeof tap>[0] extends (s: infer S) => void ? S : never) => findAll(sim.html, '[role="option"]').map(textContent);

describe('the open editor', () => {
  test('GR-27 an open text edit shows an input named for its column that holds the draft, and typing changes only the draft', () => {
    const input = role('textbox', { name: 'Name' });
    scene(gridScene, given(editing(base(), 3, 0)), mounts(),
      check(input).toHaveValue('Task 3'),
      type(input, 'Task three'),
      check(input).toHaveValue('Task three'),
      tap(sim => { expect(textContent(sim.html)).not.toContain('Task 3 '); }));
  });

  test('GR-39 a status cell that already holds a value still offers every option of the column', () => {
    scene(gridScene, given(editing(base(), 3, STATUS)), mounts(), tap(sim => { expect(optionNames(sim)).toEqual(['Todo', 'Doing', 'Done']); }));
  });

  test('GR-39 a click on an option commits it, closes the editor and returns focus to the grid', () => {
    const empty = readyModel(makeDoc(10, { rows: makeDoc(10).rows.map(row => ({ ...row, values: { ...row.values, status: null } })) }));
    scene(gridScene, given(editing(empty, 3, STATUS)), mounts(),
      click(within(role('listbox', { name: 'Status' }), role('option', { name: 'Doing' }))),
      Command.resolveAll([ApplyPatches, Message.Completed()], [FocusGrid, Message.Completed()]),
      check(role('listbox', { name: 'Status' })).not.toExist(),
      tap(sim => { expect(findAll(sim.html, '[data-grid-editor]')).toHaveLength(0); }));
  });

  test('GR-41 a user cell offers the mentionable people', () => {
    scene(gridScene, given(editing(readyModel(makeDoc(10), { mentionable: ['mira', 'tomas', 'ines'] }), 3, OWNER)), mounts(),
      tap(sim => { expect(optionNames(sim)).toEqual(['mira', 'tomas', 'ines']); }));
  });

  test('GR-38 a checkbox cell shows a checkbox named for its column and never an input to type in', () => {
    scene(gridScene, given(run(at(readyModel(makeDoc(10)), 3, 3), key('Enter')).model), mounts(),
      tap(sim => {
        const cell = findAll(sim.html, `[data-row-id="${rowId(3)}"][data-col-id="done"]`)[0];
        expect(findAll(cell, 'input[type="checkbox"]')).toHaveLength(1);
        expect(findAll(cell, 'input[type="text"]')).toHaveLength(0);
        expect(attribute(findAll(cell, 'input')[0], 'aria-label')).toBe('Done');
      }));
  });
});
