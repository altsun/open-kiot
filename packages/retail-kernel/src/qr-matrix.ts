// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — vẽ mã QR (ISO/IEC 18004, kiểu byte, mức sửa lỗi M, bản 1–10) thành lưới đen trắng. Tự tính nên máy bán mất mạng vẫn hiện được mã, không gửi nội dung chuyển khoản sang dịch vụ vẽ ảnh nào.

/** [số khối nhóm 1, byte dữ liệu mỗi khối nhóm 1, số khối nhóm 2, byte sửa lỗi mỗi khối] của mức M; khối nhóm 2 dài hơn một byte. */
const BLOCKS = [[1, 16, 0, 10], [1, 28, 0, 16], [1, 44, 0, 26], [2, 32, 0, 18], [2, 43, 0, 24], [4, 27, 0, 16], [4, 31, 0, 18], [2, 38, 2, 22], [3, 36, 2, 22], [4, 43, 1, 26]] as const;
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]] as const;

const mul = (a: number, b: number): number => { let r = 0; for (let i = 7; i >= 0; i--) { r = (r << 1) ^ ((r >>> 7) * 0x11d); r ^= ((b >>> i) & 1) * a; } return r; };
function ecc(data: readonly number[], n: number): number[] {
  const g = Array<number>(n).fill(0); g[n - 1] = 1;
  for (let i = 0, root = 1; i < n; i++, root = mul(root, 2)) for (let j = 0; j < n; j++) g[j] = mul(g[j]!, root) ^ (g[j + 1] ?? 0);
  const r = Array<number>(n).fill(0);
  for (const b of data) { const f = b ^ r.shift()!; r.push(0); for (let j = 0; j < n; j++) r[j]! ^= mul(g[j]!, f); }
  return r;
}

function codewords(bytes: Uint8Array): { version: number; words: number[] } {
  const head = (v: number) => (v < 10 ? 2 : 3); // 4 bit kiểu + 8 hoặc 16 bit độ dài, làm tròn lên byte
  const version = BLOCKS.findIndex(([a, n, b], i) => bytes.length + head(i + 1) <= a * n + b * (n + 1)) + 1;
  if (version === 0) throw new RangeError(`Nội dung mã QR quá dài (${bytes.length} byte)`);
  const [a, n, b, e] = BLOCKS[version - 1]!, cap = a * n + b * (n + 1), bits: number[] = [];
  const put = (v: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(4, 4); put(bytes.length, version < 10 ? 8 : 16);
  for (const x of bytes) put(x, 8);
  put(0, Math.min(4, cap * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((s, x) => s * 2 + x, 0));
  for (let pad = 0xec; data.length < cap; pad ^= 0xec ^ 0x11) data.push(pad);
  const blocks = Array.from({ length: a + b }, (_, i) => { const from = i * n + Math.max(0, i - a); return data.slice(from, from + n + (i >= a ? 1 : 0)); });
  const checks = blocks.map((x) => ecc(x, e)), words: number[] = [];
  for (let i = 0; i <= n; i++) for (const x of blocks) if (i < x.length) words.push(x[i]!);
  for (let i = 0; i < e; i++) for (const x of checks) words.push(x[i]!);
  return { version, words };
}

const MASKS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (_x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
/** Điểm phạt của chuẩn: đoạn cùng màu dài, ô vuông 2×2, hình giống ô định vị, lệch tỷ lệ đen. */
function penalty(m: readonly boolean[][]): number {
  const n = m.length; let p = 0, dark = 0;
  for (const at of [(i: number, j: number) => m[i]![j]!, (i: number, j: number) => m[j]![i]!]) for (let i = 0; i < n; i++) {
    let run = 0, line = '';
    for (let j = 0; j < n; j++) { run = j > 0 && at(i, j) === at(i, j - 1) ? run + 1 : 1; if (run === 5) p += 3; else if (run > 5) p++; line += at(i, j) ? '1' : '0'; }
    for (let j = 0; j + 11 <= n; j++) { const s = line.slice(j, j + 11); if (s === '10111010000' || s === '00001011101') p += 40; }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = m[y]![x]!; if (c) dark++; if (y > 0 && x > 0 && c === m[y - 1]![x] && c === m[y]![x - 1] && c === m[y - 1]![x - 1]) p += 3; }
  return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
}

/** Byte UTF-8 của chữ; không dựa vào API của trình duyệt hay Node. */
const utf8 = (s: string): Uint8Array => Uint8Array.from([...encodeURIComponent(s).matchAll(/%([0-9A-F]{2})|[^%]/g)].map((x) => (x[1] ? parseInt(x[1], 16) : x[0].charCodeAt(0))));
/** Lưới ô của mã QR: `true` là ô đen; chưa gồm viền trắng 4 ô bắt buộc quanh mã. */
export function qrMatrix(text: string): boolean[][] {
  const { version, words } = codewords(utf8(text)), n = version * 4 + 17;
  const m = Array.from({ length: n }, () => Array<boolean>(n).fill(false)), fixed = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const set = (x: number, y: number, on: boolean) => { if (x >= 0 && y >= 0 && x < n && y < n) { m[y]![x] = on; fixed[y]![x] = true; } };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]] as const) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
  const al = ALIGN[version - 1]!, last = al.length - 1;
  al.forEach((cx, i) => al.forEach((cy, j) => { if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1); }));
  const format = (mask: number) => {
    let r = mask; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const bits = ((mask << 10) | r) ^ 0x5412, bit = (i: number) => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  };
  format(0);
  if (version >= 7) { let r = version; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const bits = (version << 12) | r; for (let i = 0; i < 18; i++) { const on = ((bits >>> i) & 1) === 1, a = n - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, on); set(b, a, on); } }
  let k = 0;
  for (let right = n - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let v = 0; v < n; v++) for (const x of [right, right - 1]) { const y = ((right + 1) & 2) === 0 ? n - 1 - v : v; if (!fixed[y]![x]) { m[y]![x] = k < words.length * 8 && ((words[k >>> 3]! >>> (7 - (k & 7))) & 1) === 1; k++; } } }
  const flip = (mask: number) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y]![x] && MASKS[mask]!(x, y)) m[y]![x] = !m[y]![x]; };
  let best = 0, low = Infinity;
  for (let i = 0; i < 8; i++) { flip(i); format(i); const p = penalty(m); if (p < low) { low = p; best = i; } flip(i); }
  flip(best); format(best);
  return m;
}
