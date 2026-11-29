import { app, space, viewerCookie } from './fixture2.js';

    export const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), Buffer.alloc(24)]);

    export const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(24)]);

    export const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(16)]);

    export const PDF = Buffer.from('%PDF-1.7\n%%EOF\n');

    export const SCRIPTED_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(document.cookie)</script></svg>';

    export const SCRIPTED_HTML = '<!doctype html><html><body><script>alert(document.cookie)</script></body></html>';


    export function header(res: { headers: Record<string, unknown> }, name: string): string {
      return String(res.headers[name] ?? '');
    }


    export async function fetchFile(rel: string, init: { cookie?: string; method?: 'GET' | 'HEAD'; headers?: Record<string, string> } = {}) {
      return app.inject({
        method: init.method ?? 'GET',
        url: `/files/${space}/${rel}`,
        headers: { cookie: init.cookie ?? viewerCookie, ...init.headers },
      });
    }

export function fixture3():void {

}
