import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { parseSync, Visitor } from 'oxc-parser';

const repo = path.resolve(import.meta.dirname, '../..');

const area = path.join(repo, 'tla/expected-principal-writes');

const skill = fs.readFileSync(path.join(repo, '.claude/skills/verify-expected-principal-writes/SKILL.md'), 'utf8');

const rootFlag = process.argv.indexOf('--source-root');

const sourceRoot = rootFlag < 0 ? repo : path.resolve(process.argv[rootFlag + 1]);

const source = fs.readFileSync(path.join(sourceRoot, 'shared/expectedPrincipal.ts'), 'utf8');

const ast = parseSync('expectedPrincipal.ts', source);

if (ast.errors.length) throw new Error('Bound principal source does not parse');

const values: Record<string, string | number | boolean> = {};

new Visitor({ VariableDeclarator(declaration) {
  if (declaration.id.type !== 'Identifier' || declaration.init?.type !== 'Literal') return;
  const value = declaration.init.value;

  if (typeof value === 'string' || typeof value === 'number') values[declaration.id.name] = value;
} }).visit(ast.program);

const provider = parseSync('PrincipalWebsocketProvider.ts', fs.readFileSync(path.join(sourceRoot, 'web/src/app/PrincipalWebsocketProvider.ts'), 'utf8'));

if (provider.errors.length) throw new Error('Bound provider source does not parse');

let serverOnly: boolean | undefined;

new Visitor({ Property(node) {
  if (node.key.type === 'Identifier' && node.key.name === 'disableBc') {
    if (node.value.type !== 'Literal' || typeof node.value.value !== 'boolean') throw new Error('disableBc requires source review');
    serverOnly = node.value.value;
  }
} }).visit(provider.program);

function tree(name: string) {
  const parsed = parseSync(name, fs.readFileSync(path.join(sourceRoot, name), 'utf8'));

  if (parsed.errors.length) throw new Error(`Bound source does not parse: ${name}`);

  return parsed.program;
}

let metadataVersion: number | undefined, ownedStores: string[] | undefined;

new Visitor({ VariableDeclarator(node) {
  if (node.id.type !== 'Identifier') return;

  if (node.id.name === 'DB_VERSION' && node.init?.type === 'Literal' && typeof node.init.value === 'number') metadataVersion = node.init.value;

  if (node.id.name === 'OWNED_STORES' && node.init?.type === 'TSAsExpression' && node.init.expression.type === 'ArrayExpression') {
    ownedStores = node.init.expression.elements.flatMap(element => element?.type === 'Literal' && typeof element.value === 'string' ? [element.value] : []);
  }
} }).visit(tree('web/src/app/offline/db.ts'));

let tupleKey = false, namespacePrefix: string | undefined;

new Visitor({ FunctionDeclaration(node) {
  if (node.id?.name !== 'ownerKey') return;
  const returned = node.body?.body.find(statement => statement.type === 'ReturnStatement')?.argument;
  tupleKey = returned?.type === 'CallExpression' && returned.callee.type === 'MemberExpression'
    && returned.callee.object.type === 'Identifier' && returned.callee.object.name === 'JSON'
    && returned.callee.property.type === 'Identifier' && returned.callee.property.name === 'stringify'
    && returned.arguments[0]?.type === 'ArrayExpression' && returned.arguments[0].elements.length === 2;
} }).visit(tree('web/src/app/offline/ownership.ts'));

new Visitor({ FunctionDeclaration(node) {
  if (node.id?.name !== 'yPersistName') return;
  const returned = node.body?.body.find(statement => statement.type === 'ReturnStatement')?.argument;

  if (returned?.type === 'TemplateLiteral') namespacePrefix = returned.quasis[0].value.cooked ?? undefined;
} }).visit(tree('web/src/app/offline/ydocPersistence.ts'));

const originFirst = ['server/content/collabUpgrade.ts', 'server/notifications/socket.ts'].every(name => {
  let origin = Infinity, identity = Infinity;
  new Visitor({ CallExpression(node) {
    if (node.callee.type !== 'Identifier') return;

    if (node.callee.name === 'admitSocketOrigin') origin = Math.min(origin, node.start);

    if (node.callee.name === 'resolveIdentity') identity = Math.min(identity, node.start);
  } }).visit(tree(name));

  return origin < identity && identity < Infinity;
});

let writeScope: string | undefined, checkUsesClient = false;

new Visitor({ CallExpression(node) {
  if (node.callee.type !== 'Identifier' || node.callee.name !== 'credentialHolds') return;
  const scope = node.arguments[2], client = node.arguments[3];

  if (scope?.type === 'Literal' && typeof scope.value === 'string') writeScope = scope.value;
  checkUsesClient = client?.type === 'Identifier' && client.name === 'client';
} }).visit(tree('server/auth/writeAdmission.ts'));

