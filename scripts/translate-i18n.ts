/**
 * Translate the interface bundles with DeepSeek through OpenRouter.
 *
 *   gondr run -- npx tsx scripts/translate-i18n.ts [--lang de,fr] [--bundle removal] [--dry-run]
 *
 * For every `en.json` under web/src and server, and every target language, it translates only the strings that the
 * language's file lacks. A rerun with nothing missing makes no request, so new English keys are filled by running it
 * again. A string that is already written but fails the checks is translated again, so a new check is applied by one
 * rerun. A string that fails the checks in scripts/i18nChecks.pure.ts is retried once, then reported and not written.
 *
 * The key comes from `OPENROUTER_API_KEY` (`gondr find openrouter`). It is never printed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  batchUnits,
  buildBundle,
  checkBundleText,
  checkTranslation,
  identicalToEnglish,
  isOneExact,
  missingUnits,
  orderedCategories,
  parseReply,
  unitsOf,
  type Issue,
  type PluralCategory,
  type Unit,
  type UnitValue,
} from './i18nChecks.pure';

const MODEL = 'deepseek/deepseek-v4-pro';

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

/** Stop before the run passes this many US dollars (the owner's limit is 10 for the whole job). */
const MAX_COST_USD = 9;

const BATCH_MAX_CHARS = 6000;

const BATCH_MAX_UNITS = 60;

const PARALLEL_LANGUAGES = 5;

const GLOSSARY_MAX_TERMS = 80;

/** A request that takes longer is cut and retried like a network error. */
const REQUEST_TIMEOUT_MS = 300_000;

/** `name` goes into the prompt; `endonym` is the language's own name, written to `_language` in the app bundle. */
const LANGUAGES: Record<string, { name: string; endonym: string }> = {
  es: { name: 'Spanish', endonym: 'Español' },
  fr: { name: 'French', endonym: 'Français' },
  de: { name: 'German', endonym: 'Deutsch' },
  pt: { name: 'Brazilian Portuguese', endonym: 'Português' },
  it: { name: 'Italian', endonym: 'Italiano' },
  zh: { name: 'Simplified Chinese', endonym: '中文' },
  ja: { name: 'Japanese', endonym: '日本語' },
  ru: { name: 'Russian', endonym: 'Русский' },
  sv: { name: 'Swedish', endonym: 'Svenska' },
  et: { name: 'Estonian', endonym: 'Eesti' },
};

/** The terms the first batch of a language translates for the glossary, whatever its strings contain. */
const CORE_TERMS = [
  'page', 'space', 'folder', 'table', 'whiteboard', 'form', 'comment', 'share', 'invite', 'member', 'role', 'permission',
  'trash', 'restore', 'delete', 'search', 'settings', 'notification', 'tag', 'link', 'sign in', 'sign out', 'administrator',
  'workspace', 'template', 'task', 'revision history',
];

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const SYSTEM_PROMPT = (language: string): string =>
  [
    `You translate the interface of a team wiki from English into ${language}.`,
    'Keep the tone plain and direct, the way a good product speaks to colleagues. Do not add or drop meaning.',
    'Keep these unchanged: {{placeholders}}, $t(nested.keys), HTML tags, Markdown, URLs, text inside `backticks` (the backticks too), the literal formula.<name> syntax, keyboard key names (Ctrl, Shift, Enter), key names, and product names.',
    'The key of each string says where it appears: use it for context. Use the glossary terms consistently.',
    'Return JSON only, with no text around it.',
  ].join(' ');

// ---------- command line ----------

interface Options {
  languages: string[];
  bundleFilter: string | null;
  dryRun: boolean;
}

function parseArgs(argv: string[]): Options {
  const options: Options = { languages: Object.keys(LANGUAGES), bundleFilter: null, dryRun: false };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--lang' || arg === '--bundle') {
      const value = argv[++i];

      if (!value) throw new Error(`${arg} needs a value.`);

      if (arg === '--bundle') options.bundleFilter = value;
      else options.languages = value.split(',');
    } else throw new Error(`Unknown argument "${arg}". Use --lang <codes>, --bundle <text in the path>, --dry-run.`);
  }

  for (const code of options.languages) {
    if (!LANGUAGES[code]) throw new Error(`Unknown language "${code}". Known: ${Object.keys(LANGUAGES).join(', ')}.`);
  }

  return options;
}

