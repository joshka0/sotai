// Serves the real web/src/app/offline/db.ts, unchanged, to the browser. The
// specs call the stores it exports from page.evaluate.
import { openStore } from '../../../web/src/app/offline/db';

interface Row { id: string; ownerId?: string; note: string }

(window as unknown as { offline: unknown }).offline = {
  pages: openStore<Row>('pages', row => row.id),
  dirty: openStore<Row>('dirty', row => row.id),
  fresh: (name: 'pages' | 'dirty') => openStore<Row>(name, row => row.id),
};
