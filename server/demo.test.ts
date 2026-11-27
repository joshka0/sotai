import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import { HttpError } from './errors.js';
import { __resetDemoLimitsForTests, demoMcpRpm, demoMcpWritesPerHour } from './demoLimits.js';
import { __resetDemoConfigForTests, assertNotDemo, assertNotDemoAccount, demoInfoFor, demoMaxUploadBytes, getDemoAccounts, isDemoAccountEmail } from './demo.js';
import { parseTrustProxy } from './trustProxy.js';
import { ACCOUNTS, setDemoEnv } from './demoFixture.js';


describe('demo config', () => {
  it('is off by default: no accounts, no info, no demo account emails', () => {
    setDemoEnv({ accounts: JSON.stringify(ACCOUNTS) }); // accounts alone do nothing without the flag
    expect(getDemoAccounts()).toEqual([]);
    expect(demoInfoFor(false)).toBeUndefined();
    expect(isDemoAccountEmail('admin@demo.test')).toBe(false);
  });

  it.each(['0', 'false', '', 'off'])('SOTAI_DEMO_MODE=%j does not switch it on', (mode) => {
    setDemoEnv({ mode, accounts: JSON.stringify(ACCOUNTS) });
    expect(demoInfoFor(false)).toBeUndefined();
  });

  it('serves the accounts and the reset interval to a visitor who is not signed in', () => {
    setDemoEnv({ mode: '1', accounts: JSON.stringify(ACCOUNTS), hours: '6' });
    const info = demoInfoFor(false);
    expect(info?.resetHours).toBe(6);
    expect(info?.accounts.map((a) => a.email)).toEqual(['Editor@Demo.test', 'admin@demo.test']);
    expect(info?.accounts[0].password).toBe('demo-secret-1');
  });

  it('keeps the account list (passwords) away from a signed-in session', () => {
    setDemoEnv({ mode: '1', accounts: JSON.stringify(ACCOUNTS), hours: '6' });
    expect(demoInfoFor(true)).toEqual({ accounts: [], resetHours: 6 });
  });

  it('reset interval: null when unset or not a positive number', () => {
    setDemoEnv({ mode: 'true', accounts: JSON.stringify(ACCOUNTS) });
    expect(demoInfoFor(false)?.resetHours).toBeNull();
    setDemoEnv({ mode: 'true', hours: 'abc' });
    expect(demoInfoFor(false)?.resetHours).toBeNull();
    setDemoEnv({ mode: 'true', hours: '-3' });
    expect(demoInfoFor(false)?.resetHours).toBeNull();
  });

  it('reads the accounts from a file path', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sotai-demo-'));
    const file = path.join(dir, 'accounts.json');
    fs.writeFileSync(file, JSON.stringify(ACCOUNTS));

    try {
      setDemoEnv({ mode: '1', accounts: file });
      expect(getDemoAccounts()).toHaveLength(2);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a broken config yields no accounts and never logs the passwords', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    setDemoEnv({ mode: '1', accounts: JSON.stringify([{ email: 'a@b.test', password: 'leaky-password', name: '' }]) });
    expect(getDemoAccounts()).toEqual([]);
    setDemoEnv({ mode: '1', accounts: '[not json' });
    expect(getDemoAccounts()).toEqual([]);
    setDemoEnv({ mode: '1', accounts: '/nonexistent/sotai-demo.json' });
    expect(getDemoAccounts()).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(warn.mock.calls)).not.toContain('leaky-password');
  });

  it('assertNotDemoAccount: 403 for a demo account (case-insensitive email), a no-op for anyone else and outside demo mode', () => {
    setDemoEnv({ mode: '1', accounts: JSON.stringify(ACCOUNTS) });
    expect(() => assertNotDemoAccount({ email: 'editor@demo.test' }, 'x')).toThrow(HttpError);
    expect(() => assertNotDemoAccount({ email: 'someone@real.test' }, 'x')).not.toThrow();
    setDemoEnv({ accounts: JSON.stringify(ACCOUNTS) });
    expect(() => assertNotDemoAccount({ email: 'editor@demo.test' }, 'x')).not.toThrow();
  });

  it('assertNotDemo: 403 "<what> is disabled in the public demo" in demo mode, a no-op otherwise', () => {
    setDemoEnv({});
    expect(() => assertNotDemo('Creating API tokens')).not.toThrow();
    setDemoEnv({ mode: '1' });
    expect(() => assertNotDemo('Creating API tokens')).toThrow('Creating API tokens is disabled in the public demo');

    try {
      assertNotDemo('x');
    } catch (err) {
      expect((err as HttpError).status).toBe(403);
    }
  });

  it('upload cap: none outside demo mode, 5 MB by default in demo mode, SOTAI_DEMO_MAX_UPLOAD_MB overrides, junk falls back to 5', () => {
    setDemoEnv({ maxUploadMb: '2' });
    expect(demoMaxUploadBytes()).toBeNull();
    setDemoEnv({ mode: '1' });
    expect(demoMaxUploadBytes()).toBe(5 * 1024 * 1024);
    setDemoEnv({ mode: '1', maxUploadMb: '2' });
    expect(demoMaxUploadBytes()).toBe(2 * 1024 * 1024);
    setDemoEnv({ mode: '1', maxUploadMb: 'lots' });
    expect(demoMaxUploadBytes()).toBe(5 * 1024 * 1024);
  });
});


describe('demo /mcp limit thresholds', () => {
  it('default to 60 requests/min and 100 writes/hour; the env overrides them; junk falls back', () => {
    expect([demoMcpRpm(), demoMcpWritesPerHour()]).toEqual([60, 100]);
    setDemoEnv({ mcpRpm: '5', mcpWrites: '7' });
    expect([demoMcpRpm(), demoMcpWritesPerHour()]).toEqual([5, 7]);
    setDemoEnv({ mcpRpm: 'many', mcpWrites: '0' });
    expect([demoMcpRpm(), demoMcpWritesPerHour()]).toEqual([60, 100]);
  });
});


describe('TRUST_PROXY parsing', () => {
  it('is off by default (no way to forge X-Forwarded-For) and for explicit "off" values', () => {
    for (const raw of [undefined, '', '  ', 'false', '0', 'no', 'OFF']) expect(parseTrustProxy(raw)).toBe(false);
  });

  it('true means a proxy on a loopback/private address; a list is taken as addresses/CIDRs', () => {
    expect(parseTrustProxy('true')).toEqual(['loopback', 'linklocal', 'uniquelocal']);
    expect(parseTrustProxy('10.0.0.0/8, 172.16.0.0/12')).toEqual(['10.0.0.0/8', '172.16.0.0/12']);
  });

  it('refuses a bare hop count', () => {
    expect(() => parseTrustProxy('1')).toThrow(/hop count/);
  });

  it('with Fastify: behind a trusted proxy the client is the entry the proxy appended; a forged leading entry or a direct client changes nothing', async () => {
    const app = Fastify({ trustProxy: parseTrustProxy('true') });
    app.get('/', async (request) => request.ip);
    await app.ready();

    const ip = async (remoteAddress: string, xff: string) =>
      (await app.inject({ method: 'GET', url: '/', remoteAddress, headers: { 'x-forwarded-for': xff } })).body;

    expect(await ip('127.0.0.1', '203.0.113.9')).toBe('203.0.113.9');
    expect(await ip('172.18.0.1', '1.2.3.4, 203.0.113.9')).toBe('203.0.113.9'); // "1.2.3.4" was sent by the client
    expect(await ip('198.51.100.20', '1.2.3.4')).toBe('198.51.100.20'); // reached directly from a public address
    await app.close();
  });
});
