import { useState } from 'react';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import type { JLPTLevel } from '../../types';

export const levels: JLPTLevel[] = ['N5','N4','N3','N2','N1'];

export function StudioHeading<T extends string>({ title, ja, tabs, current, choose }: {
  title: string; ja: string; tabs: Record<T, string>; current: T; choose: (key: T) => void;
}) {
  return <header className="studio-heading">
    <div className="section-title"><h1>{title}</h1><span lang="ja">{ja}</span></div>
    <div className="choices">{(Object.keys(tabs) as T[]).map(key =>
      <button key={key} onClick={() => choose(key)} aria-pressed={current === key}>{tabs[key]}</button>)}</div>
  </header>;
}

export function SearchField({ query, change, placeholder }: {
  query: string; change: (s: string) => void; placeholder: string;
}) {
  return <label className="search-field"><Search />
    <input type="search" placeholder={placeholder} aria-label={placeholder} value={query} onChange={e => change(e.currentTarget.value)} />
  </label>;
}

export function ListPager({ page, pages, turn }: { page: number; pages: number; turn: (n: number) => void }) {
  const [entry, set] = useState<string | null>(null);
  if (pages <= 1) return null;
  return <form className="list-pager" onSubmit={e => {
    e.preventDefault();
    if (entry && Number.isInteger(Number(entry))) turn(Math.max(1,Math.min(pages,Number(entry))));
    set(null);
  }}>
    <button type="button" className="icon-button" disabled={page <= 1} aria-label="上一页" onClick={() => turn(page-1)}><ArrowLeft /></button>
    <input type="number" inputMode="numeric" aria-label="输入页码后按回车" min={1} max={pages}
      value={entry ?? page} onChange={e => set(e.target.value)} onFocus={e => e.target.select()} onBlur={() => set(null)}/>
    <span>/　{pages} 页</span>
    <button type="button" className="icon-button" disabled={page >= pages} aria-label="下一页" onClick={() => turn(page+1)}><ArrowRight /></button>
  </form>;
}
