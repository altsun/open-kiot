// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:47 AM Johnny Chu - Chu Hoàng Anh] L2-HIEU-UNG — VIEW hiệu ứng động của giao diện theo dịp và nút bật / tắt. ADAPT open-pos@104b3075:templates/front/partials/shop-theme/hieu-ung-dip-le.php (hình tự vẽ, chỉ CSS + SVG): lớp hình nằm sau bảng hàng của cột trái, không nhận chuột, không che số tiền.
import type { ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { useEffects } from '../../../controller/settings/useEffects';
import type { Effect } from '../../../model/settings/effects';
import { Bird, Firework, Lantern, Reindeer, Sleigh, Snowman, TreeLights } from './drawings';
import './hieu-ung.css';

/** [vị trí ngang %, hoa, giây rơi, giây lệch]: lệch âm nên mở màn đã thấy cánh rải khắp. */
const PETALS = [[4, 'mai', 13, -2], [11, 'dao', 16, -9], [19, 'mai', 11, -5], [27, 'dao', 14, -12], [35, 'mai', 17, -3], [43, 'dao', 12, -7], [51, 'mai', 15, -10], [59, 'dao', 13, -1],
  [67, 'mai', 18, -14], [74, 'dao', 11, -6], [82, 'mai', 16, -8], [90, 'dao', 14, -4], [96, 'mai', 12, -11], [23, 'dao', 19, -15]] as const;
const SCENES: Record<Effect, () => ReactNode> = {
  noel: () => (
    <>
      {['to', 'vua', 'nho'].map((k) => <i key={k} className={`hu-tuyet hu-tuyet-${k}`} />)}
      <div className="hu-thong"><TreeLights /></div>
      <div className="hu-xe"><svg viewBox="0 0 320 100" width="320" height="100"><Sleigh /><Reindeer x={150} /><Reindeer x={225} /></svg></div>
      <div className="hu-nguoi-tuyet"><Snowman /></div>
    </>
  ),
  tet: () => (
    <>
      {PETALS.map(([left, kind, time, delay], i) => <i key={left} className={`hu-canh hu-canh-${kind}`} data-big={i % 3 === 0 || undefined} style={{ left: `${left}%`, animationDuration: `${time}s`, animationDelay: `${delay}s` }} />)}
      <div className="hu-den-long"><Lantern /></div><div className="hu-den-long"><Lantern /></div>
      <div className="hu-li-xi" />
      {['#E0A83A', '#E53935', '#F06292'].map((color) => <div key={color} className="hu-phao"><Firework color={color} /></div>)}
    </>
  ),
  'van-hoa': () => (
    <>
      <div className="hu-trong" />
      <div className="hu-dan-chim"><svg viewBox="0 0 360 120" width="360" height="120"><Bird x={0} y={30} scale={0.9} delay={0} /><Bird x={120} y={0} scale={0.7} delay={-0.3} /><Bird x={230} y={46} scale={0.8} delay={-0.6} /></svg></div>
      <div className="hu-sen" /><div className="hu-sen" />
    </>
  ),
};

/** Đặt trong cột trái của màn bán. Tắt thì gỡ hẳn, không còn gì chuyển động. */
export function ThemeEffects({ quay }: { quay: string }) {
  const { effect, on } = useEffects(quay);
  return effect && on ? <div className="hu" data-hieu-ung={effect} aria-hidden="true">{SCENES[effect]()}</div> : null;
}
export function EffectsButton({ quay, t }: { quay: string | null; t: ShellT }) {
  const { effect, on, toggle } = useEffects(quay);
  return effect ? <Btn size="sm" aria-pressed={on} title={t(on ? 'fx_off_hint' : 'fx_on_hint')} onClick={toggle}>{t(on ? 'fx_on' : 'fx_off')}</Btn> : null;
}
