/**
 * Converts one imported Markdown page (layer 3 and 4). Targets come from the
 * existing parser: link, image and definition nodes and HTML nodes of the mdast,
 * and wikilinks outside code; code spans and fences are never touched. Page
 * links keep their relative shape, because the import keeps the source tree;
 * attachments are uploaded once per source file and linked by their asset URL.
 * A target that cannot be resolved inside the input stays visible as code.
 */
import * as path from 'node:path';
import type { Nodes, Root } from 'mdast';
import { ATTACHMENT_MAX_BYTES, type UploadAssetResponse } from '../../shared/contracts.js';
import { slugifyHeading } from '../../shared/headingSlug.js';
import { codeRanges, maskRanges } from '../markdownAst.js';
import { classifyForServing } from '../safeServe.js';
import { findWikilinks } from '../wikilinks.js';
import { sha256Hex } from '../assetPublish.js';
import { destinationPath, type ManifestEntry } from './manifest.js';
import { parseOffThread } from './parse.js';
import { codeSpan, formatTarget, label, relativeDestination, type SourceIndex } from './resolve.js';
import { PageFailure, readPageText } from './text.js';

/** An attachment a page needs: a source file of the input, or the bytes of an image data URL. */
export interface AttachmentNeed {
  key: string;
  name: string;
  bytes: Buffer;
  source?: string;
}

type Assets = (key: string) => UploadAssetResponse;

interface Edit {
  from: number;
  to: number;
  text: (assets: Assets) => string;
}

