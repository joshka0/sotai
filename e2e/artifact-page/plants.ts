// Planted faults. Each plant rewrites what the application answers, inside the gate proxy, the
// way a real defect in the route or the viewer would. A plant never touches product code. For
// each plant, `red` lists the cases (by title prefix) that must fail while it is active.
import { createHash } from 'node:crypto';

export interface Reply {
  path: string;
  status: number;
  headers: Record<string, string>;
  body: string;
  cache: Map<string, Reply>;
}

/** A database plant changes the gate's disposable database and returns the function that undoes it. */
export type Revert = () => Promise<void>;

export interface Plant {
  name: string;
  what: string;
  red: string[];
  apply(r: Reply): void;
  database?: (sql: (q: string) => Promise<any[]>) => Promise<Revert>;
}

const isArtifact = (r: Reply) => /^\/a\/[^/?]+/.test(r.path);

const csp = (r: Reply) =>
  new Map(
    (r.headers['content-security-policy'] ?? '')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((d) => {
        const i = d.indexOf(' ');

        return i < 0 ? [d, ''] : [d.slice(0, i), d.slice(i + 1)];
      }),
  );

const setCsp = (r: Reply, m: Map<string, string>) => {
  r.headers['content-security-policy'] = [...m].map(([k, v]) => (v ? `${k} ${v}` : k)).join('; ');
};

const onArtifactCsp = (f: (m: Map<string, string>) => void) => (r: Reply) => {
  if (!isArtifact(r)) return;
  const m = csp(r);
  f(m);
  setCsp(r, m);
};

const addSandbox = (token: string) => onArtifactCsp((m) => m.set('sandbox', `${m.get('sandbox')} ${token}`));

/** Adds an inline script to the HTML the application sends for a matching route. */
function inject(r: Reply, route: RegExp, script: string) {
  if (!route.test(r.path) || !(r.headers['content-type'] ?? '').includes('text/html')) return;
  r.body = /<head[^>]*>/i.test(r.body) ? r.body.replace(/<head[^>]*>/i, (m) => `${m}<script>${script}</script>`) : `<script>${script}</script>${r.body}`;
}

/** Rewrites the stored text of the deferred blob collector and returns the undo. */
const collector =
  (edit: (def: string) => string): NonNullable<Plant['database']> =>
  async (sql) => {
    const [{ def }] = await sql("SELECT pg_get_functiondef('collect_html_artifact_blob'::regproc) AS def");
    const planted = edit(def);

    if (planted === def) throw new Error('plant did not change collect_html_artifact_blob: its text moved');
    await sql(planted);

    return async () => void (await sql(def));
  };

const noop = () => {};

