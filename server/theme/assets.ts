import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { JSDOM } from 'jsdom';

export interface ThemeAsset { bytes: Buffer; type: string; url: string }

const SVG_ELEMENTS = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'title', 'desc', 'use']);

function validateSvg(bytes: Buffer): void {
  const source = bytes.toString('utf8');

  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(source)) throw new Error('unsafe SVG declaration');
  const dom = new JSDOM(source, { contentType: 'image/svg+xml' });

  try {
    if (dom.window.document.documentElement.localName !== 'svg') throw new Error('expected SVG root');

    for (const element of Array.from(dom.window.document.querySelectorAll('*'))) {
      if (!SVG_ELEMENTS.has(element.localName) || element.namespaceURI !== 'http://www.w3.org/2000/svg') throw new Error(`unsafe SVG element ${element.localName}`);

      for (const attribute of Array.from(element.attributes)) {
        if (/^on/i.test(attribute.localName) || attribute.localName === 'style') throw new Error(`unsafe SVG attribute ${attribute.name}`);

        if (attribute.localName === 'href' && !/^#[a-z0-9_-]+$/i.test(attribute.value)) throw new Error('external SVG reference');

        if (/url\s*\(/i.test(attribute.value) && !/^url\(#[a-z0-9_-]+\)$/i.test(attribute.value)) throw new Error('external SVG paint');
      }
    }
  } finally { dom.window.close(); }
}

export function readThemeAsset(directory: string, filename: string, role: string): ThemeAsset {
  try {
    if (path.isAbsolute(filename) || filename.split(/[\\/]/).some((part) => part === '..')) throw new Error('asset path must stay inside the theme directory');
    const root = fs.realpathSync(directory);
    const file = fs.realpathSync(path.resolve(root, filename));

    if (!file.startsWith(root + path.sep)) throw new Error('asset path escapes the theme directory');
    const size = fs.statSync(file).size;

    if (size === 0 || size > (role === 'font' ? 10 : 2) * 1024 * 1024) throw new Error('asset is empty or too large');
    const bytes = fs.readFileSync(file);
    const ext = path.extname(filename).toLowerCase();
    let type: string;

    if (role === 'font') {
      const magic = bytes.subarray(0, 4).toString('ascii');

      if (ext === '.woff2' && magic === 'wOF2') type = 'font/woff2';
      else if (ext === '.woff' && magic === 'wOFF') type = 'font/woff';
      else if (ext === '.otf' && magic === 'OTTO') type = 'font/otf';
      else if (ext === '.ttf' && bytes.subarray(0, 4).equals(Buffer.from([0, 1, 0, 0]))) type = 'font/ttf';
      else throw new Error('expected WOFF, WOFF2, OTF or TTF font');
    } else if (ext === '.svg') { validateSvg(bytes); type = 'image/svg+xml'; }
    else if (ext === '.png' && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) type = 'image/png';
    else if (['.jpg', '.jpeg'].includes(ext) && bytes[0] === 255 && bytes[1] === 216) type = 'image/jpeg';
    else if (ext === '.webp' && bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') type = 'image/webp';
    else if (ext === '.ico' && bytes.subarray(0, 4).equals(Buffer.from([0, 0, 1, 0]))) type = 'image/x-icon';
    else throw new Error('expected SVG, PNG, JPEG, WebP or ICO image');
    const hash = createHash('sha256').update(bytes).digest('hex');

    return { bytes, type, url: `/theme-assets/${hash}/${role}${ext}` };
  } catch (error) {
    throw new Error(`${role} asset ${filename}: ${error instanceof Error ? error.message : 'invalid asset'}`);
  }
}
