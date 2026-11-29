#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as Schema from "effect/Schema";

const baselinePath = "oxlint-baseline.json";
const args = process.argv.slice(2);
const usage = "Usage: node tools/oxlint/baseline.mjs [--init | --update | --add-rule <id> ...]";
const refuse = (message) => {
  console.error(message);
  process.exit(1);
};

let mode = "check";
const requested = new Set();

for (let index = 0; index < args.length; index++) {
  const arg = args[index];

  if (arg === "--add-rule") {
    if (mode !== "check" && mode !== "add") refuse(usage);
    const rule = args[++index];

    if (!rule || rule.startsWith("--") || requested.has(rule)) refuse(usage);
    requested.add(rule);
    mode = "add";
  } else if ((arg === "--init" || arg === "--update") && mode === "check") {
    mode = arg.slice(2);
  } else {
    refuse(usage);
  }
}

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
const Envelope = Schema.Struct({
  admittedRules: Schema.Array(Schema.String),
  counts: Schema.Record(Schema.String, Count),
});
const ruleOf = (key) => {
  const code = key.slice(key.lastIndexOf(" ") + 1);
  const match = /^([^()]+)\(([^()]+)\)$/u.exec(code);

  if (match === null) refuse(`Invalid diagnostic code in baseline entry: ${key}`);

  return `${match[1]}/${match[2]}`;
};

const exists = existsSync(baselinePath);

if (mode === "init" && exists) refuse(`${baselinePath} already exists. Initialization cannot overwrite it.`);
if (mode !== "init" && !exists) refuse(`${baselinePath} is missing. Create its first envelope with --init.`);

const baseline = exists
  ? Schema.decodeUnknownSync(Envelope)(JSON.parse(readFileSync(baselinePath, "utf8")))
  : { admittedRules: [], counts: {} };
const admitted = new Set(baseline.admittedRules);

if (admitted.size !== baseline.admittedRules.length) refuse("Duplicate admitted rule IDs in the baseline.");
for (const key of Object.keys(baseline.counts)) {
  if (!admitted.has(ruleOf(key))) refuse(`Baseline entry has no admitted rule: ${key}`);
}

const oxlintPath = resolve("node_modules/.bin/oxlint");
const oxlint = (flags, cwd = process.cwd(), json = true) => {
  const run = spawnSync(oxlintPath, flags, { cwd, encoding: "utf8", maxBuffer: 1 << 30 });

  const findingsStatus = flags[0] === "--format=json" && run.status === 1;

  if (run.error || run.signal || (run.status !== 0 && !findingsStatus)) {
    console.error(run.error?.message ?? run.stderr ?? run.stdout);
    process.exit(run.status ?? 2);
  }

  return json ? JSON.parse(run.stdout) : run.stdout;
};
const report = Schema.decodeUnknownSync(Schema.Struct({
  diagnostics: Schema.Array(Schema.Struct({
    filename: Schema.String,
    code: Schema.String,
    message: Schema.String,
    labels: Schema.optional(Schema.Array(Schema.Struct({ span: Schema.optional(Schema.Struct({ line: Schema.optional(Schema.Int) })) }))),
  })),
}))(oxlint(["--format=json"]));
const current = {};

for (const diagnostic of report.diagnostics) {
  const key = `${diagnostic.filename} ${diagnostic.code}`;
  ruleOf(key);
  current[key] = (current[key] ?? 0) + 1;
}

