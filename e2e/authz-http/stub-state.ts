// State of the self-check stub: one in-memory instance with its sessions,
// tokens, invitations and the map between server ids and kernel ids.

import type { Value } from '../authz/encoding.ts';
import type { IdMap, Obj } from './model.ts';

export class HttpError extends Error {
  constructor(readonly status: number, readonly reason: string) {
    super(reason);
  }
}

export type Who = { kind: 'user'; nat: number } | { kind: 'agent'; nat: number } | { kind: 'sync' } | { kind: 'anon' };

export interface Ctx {
  who: Who;
  body: any;
  query: URLSearchParams;
  params: Record<string, string>;
  cookie?: string;
}

export type Handler = (ctx: Ctx) => { status: number; body?: unknown; cookie?: string };

// Ids on both sides of the wire. Unknown server ids map to kernel ids that
// the kernel never allocates, so the kernel sees an entity that does not exist.
export class Ids {
  private to = new Map<number, string>();
  private from = new Map<string, number>();
  constructor(private make: (n: number) => string, private fresh: () => number, fixed: Array<[number, string]> = []) {
    for (const [n, s] of fixed) this.bind(n, s);
  }
  bind(n: number, s: string) {
    this.to.set(n, s);
    this.from.set(s, n);
  }
  server(n: number): string {
    if (!this.to.has(n)) this.bind(n, this.make(n));

    return this.to.get(n)!;
  }
  kernel(s: string): number {
    if (!this.from.has(s)) this.bind(this.fresh(), s);

    return this.from.get(s)!;
  }
  known(s: string): boolean {
    return this.from.has(s);
  }
}

export class Instance {
  state: Value | undefined;
  private unknown = 1_000_000_000;
  private nextUser = 2;
  private nextGroup = 1;
  private serial = 0;
  users = new Map<number, { email: string; password: string; synced: boolean; oid?: string }>();
  sessions = new Map<string, number>();
  tokens = new Map<string, number>();
  linkTokens = new Map<string, number>();
  invites = new Map<string, { email: string; inviter: number; grants: Obj[]; used: boolean }>();
  retry = new Map<string, string>();
  // Kernel space -> kernel page: the template home page that creating the space wrote (homes.ts).
  homes = new Map<number, number>();
  user = new Ids((n) => `usr_${n}`, () => this.unknown++);
  node = new Ids((n) => `nd_${(n * 37 + 11).toString(36)}`, () => this.unknown++, [[0, 'instance']]);
  group = new Ids((n) => `grp_${n}`, () => this.nextGroup++, [[0, 'everyone']]);
  agent = new Ids((n) => `ag_${n}`, () => this.unknown++);
  link = new Ids((n) => `ln_${n}`, () => this.unknown++);
  idMap: IdMap = {
    user: (n) => this.user.server(n), node: (n) => this.node.server(n), group: (n) => this.group.server(n),
    agent: (n) => this.agent.server(n), link: (n) => this.link.server(n), time: (n) => n,
  };
  secret(prefix: string) {
    return `${prefix}${(++this.serial).toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  }
  newUser(email: string, password: string, synced: boolean) {
    const n = this.nextUser++;
    this.users.set(n, { email, password, synced });

    return n;
  }
  byOid(oid: unknown) {
    return oid === undefined ? undefined : [...this.users].find(([, u]) => u.oid === oid)?.[0];
  }
  byEmail(email: string) {
    return [...this.users].find(([, u]) => u.email === email)?.[0];
  }
}