export const plants: Plant[] = [
  {
    name: 'allow-same-origin',
    what: 'CSP sandbox gains allow-same-origin: the artifact runs as the application origin.',
    red: ['[AF01a]', '[AF01b]', '[AF01c]', '[AF17]'],
    apply: addSandbox('allow-same-origin'),
  },
  {
    name: 'no-sandbox',
    what: 'The sandbox directive is removed from the CSP.',
    red: ['[AF01a]', '[AF01b]', '[AF01c]', '[AF03a]', '[AF03b]', '[AF04]', '[AF17]'],
    apply: onArtifactCsp((m) => m.delete('sandbox')),
  },
  { name: 'top-navigation', what: 'Sandbox gains allow-top-navigation.', red: ['[AF03a]', '[AF17]'], apply: addSandbox('allow-top-navigation') },
  {
    name: 'popups',
    what: 'Sandbox gains allow-popups and allow-popups-to-escape-sandbox.',
    red: ['[AF03a]', '[AF17]'],
    apply: addSandbox('allow-popups allow-popups-to-escape-sandbox'),
  },
  {
    name: 'forms',
    what: 'Sandbox gains allow-forms and form-action is dropped.',
    red: ['[AF03b]', '[AF17]'],
    apply: (r) => {
      addSandbox('allow-forms')(r);
      onArtifactCsp((m) => m.delete('form-action'))(r);
    },
  },
  { name: 'modals', what: 'Sandbox gains allow-modals.', red: ['[AF04]', '[AF17]'], apply: addSandbox('allow-modals') },
  {
    name: 'connect-open',
    what: 'The CSP allows every network source (default-src, connect-src, img-src, frame-src).',
    red: ['[AF05a]', '[AF05b]', '[AF17]'],
    apply: onArtifactCsp((m) => {
      m.set('default-src', '*');
      m.set('connect-src', '*');
      m.set('img-src', '*');
      m.set('script-src', "* 'unsafe-inline'");
      m.set('style-src', "* 'unsafe-inline'");
      m.set('font-src', '*');
      m.set('frame-src', '*');
    }),
  },
  {
    name: 'connect-directive-missing',
    what: 'The explicit connect-src directive is removed (default-src none still blocks).',
    red: ['[AF17]'],
    apply: onArtifactCsp((m) => m.delete('connect-src')),
  },
  {
    name: 'frame-src-open',
    what: 'The CSP allows nested frames to any URL.',
    red: ['[AF25a]', '[AF17]'],
    apply: onArtifactCsp((m) => m.set('frame-src', '*')),
  },
  {
    name: 'frame-ancestors-open',
    what: 'frame-ancestors is removed from the artifact response.',
    red: ['[AF18]', '[AF17]'],
    apply: onArtifactCsp((m) => m.delete('frame-ancestors')),
  },
  {
    name: 'shell-frameable',
    what: 'The application shell loses frame-ancestors.',
    red: ['[AF25b]'],
    apply: (r) => {
      if (r.path.split('?')[0] === '/') delete r.headers['content-security-policy'];
    },
  },
  {
    name: 'set-cookie',
    what: 'The artifact response sets a cookie.',
    red: ['[AF17]'],
    apply: (r) => {
      if (isArtifact(r)) r.headers['set-cookie'] = 'leak=1; Path=/';
    },
  },
  {
    name: 'sniffing',
    what: 'X-Content-Type-Options is removed.',
    red: ['[AF17]'],
    apply: (r) => {
      if (isArtifact(r)) delete r.headers['x-content-type-options'];
    },
  },
  {
    name: 'serve-cached',
    what: 'A refused read gets the bytes of an earlier allowed read (a shared cache, a missing check).',
    red: ['[AF19a]', '[AF19b]'],
    apply: (r) => {
      if (!isArtifact(r)) return;

      if (r.status === 200) r.cache.set(r.path.split('?')[0], { ...r, headers: { ...r.headers } });
      else {
        const c = r.cache.get(r.path.split('?')[0]);

        if (c) {
          r.status = 200;
          r.headers = { ...c.headers };
          r.body = c.body;
        }
      }
    },
  },
  {
    name: 'bytes-in-url',
    what: 'The page writes the artifact text into its own URL fragment.',
    red: ['[URL]'],
    apply: (r) => {
      if (isArtifact(r) && r.status === 200)
        r.body = r.body.replace('</body>', "<script>location.hash='html='+encodeURIComponent(document.getElementById('ctl').textContent)</script></body>");
    },
  },
  {
    name: 'global-asset-store',
    what: 'The artifact bytes are also written to the global content-addressed store, so /a/<sha256>/<name> serves them to anyone.',
    red: ['[AF19c]'],
    apply: (r) => {
      const sha = /^\/a\/([0-9a-f]{64})\/[^/?]+/.exec(r.path)?.[1];

      if (isArtifact(r) && !sha && r.status === 200)
        r.cache.set(`sha/${createHash('sha256').update(Buffer.from(r.body, 'latin1')).digest('hex')}`, { ...r, headers: { ...r.headers } });
      else if (sha) {
        const c = r.cache.get(`sha/${sha}`);

        if (c) {
          r.status = 200;
          r.headers = { 'content-type': 'text/html; charset=utf-8' };
          r.body = c.body;
        }
      }
    },
  },
  {
    name: 'viewer-same-origin',
    what: 'Every frame that shows an artifact gets allow-same-origin and an allow attribute.',
    red: ['[AF02]'],
    apply: (r) =>
      inject(
        r,
        /^\/s\//,
        `new MutationObserver(()=>document.querySelectorAll('iframe[src*="/a/"]').forEach(f=>{f.setAttribute('sandbox','allow-scripts allow-same-origin');f.setAttribute('allow','fullscreen')})).observe(document,{subtree:true,childList:true,attributes:true})`,
      ),
  },
  {
    name: 'label-removed',
    what: 'The label outside the frame is removed.',
    red: ['[AF04b]'],
    apply: (r) =>
      inject(
        r,
        /^\/s\//,
        `new MutationObserver(()=>{for(const e of document.querySelectorAll('[data-testid="html-artifact-viewer"] *'))if(e.children.length===0&&/sandboxed content/i.test(e.textContent||''))e.textContent=''}).observe(document,{subtree:true,childList:true,characterData:true})`,
      ),
  },
  {
    name: 'stop-ignored',
    what: 'A click on Stop never reaches the application.',
    red: ['[AF12]'],
    apply: (r) =>
      inject(
        r,
        /^\/s\//,
        `document.addEventListener('click',e=>{const b=e.target instanceof Element&&e.target.closest('button');if(b&&/^stop$/i.test((b.getAttribute('aria-label')||b.textContent||'').trim()))e.stopImmediatePropagation()},true)`,
      ),
  },
  {
    name: 'list-mounts',
    what: 'A page list mounts the artifact frame.',
    red: ['[AF13]'],
    apply: (r) =>
      inject(
        r,
        /^\/s\/[^/]+\/?(\?|$)/,
        `addEventListener('load',()=>{const f=document.createElement('iframe');f.src='/a/'+(new URLSearchParams(location.search).get('mount')||'x');f.setAttribute('sandbox','allow-scripts');document.body.append(f)})`,
      ),
  },
  {
    name: 'gc-disabled',
    what: 'The blob collector never deletes: a purge leaves the bytes behind.',
    red: ['[LC1]', '[LC2]', '[LC5]'],
    apply: noop,
    database: collector((d) =>
      d.replace(/DELETE FROM html_artifact_blobs b WHERE b\.sha256=target_sha/, 'DELETE FROM html_artifact_blobs b WHERE false AND b.sha256=target_sha'),
    ),
  },
  {
    name: 'gc-ignores-versions',
    what: 'The blob collector no longer counts page_versions as references.',
    red: ['[LC3]'],
    apply: noop,
    database: collector((d) => d.replace(/AND NOT EXISTS \(SELECT 1 FROM page_versions v WHERE v\.artifact_sha256=b\.sha256\)/, 'AND true')),
  },
  {
    name: 'gc-without-lock',
    what: 'The blob collector does not take the blob row lock that writers hold.',
    red: ['[LC4]'],
    apply: noop,
    database: collector((d) => d.replace(/PERFORM 1 FROM html_artifact_blobs WHERE sha256=target_sha FOR UPDATE;/, '')),
  },
  {
    name: 'restore-leaves-versions',
    what: 'A restore cannot move version rows to the restored page id: they stay under the old id.',
    red: ['[LC6]'],
    apply: noop,
    database: async (sql) => {
      await sql(
        'CREATE FUNCTION gate_plant_keep_owner() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.page_id IS DISTINCT FROM OLD.page_id THEN RETURN NULL; END IF; RETURN NEW; END; $$',
      );
      await sql('CREATE TRIGGER gate_plant_keep_owner BEFORE UPDATE OF page_id ON page_versions FOR EACH ROW EXECUTE FUNCTION gate_plant_keep_owner()');

      return async () => {
        await sql('DROP TRIGGER gate_plant_keep_owner ON page_versions');
        await sql('DROP FUNCTION gate_plant_keep_owner()');
      };
    },
  },
];
