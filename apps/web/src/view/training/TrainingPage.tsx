// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 09:52 PM Johnny Chu - Chu Hoàng Anh] L4-DAO-TAO — VIEW màn Đào tạo nhân viên: danh sách bài bên trái, bài đang chọn bên phải. ADAPT open-pos@104b3075:react/src/features/backoffice/TrainingPage.tsx trên web-shell.
import { useMemo } from 'react';
import { State } from '@bizcity/web-shell/ui-kit';
import { useCounter } from '../../controller/sale/useCounter';
import { useFresh } from '../../controller/useFresh';
import { useSaleT } from '../../i18n/sale';
import { saleApi, type Identity } from '../../model/sale/api';
import type { Words } from '../../model/report/grid';
import { loadTraining, trainingAt, trainingHash, videoUrl, type Lesson, type Training } from '../../model/training';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { Waiting } from '../stock/parts';
import './training.css';

export function TrainingPage({ call, identity, hash, onSignedOut }: CounterPageProps & { identity?: Identity; hash: string }) {
  const c = useCounter(useMemo(() => saleApi(call), [call]), identity), w = useSaleT();
  const r = useFresh('dao-tao', () => loadTraining(call));
  const items = r.data?.items ?? [], now = trainingAt(items, hash);
  return (
    <CounterFrame c={c} here="training" call={call} onSignedOut={onSignedOut} t={w.t} f={w.f}>{() => (
      <main className="ks-orders dt">
        {!r.data ? <Waiting error={r.error} title="dao_failed" retry={r.again} t={w.t} f={w.f} /> : !now ? <State kind="empty" title={w.t('dao_empty')} /> : (
          <>
            <nav aria-label={w.t('dao_list')}>{items.map((x) => <a key={x.code} href={trainingHash(x.code)} aria-current={x === now ? 'page' : undefined}>{x.title}</a>)}</nav>
            <Body key={now.code} x={now} w={w} />
          </>
        )}
      </main>)}
    </CounterFrame>
  );
}
function Body({ x, w: { t } }: { x: Training; w: Words }) {
  return (
    <section aria-label={x.title}>
      <h2>{x.title}</h2><small>{x.type ? `${x.type} / ` : ''}{t('dao_topics', { n: x.tabs.length })}</small>
      {x.tabs.map((tab, i) => <div key={i}><h3>{tab.title}</h3><div className="dt-lessons">{tab.lessons.map((l, n) => <One key={n} n={n + 1} l={l} t={t} />)}</div></div>)}
    </section>
  );
}
function One({ n, l, t }: { n: number; l: Lesson; t: Words['t'] }) {
  return (
    <article className="ks-card">
      <h4>{n}. {l.title}</h4>
      {l.youtube_id ? <iframe src={videoUrl(l.youtube_id)} title={l.title} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /> : null}
      {l.description ? <p className="dt-text">{l.description}</p> : null}
      {l.faqs.length ? <><b>{t('dao_faqs')}</b>{l.faqs.map((q, i) => <details key={i}><summary>{q.question}</summary><p className="dt-text">{q.answer}</p></details>)}</> : null}
      {l.resources.length ? <><b>{t('dao_docs')}</b><ul>{l.resources.map((d, i) => <li key={i}><a href={d.url} target="_blank" rel="noreferrer">{d.title}</a> <small>{d.type}</small></li>)}</ul></> : null}
    </article>
  );
}
