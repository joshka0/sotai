import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Actor, HTTP } from '../onboarding/api.ts';
import { Stack } from '../onboarding/stack.ts';

// Registered only. Run after a Docker slot and an owned production build exist.
export class PrincipalActor extends Actor {
  override raw(route: string, init: RequestInit = {}) {
    const method = (init.method ?? 'GET').toUpperCase();

    return super.raw(route, { ...init, headers: { ...Object.fromEntries(new Headers(init.headers)), ...(['GET', 'HEAD', 'OPTIONS'].includes(method) ? {} : { 'x-sotai-expected-principal': `user:${this.id}` }) } });
  }
}

export async function browserFixture(folder: string) {
  fs.mkdirSync(folder, { recursive: true });
  let stack: Stack, http: HTTP, a: PrincipalActor, b: PrincipalActor, space: string, documentId: string;

  if (!fs.existsSync('web/dist/index.html')) throw new Error('Build the committed candidate before acquiring the Docker slot');
  fs.writeFileSync(path.join(folder, 'source.txt'), execFileSync('git', ['rev-parse', 'HEAD']));
  stack = new Stack(path.join(folder, 'server.log'));

  try {
  await stack.open(); await stack.instance('expected-principal');
  http = new HTTP(stack, folder); await http.bucket();
  const first = await http.firstAdmin(); a = new PrincipalActor(http, first.cookie, first.email, first.id);
  const created = await a.json('/api/spaces', 'POST', { name: 'Principal browser fixtures' });

  if (typeof created.slug !== 'string') throw new Error('space fixture has no slug'); space = created.slug;
  const second = await http.accept(a, 'second-author@example.com', [{ node: space, role: 'editor' }]); b = new PrincipalActor(http, second.cookie, second.email, second.id);
  const page = await a.json('/api/pages', 'POST', { space, parentPath: '', title: 'Original principal page', kind: 'doc' });

  if (typeof page.id !== 'string') throw new Error('page fixture has no id'); documentId = page.id;

  return { stack, http, a, b, space, documentId };
  } catch (error) { await stack.close(); throw error; }
}
