/**
 * One-off: give every existing space that has no home page the template home page (server/spaceHome.ts).
 *
 * A space has a home when it has a root `index.md` or a root `README.md`. A space that has one is never touched,
 * so the script is safe to run again: the second run writes nothing.
 *
 *   node --import tsx server/scripts/backfillSpaceHomes.ts --dry-run          list what it would write
 *   node --import tsx server/scripts/backfillSpaceHomes.ts                    write the pages
 *   node --import tsx server/scripts/backfillSpaceHomes.ts --space <slug>     one space only
 *
 * It reads DATABASE_URL (or .env) like the server. It writes each page as an administrator of that space, so the
 * authorization kernel decides: a space without an administrator is reported as failed and skipped.
 * Exit code: 0 when every space is done or skipped, 1 when a space failed, 2 on a usage or setup error.
 *
 * Remove this script when the backfill has run in every environment.
 */
import { pathToFileURL } from 'node:url';
import { loadEnv } from '../env.js';

export interface BackfillOptions {
  dryRun: boolean;
  /** Only this space. */
  space?: string;
}

export interface BackfillReport {
  /** Spaces that got (or, in a dry run, would get) a home page. */
  written: string[];
  /** Spaces that already had a home page. */
  skipped: string[];
  failed: { space: string; reason: string }[];
}

export async function backfillSpaceHomes(options: BackfillOptions, log: (line: string) => void): Promise<BackfillReport> {
  const [{ query }, users, { actorFor }, authorization, { seedSpaceHome, spaceHasHome }] = await Promise.all([
    import('../db/pool.js'),
    import('../auth/store.js'),
    import('../authorization/identity.js'),
    import('../authorization/store.js'),
    import('../spaceHome.js'),
  ]);

  const report: BackfillReport = { written: [], skipped: [], failed: [] };

  const spaces = await query<{ slug: string; name: string }>(
    options.space ? 'SELECT slug, name FROM spaces WHERE slug = $1' : 'SELECT slug, name FROM spaces ORDER BY slug',
    options.space ? [options.space] : [],
  );

  if (options.space && spaces.length === 0) throw new Error(`No space with the slug "${options.space}".`);

  for (const { slug, name } of spaces) {
    try {
      if (await spaceHasHome(slug)) {
        report.skipped.push(slug);
        continue;
      }

      if (options.dryRun) {
        log(`would write index.md in "${slug}" (title "${name}")`);
        report.written.push(slug);
        continue;
      }

      const adminId = Object.entries(await users.listMembersOf(slug)).find(([, role]) => role === 'admin')?.[0];

      if (!adminId) throw new Error('the space has no administrator to write as');
      const actor = await actorFor({ id: adminId });
      const written = await authorization.transaction(() => seedSpaceHome(actor, slug, name));

      if (written) {
        log(`wrote index.md in "${slug}" (title "${name}")`);
        report.written.push(slug);
      } else {
        // A home appeared between the check and the lock (another writer). Nothing was written.
        report.skipped.push(slug);
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      log(`FAILED "${slug}": ${reason}`);
      report.failed.push({ space: slug, reason });
    }
  }

  return report;
}

function parseArgs(argv: string[]): BackfillOptions {
  const options: BackfillOptions = { dryRun: false };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--space' && argv[i + 1]) options.space = argv[++i];
    else throw new Error(`Unknown argument "${arg}". Usage: backfillSpaceHomes.ts [--dry-run] [--space <slug>]`);
  }

  return options;
}

async function main(): Promise<number> {
  let options: BackfillOptions;

  try {
    options = parseArgs(process.argv.slice(2));
    loadEnv();

    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set. Set it in the environment or in .env.');
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));

    return 2;
  }

  const { closePool } = await import('../db/pool.js');

  try {
    const report = await backfillSpaceHomes(options, (line) => console.log(line));
    console.log(`${options.dryRun ? 'dry run: ' : ''}${report.written.length} ${options.dryRun ? 'to write' : 'written'}, ${report.skipped.length} already have a home, ${report.failed.length} failed`);

    return report.failed.length > 0 ? 1 : 0;
  } finally {
    await closePool();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((code) => process.exit(code), (error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  });
}
