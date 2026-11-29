import assert from 'node:assert/strict';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { type Fixture, type Mode, keys } from './fixtures.ts';
import { note, save } from './evidence.ts';
import { readDerivedColours } from './derivations.ts';

const contentPalette =
  '.sotai-status,.md-alert,[class*="sotai-bg-"],mark,[class*="cm-md-callout"],.excalidraw canvas,.fk-grid__cell span.inline-flex,.cm-ySelection,.cm-ySelectionCaret,[data-presence],.sotai-cell-peer';

export class ChromeObserver {
  constructor(readonly folder: string) {}
  async screenshot(page: Page, name: string) {
    await page.screenshot({ path: path.join(this.folder, `${name}.png`), fullPage: false });
    note(`${name}.png`);
  }
  async settleAnimations(page: Page, scope = 'body') {
    await page.waitForFunction(
      ({ scope, content }) =>
        document.getAnimations().every((animation) => {
          const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;

          if (!(target instanceof Element) || !document.querySelector(scope)?.contains(target) || target.closest(content)) return true;
          const box = target.getBoundingClientRect();
          const style = getComputedStyle(target);

          if (!box.width || !box.height || style.visibility === 'hidden' || style.display === 'none' || box.bottom < 0 || box.top > innerHeight) return true;

          return animation.playState !== 'running' && !animation.pending;
        }),
      { scope, content: contentPalette },
      { timeout: 5000 },
    );
  }
  async sample(page: Page, fixture: Fixture, mode: Mode, name: string, scope = 'body') {
    await this.settleAnimations(page, scope);
    const derived = await readDerivedColours(page, keys);

    const value = await page.evaluate(
      ({ keys, palette, scope, content, derived }) => {
        const normalize = (value: string) => {
          const c = document.createElement('canvas');
          c.width = c.height = 1;
          const x = c.getContext('2d')!;
          x.fillStyle = value;
          x.fillRect(0, 0, 1, 1);

          return [...x.getImageData(0, 0, 1, 1).data].join(',');
        };

        const accepted = new Set([...Object.values(palette).map(normalize), ...Object.keys(derived)]);
        const actualTokens = Object.fromEntries(keys.map((key) => [key, getComputedStyle(document.documentElement).getPropertyValue(`--theme-${key}`).trim()]));

        const tokenIssues = keys
          .filter((key) => !actualTokens[key] || normalize(actualTokens[key]) !== normalize(palette[key]))
          .map((key) => `root --theme-${key}: ${actualTokens[key] || '(missing)'}, expected ${palette[key]}`);

        const rows: { element: string; property: string; value: string; normalized: string; allowed: boolean; via?: string }[] = [];
        const root = document.querySelector(scope);

        if (!root) return { actualTokens, tokenIssues, rows, issues: [`missing scope ${scope}`] };
        const nodes = [root, ...root.querySelectorAll('*')];

        for (const el of nodes) {
          if (!(el instanceof HTMLElement || el instanceof SVGElement) || el.closest(content)) continue;
          const box = el.getBoundingClientRect();
          const style = getComputedStyle(el);

          if (!box.width || !box.height || style.visibility === 'hidden' || style.display === 'none' || box.bottom < 0 || box.top > innerHeight) continue;
          const properties = ['background-color'];

          if ([...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())) properties.push('color');

          for (const side of ['top', 'right', 'bottom', 'left'])
            if (parseFloat(style.getPropertyValue(`border-${side}-width`)) && style.getPropertyValue(`border-${side}-style`) !== 'none')
              properties.push(`border-${side}-color`);

          if (parseFloat(style.outlineWidth) && style.outlineStyle !== 'none') properties.push('outline-color');

          if (el instanceof SVGElement && el.matches('path,circle,rect,polygon,polyline,line,ellipse,text,use')) properties.push('fill', 'stroke');

          for (const property of properties) {
            if (property === 'background-color' && el.matches('[aria-label$="sticky note"]')) continue;
            const color = style.getPropertyValue(property);

            if (!color || ['none', 'transparent', 'currentcolor'].includes(color)) continue;
            const normalized = normalize(color);

            if (normalized.endsWith(',0')) continue;
            rows.push({
              element: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}.${[...el.classList].slice(0, 3).join('.')}`,
              property,
              value: color,
              normalized,
              allowed: accepted.has(normalized),
              via: derived[normalized],
            });
          }

          if (style.boxShadow !== 'none')
            for (const color of style.boxShadow.match(/(?:rgba?|color|oklch|oklab)\([^)]*\)/g) ?? []) {
              const normalized = normalize(color);

              if (!normalized.endsWith(',0'))
                rows.push({
                  element: el.tagName.toLowerCase(),
                  property: 'box-shadow',
                  value: color,
                  normalized,
                  allowed: accepted.has(normalized),
                  via: derived[normalized],
                });
            }
        }

        return { actualTokens, tokenIssues, rows, issues: rows.filter((r) => !r.allowed).map((r) => `${r.element} ${r.property}=${r.value}`) };
      },
      { keys: [...keys], palette: fixture.theme[mode], scope, content: contentPalette, derived: derived.accepted },
    );

    save(this.folder, `${fixture.key}-${mode}-${name}-colours.json`, { ...value, derivations: derived });
    await this.screenshot(page, `${fixture.key}-${mode}-${name}`);
    assert.ok(value.rows.length > 0, `${name}: no visible chrome samples`);

    return [...value.tokenIssues, ...derived.issues, ...value.issues];
  }
  async derivationControl(page: Page, f: Fixture, css: string, style: string) {
    await page.setContent(
      `<style>${css}</style><body><div id="derivation-control" style="width:40px;height:40px;background-color:var(--theme-surface);${style}"></div></body>`,
    );
    await page.evaluate((palette) => {
      for (const [key, value] of Object.entries(palette)) document.documentElement.style.setProperty(`--theme-${key}`, value);
      document.body.style.color = palette.foreground;
    }, f.theme.light);

    return this.sample(page, f, 'light', 'derivation-control');
  }
  async controls(page: Page, f: Fixture) {
    try {
      await page.setContent(
        `<body><svg id="container-control" width="80" height="80" fill="#000000" stroke="#000000"><g id="group-control"><path id="paint-control" d="M10 10h50v50H10z" fill="${f.theme.light.accent}" stroke="${f.theme.light.border}"/></g></svg></body>`,
      );
      await page.evaluate((palette) => {
        for (const [key, value] of Object.entries(palette)) document.documentElement.style.setProperty(`--theme-${key}`, value);
        document.body.style.backgroundColor = palette.background;
        document.body.style.color = palette.foreground;
      }, f.theme.light);
      assert.deepEqual(await this.sample(page, f, 'light', 'svg-containers-control'), [], 'SVG containers have no painted geometry');
      await page.locator('#paint-control').evaluate((el) => el.setAttribute('fill', '#000000'));
      assert.deepEqual(await this.sample(page, f, 'light', 'svg-raw-child-control'), ['path#paint-control. fill=rgb(0, 0, 0)'], 'raw child fill must fail');
      await page
        .locator('#paint-control')
        .evaluate((el) => el.setAttribute('fill', getComputedStyle(document.documentElement).getPropertyValue('--theme-accent')));
      await page.evaluate((palette) => {
        const box = document.createElement('div');
        box.id = 'transition-control';
        box.style.cssText = `width:40px;height:40px;background-color:${palette.surface};transition:background-color 1800ms linear`;
        document.body.append(box);
        getComputedStyle(box).backgroundColor;
        box.style.backgroundColor = palette.accent;
      }, f.theme.light);
      assert.ok(await page.evaluate(() => document.getAnimations().some((animation) => animation.playState === 'running')), 'transition control did not start');
      await page.waitForFunction(() => document.getAnimations().some((animation) => Number(animation.currentTime) > 0));
      assert.deepEqual(await this.sample(page, f, 'light', 'settled-transition-control'), [], 'sample must wait for the final transition colour');
      const edge = '--kit-edge: color-mix(in oklab, var(--theme-border) 35%, var(--theme-background))';
      const well = '--kit-shadow-well: inset 0 1px 2px color-mix(in oklab, var(--theme-overlay) 45%, transparent)';
      assert.deepEqual(
        await this.derivationControl(page, f, `:root{${edge};${well}}`, 'border:2px solid var(--kit-edge);box-shadow:var(--kit-shadow-well)'),
        [],
        'a listed derivation of --theme-* variables must pass, border and shadow',
      );
      const literal = await this.derivationControl(page, f, ':root{--kit-edge:#336699}', 'border:2px solid var(--kit-edge)');
      assert.ok(
        literal.some((row) => row.startsWith('derivation --kit-edge')) && literal.some((row) => row.includes('border-top-color')),
        `a literal colour in a listed derivation must fail: ${literal}`,
      );

      const foreign = await this.derivationControl(
        page,
        f,
        ':root{--kit-edge: color-mix(in oklab, var(--theme-border) 35%, var(--heroui-other))}',
        'border:2px solid var(--kit-edge)',
      );

      assert.ok(
        foreign.some((row) => row.startsWith('derivation --kit-edge') && row.includes('--heroui-other')),
        `a derivation that reads another variable must fail: ${foreign}`,
      );

      const literalMix = await this.derivationControl(
        page,
        f,
        ':root{--kit-edge: color-mix(in oklab, var(--theme-border) 35%, #ffffff)}',
        'border:2px solid var(--kit-edge)',
      );

      assert.ok(
        literalMix.some((row) => row.startsWith('derivation --kit-edge')),
        `a derivation that mixes in a literal colour must fail: ${literalMix}`,
      );

      const unlisted = await this.derivationControl(
        page,
        f,
        ':root{--field-border-focus: color-mix(in oklab, var(--theme-border) 74%, var(--theme-foreground) 22%)}',
        'border:2px solid var(--field-border-focus)',
      );

      assert.ok(
        unlisted.length > 0 && unlisted.every((row) => row.includes('border-') && row.includes('/ 0.96')),
        `an unlisted derivation must fail with its alpha: ${unlisted}`,
      );

      const alpha = await this.derivationControl(
        page,
        f,
        `:root{${well}}`,
        'box-shadow:inset 0 1px 2px color-mix(in oklab, var(--theme-overlay) 46%, transparent)',
      );

      assert.equal(alpha.length, 1, `a shadow alpha that differs from the derivation must fail: ${alpha}`);
    } finally {
      await page.context().close();
    }
  }
}
