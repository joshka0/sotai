import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { EmailBinding, EmailProof } from '../../server/authorization/emailTrustDecision.pure.ts';
import type { Case } from './cases.ts';

export const ROOT = path.resolve(import.meta.dirname, '../..');

const MODEL = path.join(ROOT, 'authz/email-trust');

const manifest = JSON.parse(readFileSync(path.join(import.meta.dirname, 'proven.json'), 'utf8')) as {
  specCommit: string; proofCommit: string; bendVersion: string; sha256: Record<string, string>;
};

export { manifest };

type Constructor = { $: string; [field: string]: unknown };

type Library = Record<string, (...args: any[]) => any>;

const some = (value: unknown): Constructor => ({ $: 'Some', value });

const none = (): Constructor => ({ $: 'None' });

const optional = (value: string | null | undefined, fold = false) => value == null ? none() : some(fold ? value.toLowerCase() : value);

function list(values: unknown[]): Constructor {
  return values.reduceRight<Constructor>((tail, head) => ({ $: 'Con', head, tail }), { $: 'Nil' });
}

function milliseconds(value: number): number {
  assert.ok(Number.isSafeInteger(value) && value >= 0, `Expected non-negative safe integer milliseconds, received ${value}`);

  return value;
}

function binding(b: EmailBinding): Constructor {
  return { $: 'Binding', account: b.accountId, user: b.userId, provider: { $: b.provider === 'credential' ? 'Password' : b.provider === 'entra' ? 'Microsoft' : 'Other' }, object: b.objectId, tenant: optional(b.tenant), email: b.email.toLowerCase(), revision: b.revision };
}

function proof(p: EmailProof | undefined): Constructor {
  if (!p) return none();

  return some({ $: 'Proof', account: p.accountId, user: p.userId, email: p.email.toLowerCase(), revision: p.revision, checked: milliseconds(p.checkedAt), evidence: p.source === 'pinned_invite'
    ? { $: 'Pinned', invite: p.inviteId, inviter: p.inviterId }
    : { $: 'Graph', object: p.objectId, tenant: p.tenant, attribute: { $: p.attribute === 'mail' ? 'Mail' : 'Upn' }, value: p.value.toLowerCase(), domain: p.domain.toLowerCase() } });
}

// Audit the exact reviewed/proven source, not merely a filename or a mutable tag.
function audit(): string {
  for (const [file, expected] of Object.entries(manifest.sha256)) {
    assert.equal(createHash('sha256').update(readFileSync(path.join(MODEL, file))).digest('hex'), expected, `Unreviewed change to ${file}`);
  }

  const laws = [...readFileSync(path.join(MODEL, 'LAWS.bend'), 'utf8').matchAll(/^law (\w+):/gm)].map(m => m[1]).sort();
  const source = readFileSync(path.join(MODEL, 'PROOF.bend'), 'utf8');
  const proofs = [...source.matchAll(/^def Laws\.(\w+)\(/gm)].map(m => m[1]).sort();
  assert.equal(laws.length, 33);
  assert.deepEqual(proofs, laws, 'Every frozen law needs exactly one proof');

  for (const file of ['PROOF.bend', 'proof/lib.bend']) {
    const code = readFileSync(path.join(MODEL, file), 'utf8').split('\n').map(line => line.split('#')[0]).join('\n');
    assert.doesNotMatch(code, /@unsafe|\?\w+|\btrust\b|^\s*law\s|^\s*def\s+[^\s(]+\?\s*\(/m, `Unacceptable proof escape in ${file}`);
  }

  const env = { ...process.env, BEND_NO_TELEMETRY: '1' };
  const version = execFileSync('bend', ['version'], { encoding: 'utf8', env }).trim().split('\n')[0];
  assert.equal(version, manifest.bendVersion, 'Bend version differs from the proof receipt');
  const output = execFileSync('bend', [path.join(MODEL, 'PROOF.bend')], { encoding: 'utf8', env, timeout: 300_000 });
  assert.match(output, /^ALL PROOFS CHECK\r?\nUse --verdict for mathematical validity\.\r?\n/);
  assert.doesNotMatch(output, /SOME PROOFS FAIL/);

  return output.trim();
}

let loading: Promise<{ library: Library; proofOutput: string }> | undefined;

export function loadOracle() {
  return loading ??= (async () => {
    const proofOutput = audit();
    const directory = mkdtempSync(path.join(tmpdir(), 'email-trust-oracle-'));

    try {
      const output = path.join(directory, 'kernel.mjs');
      execFileSync('bend', [path.join(MODEL, 'Kernel.bend'), '-o', output], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, BEND_NO_TELEMETRY: '1' } });

      return { library: (await import(pathToFileURL(output).href)).default as Library, proofOutput };
    } finally { rmSync(directory, { recursive: true, force: true }); }
  })();
}

export function oracleCall(library: Library, c: Case): unknown {
  switch (c.fn) {
    case 'emailTrustDecision': {
      const [i] = c.args;

      return library.email_trust({ $: 'Input', binding: binding(i.binding), proof: proof(i.proof), allowed: list([...i.allowedTenants]), now: milliseconds(i.now), microsoft: i.hasMicrosoft });
    }

    case 'graphEmailMatch': {
      const [b, u, domains] = c.args;
      const result = library.graph_match(binding(b), u ? some({ $: 'GraphUser', object: u.id.toLowerCase(), mail: optional(u.mail, true), upn: optional(u.userPrincipalName, true) }) : none(), list(domains.map(d => ({ $: 'Domain', name: d.id.toLowerCase(), verified: d.isVerified }))));

      if (result.$ === 'None') return undefined;
      assert.equal(result.$, 'Some');
      const { attribute, value, domain } = result.value;
      assert.ok(attribute.$ === 'Mail' || attribute.$ === 'Upn');

      return { attribute: attribute.$ === 'Mail' ? 'mail' : 'userPrincipalName', value, domain };
    }

    case 'mayPublishEmailProof': return library.may_publish(...c.args);
    case 'pinnedBackfillDecision': {
      const [password, admitted, system, event, invite, email] = c.args;

      return library.pinned_backfill(password, admitted, system, optional(event), invite ? some({ $: 'Invite', inviter: invite.inviter, email: invite.email.toLowerCase(), accepted: invite.accepted }) : none(), email.toLowerCase());
    }
  }
}
