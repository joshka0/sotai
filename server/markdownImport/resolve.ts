/**
 * Which imported file a link names. The source-path map decides, never a
 * title: relative targets resolve from the source document's folder inside the
 * selected input, and wikilinks use the existing shortest-path order, except
 * that a tie between two candidates is reported as ambiguous instead of being
 * decided by iteration order. A target outside the input never resolves.
 */
import * as path from 'node:path';
import { destinationPath, type ManifestEntry } from './manifest.js';

export type Resolution =
  | { kind: 'page'; entry: ManifestEntry }
  | { kind: 'attachment'; entry: ManifestEntry }
  | { kind: 'missing' }
  | { kind: 'ambiguous' }
  | { kind: 'outside' };

export class SourceIndex {
  private readonly exact = new Map<string, ManifestEntry>();
  private readonly folded = new Map<string, ManifestEntry[]>();

  constructor(readonly entries: readonly ManifestEntry[]) {
    for (const entry of entries) {
      this.exact.set(entry.path, entry);
      const key = destinationPath(entry.path).toLowerCase();
      this.folded.set(key, [...(this.folded.get(key) ?? []), entry]);
    }
  }

  private lookup(candidate: string): ManifestEntry | 'ambiguous' | undefined {
    const hit = this.exact.get(candidate);

    if (hit) return hit;
    const folded = this.folded.get(destinationPath(candidate).toLowerCase()) ?? [];

    return folded.length === 1 ? folded[0] : folded.length > 1 ? 'ambiguous' : undefined;
  }

  private answer(found: ManifestEntry | 'ambiguous' | undefined): Resolution {
    if (found === 'ambiguous') return { kind: 'ambiguous' };

    if (!found || found.role === 'reserved' || found.role === 'unsupported') return { kind: 'missing' };

    return { kind: found.role === 'page' ? 'page' : 'attachment', entry: found };
  }

  /** A relative Markdown or HTML target, already decoded once, from the folder `dir`. */
  relative(dir: string, target: string): Resolution {
    const joined = path.posix.normalize(path.posix.join(dir || '.', target));

    if (joined === '..' || joined.startsWith('../') || path.posix.isAbsolute(joined)) return { kind: 'outside' };

    return this.answer(this.lookup(joined));
  }

  /** A wikilink path: relative, then from the input root, then the unique shortest-path suffix match. */
  wikilink(dir: string, linkPath: string): Resolution {
    const names = /\.[a-z0-9]+$/i.test(linkPath) ? [linkPath] : [`${linkPath}.md`, linkPath];
    const explicit = linkPath.startsWith('./') || linkPath.startsWith('../');

    for (const name of names) {
      const relative = this.relative(dir, name);

      if (relative.kind !== 'missing') return relative;

      if (explicit) continue;
      const rooted = path.posix.normalize(name);

      if (rooted.startsWith('../')) return { kind: 'outside' };
      const fromRoot = this.answer(this.lookup(rooted));

      if (fromRoot.kind !== 'missing') return fromRoot;
      const wanted = rooted.toLowerCase();

      const candidates = this.entries.filter((entry) => {
        const lower = destinationPath(entry.path).toLowerCase();

        return entry.role !== 'reserved' && entry.role !== 'unsupported' && (lower === destinationPath(wanted) || lower.endsWith(`/${destinationPath(wanted)}`));
      });

      if (candidates.length > 1) return { kind: 'ambiguous' };

      if (candidates.length === 1) return this.answer(candidates[0]);
    }

    return { kind: 'missing' };
  }
}

/** The link target from the destination of `from` to the destination of `to`; both keep their source-relative shape. */
export function relativeDestination(from: string, to: string): string {
  const rel = path.posix.relative(path.posix.dirname(destinationPath(from)), destinationPath(to));

  return rel || path.posix.basename(destinationPath(to));
}

/** A Markdown link destination: bare when it can be, else in angle brackets. */
export function formatTarget(target: string): string {
  return /[\s()<>]/.test(target) ? `<${target.replace(/[<>]/g, (c) => encodeURIComponent(c))}>` : target;
}

/** Visible text that cannot open a link or a code span. */
export function label(text: string): string {
  return text.replace(/[\\[\]]/g, '\\$&').replace(/\r?\n/g, ' ');
}

/** `text` as an inline code span, with a fence longer than any backtick run inside. */
export function codeSpan(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);

  return longest > 0 ? `${fence} ${text} ${fence}` : `${fence}${text}${fence}`;
}
