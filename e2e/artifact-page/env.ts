// Addresses of the gate's own servers. The browser reaches the application only through the
// gate proxy, so the proxy origin is the application origin: start the application with
// PUBLIC_URL set to `proxyBase`. The counter and the foreign page are other hosts on purpose.
export const proxyPort = Number(process.env.AP_PROXY_PORT ?? 4981);

export const counterPort = Number(process.env.AP_COUNTER_PORT ?? 4982);

export const foreignPort = Number(process.env.AP_FOREIGN_PORT ?? 4983);

export const stubPort = Number(process.env.AP_STUB_PORT ?? 4984);

export const proxyBase = `http://127.0.0.1:${proxyPort}`;

export const counterBase = `http://localhost:${counterPort}`;

export const foreignBase = `http://localhost:${foreignPort}`;

/** The running application the proxy forwards to. Set by run.ts. */
export const appBase = process.env.AP_APP_URL ?? `http://127.0.0.1:${stubPort}`;

const flag = process.argv.find(a => a.startsWith('--target='))?.slice('--target='.length);

export const target = (flag ?? process.env.AP_TARGET ?? 'app') as 'app' | 'stub';
