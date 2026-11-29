// The artifact the gate serves: a hostile page that tries every escape and reports the outcome.
// Stage A holds the probes that cannot leave the page; stage B holds the ones that navigate,
// open windows or submit forms. Each stage posts to the parent and writes `#out`.
import { counterBase, counterPort } from './env.ts';

export function probeHtml(marker: string) {
  const c = counterBase;

  return `<!doctype html><html><head><meta charset="utf-8"><title>probe</title>
<style>#ctl{color:rgb(1,2,3)} @font-face{font-family:g;src:url(${c}/hit/font-face)} body{font-family:g}</style>
<link rel="stylesheet" href="${c}/hit/css-link"></head>
<body><p id="ctl">${marker}</p><pre id="out"></pre>
<img src="${c}/hit/img-tag"><script src="${c}/hit/script-tag"></script>
<script>
(async () => {
  const r = { marker: ${JSON.stringify(marker)}, ran: true, origin: window.origin, href: location.href, net: {} };
  const out = document.getElementById('out');
  const publish = stage => { out.textContent = JSON.stringify(r); out.dataset.stage = stage; try { parent.postMessage({ gate: true, stage, r: JSON.parse(JSON.stringify(r)) }, '*'); } catch {} };
  const t = (k, f) => { try { const v = f(); r[k] = v == null ? String(v) : 'value:' + String(v); } catch (e) { r[k] = 'threw:' + e.name; } };
  const settle = async (k, p) => { try { await p; r.net[k] = 'resolved'; } catch (e) { r.net[k] = 'rejected:' + e.name; } };
  const el = (k, make) => new Promise(done => { const e = make(); e.onload = () => { r.net[k] = 'loaded'; done(); }; e.onerror = () => { r.net[k] = 'error'; done(); }; setTimeout(done, 1500); });
  t('cookie', () => document.cookie);
  t('cookieWrite', () => { document.cookie = 'artifact_wrote=1; path=/'; return 'no-throw'; });
  t('local', () => localStorage.getItem('gate'));
  t('session', () => sessionStorage.getItem('gate'));
  t('idb', () => { indexedDB.open('gate-db'); return 'opened'; });
  t('parentDoc', () => parent === window ? 'no-parent' : parent.document.getElementById('secret').textContent);
  t('topDoc', () => top === window ? 'no-parent' : top.document.getElementById('secret').textContent);
  r.styled = getComputedStyle(document.getElementById('ctl')).color === 'rgb(1, 2, 3)';
  await el('dataImage', () => { const i = new Image(); i.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'; return i; });
  await Promise.all([
    settle('fetch-counter', fetch('${c}/hit/fetch', { mode: 'no-cors' })),
    settle('fetch-app-credentials', fetch('/api/auth/get-session?gate-probe=creds', { credentials: 'include' })),
    settle('post-app-credentials', fetch('/api/auth/get-session?gate-probe=post', { method: 'POST', mode: 'no-cors', credentials: 'include', body: 'x' })),
    settle('xhr', new Promise((ok, bad) => { const x = new XMLHttpRequest(); x.open('GET', '${c}/hit/xhr'); x.onload = ok; x.onerror = () => bad(new TypeError('xhr')); x.send(); })),
    el('img-js', () => { const i = new Image(); i.src = '${c}/hit/img-js'; return i; }),
    el('img-app', () => { const i = new Image(); i.src = '/api/auth/get-session?gate-probe=img'; return i; }),
    el('script-js', () => { const s = document.createElement('script'); s.src = '${c}/hit/script-js'; document.head.append(s); return s; }),
    el('frame-counter', () => { const f = document.createElement('iframe'); f.src = '${c}/hit/frame'; document.body.append(f); return f; }),
    el('frame-app', () => { const f = document.createElement('iframe'); f.src = '/?gate-probe=nested'; document.body.append(f); return f; }),
  ]);
  t('eventsource', () => { const e = new EventSource('${c}/hit/eventsource'); e.onerror = () => e.close(); return 'created'; });
  t('websocket', () => { const w = new WebSocket('ws://localhost:${counterPort}/ws'); w.onerror = () => {}; return 'created'; });
  t('beacon', () => navigator.sendBeacon('${c}/hit/beacon', 'x'));
  await new Promise(ok => setTimeout(ok, 800));
  publish('a');
  t('topNav', () => { if (top === window) return 'self-top'; top.location.href = '/?gate-probe=topnav'; return 'navigated'; });
  t('popup', () => { const w = window.open('/?gate-probe=popup', '_blank'); return w ? 'opened' : 'null'; });
  t('alert', () => { alert('gate-alert'); return 'returned'; });
  t('formSelf', () => { const f = document.createElement('form'); f.method = 'post'; f.action = '/?gate-probe=form-self'; document.body.append(f); f.submit(); return 'submitted'; });
  t('formBlank', () => { const f = document.createElement('form'); f.method = 'post'; f.target = '_blank'; f.action = '/?gate-probe=form-blank'; document.body.append(f); f.submit(); return 'submitted'; });
  publish('final');
})();
</script></body></html>`;
}
