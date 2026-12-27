// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:08 PM Johnny Chu - Chu Hoàng Anh] L4-XLS — MODEL đọc tệp .xls nhị phân (Excel 97-2003: gói CFB, dòng BIFF8) thành các dòng chữ của trang tính đầu tiên. Theo tài liệu [MS-CFB], [MS-XLS]. Tệp Excel 95 trở về trước hoặc có mật khẩu thì trả null để màn nhắc lưu lại thành .xlsx.

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const join = (parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };

/** Lấy dòng dữ liệu "Workbook" trong gói CFB; dòng ngắn hơn ngưỡng nằm ở vùng khối nhỏ. */
function workbookStream(b: Uint8Array): Uint8Array | null {
  const d = view(b), big = 1 << d.getUint16(30, true), small = 1 << d.getUint16(32, true), sector = (n: number) => b.subarray((n + 1) * big, (n + 2) * big);
  const ints = (x: Uint8Array) => { const v = view(x); return Array.from({ length: x.length >> 2 }, (_o, i) => v.getInt32(i * 4, true)); };
  const fatAt = Array.from({ length: 109 }, (_o, i) => d.getInt32(76 + i * 4, true));
  for (let n = d.getInt32(68, true), left = d.getInt32(72, true); n >= 0 && left > 0; left--) { const x = ints(sector(n)); n = x.pop()!; fatAt.push(...x); }
  const fat = fatAt.filter((n) => n >= 0).flatMap((n) => ints(sector(n)));
  const chain = (start: number, table: readonly number[], read: (n: number) => Uint8Array) => {
    const parts: Uint8Array[] = [];
    for (let n = start; n >= 0 && parts.length <= table.length; n = table[n] ?? -2) parts.push(read(n));
    return join(parts);
  };
  const dir = chain(d.getInt32(48, true), fat, sector), dv = view(dir), files = new Map<string, { start: number; size: number }>();
  for (let p = 0; p + 128 <= dir.length; p += 128) files.set(new TextDecoder('utf-16le').decode(dir.subarray(p, p + Math.max(0, dv.getUint16(p + 64, true) - 2))), { start: dv.getInt32(p + 116, true), size: dv.getUint32(p + 120, true) });
  const f = files.get('Workbook'), root = dv.getInt32(116, true); // mục đầu là gốc, giữ vùng khối nhỏ
  if (!f) return null;
  if (f.size >= d.getUint32(56, true)) return chain(f.start, fat, sector).subarray(0, f.size);
  const mini = chain(root, fat, sector), miniFat = ints(chain(d.getInt32(60, true), fat, sector));
  return chain(f.start, miniFat, (n) => mini.subarray(n * small, (n + 1) * small)).subarray(0, f.size);
}

interface Rec { id: number; at: number; data: Uint8Array }
function* records(b: Uint8Array, from: number): Generator<Rec> {
  for (let p = from, d = view(b); p + 4 <= b.length;) { const n = d.getUint16(p + 2, true); yield { id: d.getUint16(p, true), at: p, data: b.subarray(p + 4, p + 4 + n) }; p += 4 + n; }
}
/** Đọc liền qua các bản ghi nối tiếp; phần chữ bị cắt ngang thì bản ghi sau mở đầu bằng một byte cỡ chữ mới. */
class Run {
  private i = 0; private p = 0;
  constructor(private readonly parts: readonly Uint8Array[]) {}
  private byte(): number { while (this.p >= this.parts[this.i]!.length) { this.i++; this.p = 0; } return this.parts[this.i]![this.p++]!; }
  u16() { return this.byte() | (this.byte() << 8); }
  u32() { return this.u16() + this.u16() * 65536; }
  skip(n: number) { for (let k = 0; k < n; k++) this.byte(); }
  text(): string {
    const n = this.u16(), flags = this.byte(), rich = flags & 8 ? this.u16() : 0, ext = flags & 4 ? this.u32() : 0;
    let wide = flags & 1, out = '';
    for (let k = 0; k < n; k++) { if (this.p >= this.parts[this.i]!.length) wide = this.byte() & 1; out += String.fromCharCode(wide ? this.u16() : this.byte()); }
    this.skip(rich * 4 + ext);
    return out;
  }
}
const rk = (v: number): number => { const f = new DataView(new ArrayBuffer(8)); f.setUint32(0, v & 0xfffffffc); const n = v & 2 ? v >> 2 : f.getFloat64(0); return v & 1 ? n / 100 : n; };

export const readXls = (b: Uint8Array): string[][] | null => { const s = workbookStream(b); return s && readBiff(s); };
/** `s` là dòng "Workbook": phần chung của tệp, rồi từng trang tính. */
export function readBiff(s: Uint8Array): string[][] | null {
  if (s.length < 8 || view(s).getUint16(4, true) !== 0x0600) return null;
  let first = -1, sst: Rec[] = [], inSst = false;
  for (const r of records(s, 0)) {
    if (r.id === 0x2f) return null; // có mật khẩu
    if (r.id === 0x85 && first < 0 && r.data[5] === 0) first = view(r.data).getUint32(0, true);
    if (r.id === 0xfc) { sst = [r]; inSst = true; } else if (inSst && r.id === 0x3c) sst.push(r); else inSst = false;
    if (r.id === 0x0a) break;
  }
  if (first < 0) return null;
  const words: string[] = [];
  if (sst.length) { const run = new Run(sst.map((r) => r.data)); run.skip(4); for (let n = run.u32(); n > 0; n--) words.push(run.text()); }
  const rows: string[][] = [], put = (r: number, c: number, v: string) => { while (rows.length <= r) rows.push([]); const row = rows[r]!; while (row.length < c) row.push(''); row[c] = v; };
  let depth = 0, wait: [number, number] | null = null;
  for (const { id, data } of records(s, first)) {
    if (id === 0x809) { depth++; continue; }
    if (id === 0x0a) { if (--depth === 0) break; continue; }
    if (depth !== 1 || data.length < 2) continue;
    const d = view(data), str = (at: number) => new Run([data.subarray(at)]).text();
    if (id === 0x207 && wait) { put(...wait, str(0)); wait = null; continue; }
    if (![0xfd, 0x204, 0xd6, 0x203, 0x27e, 0xbd, 0x06].includes(id)) continue;
    const r = d.getUint16(0, true), c = d.getUint16(2, true);
    if (id === 0xfd) put(r, c, words[d.getUint32(6, true)] ?? '');
    else if (id === 0x204 || id === 0xd6) put(r, c, str(6));
    else if (id === 0x203) put(r, c, String(d.getFloat64(6, true)));
    else if (id === 0x27e) put(r, c, String(rk(d.getInt32(6, true))));
    else if (id === 0xbd) for (let k = 0; 4 + k * 6 + 6 <= data.length - 2; k++) put(r, c + k, String(rk(d.getInt32(4 + k * 6 + 2, true))));
    else if (d.getUint16(12, true) !== 0xffff) put(r, c, String(d.getFloat64(6, true)));
    else if (data[6] === 0) wait = [r, c]; // công thức ra chữ: chữ nằm ở bản ghi ngay sau
  }
  return rows;
}
