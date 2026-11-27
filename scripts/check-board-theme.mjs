import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from '@playwright/test';

// Use the shipped library CSS to exercise custom-property inheritance in Chromium.
const library = fs.readFileSync('node_modules/@excalidraw/excalidraw/dist/prod/index.css', 'utf8');

const tokens = fs.readFileSync('web/src/theme/tokens.css', 'utf8');

const board = fs.readFileSync('web/src/theme/board.css', 'utf8');

const browser = await chromium.launch({ headless: true });

const results = [];

try {
  for (const mode of ['light', 'dark']) {
    const page = await browser.newPage({ colorScheme: mode });
    await page.setContent(`<style>${library}\n${tokens}\n${board}</style><div class="excalidraw ${mode === 'dark' ? 'theme--dark' : ''}"><button class="help-icon"><svg width="20" height="20"><path stroke="currentColor" d="M2 2L18 18"/></svg></button></div>`);

    const colors = await page.locator('.help-icon').evaluate(button => {
      const style = getComputedStyle(button);

      return { foreground: style.color, background: style.backgroundColor };
    });

    const luminance = color => color.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
    const values = Object.values(colors).map(luminance);
    const ratio = (Math.max(...values) + .05) / (Math.min(...values) + .05);
    results.push({ mode, ...colors, ratio });
    await page.close();
  }

  console.log(JSON.stringify(results, null, 2));

  for (const result of results) assert.ok(result.ratio >= 3, `${result.mode}: board help icon contrast ${result.ratio} is below 3:1`);
} finally { await browser.close(); }
