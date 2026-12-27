#!/usr/bin/env node
// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 09:58 AM Johnny Chu - Chu Hoàng Anh] POS-PARITY — bảng điểm Kiot so với OpenPOS, sinh từ bằng chứng (chủ 2026-12-27: "phân tích open-pos kỹ từng nghiệp vụ, menu, function nhỏ nhất để lập scoreboard, vừa port vừa tích luỹ silk, tracking được").
//   Mốc 100%: kiểm kê OpenPOS ở docs/nghiem-thu/pos-inventory/*.jsonl (ghim commit trong meta.json), mỗi dòng một chức năng nhỏ nhất.
//   Ánh xạ: docs/nghiem-thu/pos-parity-map.json — id kiểm kê ⇒ { tests: ["tệp::đoạn tên test"], silk: ["id sợi"], decision: PORT|CORE|DROP, approved_by?, reason? }.
//   Một chức năng ĐẠT khi mọi test ghi trong ánh xạ có thật (tệp có, chứa đoạn tên); ĐÃ CHẠY khi các tệp test đó nằm trong lượt PASS mới nhất ở docs/trust/bien-nhan.
//   [2026-12-27 11:59 AM Johnny Chu - Chu Hoàng Anh] TICH-HOP-2 — chức năng GIAO DIỆN (POS-UI…) chỉ đạt khi có test chạy ở apps/web; mới có test máy chủ ⇒ cột "Chờ màn", không tính đạt. Lượt e2e-web PASS cùng commit cũng tính là đã chạy.
//   DROP chỉ rời mẫu số khi có approved_by (chủ duyệt); không thì vẫn tính 0. Không chấm tay.
//   node tools/diem-pos.mjs            in bảng
//   node tools/diem-pos.mjs --write    ghi docs/nghiem-thu/POS-PARITY.md + pos-parity-summary.json
//   node tools/diem-pos.mjs --check    thoát 1 khi tệp sinh đã cũ, ánh xạ trỏ id không có, test không tìm thấy, hoặc sợi Silk không có
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const INV = join(ROOT, 'docs/nghiem-thu/pos-inventory');
const MAP = join(ROOT, 'docs/nghiem-thu/pos-parity-map.json');
const OUT_MD = join(ROOT, 'docs/nghiem-thu/POS-PARITY.md');
const OUT_JSON = join(ROOT, 'docs/nghiem-thu/pos-parity-summary.json');
const RUNS = join(ROOT, 'docs/trust/bien-nhan/runs');
const SILK = join(ROOT, 'docs/silk');

const meta = JSON.parse(readFileSync(join(INV, 'meta.json'), 'utf8'));
const inv = [];
for (const f of readdirSync(INV).filter((x) => x.endsWith('.jsonl')).sort()) {
  readFileSync(join(INV, f), 'utf8').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    try { inv.push(JSON.parse(line)); } catch { throw new Error(`${f}:${i + 1} không phải JSON`); }
  });
}
const map = existsSync(MAP) ? JSON.parse(readFileSync(MAP, 'utf8')).items ?? {} : {};
const problems = [];
const ids = new Set();
for (const r of inv) { if (ids.has(r.id)) problems.push(`id trùng ${r.id}`); ids.add(r.id); }
for (const id of Object.keys(map)) if (!ids.has(id)) problems.push(`ánh xạ trỏ id không có: ${id}`);

// lượt PASS mới nhất (run_id sắp theo thời gian)
let lastRun = null;
if (existsSync(RUNS)) {
  for (const r of readdirSync(RUNS).sort().reverse()) {
    const m = JSON.parse(readFileSync(join(RUNS, r, 'manifest.json'), 'utf8'));
    if (m.status !== 'PASS') continue;
    const planF = join(RUNS, r, 'artifacts/plan.json');
    // [2026-12-27 11:51 AM Johnny Chu - Chu Hoàng Anh] TICH-HOP-1 — lượt không có kế hoạch tệp (báo cáo intake, lượt so chuẩn) không cho biết tệp nào đã chạy: bỏ qua, nếu không cột "đã chạy" tụt về 0
    if (!existsSync(planF)) continue;
    const files = JSON.parse(readFileSync(planF, 'utf8')).batches.flatMap((b) => b.files);
    lastRun = { run_id: r, commit: m.source?.commit ?? null, files: new Set(files) };
    break;
  }
  // lượt Playwright (bizcity-evidence run --kind acceptance --name e2e-web --report-file <junit>): chỉ nhận khi cùng commit với lượt test
  for (const r of lastRun ? readdirSync(RUNS).sort().reverse() : []) {
    const m = JSON.parse(readFileSync(join(RUNS, r, 'manifest.json'), 'utf8'));
    const junit = join(RUNS, r, 'artifacts/junit.xml');
    if (m.status !== 'PASS' || m.scope?.name !== 'e2e-web' || m.source?.commit !== lastRun.commit || !existsSync(junit)) continue;
    for (const [, f] of readFileSync(junit, 'utf8').matchAll(/<testsuite name="([^"]+\.e2e\.ts)"/g)) lastRun.files.add(`apps/web/e2e/${f}`);
    lastRun.e2e = r;
    break;
  }
}
const silkIds = new Set(existsSync(SILK) ? readdirSync(SILK).filter((f) => f.endsWith('.silk.md')).map((f) => f.replace(/\.silk\.md$/, '')) : []);
const fileCache = new Map();
const testFound = (ref) => {
  const [file, frag] = ref.split('::');
  if (!fileCache.has(file)) fileCache.set(file, existsSync(join(ROOT, file)) ? readFileSync(join(ROOT, file), 'utf8') : null);
  const src = fileCache.get(file);
  return { file, ok: src !== null && (!frag || src.includes(frag)) };
};

