import type { EmailBinding, EmailProof, EmailTrustInput, GraphEmailDomain, GraphEmailUser } from '../../server/authorization/emailTrustDecision.pure.ts';

export type Case =
  | { name: string; fn: 'emailTrustDecision'; args: [EmailTrustInput] }
  | { name: string; fn: 'graphEmailMatch'; args: [EmailBinding, GraphEmailUser | undefined, GraphEmailDomain[]] }
  | { name: string; fn: 'mayPublishEmailProof'; args: [string, string, string, string] }
  | {
      name: string;
      fn: 'pinnedBackfillDecision';
      args: [boolean, boolean, boolean, string | undefined, { inviter: string; email: string; accepted: boolean } | undefined, string];
    };

const binding = (): EmailBinding => ({
  accountId: 'account',
  userId: 'user',
  provider: 'entra',
  objectId: 'object',
  tenant: 'tenant',
  email: 'Alex@Example.COM',
  revision: 'revision',
});

const graph = (): EmailProof => ({
  accountId: 'account',
  userId: 'user',
  email: 'alex@example.com',
  revision: 'revision',
  checkedAt: 1_700_000_000_000,
  source: 'entra_graph',
  objectId: 'object',
  tenant: 'tenant',
  attribute: 'mail',
  value: 'ALEX@EXAMPLE.COM',
  domain: 'EXAMPLE.COM',
});

const positive = (): EmailTrustInput => ({ binding: binding(), proof: graph(), allowedTenants: ['tenant'], now: 1_700_000_000_000, hasMicrosoft: true });

const pinned = (): EmailTrustInput => ({
  ...positive(),
  binding: { ...binding(), provider: 'credential', tenant: null },
  proof: {
    accountId: 'account',
    userId: 'user',
    email: 'ALEX@example.com',
    revision: 'revision',
    checkedAt: 0,
    source: 'pinned_invite',
    inviteId: 'invite',
    inviterId: 'inviter',
  },
  hasMicrosoft: false,
});

