// Renders the static Open Graph cards in web/public/og/ from the Sotai theme.
// Run: node scripts/render-og-images.mjs   (needs the Playwright Chromium: npx playwright install chromium)
// The cards use the theme's colours, logo and font stack, so a host with a different
// system-ui font renders slightly different pixels.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));

const read = (file) => fs.readFileSync(`${root}/${file}`, 'utf8');

const theme = JSON.parse(read('themes/sotai/theme.json'));

const font = read('shared/theme.ts').match(/DEFAULT_FONT = '([^']+)'/)[1];

const svgUrl = (file) => `data:image/svg+xml;base64,${Buffer.from(read(file)).toString('base64')}`;

const WIDTH = 1200;

const HEIGHT = 630;

const brandWindow = (c) => `
  <div class="window" style="display:flex">
    <div class="sidebar">
      <div class="row strong">Acme Handbook</div>
      <div class="row">Space home</div>
      <div class="row">Engineering</div>
      <div class="row">Meeting notes</div>
      <div class="row">Roadmap</div>
      <div class="row">Security policy</div>
      <div class="row selected">Welcome to Acme</div>
      <div class="row">.agent</div>
    </div>
    <div class="page">
      <h2>Welcome to Acme</h2>
      <p>Everything the team needs to know lives here, and every page is a plain file in our Git repository.</p>
      <div class="tip" style="border-color:${c.success};background:${c['success-muted']}">New here? Start with the <b>Onboarding checklist</b>.</div>
      <h3>Your first week</h3>
      <div class="check done">Get access to the handbook</div>
      <div class="check done">Meet your onboarding buddy</div>
      <div class="check">Set up your development environment</div>
      <div class="check">Ship your first change</div>
    </div>
  </div>`;

const demoWindow = () => `
  <div class="window">
    <div class="welcome">
      <h2>Welcome to Sotai! What do you want to create first?</h2>
      <p>We will set up your first space around it.</p>
      <div class="choices">
        <div class="choice picked"><div class="art"><i style="width:60%"></i><i></i><i style="width:80%"></i></div><b>Document</b><span>Write in Markdown, alone or together.</span></div>
        <div class="choice"><div class="art shapes"><u></u><u class="note"></u><u></u></div><b>Whiteboard</b><span>Sketch ideas, flows and schemes.</span></div>
        <div class="choice"><div class="art grid"><i></i><i></i><i></i></div><b>Data table</b><span>Typed columns, views and filters.</span></div>
      </div>
      <div class="field">Acme Handbook</div>
      <div class="button">Continue</div>
    </div>
  </div>`;

const cards = [
  {
    file: 'web/public/og/og-sotai.png',
    colors: theme.dark,
    logo: 'themes/sotai/logo-dark.svg',
    kicker: 'Open source · AI-friendly',
    headline: 'The wiki that<br>lives in Git.',
    second: 'Made by agents,<br>for agents.',
    window: brandWindow,
  },
  {
    file: 'web/public/og/og-demo.png',
    colors: { ...theme.light, background: theme.og.background, foreground: theme.og.foreground },
    logo: 'themes/sotai/logo.svg',
    kicker: 'Public demo · No install',
    headline: 'Try Sotai in<br>your browser.',
    second: 'AI-friendly<br>from day one.',
    window: demoWindow,
  },
];

const html = (card) => {
  const c = card.colors;

  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0}
  body{width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden;position:relative;background:${c.background};color:${c.foreground};font-family:${font};-webkit-font-smoothing:antialiased}
  .brand{position:absolute;left:58px;top:50px;display:flex;align-items:center;gap:14px;font-size:34px;font-weight:700;letter-spacing:-0.5px}
  .brand img{width:46px;height:46px}
  .copy{position:absolute;left:58px;top:162px;width:560px}
  .kicker{font-size:24px;font-weight:600;color:${c.muted}}
  h1{margin-top:18px;font-size:60px;line-height:1.08;font-weight:800;letter-spacing:-1.5px}
  h1 .second{color:${c.muted}}
  .tagline{margin-top:28px;font-size:24px;color:${c.muted}}
  .window{position:absolute;left:650px;top:96px;width:620px;height:462px;border:1.5px solid ${c.border};border-radius:14px;background:${c.surface};overflow:hidden;box-shadow:0 24px 60px ${c.overlay.slice(0, 7)}40}
  .sidebar{width:200px;white-space:nowrap;padding:18px 12px;border-right:1px solid ${c['surface-muted']};font-size:13px}
  .row{padding:6px 8px;border-radius:6px;color:${c.muted}}
  .row.strong{color:${c.foreground};font-weight:700;margin-bottom:8px}
  .row.selected{background:${c['surface-muted']};color:${c.foreground}}
  .page{padding:40px 36px;font-size:13px;line-height:1.6;color:${c.muted}}
  .page h2{font-size:24px;color:${c.foreground};margin-bottom:12px}
  .page h3{font-size:17px;color:${c.foreground};margin:22px 0 8px}
  .tip{margin-top:16px;padding:12px 14px;border-left:3px solid;border-radius:4px;color:${c.foreground}}
  .check{padding:3px 0 3px 24px;position:relative}
  .check::before{content:'';position:absolute;left:0;top:7px;width:12px;height:12px;border:1.5px solid ${c.border};border-radius:3px}
  .check.done::before{background:${c.accent};border-color:${c.accent}}
  .welcome{padding:52px 0 0 36px;font-size:13px;color:${c.muted}}
  .welcome h2{font-size:19px;color:${c.foreground};margin-bottom:8px}
  .choices{display:flex;gap:12px;margin:24px 0}
  .choice{width:170px;border:1px solid ${c['surface-muted']};border-radius:10px;background:${c.background};overflow:hidden;font-size:12px}
  .choice.picked{border:1.5px solid ${c.foreground}}
  .choice b{display:block;padding:10px 12px 2px;color:${c.foreground};font-size:13px}
  .choice span{display:block;padding:0 12px 12px}
  .art{height:80px;background:${c.surface};padding:16px 14px}
  .art i{display:block;height:5px;margin-bottom:9px;border-radius:3px;background:${c['surface-muted']}}
  .art.shapes{display:flex;gap:12px;align-items:center}
  .art u{display:block;width:34px;height:24px;border:1.5px solid ${c.border};border-radius:4px}
  .art u.note{background:${c['warning-muted']};border-color:${c.warning}}
  .art.grid i{height:12px;background:${c['accent-muted']}}
  .field{width:200px;padding:9px 12px;border:1px solid ${c.border};border-radius:6px;color:${c.foreground}}
  .button{display:inline-block;margin-top:24px;padding:9px 16px;border-radius:6px;background:${c.foreground};color:${c.background};font-weight:600}
  </style></head><body>
  <div class="brand"><img src="${svgUrl(card.logo)}" alt="">${theme.name}</div>
  <div class="copy">
    <div class="kicker">${card.kicker}</div>
    <h1>${card.headline}<br><span class="second">${card.second}</span></h1>
    <div class="tagline">Built through an AI-driven SDLC.</div>
  </div>
  ${card.window(c)}
  </body></html>`;
};

const browser = await chromium.launch();

try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });

  for (const card of cards) {
    await page.setContent(html(card));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${root}/${card.file}` });
    console.log(card.file);
  }
} finally {
  await browser.close();
}
