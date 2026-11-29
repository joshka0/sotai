import type { Model } from './model';

export const gridId = (model: Pick<Model, 'key'>): string => `native-table-grid-${model.key}`;

export const scrollerId = (model: Pick<Model, 'key'>): string => `native-table-scroller-${model.key}`;

export const editorId = (model: Pick<Model, 'key'>): string => `native-table-editor-${model.key}`;

export const rowPanelId = (model: Pick<Model, 'key'>): string => `native-table-row-panel-${model.key}`;
