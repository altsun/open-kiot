// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:17 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-KE — MODEL đọc bảng tính người dùng chọn thành các dòng chữ: .xlsx (ZIP + XML), .xls (xls.ts, hoặc dạng HTML mà Kiot xuất ra), .csv. Không thêm thư viện.
import { readXls } from './xls';

export class BookError extends Error { constructor(readonly code: 'xls_old' | 'broken' | 'empty') { super(code); } }

const NAMED: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ' };
const text = (s: string) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex?: string, dec?: string, name?: string) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : (NAMED[name!.toLowerCase()] ?? all)));
const attr = (s: string, k: string) => new RegExp(`(?:^|\\s)${k}="([^"]*)"`).exec(s)?.[1];

async function inflate(b: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
}
/** Mục lục ZIP nằm cuối tệp; đọc theo mục lục vì phần đầu từng mục có thể không ghi độ dài. */
function unzip(b: Uint8Array): (name: string) => Promise<string | null> {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), dir = new Map<string, () => Promise<Uint8Array>>();
  let end = b.length - 22;
  while (end >= 0 && d.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new BookError('broken');
  for (let i = 0, p = d.getUint32(end + 16, true); i < d.getUint16(end + 10, true); i++) {
    const method = d.getUint16(p + 10, true), size = d.getUint32(p + 20, true), n = d.getUint16(p + 28, true), at = d.getUint32(p + 42, true);
    dir.set(new TextDecoder().decode(b.subarray(p + 46, p + 46 + n)), async () => {
      const from = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true), raw = b.subarray(from, from + size);
      return method === 0 ? raw : inflate(raw);
    });
    p += 46 + n + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  // vài phần mềm ghi thẻ có tiền tố (x:row): bỏ tiền tố để đọc một kiểu
  return async (name) => { const f = dir.get(name); return f ? new TextDecoder().decode(await f()).replace(/<(\/?)\w+:/g, '<$1') : null; };
}
const runs = (s: string) => [...s.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map((m) => text(m[1] ?? '')).join('');
/** "AB12" ⇒ 27. */
const col = (ref: string) => [...ref.replace(/\d+$/, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

async function xlsx(b: Uint8Array): Promise<string[][]> {
  const read = unzip(b), book = await read('xl/workbook.xml'), rels = await read('xl/_rels/workbook.xml.rels');
  const first = /<sheet\b([^>]*)>/.exec(book ?? '')?.[1] ?? '', rid = attr(first, 'r:id');
  const target = [...(rels ?? '').matchAll(/<Relationship\b([^>]*)>/g)].map((m) => m[1]!).find((x) => attr(x, 'Id') === rid);
  const path = (target && attr(target, 'Target')) ?? 'worksheets/sheet1.xml';
  const sheet = await read(path.startsWith('/') ? path.slice(1) : `xl/${path}`);
  if (sheet === null) throw new BookError('broken');
  const shared = [...((await read('xl/sharedStrings.xml')) ?? '').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => runs(m[1] ?? ''));
  return [...sheet.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].map((r) => {
    const out: string[] = [];
    let next = 0;
    for (const c of (r[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(c[1]!, 'r'), at = ref ? col(ref) : next, type = attr(c[1]!, 't'), v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(c[2] ?? '')?.[1];
      while (out.length < at) out.push('');
      // mã vạch dài Excel có thể ghi 8.93E+12
      out[at] = type === 's' ? (shared[Number(v)] ?? '') : type === 'inlineStr' ? runs(c[2] ?? '') : v === undefined ? '' : /^-?[\d.]+E\+?\d+$/i.test(v) ? String(Number(v)) : text(v);
      next = at + 1;
    }
    return out;
  });
}
function csv(s: string): string[][] {
  const head = s.split(/\r?\n/, 1)[0]!, cut = ['\t', ';', ','].reduce((a, x) => (head.split(x).length > head.split(a).length ? x : a), ',');
  const rows: string[][] = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && cell === '') quoted = true;
    else if (c === cut || c === '\n') { rows.at(-1)!.push(cell); cell = ''; if (c === '\n') rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1)!.push(cell);
  return rows;
}
const html = (s: string) => [...s.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1]!.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => text(c[1]!.replace(/<[^>]*>/g, ''))));

/** Bảng của trang tính đầu tiên; ô trống là chuỗi rỗng. */
export async function readBook(b: Uint8Array): Promise<string[][]> {
  if (b.length === 0) throw new BookError('empty');
  if (b[0] === 0xd0 && b[1] === 0xcf) {
    let rows: string[][] | null;
    try { rows = readXls(b); } catch { throw new BookError('broken'); }
    if (!rows) throw new BookError('xls_old');
    return rows;
  }
  if (b[0] === 0x50 && b[1] === 0x4b) {
    try { return await xlsx(b); } catch (e) { throw e instanceof BookError ? e : new BookError('broken'); }
  }
  const s = new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : 'utf-8').decode(b);
  if (s.includes('\0')) throw new BookError('broken'); // ảnh, PDF… bị đổi đuôi
  return /<table\b/i.test(s) ? html(s) : csv(s);
}
