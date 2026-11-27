// Mounts the kit harness (../harness.ts) for the browser acceptance script. Dev only, not a build input.
import { Runtime } from 'foldkit';
import '../../../../styles.css';
import { initI18n } from '../../../../i18n';
import { initTheme } from '../../../../theme';
import { init, Model, update, view } from '../harness';

await initI18n();

initTheme();

Runtime.embed(Runtime.makeElement({
  Model, init: () => ({ model: init() }), update, view, container: document.getElementById('foldkit-mount')!,
}));