const enabledRules = async () => {
  const Settings = Schema.Record(Schema.String, Schema.Unknown);
  const RuleConfig = Schema.Struct({
    plugins: Schema.optional(Schema.NullOr(Schema.Array(Schema.String))),
    rules: Schema.optional(Settings),
  });
  const Config = Schema.Struct({
    ...RuleConfig.fields,
    overrides: Schema.optional(Schema.Array(RuleConfig)),
    extends: Schema.optional(Schema.Array(Schema.Unknown)),
  });
  const registry = Schema.decodeUnknownSync(Schema.Array(Schema.Struct({ scope: Schema.String, value: Schema.String })))(oxlint(["--rules", "--format=json"]));
  const enabled = new Set();
  const root = process.cwd();
  const names = [".oxlintrc.json", ".oxlintrc.jsonc", "oxlint.config.ts", "oxlint.config.mts"];
  const directoryConfigs = new Map();
  const nearestConfig = (directory) => {
    if (directoryConfigs.has(directory)) return directoryConfigs.get(directory);
    const path = names.map((name) => join(directory, name)).find(existsSync);
    const parent = dirname(directory);
    const found = path ?? (directory === root || parent === directory ? null : nearestConfig(parent));
    directoryConfigs.set(directory, found);
    return found;
  };
  const files = oxlint(["--debug", "files"], root, false).split("\n").filter((file) => file.length > 0);
  const configs = new Set();

  for (const file of files) {
    const absolute = resolve(file);
    if (!existsSync(absolute)) refuse(`Oxlint listed a missing file: ${file}`);
    configs.add(nearestConfig(dirname(absolute)));
  }

  const addSettings = (settings, plugins, customOnly = false) => {
    for (const [id, value] of Object.entries(settings ?? {})) {
      const severity = Array.isArray(value) ? value[0] : value;
      if (severity === "off" || severity === "allow" || severity === 0) continue;
      if (!["warn", "error", "deny", 1, 2].includes(severity)) refuse(`Invalid severity for ${id}.`);
      let qualified = id;
      if (!id.includes("/")) {
        if (customOnly) {
          const matches = registry.filter((rule) => rule.value === id && plugins.has(rule.scope));
          if (matches.length !== 1) refuse(`Use a qualified plugin/rule ID for ${id}.`);
          qualified = `${matches[0].scope}/${id}`;
        } else {
          qualified = `eslint/${id}`;
        }
      }
      if (customOnly && registry.some((rule) => `${rule.scope}/${rule.value}` === qualified)) continue;
      enabled.add(qualified);
    }
  };
  const exportedConfig = (value) => {
    const config = Schema.decodeUnknownSync(Config)(value);
    const inherited = (config.extends ?? []).map(exportedConfig);
    return {
      rules: Object.assign({}, ...inherited.map((base) => base.rules), config.rules),
      overrides: inherited.flatMap((base) => base.overrides).concat(config.overrides ?? []),
    };
  };

  for (const path of configs) {
    const cwd = path === null ? root : dirname(path);
    const native = Schema.decodeUnknownSync(Config)(oxlint(["--print-config"], cwd));
    const plugins = new Set(["eslint"].concat(native.plugins ?? []));
    addSettings(native.rules, plugins);
    for (const override of native.overrides ?? []) {
      addSettings(override.rules, new Set([...plugins].concat(override.plugins ?? [])));
    }
    if (path?.endsWith(".ts") || path?.endsWith(".mts")) {
      const config = exportedConfig((await import(pathToFileURL(path).href)).default);
      addSettings(config.rules, plugins, true);
      for (const override of config.overrides) addSettings(override.rules, new Set([...plugins].concat(override.plugins ?? [])), true);
    }
  }

  return enabled;
};
const writeBaseline = (rules, counts) => {
  const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
  const envelope = { admittedRules: [...rules].sort(), counts: sorted };
  const temporary = `${baselinePath}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(envelope, null, 1)}\n`, { flag: "wx" });
  renameSync(temporary, baselinePath);
  console.log(`${baselinePath}: ${Object.values(counts).reduce((total, count) => total + count, 0)} findings; ${rules.size} admitted rules`);
};

if (mode === "init") {
  const enabled = await enabledRules();

  for (const key of Object.keys(current)) {
    if (!enabled.has(ruleOf(key))) refuse(`Finding has no enabled config rule: ${key}`);
  }
  writeBaseline(enabled, current);
  process.exit(0);
}

if (mode === "add") {
  const enabled = await enabledRules();

  for (const rule of requested) {
    if (!enabled.has(rule)) refuse(`Rule is not enabled in oxlint.config.ts: ${rule}`);
    if (admitted.has(rule) || Object.keys(baseline.counts).some((key) => ruleOf(key) === rule)) {
      refuse(`Rule was already admitted: ${rule}. Existing rules may only ratchet down.`);
    }
  }

  for (const key of new Set([...Object.keys(baseline.counts), ...Object.keys(current)])) {
    if (!requested.has(ruleOf(key)) && (current[key] ?? 0) !== (baseline.counts[key] ?? 0)) {
      refuse(`Unselected baseline entry changed: ${key}. Resolve it before admitting rules.`);
    }
  }
  const additions = Object.fromEntries(Object.entries(current).filter(([key]) => requested.has(ruleOf(key))));
  writeBaseline(new Set([...admitted, ...requested]), { ...baseline.counts, ...additions });
  process.exit(0);
}

const added = [];
const removed = [];

for (const key of new Set([...Object.keys(baseline.counts), ...Object.keys(current)])) {
  const was = baseline.counts[key] ?? 0;
  const now = current[key] ?? 0;

  if (now > was) added.push(`${key}: ${was} -> ${now}`);
  if (now < was) removed.push(`${key}: ${was} -> ${now}`);
}

if (added.length > 0) {
  const keys = new Set(added.map((line) => line.slice(0, line.lastIndexOf(":"))));

  for (const diagnostic of report.diagnostics.filter((finding) => keys.has(`${finding.filename} ${finding.code}`))) {
    const line = diagnostic.labels?.[0]?.span?.line ?? "?";
    console.error(`${diagnostic.filename}:${line} ${diagnostic.code} ${diagnostic.message}`);
  }
  console.error(`New oxlint findings above ${baselinePath}:\n  ${added.join("\n  ")}`);
  console.error("Fix existing rules. Admit newly enabled rules once with --add-rule <plugin/rule>.");
  process.exit(1);
}

if (mode === "update") {
  writeBaseline(admitted, current);
  process.exit(0);
}

if (removed.length > 0) {
  refuse(`Findings fixed; run node tools/oxlint/baseline.mjs --update:\n  ${removed.join("\n  ")}`);
}

console.log(`oxlint: no findings beyond ${baselinePath} (${report.diagnostics.length} baselined)`);