let credentialKinds: string[] = [];

new Visitor({ TSTypeAliasDeclaration(node) {
  if (node.id.name !== 'CredentialKind' || node.typeAnnotation.type !== 'TSUnionType') return;
  credentialKinds = node.typeAnnotation.types.flatMap(type => type.type === 'TSLiteralType' && type.literal.type === 'Literal' && typeof type.literal.value === 'string' ? [type.literal.value] : []);
} }).visit(tree('server/auth/identity.ts'));

let watch = Infinity, check = Infinity, activationOutside = false;

new Visitor({ CallExpression(node) {
  if (node.callee.type !== 'Identifier') return;

  if (node.callee.name === 'registerLiveConnection') watch = Math.min(watch, node.start);

  if (node.callee.name === 'withTransaction') check = Math.min(check, node.start);

  if (node.callee.name === 'outsideWriteCredential') activationOutside = true;
} }).visit(tree('server/auth/socketAdmission.ts'));

let confirmsCommit = false, expiresScope = false;

new Visitor({ BinaryExpression(node) {
  if (node.operator !== '!==') return;
  confirmsCommit ||= node.left.type === 'MemberExpression' && node.left.property.type === 'Identifier'
    && node.left.property.name === 'command' && node.right.type === 'Literal' && node.right.value === 'COMMIT';
} }).visit(tree('server/db/pool.ts'));

new Visitor({ AssignmentExpression(node) {
  expiresScope ||= node.left.type === 'MemberExpression' && node.left.property.type === 'Identifier'
    && node.left.property.name === 'active' && node.right.type === 'Literal' && node.right.value === false;
} }).visit(tree('server/authorization/store.ts'));

let grantCheck = Infinity, registrationAllocation = Infinity;

new Visitor({ CallExpression(node) {
  if (node.callee.type === 'Identifier' && node.callee.name === 'lockRegistrationGrant') grantCheck = Math.min(grantCheck, node.start);

  if (node.callee.type === 'MemberExpression' && node.callee.property.type === 'Identifier'
    && node.callee.property.name === 'fresh') registrationAllocation = Math.min(registrationAllocation, node.start);
} }).visit(tree('server/auth/identity.ts'));

// These AST facts bind the Foldkit switches. The step table owns their source review.
const connectMethods: { start: number; end: number }[] = [];

const generationGuards: number[] = [];

let frozenReconnect = false, stableSocketActor = false;

new Visitor({
  MethodDefinition(node) {
    if (node.key.type === 'Identifier' && node.key.name === 'connect') connectMethods.push(node);
  },
  UnaryExpression(test) {
    if (test.operator === '!' && test.argument.type === 'CallExpression'
      && test.argument.callee.type === 'Identifier' && test.argument.callee.name === 'isCurrentSession') generationGuards.push(test.start);
  },
  Property(node) {
    if (node.key.type !== 'Identifier') return;
    frozenReconnect ||= node.key.name === 'params' && node.value.type === 'CallExpression'
      && node.value.callee.type === 'MemberExpression' && node.value.callee.object.type === 'Identifier'
      && node.value.callee.object.name === 'Object' && node.value.callee.property.type === 'Identifier'
      && node.value.callee.property.name === 'freeze';
  },
  PropertyDefinition(node) {
    stableSocketActor ||= node.key.type === 'Identifier' && node.key.name === 'stamp' && node.readonly === true;
  },
}).visit(provider.program);

const checkGeneration = generationGuards.some(position => connectMethods.some(method => position >= method.start && position < method.end));

let retireStart = Infinity, retireEnd = -1;

const stampGuards: number[] = [];

new Visitor({
  FunctionDeclaration(node) {
    if (node.id?.name === 'retireSession') { retireStart = node.start; retireEnd = node.end; }
  },
  UnaryExpression(test) {
    if (test.operator === '!' && test.argument.type === 'CallExpression'
      && test.argument.callee.type === 'Identifier' && test.argument.callee.name === 'same') stampGuards.push(test.start);
  },
}).visit(tree('web/src/app/fk/session/unauthorized.ts'));

const capturedRefusal = stampGuards.some(position => position >= retireStart && position < retireEnd);

let advanceGeneration = false;

let readStart = Infinity, readEnd = -1;

const retirementTests: number[] = [];

const readGuards: { start: number; end: number }[] = [];