/** A URL path as an HTML attribute value: characters that could end or escape the attribute are percent-encoded. */
const htmlUrl = (url: string) => url.replace(/["'<>&`\s]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);

export interface PagePlan {
  source: string;
  title: string;
  frontMatter?: string;
  cover?: string;
  needs: Map<string, AttachmentNeed>;
  /** Source paths of the pages this page links to. */
  pageTargets: Set<string>;
  warnings: string[];
  render: (assets: Assets) => string;
}

const SAFE_SCHEMES = /^(?:https?|mailto):/i;

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

const DATA_IMAGE = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)?(?:;[a-z0-9=._+-]+)*;base64,([A-Za-z0-9+/]+={0,2})$/i;

function textOf(node: Nodes): string {
  if ('value' in node && typeof node.value === 'string') return node.value;

  return 'children' in node ? (node.children as Nodes[]).map(textOf).join('') : '';
}

function walk(node: Nodes, visit: (node: Nodes) => void): void {
  visit(node);

  if ('children' in node) for (const child of node.children as Nodes[]) walk(child, visit);
}

/** The destination token of an inline link or image source slice: [start, end) inside the slice. */
function destination(slice: string, after: string): [number, number] | null {
  const open = slice.lastIndexOf(after);

  if (open < 0) return null;
  let at = open + after.length;

  while (at < slice.length && /\s/.test(slice[at])) at++;

  if (slice[at] === '<') {
    const close = slice.indexOf('>', at);

    return close < 0 ? null : [at, close + 1];
  }

  let end = at,
    depth = 0;

  while (end < slice.length && !/\s/.test(slice[end])) {
    if (slice[end] === '(') depth++;

    if (slice[end] === ')') {
      if (depth === 0) break;
      depth--;
    }

    end++;
  }

  return end > at ? [at, end] : null;
}

/**
 * Plans one page. The whole body is parsed in a worker thread, so no parse
 * step holds the event loop; an aborted `deadline` stops it with its reason.
 */
export async function planPage(entry: ManifestEntry, index: SourceIndex, deadline: AbortSignal): Promise<PagePlan> {
  const text = readPageText(entry.bytes);
  const body = text.body;
  const dir = path.posix.dirname(entry.path) === '.' ? '' : path.posix.dirname(entry.path);
  const tree: Root = await parseOffThread(body, deadline);
  const h1 = tree.children.find((node) => node.type === 'heading' && node.depth === 1);
  const stem = path.posix.basename(entry.path).replace(/\.(?:md|markdown)$/i, '');
  const title = (h1 ? textOf(h1).trim() : '') || (typeof text.data.title === 'string' && text.data.title.trim() ? text.data.title.trim() : stem);
  const warnings = text.warnings.slice();
  const needs = new Map<string, AttachmentNeed>();
  const pageTargets = new Set<string>();
  const edits: Edit[] = [];
  let missingRequired = false;
  const warn = (message: string) => warnings.push(message);

  const needFile = (target: ManifestEntry): string => {
    needs.set(target.path, { key: target.path, name: path.posix.basename(target.path), bytes: target.bytes, source: target.path });

    return target.path;
  };

  const needData = (url: string): string | null => {
    const match = DATA_IMAGE.exec(url);

    if (!match || match[2].length > Math.ceil(ATTACHMENT_MAX_BYTES / 3) * 4) return null;
    const bytes = Buffer.from(match[2], 'base64');
    const policy = classifyForServing('image', bytes);

    if (!policy.inline || !policy.contentType.startsWith('image/')) return null;
    const key = `data:${sha256Hex(bytes)}`;
    needs.set(key, { key, name: `image.${policy.contentType.split('/')[1].replace(/[^a-z0-9]/g, '')}`, bytes });

    return key;
  };

  /**
   * What a destination becomes: unchanged, a new target (page or asset), or
   * removed: the caller keeps the visible label, and shows an unresolved local
   * target as code. `image` marks an image source, which the page needs. A
   * target is a raw URL; the caller formats it for Markdown or HTML.
   */
  type Outcome = { keep: true } | { target: (assets: Assets) => string } | { remove: string | null };

  const resolveUrl = (raw: string, image: boolean): Outcome => {
    const url = raw.trim();

    if (url === '' || url.startsWith('#') || url.startsWith('//') || SAFE_SCHEMES.test(url)) return { keep: true };

    if (/^data:/i.test(url)) {
      const key = image ? needData(url) : null;

      if (key) return { target: (assets) => assets(key).url };
      warn('a data URL was removed');

      return { remove: null };
    }

    if (SCHEME.test(url)) {
      warn('a link with an unsafe scheme was removed');

      return { remove: null };
    }

    if (url.startsWith('/')) {
      warn('a link outside the imported folder was left unresolved');

      return { remove: url };
    }

    const [withoutFragment, fragment = ''] = url.split(/#(.*)/s);
    const [pathPart, query] = withoutFragment.split(/\?(.*)/s);

    if (query !== undefined) warn('a query in a local link was removed');
    let decoded: string;

    try {
      decoded = decodeURIComponent(pathPart);
    } catch {
      decoded = pathPart;
    }

    const found = index.relative(dir, decoded);

    if (found.kind === 'page') {
      pageTargets.add(found.entry.path);

      if (destinationPath(found.entry.path) === found.entry.path && query === undefined) return { keep: true };

      return { target: () => relativeDestination(entry.path, found.entry.path) + (fragment ? `#${fragment}` : '') };
    }

    if (found.kind === 'attachment') {
      const key = needFile(found.entry);

      return { target: (assets) => assets(key).url };
    }

    if (image && found.kind !== 'outside') missingRequired = true;
    warn(found.kind === 'outside' ? 'a link outside the imported folder was left unresolved' : 'a local link target was not found');

    return { remove: decoded };
  };

  const slice = (node: Nodes) => [node.position!.start.offset!, node.position!.end.offset!] as const;
  // A definition that an image reference uses is an image source, like an inline image.
  const imageDefinitions = new Set<string>();
  walk(tree, (node) => {
    if (node.type === 'imageReference') imageDefinitions.add(node.identifier);
  });
  walk(tree, (node) => {
    if (!node.position) return;
    const [from, to] = slice(node);
    const source = body.slice(from, to);

    if (node.type === 'link' || node.type === 'image' || node.type === 'definition') {
      const marker = node.type === 'definition' ? ']:' : '](';
      const token = destination(source, marker);
      const outcome = resolveUrl(node.url, node.type === 'image' || (node.type === 'definition' && imageDefinitions.has(node.identifier)));

      if ('keep' in outcome) return;

      if ('target' in outcome && token) {
        const target = outcome.target;
        edits.push({ from: from + token[0], to: from + token[1], text: (assets) => formatTarget(target(assets)) });
      } else if ('remove' in outcome) {
        const visible = node.type === 'definition' ? '' : label(node.type === 'image' ? (node.alt ?? '') : textOf(node));
        const original = outcome.remove;
        edits.push({
          from,
          to,
          text: () =>
            node.type === 'definition'
              ? `[${label(node.label ?? node.identifier)}]: #`
              : `${visible}${visible && original ? ' ' : ''}${original ? codeSpan(original) : ''}`,
        });
      }
    } else if (node.type === 'html') {
      for (const match of source.matchAll(/\b(src|href|srcset)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi)) {
        const value = match[2] ?? match[3] ?? match[4] ?? '';
        const start = from + match.index! + match[0].length - value.length - (match[2] !== undefined || match[3] !== undefined ? 1 : 0);

        if (match[1].toLowerCase() === 'srcset') {
          if (!/^\s*https?:/i.test(value)) warn('an HTML srcset with local images was not imported');
          continue;
        }

        const outcome = resolveUrl(value, match[1].toLowerCase() === 'src');

        if ('target' in outcome) {
          const target = outcome.target;
          edits.push({ from: start, to: start + value.length, text: (assets) => htmlUrl(target(assets)) });
        } else if ('remove' in outcome) edits.push({ from: start, to: start + value.length, text: () => '#' });
      }

      if (/url\(\s*['"]?(?!https?:)/i.test(source)) warn('a CSS url() in HTML was not imported');
    }
  });

  for (const ref of findWikilinks(body, maskRanges(body, codeRanges(tree)))) {
    const [fragmentPart, ...aliasParts] = ref.rest.split(/\\?\|/);
    const alias = aliasParts.join('|').trim();
    let decoded: string;

    try {
      decoded = decodeURIComponent(ref.path);
    } catch {
      decoded = ref.path;
    }

    const found = decoded ? index.wikilink(dir, decoded) : { kind: 'keep' as const };

    if (found.kind === 'keep') continue;
    const fragment = fragmentPart.startsWith('#^') ? fragmentPart : fragmentPart.startsWith('#') ? `#${slugifyHeading(fragmentPart.slice(1))}` : '';

    if (found.kind === 'page') {
      pageTargets.add(found.entry.path);
      const target = relativeDestination(entry.path, found.entry.path);

      if (ref.embed) {
        const plain = target.replace(/\.md$/i, '');
        edits.push({ from: ref.start, to: ref.end, text: () => `![[${plain.startsWith('../') ? plain : `./${plain}`}${ref.rest}]]` });
      } else edits.push({ from: ref.start, to: ref.end, text: () => `[${label(alias || decoded)}](${formatTarget(target)}${fragment})` });
    } else if (found.kind === 'attachment') {
      const key = needFile(found.entry);
      edits.push({
        from: ref.start,
        to: ref.end,
        text: (assets) => {
          const asset = assets(key);

          return `${ref.embed && asset.insertion === 'image' ? '!' : ''}[${label(alias || path.posix.basename(decoded))}](${formatTarget(asset.url)})`;
        },
      });
    } else {
      if (ref.embed && /\.(?:png|jpe?g|gif|webp|svg|avif|bmp|heic)$/i.test(decoded) && found.kind !== 'outside') missingRequired = true;
      warn(found.kind === 'ambiguous' ? 'a wikilink matched several imported files and was left unresolved' : 'a wikilink target was not found');
      edits.push({ from: ref.start, to: ref.end, text: () => `${alias ? `${label(alias)} ` : ''}${codeSpan(decoded + fragmentPart)}` });
    }
  }

  if (missingRequired) throw new PageFailure('attachment_missing', 'a required image of the page is missing from the input');
  let cover: string | undefined;

  if (typeof text.data.cover === 'string' && text.data.cover && !SCHEME.test(text.data.cover) && !text.data.cover.startsWith('/')) {
    const found = index.relative(dir, text.data.cover);

    if (found.kind === 'attachment') cover = needFile(found.entry);
    else warn('the front matter cover was not found in the input');
  }

  // Edits never overlap: an edit inside an earlier one is dropped.
  edits.sort((a, b) => a.from - b.from);
  const kept: Edit[] = [];

  for (const edit of edits) if (!kept.length || edit.from >= kept[kept.length - 1].to) kept.push(edit);

  const render = (assets: Assets): string => {
    let out = body;

    for (const edit of [...kept].reverse()) out = out.slice(0, edit.from) + edit.text(assets) + out.slice(edit.to);

    return h1 ? out : `# ${title.replace(/\s+/g, ' ')}\n\n${out.replace(/^\n+/, '')}`;
  };

  return { source: entry.path, title, frontMatter: text.frontMatter, cover, needs, pageTargets, warnings, render };
}
