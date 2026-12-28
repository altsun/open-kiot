// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:34 AM Johnny Chu - Chu Hoàng Anh] L2-DHQL — MODEL ghi một trang tính .xlsx thật (ZIP không nén + XML), không thêm thư viện. Ô tiền ghi đúng chuỗi thập phân của máy chủ, không qua số thực; chữ người dùng gõ luôn là ô chữ, không thành công thức.
/** Ô chữ là chuỗi; ô số là { n: chuỗi thập phân }. */
export type Cell = string | { n: string };

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (b: Uint8Array): number => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const head = (size: number, puts: readonly (readonly [at: number, value: number, bytes: 2 | 4])[]): Uint8Array => {
  const d = new DataView(new ArrayBuffer(size));
  for (const [at, value, bytes] of puts) if (bytes === 4) d.setUint32(at, value, true); else d.setUint16(at, value, true);
  return new Uint8Array(d.buffer);
};
function join(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const UTF8 = 0x0800, DAY = 0x21; // ngày 01-01-1980: tệp cùng nội dung thì giống nhau từng byte
function zip(files: Record<string, string>): Uint8Array {
  const text = new TextEncoder(), local: Uint8Array[] = [], dir: Uint8Array[] = [];
  let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const n = text.encode(name), data = text.encode(body), crc = crc32(data), len = data.length;
    local.push(head(30, [[0, 0x04034b50, 4], [4, 20, 2], [6, UTF8, 2], [12, DAY, 2], [14, crc, 4], [18, len, 4], [22, len, 4], [26, n.length, 2]]), n, data);
    dir.push(head(46, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, UTF8, 2], [14, DAY, 2], [16, crc, 4], [20, len, 4], [24, len, 4], [28, n.length, 2], [42, at, 4]]), n);
    at += 30 + n.length + len;
  }
  const d = join(dir), count = Object.keys(files).length;
  return join([...local, d, head(22, [[0, 0x06054b50, 4], [8, count, 2], [10, count, 2], [12, d.length, 4], [16, at, 4]])]);
}

// XML 1.0 không nhận ký tự điều khiển: còn một ký tự là Excel báo tệp hỏng
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const colName = (i: number): string => (i < 26 ? '' : colName(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
const NUMBER = /^-?\d+(\.\d+)?$/;
const cell = (x: Cell, ref: string, bold: boolean): string => {
  if (typeof x === 'string') return x === '' ? '' : `<c r="${ref}" t="inlineStr"${bold ? ' s="1"' : ''}><is><t xml:space="preserve">${esc(x)}</t></is></c>`;
  if (!NUMBER.test(x.n)) throw new Error(`Ô số không hợp lệ: ${x.n}`);
  return `<c r="${ref}" s="${bold ? 3 : 2}"><v>${x.n}</v></c>`;
};
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PKG = 'http://schemas.openxmlformats.org/package/2006';

/** Dòng đầu và dòng cuối in đậm (tiêu đề, dòng tổng); `widths` là độ rộng cột theo số chữ. */
export function writeBook(sheet: string, rows: readonly (readonly Cell[])[], widths: readonly number[] = []): Uint8Array {
  const name = esc(sheet.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  const body = rows.map((r, i) => `<row r="${i + 1}">${r.map((x, j) => cell(x, `${colName(j)}${i + 1}`, i === 0 || i === rows.length - 1)).join('')}</row>`).join('');
  const cols = widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  const xf = (font: 0 | 1, num: 0 | 4) => `<xf numFmtId="${num === 4 ? 164 : 0}" fontId="${font}" fillId="0" borderId="0" xfId="0"${num ? ' applyNumberFormat="1"' : ''}${font ? ' applyFont="1"' : ''}/>`;
  return zip({
    '[Content_Types].xml': `${XML}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${XML}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.##"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4">${xf(0, 0)}${xf(1, 0)}${xf(0, 4)}${xf(1, 4)}</cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${XML}<worksheet xmlns="${MAIN}">${cols}<sheetData>${body}</sheetData></worksheet>`,
  });
}
export const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
