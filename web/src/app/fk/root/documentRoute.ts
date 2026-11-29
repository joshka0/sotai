export function isDocumentRoute(url: string): boolean {
  const path = url.split(/[?#]/, 1)[0];

  return /^\/(api|files|a|auth|mcp|\.well-known)(\/|$)/.test(path) ||
    (/^\/oauth(\/|$)/.test(path) && path !== '/oauth/consent');
}
