// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:36 AM Johnny Chu - Chu Hoàng Anh] ACT-1 — action khai hai lần trong modules.ts, hai action cùng mã, hoặc mã lặp trong manifest: typecheck không báo, máy chủ mới hỏng lúc khởi động (xảy ra khi gộp nhánh ngày 27/12).
const lap = (xs) => [...new Set(xs.filter((x, i) => xs.indexOf(x) !== i))];

/** Tên action (kể cả `Object.values(X.actions)`) có mặt hơn một lần trong mảng actions của modules.ts. Không tìm thấy mảng ⇒ báo, không coi là đạt. */
export function dupActions(modulesTs) {
  const m = /\n\s*actions: \[([\s\S]*?)\n\s*\] as /.exec(modulesTs);
  if (!m) return ['(không tìm thấy mảng actions)'];
  return lap(m[1].replace(/\/\/.*$/gm, '').split(',').map((s) => s.trim()).filter(Boolean));
}

/** Cùng một mã ở hai chỗ defineAction. `files`: [{ path, text }]. */
export function dupActionIds(files) {
  const at = new Map();
  for (const { path, text } of files) for (const m of text.matchAll(/defineAction\(\{(?:(?!defineAction)[\s\S]){0,400}?\bid:\s*['"]([^'"]+)['"]/g)) at.set(m[1], [...(at.get(m[1]) ?? []), path]);
  return [...at].filter(([, p]) => p.length > 1).map(([id, p]) => `${id} (${p.join(', ')})`);
}

/** Chuỗi lặp trong một danh sách bất kỳ của manifest. */
export function dupInManifest(v, where = '') {
  if (Array.isArray(v)) return [...lap(v.filter((x) => typeof x === 'string')).map((x) => `${where}: ${x}`), ...v.flatMap((x, i) => dupInManifest(x, `${where}[${i}]`))];
  return v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => dupInManifest(x, where ? `${where}.${k}` : k)) : [];
}