new Visitor({
  Property(node) {
    advanceGeneration ||= node.key.type === 'Identifier' && node.key.name === 'generation'
      && node.value.type === 'BinaryExpression' && node.value.operator === '+'
      && node.value.left.type === 'MemberExpression' && node.value.left.property.type === 'Identifier'
      && node.value.left.property.name === 'generation' && node.value.right.type === 'Literal' && node.value.right.value === 1;
  },
  SwitchCase(node) {
    if (node.test?.type === 'Literal' && node.test.value === 'Read') { readStart = node.start; readEnd = node.end; }
  },
  IfStatement(node) { readGuards.push({ start: node.test.start, end: node.test.end }); },
  BinaryExpression(test) {
    if (test.operator === '===' && test.left.type === 'MemberExpression'
      && test.left.property.type === 'Identifier' && test.left.property.name === '_tag'
      && test.right.type === 'Literal' && test.right.value === 'Retiring') retirementTests.push(test.start);
  },
}).visit(tree('web/src/app/fk/session/update.ts'));

const waitsForRelease = retirementTests.some(position => position >= readStart && position < readEnd
  && readGuards.some(guard => position >= guard.start && position < guard.end));

let assertStart = Infinity, assertEnd = -1;

const admissionThrows: number[] = [];

new Visitor({
  FunctionDeclaration(node) {
    if (node.id?.name === 'assertExpectedPrincipal') { assertStart = node.start; assertEnd = node.end; }
  },
  ThrowStatement(statement) {
    if (statement.argument.type === 'NewExpression' && statement.argument.callee.type === 'Identifier'
      && statement.argument.callee.name === 'ExpectedPrincipalError') admissionThrows.push(statement.start);
  },
}).visit(tree('server/auth/expectedPrincipal.ts'));

const checkAdmission = admissionThrows.some(position => position >= assertStart && position < assertEnd);

const wire = {
  CheckGeneration: checkGeneration, RefuseCapturedGeneration: capturedRefusal,
  WaitForRelease: waitsForRelease, AdvanceGeneration: advanceGeneration,
  CheckAdmission: checkAdmission, CaptureReconnect: frozenReconnect, KeepSocketActor: stableSocketActor,

  RefusalCloseCode: values.EXPECTED_PRINCIPAL_CLOSE_CODE,
  RefusalTag: values.EXPECTED_PRINCIPAL_CODE,
  HeaderName: values.EXPECTED_PRINCIPAL_HEADER,
  QueryName: values.EXPECTED_PRINCIPAL_QUERY,
  ServerOnlyPeerDelivery: serverOnly,
  WriteScope: writeScope, UseWriteClient: checkUsesClient,
  ConfirmCommit: confirmsCommit, ExpireTransactionScope: expiresScope,
  RegistrationChecksBeforeAllocation: grantCheck < registrationAllocation && registrationAllocation < Infinity,
  PendingWatchBeforeCheck: watch < check && check < Infinity, ActivationOutsideCredential: activationOutside,
  SessionKind: credentialKinds.find(kind => kind === 'session'), PatKind: credentialKinds.find(kind => kind === 'personalToken'), OAuthKind: credentialKinds.find(kind => kind === 'mcpOAuth'),
  MetadataVersion: metadataVersion, PagesStore: ownedStores?.[0], DirtyStore: ownedStores?.[1],
  YNamespacePrefix: namespacePrefix, OwnerPageTupleKey: tupleKey, OriginChecksFirst: originFirst,
};

if (Object.values(wire).some(value => value === undefined)) throw new Error('A bound source value is absent; source binding needs review');

fs.mkdirSync(path.join(area, '.run'), { recursive: true });

fs.writeFileSync(path.join(area, '.run/wire-values.json'), JSON.stringify(wire, null, 2) + '\n');

if (process.argv[2] === 'values') process.exit(0);

const sync = /^Sync commit: `([a-f0-9]+|pending)`/m.exec(skill)?.[1];

if (!sync || sync === 'pending') { console.error('SOURCE_BINDING_PENDING: model checks are design evidence only'); process.exit(2); }

const covered = [...skill.matchAll(/^- `([^`]+)`/gm)].map(match => match[1]);

if (!covered.length) throw new Error('The verify skill has no covered paths');

const proof: Record<string, { sourceSha256: string; syncSha256: string }> = {};

let stale = false;

for (const name of covered) {
  const committed = execFileSync('git', ['show', `${sync}:${name}`], { cwd: repo });
  const current = fs.readFileSync(path.join(sourceRoot, name));
  const hash = (input: Uint8Array) => createHash('sha256').update(input).digest('hex');
  proof[name] = { sourceSha256: hash(current), syncSha256: hash(committed) };

  if (!current.equals(committed)) { stale = true; console.error(`STALE: ${name}`); }
}

fs.writeFileSync(path.join(area, '.run/source-binding.json'), JSON.stringify({ sync, wire, files: proof }, null, 2) + '\n');

if (stale) process.exit(2);

console.log(`in sync with ${sync}; ${covered.length} source files; wire values read from TypeScript AST`);
