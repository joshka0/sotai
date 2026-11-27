import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseSync, Visitor, type Argument, type Expression, type Function as FunctionNode, type PropertyKey } from 'oxc-parser';

const source = process.argv[2];
if (!source || !/^[a-f0-9]{8,40}$/.test(source)) throw new Error('Pass the reviewed product commit');
const files = execFileSync('git', ['ls-tree', '-r', '--name-only', source, '--', 'web/src'], { encoding: 'utf8' }).trim().split('\n').filter(name => /\.tsx?$/.test(name));
const writes: { file: string; line: number; transport: string; method: string }[] = [];
const sockets: { file: string; line: number; transport: string; admission: string; fixtureOnly: boolean }[] = [];
const nameOf = (node: PropertyKey | undefined): string | undefined => node?.type === 'Identifier' ? node.name : node?.type === 'Literal' && typeof node.value === 'string' ? node.value : undefined;
function field(node: Argument | undefined, name: string): Expression | undefined {
  if (node?.type !== 'ObjectExpression' || node.properties.some(property => property.type === 'SpreadElement')) return;
  for (let index = node.properties.length - 1; index >= 0; index--) {
    const property = node.properties[index];
    if (property?.type === 'Property' && !property.computed && nameOf(property.key) === name) return property.value;
  }
}
const calls = (node: Argument | undefined, name: string): boolean => node?.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === name;
for (const file of files) {
  const code = execFileSync('git', ['show', `${source}:${file}`], { encoding: 'utf8' });
  const result = parseSync(file, code); if (result.errors.length) throw new Error(`Cannot audit ${file}`);
  const fixtureOnly = /\.(test|steps|fixture)\.tsx?$/.test(file);
  const providers = new Set<string>(); const principalProviders = new Set<string>(); const namespaces = new Set<string>();
  const declarations = new Set<string>(); const queryKeys = new Set<string>();
  const capturedUrls = new Set<string>(); const functions: FunctionNode[] = [];
  let capturedParameter: string | undefined; let builderSetsQuery = false; let builderUsesEvents = false;
  new Visitor({
    ImportDeclaration(node) {
      for (const specifier of node.specifiers) {
        if (node.source.value === 'y-websocket') {
          if (specifier.type === 'ImportNamespaceSpecifier') namespaces.add(specifier.local.name);
          if (specifier.type === 'ImportSpecifier' && nameOf(specifier.imported) === 'WebsocketProvider') providers.add(specifier.local.name);
        }
        if (specifier.type !== 'ImportSpecifier') continue;
        const imported = nameOf(specifier.imported);
        if (node.source.value.endsWith('/PrincipalWebsocketProvider') && imported === 'PrincipalWebsocketProvider') principalProviders.add(specifier.local.name);
        if (node.source.value === '@shared/expectedPrincipal') {
          if (imported === 'principalDeclaration') declarations.add(specifier.local.name);
          if (imported === 'EXPECTED_PRINCIPAL_QUERY') queryKeys.add(specifier.local.name);
        }
      }
    },
    FunctionDeclaration(node) {
      functions.push(node);
      if (node.id?.name === 'notificationsSocketUrl') for (const parameter of node.params) {
        if (parameter.type === 'AssignmentPattern' && parameter.left.type === 'Identifier' && calls(parameter.right, 'capturePrincipal')) capturedParameter = parameter.left.name;
      }
    },
    'FunctionDeclaration:exit'() { functions.pop(); },
    VariableDeclarator(node) {
      if (node.id.type !== 'Identifier' || node.init?.type !== 'CallExpression' || !calls(node.init, 'notificationsSocketUrl')) return;
      const principal = node.init.arguments[0];
      if (!principal || calls(principal, 'capturePrincipal')) capturedUrls.add(node.id.name);
    },
    NewExpression(node) {
      if (functions.at(-1)?.id?.name !== 'notificationsSocketUrl' || node.callee.type !== 'Identifier' || node.callee.name !== 'URL') return;
      const address = node.arguments[0];
      builderUsesEvents = address?.type === 'TemplateLiteral' && address.quasis.at(-1)?.value.cooked?.endsWith('/events') === true;
    },
    CallExpression(node) {
      if (functions.at(-1)?.id?.name === 'notificationsSocketUrl' && node.callee.type === 'MemberExpression' && !node.callee.computed && nameOf(node.callee.property) === 'set') {
        const [key, value] = node.arguments;
        builderSetsQuery = key?.type === 'Identifier' && key.name === 'EXPECTED_PRINCIPAL_QUERY' && value?.type === 'Identifier' && value.name === capturedParameter;
      }
      if (fixtureOnly) return;
      let name: string | undefined;
      if (node.callee.type === 'Identifier') name = node.callee.name;
      if (node.callee.type === 'MemberExpression' && !node.callee.computed && nameOf(node.callee.property) === 'fetch') name = 'fetch';
      if (!name || !['fetch', 'fetchOnce', 'principalFetch'].includes(name)) return;
      const init = node.arguments[1]; let method = 'GET';
      if (init && init.type !== 'ObjectExpression') method = 'dynamic';
      if (init?.type === 'ObjectExpression') for (const property of init.properties) {
        if (property.type === 'SpreadElement') { method = 'dynamic'; continue; }
        if (nameOf(property.key) === 'method') method = property.value.type === 'Literal' && typeof property.value.value === 'string' ? property.value.value.toUpperCase() : 'dynamic';
      }
      if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) writes.push({ file, line: code.slice(0, node.start).split('\n').length, transport: name, method });
    },
  }).visit(result.program);
  new Visitor({
    FunctionDeclaration(node) { functions.push(node); },
    'FunctionDeclaration:exit'() { functions.pop(); },
    NewExpression(node) {
      let transport: string | undefined;
      if (node.callee.type === 'Identifier') {
        if (providers.has(node.callee.name)) transport = 'WebsocketProvider';
        if (principalProviders.has(node.callee.name)) transport = 'PrincipalWebsocketProvider';
        if (node.callee.name === 'WebSocket') transport = 'WebSocket';
      }
      if (node.callee.type === 'MemberExpression' && !node.callee.computed && node.callee.object.type === 'Identifier') {
        if (namespaces.has(node.callee.object.name) && nameOf(node.callee.property) === 'WebsocketProvider') transport = 'WebsocketProvider';
        if (['window', 'globalThis'].includes(node.callee.object.name) && nameOf(node.callee.property) === 'WebSocket') transport = 'WebSocket';
      }
      if (!transport) return;
      let admission = transport === 'PrincipalWebsocketProvider' ? 'principal provider' : 'bypass';
      if (transport === 'WebsocketProvider') {
        const options = node.arguments[3]; const params = field(options, 'params');
        const connect = field(options, 'connect'); const broadcast = field(options, 'disableBc');
        if (params?.type === 'ObjectExpression' && params.properties.length === 1 && connect?.type === 'Literal' && connect.value === false && broadcast?.type === 'Literal' && broadcast.value === true) {
          const parameter = params.properties[0];
          if (parameter?.type === 'Property' && parameter.computed && parameter.key.type === 'Identifier' && queryKeys.has(parameter.key.name) && parameter.value.type === 'CallExpression' && parameter.value.callee.type === 'Identifier' && declarations.has(parameter.value.callee.name)) {
            const owner = parameter.value.arguments[0];
            if (owner?.type === 'Identifier' && functions.some(fn => fn.params.some(param => param.type === 'Identifier' && param.name === owner.name))) admission = 'captured owner; disconnected retirement flush; broadcasts disabled';
          }
        }
      }
      if (transport === 'WebSocket' && file === 'web/src/app/notifications/socket.ts' && capturedParameter !== undefined && builderSetsQuery && builderUsesEvents && node.arguments[0]?.type === 'Identifier' && capturedUrls.has(node.arguments[0].name)) admission = 'events boundary; captured principal URL';
      if (fixtureOnly) admission = 'test fixture; excluded from runtime gate';
      sockets.push({ file, line: code.slice(0, node.start).split('\n').length, transport, admission, fixtureOnly });
    },
  }).visit(result.program);
}
const fetchViolations = writes.filter(row => row.transport === 'fetch' && row.file !== 'web/src/app/principalFetch.ts');
const socketViolations = sockets.filter(row => row.admission === 'bypass');
const folder = path.resolve('artifacts/expected-principal-tests'); fs.mkdirSync(folder, { recursive: true });
fs.writeFileSync(path.join(folder, 'fetch-audit.json'), JSON.stringify({ source, writeCandidates: writes, violations: fetchViolations, socketConstructions: sockets, socketViolations }, null, 2) + '\n');
console.log(`${writes.length} write/dynamic calls; ${fetchViolations.length} direct-fetch bypasses; ${sockets.length} socket constructions; ${socketViolations.length} socket bypasses`);
// Known bypasses, each tied to the issue that decides it. Keys are file and transport, not lines, so an edit
// elsewhere in the file keeps its entry. A new bypass fails; so does an entry that no longer matches.
const baseline: Record<string, { count: number; issue: string }> = JSON.parse(fs.readFileSync(new URL('./audit-baseline.json', import.meta.url), 'utf8'));
const found = new Map<string, { count: number; rows: string[] }>();

for (const row of [...fetchViolations, ...socketViolations]) {
  const key = `${row.file} ${row.transport}`;
  const entry = found.get(key) ?? { count: 0, rows: [] };

  entry.count += 1;
  entry.rows.push(`${row.file}:${row.line}`);
  found.set(key, entry);
}

const unlisted = [...found].filter(([key, entry]) => entry.count > (baseline[key]?.count ?? 0));
const stale = Object.entries(baseline).filter(([key, entry]) => (found.get(key)?.count ?? 0) < entry.count);

for (const [key, entry] of found) {
  if (baseline[key]) console.log(`baselined ${key} (${entry.rows.join(', ')}): ${baseline[key].issue}`);
}

if (unlisted.length || stale.length) {
  for (const [, entry] of unlisted) for (const row of entry.rows) console.error(`bypass ${row}`);
  for (const [key] of stale) console.error(`stale baseline entry ${key}: remove it from audit-baseline.json`);
  process.exit(1);
}
