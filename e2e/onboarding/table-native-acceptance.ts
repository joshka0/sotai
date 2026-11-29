// Real-stack phase for the native data grid on its preview route (docs/foldkit/grid-failures.md, GR-01 to GR-74). The Vitest scene and story tests in
// web/src/app/table/page cover the logic that needs no browser; this phase covers what needs one: windowing on 10,000 rows, sticky layout, keyboard,
// pointer drags, composition, the clipboard, roles, two people, the route's lifetime, speed and the bundle. Tables are made through the app's API.
import { createSpace } from './api.ts';
import { Gate } from './gate.ts';
import { type Fixture, WIDE_COLUMNS, makeTable, wideRow } from './table-native-fixture.ts';
import { nativeTableWindowing } from './table-native-windowing.ts';
import { nativeTableKeyboard } from './table-native-keyboard.ts';
import { nativeTableEditing } from './table-native-editing.ts';
import { nativeTableOptions } from './table-native-options.ts';
import { nativeTableClipboard } from './table-native-clipboard.ts';
import { nativeTableRows } from './table-native-rows.ts';
import { nativeTableSurfaces } from './table-native-surfaces.ts';
import { nativeTableLinks } from './table-native-links.ts';
import { nativeTableViews } from './table-native-views.ts';
import { nativeTableCollab } from './table-native-collab.ts';
import { nativeTablePerformance } from './table-native-performance.ts';

export function nativeTableAcceptance(g: Gate) {
  let fx: Fixture;
  const fixture = () => fx;
  g.phase('Foldkit native table acceptance', async () => {
    await g.fresh('foldkit-native-table'); g.admin = await g.http.firstAdmin();
    const space = await createSpace(g.admin, 'Native table workspace');
    const viewer = await g.inviteUser('table.viewer@example.com', [{ node: space, role: 'viewer' }]);
    const editor = await g.inviteUser('table.editor@example.com', [{ node: space, role: 'editor' }]);
    const outsider = await g.inviteUser('table.outsider@example.com');
    const big = await makeTable(g, space, 'Native ten thousand rows', WIDE_COLUMNS, Array.from({ length: 10_000 }, (_, n) => wideRow(n + 1)));
    const frozen = await makeTable(g, space, 'Native frozen columns', WIDE_COLUMNS, Array.from({ length: 200 }, (_, n) => wideRow(n + 1)), { frozen: 2 });
    fx = { space, viewer, editor, outsider, big, frozen };
  });
  nativeTableWindowing(g, fixture); nativeTableKeyboard(g, fixture); nativeTableEditing(g, fixture); nativeTableOptions(g, fixture);
  g.notRun('A5', 'TP-168 a table file that cannot be read shows the reason in the danger style', 'No API call stores an unreadable table file for a page of kind table, so the gate cannot make one; the Vitest scene covers the text.', async () => undefined);
  g.notRun('A5', 'TP-204 a late answer for table A never changes table B', 'Both tables are in one space, so the people list a late answer carries is the list table B asks for as well; a changed result could not be told from a correct one.', async () => undefined);
  g.notRun('A5', 'TP-79 the add-column cell cannot be edited, copied into, pasted into or cleared', 'The cell holds a button and no value, and no key or pointer path reaches it; there is no state the gate could observe changing.', async () => undefined);
  g.notRun('A5', 'TP-209 the forms editor still builds and works with the shared column types, status preset and text bundle', 'The forms editor has its own gate and tests; this phase does not open it.', async () => undefined);
  nativeTableClipboard(g, fixture); nativeTableRows(g, fixture); nativeTableViews(g, fixture); nativeTableSurfaces(g, fixture); nativeTableLinks(g, fixture); nativeTableCollab(g, fixture); nativeTablePerformance(g, fixture);
}