// ---------- files ----------

function findEnglishBundles(): string[] {
  const found: string[] = [];

  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') walk(file);
      } else if (entry.name === 'en.json' && path.basename(dir) !== 'node_modules') found.push(file);
    }
  };

  walk(path.join(ROOT, 'web/src'));
  walk(path.join(ROOT, 'server'));

  return found.sort();
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`Cannot read ${path.relative(ROOT, file)} as JSON: ${(error as Error).message}`);
  }
}

const glossaryFile = (lang: string): string => path.join(ROOT, 'scripts/i18n-glossary', `${lang}.json`);

function loadGlossary(lang: string): Record<string, string> {
  return fs.existsSync(glossaryFile(lang)) ? (readJson(glossaryFile(lang)) as Record<string, string>) : {};
}

function saveGlossary(lang: string, glossary: Record<string, string>): void {
  fs.mkdirSync(path.dirname(glossaryFile(lang)), { recursive: true });
  fs.writeFileSync(glossaryFile(lang), `${JSON.stringify(glossary, null, 2)}\n`);
}

// ---------- the model ----------

interface Spend {
  cost: number;
  promptTokens: number;
  completionTokens: number;
  calls: number;
}

const spend: Spend = { cost: 0, promptTokens: 0, completionTokens: 0, calls: 0 };

function apiKey(): string {
  const key = process.env.OPENROUTER_API_KEY;

  if (!key) throw new Error('OPENROUTER_API_KEY is not set. Run this script through `gondr run -- npx tsx scripts/translate-i18n.ts` (see `gondr find openrouter`).');

  return key;
}