// Seeded generation is independent of both implementations. Boundary controls
// below isolate each field; generated cases combine valid and invalid evidence.
export function cases(seed = 20261110, generated = 1000): Case[] {
  const result: Case[] = [];

  const trust = (name: string, edit: (input: EmailTrustInput) => void, initial = positive) => {
    const input = initial();
    edit(input);
    result.push({ name, fn: 'emailTrustDecision', args: [input] });
  };

  trust('graph positive mail', () => {});
  trust('graph positive UPN', (i) => {
    if (i.proof?.source === 'entra_graph') i.proof.attribute = 'userPrincipalName';
  });
  trust('24 hours exactly', (i) => {
    i.now += 86_400_000;
  });
  trust('24 hours plus 1 ms', (i) => {
    i.now += 86_400_001;
  });
  trust('future proof', (i) => {
    i.now -= 1;
  });
  trust('missing proof', (i) => {
    i.proof = undefined;
  });
  trust('tenant mismatch', (i) => {
    if (i.proof?.source === 'entra_graph') i.proof.tenant = 'other';
    i.allowedTenants = ['tenant', 'other'];
  });
  trust('missing tenant', (i) => {
    i.binding.tenant = null;
  });
  trust('tenant no longer allowed', (i) => {
    i.allowedTenants = ['other'];
  });

  for (const field of ['accountId', 'userId', 'revision', 'email'] as const) {
    trust(`proof ${field} mismatch`, (i) => {
      i.proof![field] = 'other@example.com';
    });
  }

  trust('object mismatch', (i) => {
    if (i.proof?.source === 'entra_graph') i.proof.objectId = 'OTHER';
  });
  trust('Graph value mismatch', (i) => {
    if (i.proof?.source === 'entra_graph') i.proof.value = 'alias@example.com';
  });
  trust('Graph domain suffix is insufficient', (i) => {
    if (i.proof?.source === 'entra_graph') i.proof.domain = 'com';
  });
  trust('Graph domain prefix is insufficient', (i) => {
    if (i.proof?.source === 'entra_graph') i.proof.domain = 'sub.example.com';
  });
  trust('empty Graph email domain', (i) => {
    i.binding.email = 'alex@';

    if (i.proof?.source === 'entra_graph') {
      i.proof.email = 'alex@';
      i.proof.value = 'alex@';
      i.proof.domain = '';
    }
  });

  for (const provider of ['credential', 'other'])
    trust(`${provider} cannot use Graph`, (i) => {
      i.binding.provider = provider;
    });
  trust('pinned positive without expiry', () => {}, pinned);
  trust(
    'pinned future timestamp has no age restriction',
    (i) => {
      i.proof!.checkedAt = i.now + 1;
    },
    pinned,
  );
  trust(
    'pinned cannot bypass Microsoft binding',
    (i) => {
      i.hasMicrosoft = true;
    },
    pinned,
  );

  for (const provider of ['entra', 'other'])
    trust(
      `${provider} cannot use pinned`,
      (i) => {
        i.binding.provider = provider;
      },
      pinned,
    );

  for (const field of ['inviteId', 'inviterId'] as const)
    trust(
      `empty pinned ${field}`,
      (i) => {
        if (i.proof?.source === 'pinned_invite') i.proof[field] = '';
      },
      pinned,
    );

  for (const email of [
    '',
    'alex@',
    '@example.com',
    'alex@@example.com',
    'alex@example.com@',
    ' alex@example.com',
    'Älex@ExÄmple.COM',
    'İ@example.com',
    'alex@sub.example.com',
  ]) {
    trust(`email shape ${JSON.stringify(email)}`, (i) => {
      i.binding.email = email;
      i.proof!.email = email;

      if (i.proof?.source === 'entra_graph') {
        i.proof.value = email;
        i.proof.domain = email.slice(email.indexOf('@') + 1);
      }
    });
  }

  const match = (name: string, user: GraphEmailUser | undefined, domains: GraphEmailDomain[] = [{ id: 'EXAMPLE.COM', isVerified: true }], b = binding()) =>
    result.push({ name, fn: 'graphEmailMatch', args: [b, user, domains] });

  match('raw mixed-case mail value', { id: 'OBJECT', mail: 'ALEX@EXAMPLE.com' });
  match('raw mixed-case UPN value', { id: 'OBJECT', userPrincipalName: 'Alex@EXAMPLE.COM' });
  match('mail-first tie', { id: 'OBJECT', mail: 'Alex@example.com', userPrincipalName: 'ALEX@EXAMPLE.COM' });
  match('missing Graph user', undefined);
  match('missing Graph attributes', { id: 'OBJECT' });
  match('null Graph attributes', { id: 'OBJECT', mail: null, userPrincipalName: null });
  match('UPN after wrong mail', { id: 'OBJECT', mail: 'alias@example.com', userPrincipalName: 'alex@example.com' });
  match('wrong Graph object', { id: 'OTHER', mail: 'alex@example.com' });
  match('binding object must not be lowercased', { id: 'OBJECT', mail: 'alex@example.com' }, undefined, { ...binding(), objectId: 'OBJECT' });

  for (const [name, domains] of [
    ['unverified domain', [{ id: 'example.com', isVerified: false }]],
    ['parent domain', [{ id: 'com', isVerified: true }]],
    ['subdomain', [{ id: 'sub.example.com', isVerified: true }]],
    ['no domains', []],
  ] as const)
    match(name, { id: 'object', mail: 'alex@example.com' }, [...domains]);

  const backfill: Extract<Case, { fn: 'pinnedBackfillDecision' }>['args'] = [
    true,
    true,
    false,
    'inviter',
    { inviter: 'inviter', email: 'Alex@Example.COM', accepted: true },
    'alex@example.com',
  ];

  result.push({ name: 'backfill positive canonical pin', fn: 'pinnedBackfillDecision', args: structuredClone(backfill) });

  for (const [name, index, value] of [
    ['not password', 0, false],
    ['not admitted', 1, false],
    ['system', 2, true],
    ['missing FirstSignIn inviter', 3, undefined],
    ['missing accepted invitation', 4, undefined],
    ['wrong inviter', 3, 'other'],
    ['wrong email', 5, 'other@example.com'],
  ] as const) {
    const args = structuredClone(backfill);
    Object.assign(args, { [index]: value });
    result.push({ name, fn: 'pinnedBackfillDecision', args });
  }

  for (const [name, invite] of [
    ['unaccepted pin', { ...backfill[4]!, accepted: false }],
    ['empty pin', { ...backfill[4]!, email: '' }],
  ] as const) {
    const args = structuredClone(backfill);
    args[4] = invite;

    if (invite.email === '') args[5] = '';
    result.push({ name, fn: 'pinnedBackfillDecision', args });
  }

  for (const r of ['revision', 'other'])
    for (const g of ['generation', 'other']) result.push({ name: `publication ${r}/${g}`, fn: 'mayPublishEmailProof', args: ['revision', r, 'generation', g] });

  let state = seed >>> 0;

  const random = (n: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;

    return state % n;
  };

  const choose = <T>(items: readonly T[]): T => items[random(items.length)];

  const emails = [
    'alex@example.com',
    'ALEX@EXAMPLE.COM',
    'Älex@ExÄmple.COM',
    'İ@example.com',
    'alex@sub.example.com',
    '',
    'alex@',
    '@example.com',
    'alex@@example.com',
    'alex@example.com@',
    ' alex@example.com',
  ];

  for (let n = 0; n < generated; n++) {
    const input = random(2) ? positive() : pinned();
    input.binding.email = choose(emails);
    input.binding.provider = choose(['entra', 'credential', 'other']);
    input.binding.tenant = choose(['tenant', 'other', null]);
    input.binding.objectId = choose(['object', 'OBJECT', 'other']);
    input.allowedTenants = choose([[], ['tenant'], ['tenant', 'other']]);
    input.hasMicrosoft = Boolean(random(2));
    input.now = 1_700_000_000_000 + random(100_000);

    if (input.proof) {
      input.proof.email = random(4) ? input.binding.email.toUpperCase() : choose(emails);
      input.proof.checkedAt = input.now + choose([-86_400_001, -86_400_000, -1, 0, 1]);

      for (const field of ['accountId', 'userId', 'revision'] as const) if (!random(8)) input.proof[field] = 'other';

      if (input.proof.source === 'entra_graph') {
        input.proof.objectId = choose(['object', 'OBJECT', 'other']);
        input.proof.tenant = choose(['tenant', 'other']);
        input.proof.attribute = choose(['mail', 'userPrincipalName']);
        input.proof.value = random(4) ? input.binding.email : choose(emails);
        input.proof.domain = choose(['example.com', 'EXAMPLE.COM', 'sub.example.com', 'com', '']);
      } else {
        input.proof.inviteId = choose(['invite', '']);
        input.proof.inviterId = choose(['inviter', '']);
      }
    }

    if (!random(16)) input.proof = undefined;

    if (n % 5 === 0) {
      const good = n % 2 ? pinned() : positive();
      const email = `person${n}@Example.COM`;
      good.binding.email = email;
      good.binding.accountId = `account${n}`;
      good.binding.userId = `user${n}`;
      good.binding.revision = `revision${n}`;
      good.proof!.accountId = good.binding.accountId;
      good.proof!.userId = good.binding.userId;
      good.proof!.revision = good.binding.revision;
      good.proof!.email = email.toUpperCase();
      good.now += n;

      if (good.proof?.source === 'entra_graph') {
        good.proof.value = email;
        good.proof.attribute = n % 2 ? 'mail' : 'userPrincipalName';
      }

      Object.assign(input, good);
    }

    result.push({ name: `generated trust ${n}`, fn: 'emailTrustDecision', args: [input] });
    const email = choose(emails);
    const b = { ...binding(), email, objectId: choose(['object', 'OBJECT', 'other']) };

    let user = random(8)
      ? {
          id: choose(['object', 'OBJECT', 'other']),
          mail: choose([email, email.toUpperCase(), 'alias@example.com', null, undefined]),
          userPrincipalName: choose([email, email.toUpperCase(), null, undefined]),
        }
      : undefined;

    const domains = Array.from({ length: random(5) }, () => ({
      id: choose(['example.com', 'EXAMPLE.COM', 'sub.example.com', 'exämple.com', 'com', '']),
      isVerified: Boolean(random(2)),
    }));

    if (n % 5 === 0) {
      b.email = `person${n}@Example.COM`;
      b.objectId = `object${n}`;
      user = { id: `OBJECT${n}`, mail: n % 2 ? undefined : b.email.toUpperCase(), userPrincipalName: b.email };
      domains.push({ id: 'EXAMPLE.COM', isVerified: true });
    }

    match(`generated Graph ${n}`, user, domains, b);
    result.push({
      name: `generated backfill ${n}`,
      fn: 'pinnedBackfillDecision',
      args: [
        Boolean(random(2)),
        Boolean(random(2)),
        Boolean(random(2)),
        choose(['inviter', 'other', undefined]),
        random(8) ? { inviter: choose(['inviter', 'other']), email: choose([email, email.toUpperCase(), '']), accepted: Boolean(random(2)) } : undefined,
        email,
      ],
    });
    result.push({
      name: `generated publication ${n}`,
      fn: 'mayPublishEmailProof',
      args: [choose(['r', 'R', '', 'other']), choose(['r', 'R', '', 'other']), choose(['g', 'G', '', 'other']), choose(['g', 'G', '', 'other'])],
    });

    if (n % 5 === 0) {
      const backfill = result[result.length - 2] as Extract<Case, { fn: 'pinnedBackfillDecision' }>;
      backfill.args = [true, true, false, `inviter${n}`, { inviter: `inviter${n}`, email: `PERSON${n}@EXAMPLE.COM`, accepted: true }, `person${n}@example.com`];
      const publication = result[result.length - 1] as Extract<Case, { fn: 'mayPublishEmailProof' }>;
      publication.args = [`revision${n}`, `revision${n}`, `generation${n}`, `generation${n}`];
    }
  }

  return result;
}
