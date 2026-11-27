import type { Element, Root } from 'hast';
import { defaultSchema, sanitize, type Schema } from 'hast-util-sanitize';
import rehypeRaw from 'rehype-raw';
import rehypeStringify from 'rehype-stringify';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';

/**
 * AF21: the allowlist the print document's body goes through, after the
 * markdown is rendered and the space's own images and board SVGs are inlined
 * (so an inlined `.excalidraw.svg`, which an editor can also write, passes
 * through it too). The print routes add a script-blocking CSP on top
 * (PRINT_CSP); this is the first layer, not the only one.
 *
 * Allowed: the HTML that markdown, GFM and the export plugins produce, and the
 * SVG that boards and diagrams draw. Everything else is unwrapped (its text
 * kept) or, for the elements in `strip`, dropped with its content. URLs:
 * http, https, mailto, a fragment or a relative URL; `data:` only as an image
 * (`<img src>` and SVG `<image href>`), and only with an image type.
 */

const SVG_TAGS = [
  'svg', 'g', 'defs', 'symbol', 'use', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'textPath', 'image', 'clipPath', 'mask', 'pattern', 'marker',
  'linearGradient', 'radialGradient', 'stop', 'title', 'desc', 'style',
];

const EXTRA_HTML_TAGS = ['mark', 'u', 'ins', 'colgroup', 'col', 'abbr', 'figure', 'figcaption', 'details', 'summary'];

/** Presentational attributes (hast property names) for HTML and SVG alike. None of them takes script. */
const SHARED_ATTRIBUTES = [
  'className', 'style', 'id', 'role', 'title', 'width', 'height', 'align', 'data*', 'ariaLabel', 'ariaHidden', 'ariaRoleDescription',
  'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'dx', 'dy', 'd', 'points', 'viewBox',
  'preserveAspectRatio', 'transform', 'opacity', 'fill', 'fillOpacity', 'fillRule', 'stroke', 'strokeWidth',
  'strokeLinecap', 'strokeLinejoin', 'strokeDasharray', 'strokeDashoffset', 'strokeMiterlimit', 'strokeOpacity',
  'clipPath', 'clipRule', 'clipPathUnits', 'mask', 'maskUnits', 'maskContentUnits', 'markerStart', 'markerMid',
  'markerEnd', 'markerWidth', 'markerHeight', 'markerUnits', 'refX', 'refY', 'orient', 'textAnchor',
  'dominantBaseline', 'alignmentBaseline', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing',
  'textDecoration', 'textLength', 'lengthAdjust', 'writingMode', 'direction', 'visibility', 'display',
  'vectorEffect', 'shapeRendering', 'xmlSpace', 'xmlns', 'xmlnsXLink', 'version', 'gradientUnits',
  'gradientTransform', 'offset', 'stopColor', 'stopOpacity', 'patternUnits', 'patternContentUnits',
  'patternTransform', 'startOffset', 'href', 'xLinkHref',
];

const defaultAttributes = defaultSchema.attributes ?? {};

export const PRINT_SANITIZE_SCHEMA: Schema = {
  ...defaultSchema,
  // No script runs in the print document, so DOM clobbering is moot, and a
  // prefix would break footnote anchors and the ids SVG markers point at.
  clobber: [],
  allowComments: false,
  allowDoctypes: false,
  strip: ['script', 'iframe', 'object', 'embed', 'noscript', 'template', 'metadata', 'noembed', 'noframes'],
  tagNames: Array.from(new Set([...(defaultSchema.tagNames ?? []), ...EXTRA_HTML_TAGS, ...SVG_TAGS])),
  attributes: {
    ...defaultAttributes,
    '*': [...(defaultAttributes['*'] ?? []), ...SHARED_ATTRIBUTES],
    img: [...(defaultAttributes.img ?? []), 'src', 'alt', 'loading'],
  },
  protocols: {
    href: ['http', 'https', 'mailto', 'data'],
    xLinkHref: ['http', 'https', 'data'],
    src: ['http', 'https', 'data'],
    cite: ['http', 'https'],
    longDesc: ['http', 'https'],
  },
  required: defaultSchema.required,
};

const DATA_IMAGE = /^data:image\/(?:png|jpeg|gif|webp|avif|svg\+xml|bmp|x-icon)[;,]/i;

const URL_PROPERTIES = ['href', 'xLinkHref', 'src'] as const;

/** The protocol lists above admit `data:` for every URL property; only an image may keep one. */
function restrictDataUrls(tree: Root): void {
  visit(tree, 'element', (node: Element) => {
    for (const key of URL_PROPERTIES) {
      const value = node.properties[key];

      if (typeof value !== 'string' || !/^\s*data:/i.test(value)) continue;
      const imageSlot = (node.tagName === 'img' && key === 'src') || (node.tagName === 'image' && key !== 'src');

      if (!imageSlot || !DATA_IMAGE.test(value.trim())) delete node.properties[key];
    }
  });
}

const sanitizer = unified()
  .use(rehypeRaw)
  .use(() => (tree: Root) => {
    const clean = sanitize(tree, PRINT_SANITIZE_SCHEMA) as Root;
    restrictDataUrls(clean);

    return clean;
  })
  .use(rehypeStringify);

/** Parses `html` as body content and returns it with nothing executable left. */
export async function sanitizePrintHtml(html: string): Promise<string> {
  const tree = await sanitizer.run({ type: 'root', children: [{ type: 'raw', value: html }] } as Root);

  return sanitizer.stringify(tree as Root);
}

/**
 * The response policy of both print routes (AF21 PR3). The document needs
 * inline styles, inlined (data:) images and fonts, and nothing else; with
 * EXPORT_ALLOW_REMOTE_ASSETS=1 its images may come from other hosts, as in
 * the PDF path. `frame-ancestors 'self'` lets the app frame a preview.
 */
export function printContentSecurityPolicy(allowRemoteImages: boolean): string {
  return [
    "default-src 'none'",
    "script-src 'none'",
    `img-src data:${allowRemoteImages ? ' https: http:' : ''}`,
    "style-src 'unsafe-inline'",
    'font-src data:',
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'self'",
  ].join('; ');
}