async function complete(system: string, user: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    if (spend.cost > MAX_COST_USD) throw new Error(`Spend limit reached: $${spend.cost.toFixed(2)} is over $${MAX_COST_USD}. Files already written stay; rerun to continue.`);
    let response: Response;

    try {
      response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey()}` },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          temperature: 0.2,
          max_tokens: 32000,
          response_format: { type: 'json_object' },
          reasoning: { enabled: false },
          usage: { include: true },
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      if (attempt >= 4) throw error;
      await sleep(2000 * attempt);
      continue;
    }

    if (response.status === 429 || response.status >= 500) {
      if (attempt >= 4) throw new Error(`OpenRouter answered ${response.status} four times.`);
      await sleep(2000 * attempt);
      continue;
    }

    // The body can echo the request, never the key, but keep it short anyway.
    if (!response.ok) throw new Error(`OpenRouter answered ${response.status}: ${(await response.text()).slice(0, 300)}`);

    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
    };

    spend.calls++;
    spend.promptTokens += body.usage?.prompt_tokens ?? 0;
    spend.completionTokens += body.usage?.completion_tokens ?? 0;
    spend.cost += body.usage?.cost ?? 0;
    const choice = body.choices?.[0];

    if (!choice?.message?.content) throw new Error('OpenRouter answered with no content.');

    if (choice.finish_reason === 'length') return '';

    return choice.message.content;
  }
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

interface Context {
  lang: string;
  categories: PluralCategory[];
  /** The "one" plural form is for the number 1 only, so it may leave out {{count}}. False for fr and pt (0, 1.5) and ru (21). */
  oneIsExact: boolean;
  glossary: Record<string, string>;
  wantCoreTerms: boolean;
}

/** Ask for one batch. Returns the valid translations, and the units that failed with why. */
async function translateBatch(
  context: Context,
  units: Unit[],
  problems: Map<string, string[]>,
): Promise<{ done: Map<string, UnitValue>; failed: Map<string, string[]> }> {
  const { name } = LANGUAGES[context.lang];
  const strings: Record<string, unknown> = {};

  for (const unit of units) strings[unit.id] = unit.value;

  const request = {
    language: name,
    pluralCategories: context.categories,
    ...(context.wantCoreTerms ? { coreTerms: CORE_TERMS } : {}),
    glossary: context.glossary,
    ...(problems.size > 0 ? { problemsInYourLastAnswer: Object.fromEntries(problems) } : {}),
    strings,
    reply:
      'Return {"translations": {<each id above>: translation}, "glossary": {<English term>: <translation>}}. ' +
      'A string translates to a string, a list to a list of the same length. An object with English plural forms translates to an object with exactly one string per category in pluralCategories (each form keeps {{count}} where the English form of that category does' + (context.oneIsExact ? '; the "one" form is used for exactly 1 only' : '; the "one" form also covers numbers such as 21, so it keeps {{count}} wherever the English "other" form does') + '). ' +
      'In "glossary" put the terms you chose for coreTerms (when given) and any other recurring term that is not in the glossary yet.',
  };

  const text = await complete(SYSTEM_PROMPT(name), JSON.stringify(request));
  const reply = parseReply(text);
  const done = new Map<string, UnitValue>();
  const failed = new Map<string, string[]>();

  if ('error' in reply) {
    for (const unit of units) failed.set(unit.id, [reply.error]);

    return { done, failed };
  }

  for (const [term, translation] of Object.entries(reply.glossary)) {
    if (Object.keys(context.glossary).length < GLOSSARY_MAX_TERMS || term in context.glossary) context.glossary[term] = translation;
  }

  context.wantCoreTerms = false;

  for (const unit of units) {
    const translated = reply.translations[unit.id];
    const issues: Issue[] = translated === undefined ? [{ id: unit.id, message: 'no translation returned' }] : checkTranslation(unit, translated, context.categories, context.oneIsExact);

    if (issues.length > 0) failed.set(unit.id, issues.map((issue) => `${issue.id}: ${issue.message}`));
    else done.set(unit.id, translated as UnitValue);
  }

  return { done, failed };
}

// ---------- one bundle, one language ----------

interface BundleReport {
  file: string;
  lang: string;
  missing: number;
  written: number;
  failed: Array<{ id: string; reasons: string[] }>;
  identical: string[];
}

async function translateBundle(englishFile: string, lang: string, context: Context, dryRun: boolean): Promise<BundleReport> {
  const english = readJson(englishFile);
  const targetFile = path.join(path.dirname(englishFile), `${lang}.json`);
  const rel = path.relative(ROOT, targetFile);
  const englishUnits = unitsOf(english);
  const have = fs.existsSync(targetFile) ? unitsOf(readJson(targetFile)) : [];
  const missing = missingUnits(englishUnits, have, context.categories, context.oneIsExact);
  const missingIds = new Set(missing.map((unit) => unit.id));
  const report: BundleReport = { file: rel, lang, missing: missing.length, written: 0, failed: [], identical: [] };

  if (missing.length === 0 || dryRun) return report;

  // A string that fails the checks is retranslated: it is not kept, so it cannot reach the written file.
  const translations = new Map<string, UnitValue>(have.filter((unit) => !missingIds.has(unit.id)).map((unit) => [unit.id, unit.value]));
  const mine = new Map<string, UnitValue>();
  // `_language` is the language's own name, not a translation.
  const todo: Unit[] = [];

  for (const unit of missing) {
    if (unit.id === '_language') mine.set(unit.id, LANGUAGES[lang].endonym);
    else todo.push(unit);
  }

  const failed = new Map<string, string[]>();

  for (const batch of batchUnits(todo, BATCH_MAX_CHARS, BATCH_MAX_UNITS)) {
    const result = await translateBatch(context, batch, new Map());

    for (const [id, value] of result.done) mine.set(id, value);

    for (const [id, reasons] of result.failed) failed.set(id, reasons);
  }

  // One retry for what failed, with the reasons.
  if (failed.size > 0) {
    const retry = todo.filter((unit) => failed.has(unit.id));
    const problems = new Map(failed);
    failed.clear();

    for (const batch of batchUnits(retry, BATCH_MAX_CHARS, BATCH_MAX_UNITS)) {
      const result = await translateBatch(context, batch, new Map(batch.map((unit) => [unit.id, problems.get(unit.id) ?? []])));

      for (const [id, value] of result.done) mine.set(id, value);

      for (const [id, reasons] of result.failed) failed.set(id, reasons);
    }
  }

  for (const [id, value] of mine) translations.set(id, value);
  const bundle = buildBundle(english, translations, context.categories);
  const text = `${JSON.stringify(bundle, null, 2)}\n`;
  fs.writeFileSync(targetFile, text);
  report.written = mine.size;
  report.failed = [...failed].map(([id, reasons]) => ({ id, reasons }));
  report.identical = identicalToEnglish(englishUnits, new Map(mine));

  // The written file must hold only strings that passed; whatever is wrong now is a missing key.
  const stray = checkBundleText(english, text, context.categories, context.oneIsExact).filter((issue) => issue.message !== 'missing');

  if (stray.length > 0) throw new Error(`${rel} fails the checks after writing: ${stray.map((issue) => `${issue.id} ${issue.message}`).join('; ')}`);

  return report;
}

// ---------- run ----------

async function translateLanguage(lang: string, bundles: string[], dryRun: boolean): Promise<BundleReport[]> {
  const categories = orderedCategories(new Intl.PluralRules(lang).resolvedOptions().pluralCategories);
  const glossary = loadGlossary(lang);
  const oneIsExact = isOneExact((n) => new Intl.PluralRules(lang).select(n));
  const context: Context = { lang, categories, oneIsExact, glossary, wantCoreTerms: Object.keys(glossary).length === 0 };
  const reports: BundleReport[] = [];

  for (const file of bundles) {
    const report = await translateBundle(file, lang, context, dryRun);
    reports.push(report);

    if (report.missing > 0) {
      console.log(`${lang} ${path.relative(ROOT, file).replace(/en\.json$/, '')}: ${dryRun ? 'would translate' : 'translated'} ${report.missing}, failed ${report.failed.length}, identical to English ${report.identical.length}`);
    }

    if (!dryRun && report.written > 0) saveGlossary(lang, context.glossary);
  }

  return reports;
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const bundles = findEnglishBundles().filter((file) => !options.bundleFilter || path.relative(ROOT, file).includes(options.bundleFilter));

  if (bundles.length === 0) throw new Error('No en.json bundle matches.');

  if (!options.dryRun) apiKey();
  console.log(`${bundles.length} English bundles, languages ${options.languages.join(' ')}${options.dryRun ? ' (dry run)' : ''}`);

  const queue = [...options.languages];
  const reports: BundleReport[] = [];

  const worker = async (): Promise<void> => {
    for (let lang = queue.shift(); lang; lang = queue.shift()) reports.push(...(await translateLanguage(lang, bundles, options.dryRun)));
  };

  await Promise.all(Array.from({ length: Math.min(PARALLEL_LANGUAGES, queue.length) }, worker));

  for (const lang of options.languages) {
    const mine = reports.filter((report) => report.lang === lang);
    const missing = mine.reduce((sum, report) => sum + report.missing, 0);
    const failed = mine.flatMap((report) => report.failed.map((item) => ({ file: report.file, ...item })));
    const identical = mine.reduce((sum, report) => sum + report.identical.length, 0);
    console.log(`${lang}: ${missing} units ${options.dryRun ? 'missing' : 'attempted'}, ${failed.length} failed, ${identical} identical to English`);

    for (const item of failed) console.log(`  FAILED ${item.file} ${item.id}: ${item.reasons.join(' | ')}`);
  }

  console.log(`spend: ${spend.calls} calls, ${spend.promptTokens} prompt tokens, ${spend.completionTokens} completion tokens, $${spend.cost.toFixed(4)}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  console.log(`spend so far: ${spend.calls} calls, $${spend.cost.toFixed(4)}`);
  process.exit(1);
});
