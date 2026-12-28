// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:53 AM Johnny Chu - Chu Hoàng Anh] L1-DUONG-CU — máy chủ tĩnh cho E2E: phục vụ bản web đã build theo đúng các dòng location, try_files của docker/web.conf.template. Không dùng quy tắc riêng của vite preview.
import { readFileSync, statSync } from 'node:fs';
import { createServer, request, type Server } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base } from '@playwright/test';

const GOC = fileURLToPath(new URL('../../../', import.meta.url)), WEB = join(GOC, 'output/e2e-web'), API = Number(process.env.KIOT_E2E_API_PORT ?? 8161);
const LOAI: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

interface Luat { prefix: string; proxy: boolean; thu: string[] }
/** Các khối location dạng tiền tố; nginx chọn tiền tố dài nhất. */
export function docLuat(conf: string): Luat[] {
  const luat = [...conf.replace(/^\s*#.*$/gm, '').matchAll(/location\s+(\/\S*)\s*\{([^}]*)\}/g)].map(([, prefix, than]) => ({ prefix: prefix!, proxy: /proxy_pass\s/.test(than!), thu: /try_files\s+([^;]+);/.exec(than!)?.[1]!.trim().split(/\s+/) ?? [] }));
  return luat.sort((a, b) => b.prefix.length - a.prefix.length);
}
const laTep = (duong: string) => { try { return statSync(join(WEB, duong)).isFile(); } catch { return false; } };

export async function moMayTinh(): Promise<{ url: string; dong: () => Promise<void> }> {
  const luat = docLuat(readFileSync(join(GOC, 'docker/web.conf.template'), 'utf8').replace(/\$\{[A-Z_]+\}/g, 'api'));
  const server: Server = createServer((q, s) => {
    const duong = normalize(decodeURIComponent(new URL(q.url!, 'http://x').pathname)).replaceAll('\\', '/'), l = luat.find((x) => duong.startsWith(x.prefix));
    if (l?.proxy) {
      const p = request({ host: '127.0.0.1', port: API, path: q.url, method: q.method, headers: q.headers }, (r) => { s.writeHead(r.statusCode!, r.headers); r.pipe(s); });
      p.on('error', () => s.writeHead(502).end());
      return void q.pipe(p);
    }
    const tep = l?.thu.map((x) => (x === '$uri' ? duong : x)).find((x) => x.startsWith('=') || laTep(x));
    if (!tep || tep.startsWith('=')) return void s.writeHead(Number(tep?.slice(1) ?? 404)).end();
    s.writeHead(200, { 'content-type': LOAI[extname(tep)] ?? 'application/octet-stream' }).end(readFileSync(join(WEB, tep)));
  });
  await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', ok); });
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}`, dong: () => new Promise((ok) => { server.closeAllConnections(); server.close(() => ok()); }) };
}

/** Như test của Playwright, nhưng mọi đường tương đối đi qua máy chủ tĩnh. KIOT_E2E_TRIEN_KHAI=<địa chỉ> thì chạy đúng các ca này với một máy chủ web đã dựng sẵn. */
export const test = base.extend<object, { mayTinh: string }>({
  mayTinh: [async ({}, use) => { // eslint-disable-line no-empty-pattern -- Playwright bắt tham số đầu là mẫu phân rã
    const san = process.env.KIOT_E2E_TRIEN_KHAI;
    if (san) return use(san);
    const m = await moMayTinh();
    await use(m.url);
    await m.dong();
  }, { scope: 'worker' }],
  baseURL: async ({ mayTinh }, use) => use(mayTinh),
});
