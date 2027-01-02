import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronRight, Plus, Volume2 } from 'lucide-react';
import { VOCAB_DECK, PITCH_MINIMAL_PAIRS } from '../data/vocabData';
import { spokenToken } from '../data/lines';
import { recordedLine } from '../data/recordedStories';
import { getRoute } from '../data/navigation';
import { levels, type FSRSRating, type JLPTLevel, type MorphemeToken, type SavedWord, type VocabItem } from '../types';
import { useReviewTime } from '../lib/useReviewTime';
import { useStudy } from '../context/StudyContext';
import { createNewFSRSCard, previewFSRSOptions, sampleForgettingCurve } from '../lib/fsrs';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { usePageVoice } from '../lib/readingVoice';
import { Dialog } from '../components/ui/Dialog';
import { VoicePicker } from '../components/ui/Preferences';
import { loadIndex, type Definition } from '../lib/lookup';
import { PitchAccentView } from '../components/japanese/PitchAccentView';
import { InteractiveText } from '../components/japanese/InteractiveText';
import { ListPager, SearchField, StudioHeading } from '../components/ui/StudyTools';
import '../styles/review.css';

type Item = SavedWord & { id: string; detail?: VocabItem };
const featured: Item[] = VOCAB_DECK.map(v => ({
  id: v.id, word: v.word, reading: v.reading, meaning: v.meaningZh, level: v.jlpt, detail: v,
  example: v.example.tokens.map(t => t.surface).join(''), translation: v.example.translationZh,
}));
const tabs = { review:'复习', shelf:'我的词本', browse:'分级词库', pitch:'音调辨析' };
type Tab = keyof typeof tabs;
const dayTime = Intl.DateTimeFormat('zh-CN',{ month:'long', day:'numeric', hour:'2-digit', minute:'2-digit' });

function pronunciation(item: Item) {
  const label = item.id.startsWith('travel-') || item.id.startsWith('story-yamanashi-') ? item.word
    : item.id.startsWith('read-') ? spokenToken({surface:item.word,reading:item.reading})
      : item.reading.replace(/^[〜～]/,'') || item.reading;
  speakJapanese(label, {rate:0.86});
}

function ExampleSound({text}:{text:string}) {
  const [open, show] = useState(false);
  const excerpt = useMemo(() => recordedLine(text), [text]);
  const lines = useMemo(() => excerpt ? [] : [text], [excerpt,text]);
  const {page,clips,checking} = usePageVoice('摘录例句',lines);
  const play = (device=false, i=0) => {
    show(false);
    if (device) return speakJapanese(text,{deviceNarration:true});
    if (excerpt) return speakJapanese(text,excerpt);
    if (clips) {
      if (clips[i]) speakJapanese(text,{recording:clips[i].recording,onEnd:()=>play(false,i+1)});
      return;
    }
    speakJapanese(text,{onMissing:()=>show(true)});
  };
  return <>
    <button className="icon-button" aria-label="听例句" onClick={()=>play()}><Volume2 /></button>
    {open && <Dialog title="摘录例句" close={()=>show(false)}>
      <div className="preferences">
        <p lang="ja">{text}</p>
        <VoicePicker unit="例句" page={page} checking={checking} ready={!!clips} start={play}/>
      </div>
    </Dialog>}
  </>;
}

function turnCard() {
  const sheet = document.querySelector('.review-card');
  if (sheet && sheet.getBoundingClientRect().bottom > window.innerHeight - 82) {
    sheet.scrollIntoView({ block:'start' });
  }
}

function flipToTop() {
  document.querySelector('.studio-heading')?.scrollIntoView({ block:'start' });
}

