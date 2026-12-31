import { useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import { CURATED_BOOKLIST, FIVE_STAGE_ROADMAP, OFFICIAL_CHANNELS } from '../data/curatedBooklistData';
import { bookById, bookURL, type BookId } from '../data/library';

const groups: Record<string,BookId[]> = {
  'bk-tebukuro':['tebukuro','gon'], 'bk-kumonoito':['kumonoito','toshishun','mikan'],
  'bk-ginga':['gingatetsudou','chumon'], 'bk-merosu':['merosu','ningen'],
  'bk-kusamakura':['kusamakura','kokoro','neko'], 'bk-sangetsuki':['sangetsuki','riryo','meijin'],
  'bk-lemon':['lemon','sakura-tree'], 'bk-inyei':['inyei','sasame','bunsho'],
  'bk-sakura':['sakuranomori'], 'bk-makura':['makura'], 'bk-hojouki':['hojouki','hojo-modern','tsurezure','heike'],
  'bk-genji':['genji'],
};
const categories: Record<string, string> = {
  all:'全部', beginner:'初读', 'modern-lit':'近代文学','style-masterpiece':'文体',classical:'古典','zgen-novel':'当代小说',manga:'漫画',
};
export default function Sources() {
  const [q, search] = useState(() => CURATED_BOOKLIST.find(b => b.id === location.hash.split('/')[2])?.titleJa || '');
  const [cat, choose] = useState('all');
  const selected = CURATED_BOOKLIST.filter(b => (cat === 'all' || b.category === cat)
    && (b.titleJa + b.authorJa + b.noteZh + b.eraOrGenre).toLowerCase().includes(q.trim().toLowerCase()));
  return <div className="reading-sources">
    <details><summary>从分级多读到古典文学 · 五阶段书单</summary>
      {FIVE_STAGE_ROADMAP.map(stage => <p key={stage.stage}><strong>{stage.stage}</strong>　{stage.items}</p>)}
    </details>
    <div className="shelf-filter">
      <div className="choices">{Object.entries(categories).map(([id,name]) => <button key={id} aria-pressed={cat === id} onClick={() => choose(id)}>{name}</button>)}</div>
      <label className="search-field"><Search /><input type="search" aria-label="检索书单" placeholder="书目、作者" value={q} onChange={e => search(e.target.value)} /></label>
    </div>
    {!selected.length && <p>没有符合的书目。</p>}
    {selected.map(b => <div className="resource-row" key={b.id}>
      <h2 lang="ja">{b.titleJa}<small>{b.authorJa}　{b.difficulty}</small></h2>
      <div><p>{b.noteZh}</p>
        <div>{groups[b.id]?.map(k => {
          const book = bookById(k)!;
          return <a key={k} href={bookURL(book)}>{book.title} · {book.id==='bunsho'?'影印全本':'全本'}</a>;
        })}
        {b.inAppWorkId && <a href={'#reading/guide/' + b.inAppWorkId}>{b.id === 'bk-oshi' ? '原创语感专题' : '精读选段'}</a>}
        {b.editions?.map(([title,url]) => <a key={url} href={url} target="_blank" rel="noreferrer">{title}<ArrowUpRight /></a>)}</div>
      </div>
    </div>)}
    <h2 className="channel-title">延伸阅读</h2>
    <div className="channel-grid">
      {OFFICIAL_CHANNELS.map(c => <a key={c.id} href={c.url} target="_blank" rel="noreferrer">
        <h3>{c.name} ↗</h3><p>{c.descZh}</p>
      </a>)}
    </div>
  </div>;
}
