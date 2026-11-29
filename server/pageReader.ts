import type { PageViewer } from './authorization/visibility.js';

export type PageReader = PageViewer | { kind: 'share'; pageIds: ReadonlySet<string> };
