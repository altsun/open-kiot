// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:18 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-KE — dựng tệp .xlsx nhỏ cho test: ZIP thật (nén deflate) với các phần như Excel ghi.
import { deflateRawSync } from 'node:zlib';

export function zip(files: Record<string, string>, stored = false): Uint8Array {
  const local: Buffer[] = [], dir: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), raw = Buffer.from(text), data = stored ? raw : deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(stored ? 0 : 8, 8); h.writeUInt16LE(n.length, 26); // độ dài để trống ở đầu mục, như tệp ghi theo luồng
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(stored ? 0 : 8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    local.push(h, n, data); dir.push(c, n);
    at += 30 + n.length + data.length;
  }
  const d = Buffer.concat(dir), end = Buffer.alloc(22), count = Object.keys(files).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(d.length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...local, d, end]));
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const abc = 'ABCDEFGHIJ';
/** Chữ vào bảng chuỗi dùng chung; ô trống bỏ hẳn khỏi XML, như Excel. */
export function xlsxOf(rows: readonly (readonly (string | number)[])[]): Uint8Array {
  const shared: string[] = [], put = (s: string) => { const i = shared.indexOf(s); return i >= 0 ? i : shared.push(s) - 1; };
  const body = rows.map((r, i) => `<row r="${i + 1}">${r.map((x, j) => (x === '' ? '' : typeof x === 'number' ? `<c r="${abc[j]}${i + 1}"><v>${x}</v></c>` : `<c r="${abc[j]}${i + 1}" s="1" t="s"><v>${put(x)}</v></c>`)).join('')}</row>`).join('');
  return zip({
    '[Content_Types].xml': '<Types/>',
    'xl/workbook.xml': '<workbook xmlns:r="x"><sheets><sheet name="Thu tu kiem" sheetId="7" r:id="rId3"/><sheet name="Khac" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Type="t" Target="worksheets/sheet1.xml"/><Relationship Id="rId3" Type="t" Target="worksheets/sheet2.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1"><v>999</v></c></row></sheetData></worksheet>',
    'xl/worksheets/sheet2.xml': `<worksheet><sheetData>${body}</sheetData></worksheet>`,
    'xl/sharedStrings.xml': `<sst>${shared.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join('')}</sst>`,
  });
}