const rows = inv.map((r) => {
  const m = map[r.id] ?? {};
  const tests = (m.tests ?? []).map(testFound);
  for (const t of tests) if (!t.ok) problems.push(`${r.id}: không thấy test ${t.file}`);
  for (const s of m.silk ?? []) if (!silkIds.has(s.split('@')[0]) && !s.includes(':')) problems.push(`${r.id}: không có sợi Silk ${s}`);
  const dropped = m.decision === 'DROP' && m.approved_by;
  const proven = !dropped && tests.length > 0 && tests.every((t) => t.ok);
  const waiting = proven && /^POS-UI/.test(r.id) && !tests.some((t) => t.file.startsWith('apps/web/'));
  const done = proven && !waiting;
  const ran = done && !!lastRun && tests.every((t) => lastRun.files.has(t.file));
  return { id: r.id, area: r.area, dropped, done, waiting, ran, silk: (m.silk ?? []).length > 0 };
});

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const areas = [...new Set(rows.map((r) => r.area))].sort((a, b) => a.localeCompare(b, 'vi'));
const tally = (rs) => { const n = rs.filter((r) => !r.dropped); const d = n.filter((r) => r.done).length; const x = n.filter((r) => r.ran).length; const s = n.filter((r) => r.silk).length; const w = n.filter((r) => r.waiting).length;
  return { total: n.length, done: d, waiting_ui: w, ran: x, silk: s, dropped: rs.length - n.length, done_pct: pct(d, n.length), ran_pct: pct(x, n.length), silk_pct: pct(s, n.length) }; };
const byArea = Object.fromEntries(areas.map((a) => [a, tally(rows.filter((r) => r.area === a))]));
const all = tally(rows);
const summary = { schema: 'kiot_pos_parity_summary@1', baseline: meta, last_run: lastRun ? { run_id: lastRun.run_id, commit: lastRun.commit, ...(lastRun.e2e ? { e2e_run_id: lastRun.e2e } : {}) } : null, overall: all, areas: byArea };

const md = [
  '# Bảng điểm Open Kiot so với OpenPOS',
  '',
  '<!-- tệp sinh bằng node tools/diem-pos.mjs --write — không sửa tay -->',
  '',
  `Mốc 100%: kiểm kê OpenPOS \`${meta.repo}@${meta.sha}\` — ${inv.length} chức năng nhỏ nhất (${(meta.parts ?? []).join(', ')}). Lượt máy mới nhất: ${lastRun ? `\`${lastRun.run_id}\`${lastRun.e2e ? `, trình duyệt \`${lastRun.e2e}\`` : ''}` : 'chưa có'}.`,
  '',
  'Cột: **Có test** = test Kiot ghi trong ánh xạ có thật; chức năng giao diện phải có test ở `apps/web` · **Chờ màn** = máy chủ xong, chưa có màn, không tính đạt · **Đã chạy** = test đó nằm trong lượt PASS mới nhất · **Có Silk** = chức năng đã gắn sợi Silk. DROP chỉ rời mẫu số khi chủ duyệt.',
  '',
  '| Nhóm | Chức năng | Có test | % | Đã chạy | % | Chờ màn | Có Silk | % |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|',
  ...areas.map((a) => { const t = byArea[a]; return `| ${a} | ${t.total} | ${t.done} | ${t.done_pct} | ${t.ran} | ${t.ran_pct} | ${t.waiting_ui} | ${t.silk} | ${t.silk_pct} |`; }),
  `| **Tổng** | **${all.total}** | **${all.done}** | **${all.done_pct}** | **${all.ran}** | **${all.ran_pct}** | **${all.waiting_ui}** | **${all.silk}** | **${all.silk_pct}** |`,
  '',
].join('\n');

const arg = process.argv[2];
if (arg === '--write') {
  writeFileSync(OUT_MD, md);
  writeFileSync(OUT_JSON, JSON.stringify(summary, null, 2) + '\n');
  console.log(`đã ghi POS-PARITY.md: ${all.done}/${all.total} có test (${all.done_pct}%), ${all.waiting_ui} chờ màn, ${all.ran_pct}% đã chạy, ${all.silk_pct}% có Silk`);
} else if (arg === '--check') {
  const stale = !existsSync(OUT_MD) || readFileSync(OUT_MD, 'utf8') !== md || !existsSync(OUT_JSON) || readFileSync(OUT_JSON, 'utf8') !== JSON.stringify(summary, null, 2) + '\n';
  if (stale) problems.push('POS-PARITY.md / pos-parity-summary.json đã cũ — chạy node tools/diem-pos.mjs --write');
  for (const p of problems) console.error('LỖI ' + p);
  console.log(problems.length ? 'KẾT LUẬN: FAIL' : `KẾT LUẬN: PASS — ${all.done_pct}% có test, ${all.ran_pct}% đã chạy, ${all.silk_pct}% có Silk`);
  process.exit(problems.length ? 1 : 0);
} else {
  console.log(md);
  for (const p of problems) console.error('LỖI ' + p);
}
