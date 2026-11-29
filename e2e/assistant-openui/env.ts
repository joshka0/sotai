// Fixture addresses of the interactive answers gate. All local and disposable.
export const harnessPort = 8741;

/** A sink that records every request; the "the server sees no request" cases read it. */
export const sinkPort = 8742;

export const harnessBase = `http://127.0.0.1:${harnessPort}`;

export const sinkBase = `http://127.0.0.1:${sinkPort}`;
