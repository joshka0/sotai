/** ADR 0045, 2026-11-14 addendum: transport policy, never an alternate access policy. */
export function artifactDelivery(input: { hasRead: boolean; kind: string; enabled: boolean }): 'refuse' | 'download' | 'render' {
  if (!input.hasRead || input.kind !== 'artifact') return 'refuse';

  return input.enabled ? 'render' : 'download';
}

/** `appOrigin` is the validated PUBLIC_URL origin supplied by the shell. */
export function artifactHeaders(appOrigin: string): Record<string, string> {
  return {
    'Content-Security-Policy': [
      "default-src 'none'", "script-src 'unsafe-inline' data: blob:",
      "style-src 'unsafe-inline' data: blob:", 'img-src data: blob:',
      'media-src data: blob:', 'font-src data: blob:', "connect-src 'none'",
      "form-action 'none'", "base-uri 'none'", 'frame-src about: data: blob:',
      `frame-ancestors ${appOrigin}`, 'sandbox allow-scripts',
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cache-Control': 'no-store',
  };
}

export function binaryPageKind(extension: string): 'pdf' | 'office' | 'artifact' {
  return extension === '.html' ? 'artifact' : extension === '.pdf' ? 'pdf' : 'office';
}

export function isArtifactRoute(url: string): boolean {
  return /^\/a\/[^/?]+\/?(?:\?|$)/.test(url);
}
