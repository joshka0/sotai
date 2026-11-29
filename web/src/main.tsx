import { initI18n } from './i18n';
import { startApplication } from './app/fk/root/program';
import { captureHandoff } from './analytics';
import { installStaleChunkListener } from './app/stale-chunk';
import './styles.css';
import { initTheme } from './theme';
import { moveLegacyStorage } from './app/legacyStorage';

try {
  moveLegacyStorage(window.localStorage);
} catch {
  // The browser refuses storage: the app starts with its defaults.
}

try {
  moveLegacyStorage(window.sessionStorage);
} catch {
  // The browser refuses session storage: the app starts with its defaults.
}

// A stale tab (open across a deploy) failing to load a hashed chunk is a
// site-wide possibility, not just a mermaid/table/board thing — install this
// before anything else so it catches it wherever it happens. See
// app/stale-chunk.ts for the full story.
installStaleChunkListener();

// The marketing site's "Try the demo" link carries an anonymous visit id in the address. Read it (and remove it from
// the address bar) before anything renders; analytics, if the server switches it on, continues that visit.
captureHandoff();

// Must resolve before the first render — see i18n/index.ts's own doc comment.
void initTheme();

void initI18n().then(() => {
  const application = startApplication(document.getElementById('root')!);
  import.meta.hot?.dispose(application.dispose);
  // The stale-chunk reload log is NOT cleared here: rendering the shell proves nothing about a lazy chunk that
  // is still missing, and clearing it made such a chunk reload the page forever. It expires by time instead.
});