function ForgettingCurveChart({
  stability,
  desiredRetention,
}: {
  stability: number;
  desiredRetention: number;
}) {
  const s = Math.max(0.1, stability);
  const maxDays = Math.max(4, Math.min(3650, Math.round(s * 2.6)));
  const pts = sampleForgettingCurve(s, maxDays, 36);

  const W = 340;
  const H = 148;
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const padB = 26;

  const mapX = (day: number) => padL + (day / maxDays) * (W - padL - padR);
  const mapY = (r: number) => padT + (1 - r) * (H - padT - padB);

  const linePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p.day).toFixed(1)} ${mapY(p.retention).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${mapX(maxDays)} ${mapY(0)} L ${mapX(0)} ${mapY(0)} Z`;
  const targetY = mapY(desiredRetention);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto overflow-visible">
      <defs>
        <linearGradient id="fsrsArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0.01" />
        </linearGradient>
      </defs>

      {[1, 0.75, 0.5, 0.25].map((r) => (
        <g key={r}>
          <line
            x1={padL}
            y1={mapY(r)}
            x2={W - padR}
            y2={mapY(r)}
            stroke="var(--border-hairline)"
            strokeDasharray="2 3"
          />
          <text
            x={padL - 6}
            y={mapY(r) + 3}
            textAnchor="end"
            fontSize="9"
            fill="var(--ink-muted)"
            fontFamily="var(--font-mono)"
          >
            {Math.round(r * 100)}%
          </text>
        </g>
      ))}

      <line
        x1={padL}
        y1={targetY}
        x2={W - padR}
        y2={targetY}
        stroke="var(--accent-secondary)"
        strokeWidth="1.2"
        strokeDasharray="4 3"
      />
      <text
        x={W - padR}
        y={targetY - 4}
        textAnchor="end"
        fontSize="9"
        fill="var(--accent-secondary)"
        fontFamily="var(--font-mono)"
      >
        目标 {Math.round(desiredRetention * 100)}%
      </text>

      <path d={areaPath} fill="url(#fsrsArea)" />
      <path
        d={linePath}
        fill="none"
        stroke="var(--accent-primary)"
        strokeWidth="2.4"
        className="stroke-run" pathLength={1}
      />

      {[0, Math.round(maxDays / 2), maxDays].map((d) => (
        <text
          key={d}
          x={mapX(d)}
          y={H - 6}
          textAnchor="middle"
          fontSize="9"
          fill="var(--ink-muted)"
          fontFamily="var(--font-mono)"
        >
          {d}天
        </text>
      ))}
    </svg>
  );
}


function AccentLab() {
  const [pair, pick] = useState(0);
  const [index, question] = useState(() => Math.floor(Math.random()*PITCH_MINIMAL_PAIRS[0].items.length));
  const [picked, answer] = useState<number | null>(null);
  const current = PITCH_MINIMAL_PAIRS[pair];
  const item = current.items[index];
  const withParticle = current.id !== 'mp-kaeru';
  function change(n: number) {
    const group = PITCH_MINIMAL_PAIRS[n];
    pick(n);
    question((index + 1 + Math.floor(Math.random() * (group.items.length-1))) % group.items.length);
    answer(null);
    stopJapaneseSpeech();
  }
  return <div className="workbench">
    <div>
      <div className="choices mb-5">{PITCH_MINIMAL_PAIRS.map((p,i) =>
        <button key={p.id} lang="ja" aria-pressed={i === pair} onClick={() => change(i)}>{p.reading}</button>)}</div>
      <div className="study-sheet accent-lab">
        <h2>哪个词符合图中的高低变化？</h2>
        <PitchAccentView pitch={item.pitch} showParticle={withParticle} />
        <div className="tone-picks">{current.items.map((v,i) => {
          const sample = v.example.replace(/\([^)]*\)/g, '');
          return <div key={v.word}>
            <button className={picked === null ? '' : i === index ? 'is-correct' : i === picked ? 'is-wrong' : ''}
              disabled={picked !== null} onClick={() => answer(i)}>
              <b lang="ja">{v.word}</b>{v.meaningZh}
            </button>
            {picked !== null && <>
              <PitchAccentView pitch={v.pitch} compact showParticle={withParticle} />
              <button className="text-link" lang="ja" onClick={() => speakJapanese(sample)}><Volume2 />{sample}</button>
            </>}
          </div>;
        })}</div>
        {picked !== null && <div className="tone-result" role="status">
          <strong>{picked === index ? '对了。' : '答案是「' + item.word + '」。'}</strong>{current.tip}
          <div className="button-row mt-4">
            <button className="button-outline" onClick={() => change(pair)}>再辨一遍</button>
            <button className="primary-action" onClick={() => change((pair+1)%PITCH_MINIMAL_PAIRS.length)}>下一组<ArrowRight /></button>
          </div>
        </div>}
      </div>
    </div>
    <aside className="studio-aside"><h2>看懂音调图</h2>
      <p>从左往右读，每个实心点是一拍。高点读得高，低点读得低。日语的高低音与用力重读不同。</p>
      <p>数字标出在哪一拍后降调，0 表示没有降调。名词后面的空心点是助词「が」。</p>
      <p>试试「橋」与「端」：两个词单独念都先低后高，加上助词就能听出区别。</p>
      <p className="text-caption">图示采用东京式常见读法。合成语音供例句跟读，不用它判断音高。</p>
    </aside>
  </div>;
}

function ReviewSide({ item, after, now }: { item: Item; after: string; now: number }) {
  const { profile, setDesiredRetention } = useStudy();
  const goal = Math.round(profile.desiredRetention * 100);
  const card = profile.fsrsCards[item.id];
  return <aside className="studio-aside review-progress">
    <h2>今日复习</h2>
    <div className="review-counts">
      <div><b>{profile.todayReviews}</b>已答</div>
      <div><b>{Object.values(profile.fsrsCards).filter(c => c.due <= now).length}</b>待复习</div>
    </div>
    {after && <p role="status">{after}</p>}
    {card?.lastReview ? <div>
      <p>上次复习　{dayTime.format(card.lastReview)}</p>
      <p>计划复习　{dayTime.format(card.due)}</p>
      <ForgettingCurveChart stability={card.stability} desiredRetention={profile.desiredRetention} />
      <p className="text-caption">这张卡从上次复习起的预计记忆率，曲线是模型估计，并非实测成绩。</p>
    </div> : <p>先回忆读音和意思，再翻面核对。按真实感受打分，越生疏的词会越早回来。</p>}
    <details>
      <summary>间隔设置 · {goal}%</summary>
      <label>目标记忆率 {goal}%
        <input type="range" min={75} max={97} value={goal} onChange={e => setDesiredRetention(Number(e.target.value)/100)} />
      </label>
      <p className="text-caption">目标调高会让以后的复习更频繁，不改变已经排好的日期。</p>
    </details>
    <p className="text-caption key-tips">空格翻面，数字 1–4 评分。</p>
  </aside>;
}

function Review({ items, selected, start, changeTab }: {
  items: Item[]; selected: string; start: (id?: string) => void; changeTab: (t: Tab) => void;
}) {
  const { profile, gradeFSRSCard, knownBases } = useStudy();
  const now = useReviewTime(profile.fsrsCards);
  const [queue] = useState(() => {
    const cards = profile.fsrsCards;
    if (selected && items.some(i => i.id === selected)) return [selected];
    const due = items.filter(i => cards[i.id]?.due <= now).sort((a,b) => cards[a.id].due - cards[b.id].due);
    const list = due.length ? due : items.filter(i => !cards[i.id]);
    return list.slice(0,5).map(w => w.id);
  });
  const [step, setStep] = useState(0);
  const [revealed, show] = useState(false);
  const [token, inspect] = useState<MorphemeToken | null>(null);
  const [last, setLast] = useState('');
  const item = items.find(v => v.id === queue[step]);
  const pending = items.filter(i => profile.fsrsCards[i.id]?.due <= now).length;
  const hasNext = pending || items.some(i => !profile.fsrsCards[i.id]);
  const reveal = () => {
    show(true);
    requestAnimationFrame(turnCard);
  };
  const grade = (rating: FSRSRating) => {
    if (!item || !revealed) return;
    const next = gradeFSRSCard(item.id,rating);
    setLast('「' + item.word + '」下次复习：' + dayTime.format(next.due));
    inspect(null);
    show(false);
    setStep(step+1);
    stopJapaneseSpeech();
    if ((document.querySelector('.review-card')?.getBoundingClientRect().top ?? 0) < 0) flipToTop();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!item || e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.repeat ||
          document.querySelector('dialog[open]') || (e.target as Element).closest('input,select,textarea,summary')) return;
      if (e.code === 'Space' && !revealed && !(e.target as Element).closest('button,a')) {
        e.preventDefault(); reveal();
      }
      if (revealed && /^[1-4]$/.test(e.key)) grade(Number(e.key) as FSRSRating);
    };
    window.addEventListener('keydown',key);
    return () => window.removeEventListener('keydown',key);
  });
  if (!item) return <div className="study-sheet review-done" role="status">
    <span lang="ja">{step ? 'おつかれさま。' : 'また明日。'}</span>
    <h2>{step ? '这一轮复习了 ' + step + ' 张卡' : '现在没有到期的词'}</h2>
    {last && <p>{last}</p>}
    <div className="button-row">
      {!!hasNext && <button className="primary-action" onClick={() => start()}>{pending ? '继续复习' : '再学一组'}<ArrowRight /></button>}
      <button className="button-outline" onClick={() => changeTab('browse')}>挑选新词</button>
      <a className="text-link" href="#reading">读一篇短文<ArrowRight /></a>
    </div>
  </div>;
  const { detail } = item;
  const card = profile.fsrsCards[item.id] ?? createNewFSRSCard(item.id);
  const previews = previewFSRSOptions(card,profile.desiredRetention);
  return <div className="workbench">
    <div className="study-sheet review-card" key={item.id}>
      <div className="shot-label"><span>{item.level}{item.level ? '　' : ''}{!card.reps ? '新词' : '第 ' + (card.reps+1) + ' 次'}</span>
        <span>{step+1} / {queue.length}</span></div>
      <div className="recall-head" aria-live="polite">
        <h2 lang="ja" className={item.word.length > 6 ? 'wide-word' : ''}>{item.word}</h2>
        <button className="icon-button" aria-label="听读音" onClick={() => pronunciation(item)}><Volume2 /></button>
      </div>
      {!revealed ? <div className="recall-turn">
        <p>怎么读？是什么意思？</p>
        <button className="primary-action" onClick={reveal}>查看答案<ArrowRight /></button>
      </div> : <div className="recall-answer">
        <div lang="ja">{item.reading}{detail && <small>{detail.pos}</small>}</div>
        <h3>{item.meaning}</h3>
        {detail && <>
          <PitchAccentView pitch={detail.pitch} showParticle={detail.pos.includes('名詞')} />
          <p>{detail.nuance}</p>
        </>}
        {item.example && <div className="recall-example">
          <ExampleSound key={item.id} text={item.example}/>
          {detail ? <InteractiveText tokens={detail.example.tokens} furiganaMode={profile.furiganaMode} knownBases={knownBases}
            onSelectToken={t=>{inspect(t);speakJapanese(spokenToken(t));}} selectedIndex={token ? detail.example.tokens.indexOf(token) : null} size="lg" /> :
            <p lang="ja">{item.example}</p>}
          <p>{item.translation}</p>
          {token && <p role="status"><b>{token.base}</b>　{token.reading}　{token.meaning} {token.grammarNote}</p>}
        </div>}
        <div className="rating-buttons">
          {previews.map(p => <button key={p.rating} onClick={() => grade(p.rating)}>
            <b>{p.labelZh}</b><small>{p.intervalText}</small>
          </button>)}
        </div>
      </div>}
    </div>
    <ReviewSide item={item} after={last} now={now}/>
  </div>;
}

function WordBrowser({ items, shelf, start }: { items: Item[]; shelf: boolean; start: (id: string) => void }) {
  const { profile, enqueueCardToFSRS } = useStudy();
  const [level,setLevel] = useState<JLPTLevel | 'featured'>(shelf ? 'featured' : 'N5');
  const [category, filter] = useState('all');
  const [query, search] = useState('');
  const [page, setPage] = useState(1);
  const now = useReviewTime(profile.fsrsCards);
  const [batch, setBatch] = useState<{ level: JLPTLevel; rows?: Item[] }>();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shelf || level === 'featured') return;
    const controller = new AbortController();
    loadIndex<Definition[]>('deck-'+level,controller.signal).then(list => {
      if (controller.signal.aborted) return;
      setBatch({level, rows:list.map(([id,word,reading,meaning]) => ({id:'dict-'+id, word, reading, meaning, level, example:'', translation:''}))});
    }).catch(() => { if (!controller.signal.aborted) setBatch({level}); });
    return () => controller.abort();
  }, [shelf,level]);
  const results = useMemo(() => {
    const list = shelf ? items.filter(i => profile.fsrsCards[i.id]).sort((a,b) => profile.fsrsCards[a.id].due - profile.fsrsCards[b.id].due)
      : level === 'featured' ? featured : batch?.level === level ? batch.rows ?? [] : [];
    const q = query.trim().normalize('NFKC').toLowerCase();
    return list.filter(item => (category === 'all' || (category === 'due' && profile.fsrsCards[item.id]?.due <= now) ||
      (category === 'saved' && !item.detail) || category === item.detail?.category) &&
      (!q || [item.word,item.reading,item.meaning,item.detail?.meaningEn,item.level].join(' ').toLowerCase().includes(q)));
  },[items,shelf,profile.fsrsCards,level,category,query,batch,now]);
  const total = Math.ceil(results.length / 16);
  const current = Math.min(page, Math.max(1,total));
  const status = shelf || level === 'featured' ? '' :
    batch?.level !== level ? '打开词库…' : batch.rows ? '' : '词库加载失败，请切换等级重试。';
  return <div ref={box}>
    <div className="study-filters">
      {!shelf && <div className="choices">{[...levels,'featured' as const].map(l =>
        <button key={l} aria-pressed={l === level} onClick={() => { setLevel(l); setPage(1); filter('all'); }}>
          {l === 'featured' ? '例句精讲' : l}
        </button>)}</div>}
      {(shelf || level === 'featured') && <select value={category} aria-label="筛选词卡" onChange={e => { filter(e.target.value); setPage(1); }}>
        <option value="all">全部</option>
        {shelf && <><option value="due">待复习</option><option value="saved">摘录的词</option></>}
        <option value="vocab">词汇精讲</option><option value="grammar">语法精讲</option>
      </select>}
      {!shelf && level!=='featured' && <a href={'#path/'+level+'/words'} className="text-link">按小组学 {level} 词课<ArrowRight size={15}/></a>}
      <SearchField query={query} change={s => { search(s); setPage(1); }} placeholder="词、读音或释义" />
    </div>
    <p className="text-caption">{status || (results.length + ' 条' + (shelf ? ' · 按复习时间排列' : level === 'featured' ? ' · 例句中的词可以点读' : ' · 参考分级，非官方考纲'))}</p>
    {!status && !results.length && <div className="mt-8">{shelf && !query && category === 'all' ?
      <p>词本还是空的。可以从分级词库挑几个词，或在<a href="#reading" className="text-link">阅读时摘录</a>。</p> : '没有匹配的词。'}</div>}
    <div className="word-table">
      {!status && results.slice((current-1)*16,current*16).map(item => {
        const { word, reading, meaning, id } = item;
        const card = profile.fsrsCards[id];
        const date = !card ? '加入复习' : card.due <= now ? '待复习' : dayTime.format(card.due);
        return <div key={id}>
          <button className="icon-button" aria-label={'朗读' + word} onClick={() => pronunciation(item)}><Volume2 /></button>
          <button className="word-select" onClick={() => start(id)} disabled={!card && !item.detail}>
            <div lang="ja"><b>{word}</b>{word !== reading && <small>{reading}</small>}</div><span>{meaning}</span>
          </button>
          {shelf ? <button className="text-link" onClick={() => start(id)}>{date}<ChevronRight /></button> :
            <button className="text-link" disabled={!!card} aria-label={(!card ? '加入复习 ' : '已加入 ') + word}
              onClick={() => enqueueCardToFSRS(id,item.detail ? undefined : { word, reading, meaning, level:item.level, example:'', translation:'' })}>
              {card ? <><Check />已加入</> : <><Plus />加入复习</>}
            </button>}
        </div>;
      })}
    </div>
    <ListPager page={current} pages={status ? 0 : total} turn={n => { setPage(n); box.current?.scrollIntoView({ block:'start' }); }} />
    {!shelf && level !== 'featured' && <a href="/lexicon/NOTICE.txt" target="_blank" rel="noreferrer" className="lexicon-credit">
      JMdict · EDRDG / 中文释义 Tomoshi (Y1Z)，含机器辅助译文 · CC BY-SA 4.0
    </a>}
  </div>;
}

export function FSRSStudio() {
  const { profile } = useStudy();
  const [tab,setTab] = useState<Tab>(getRoute().rest[0] === 'saved' ? 'shelf' : 'review');
  const [selected,select] = useState(getRoute().rest[0] ?? '');
  const [session,renew] = useState(0);
  const items = useMemo(() => [...Object.entries(profile.savedWords).map(([id,item]) => ({ ...item,id })), ...featured], [profile.savedWords]);
  const change = (t: Tab) => {
    setTab(t); select(''); stopJapaneseSpeech();
  };
  const start = (id = '') => {
    change('review'); select(id); renew(s => s+1); flipToTop();
  };
  return <>
    <StudioHeading title="单词复习" ja="言葉の手帖" tabs={tabs} current={tab} choose={change} />
    {tab === 'review' ? <Review key={session} items={items} selected={selected} start={start} changeTab={change} /> :
      tab === 'pitch' ? <AccentLab /> : <WordBrowser key={tab} shelf={tab === 'shelf'} items={items} start={start} />}
  </>;
}
