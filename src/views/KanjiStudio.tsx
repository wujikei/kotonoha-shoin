import { useEffect, useState } from 'react';
import { ArrowRight, Check, Plus, Volume2 } from 'lucide-react';
import { KANJI_ATELIER } from '../data/kanjiData';
import { getRoute } from '../data/navigation';
import { characterInfo, loadIndex, normalize, type Character } from '../lib/lookup';
import { shuffle } from '../lib/quiz';
import { useStudy } from '../context/StudyContext';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { PitchAccentView } from '../components/japanese/PitchAccentView';
import { WritingPad } from '../components/japanese/WritingPad';
import { License } from '../components/japanese/WordNotes';
import { ListPager, SearchField, StudioHeading } from '../components/ui/StudyTools';
import { levels, type KanjiEntry } from '../types';
import '../styles/kanji.css';

const tabs = { learn:'查字与书写', quiz:'熟语测验' };
const groups = ['精讲', ...levels, '其他'];
const featured = KANJI_ATELIER.map(k => k.char);
const radicals = [...new Set(KANJI_ATELIER.flatMap(k => k.radicals.map(r => r.symbol)))];
const compounds = KANJI_ATELIER.flatMap(k => k.compounds.map(c => ({...c, char:k.char})));

function KanjiQuiz({ open }: { open: (c: string) => void }) {
  const [list] = useState(() => shuffle(compounds).map(item => {
    const others = shuffle([...new Set(compounds.map(c => c.reading).filter(r => r !== item.reading))]).slice(0,3);
    return { item, choices: shuffle([item.reading,...others]) };
  }));
  const [index,next] = useState(0);
  const [picked,pick] = useState('');
  const [right,setRight] = useState(0);
  const { item, choices } = list[index];
  return <div className="workbench">
    <div className="study-sheet han-quiz">
      <div className="shot-label"><span>选择读音</span><span>{index+1} / {list.length}</span></div>
      <h2 lang="ja">{item.word}</h2>
      <div className="quiz-grid">{choices.map(r => <button key={r} lang="ja" className={!picked ? '' :
        r === item.reading ? 'correct' : r === picked ? 'wrong' : ''} disabled={!!picked}
        onClick={() => {
          pick(r);
          if (r === item.reading) setRight(right+1);
          speakJapanese(item.reading);
        }}>{r}</button>)}</div>
      {picked && <div className="explanation" role="status">
        <p>{picked === item.reading ? '读对了。' : '这里读「' + item.reading + '」。'}{item.meaningZh} · {item.readingType}</p>
        <div className="button-row">
          <button className="text-link" onClick={() => open(item.char)}>看「{item.char}」的用法</button>
          <button className="primary-action" onClick={() => {
            if (index+1 === list.length) setRight(0);
            next((index+1)%list.length); pick('');
          }}>{index+1 === list.length ? '重新练习' : '下一题'}<ArrowRight /></button>
        </div>
      </div>}
    </div>
    <aside className="studio-aside">
      <h2>已答对 {right} / {index + Number(!!picked)}</h2>
      <p>汉字不一定只有一种读法。把它放回词里记，比如「明るい」念「あかるい」，「説明」念「せつめい」。</p>
      <p>有些词按整体来读，比如「明日（あした）」，不必把每个假名单独分给一个汉字。</p>
    </aside>
  </div>;
}

function ReadingRow({ name, readings }: { name: string; readings: string[] }) {
  if (!readings.length) return null;
  return <div className="kanji-readings"><label>{name}</label>
    <div>{readings.map((r,i) => <button lang="ja" key={i} onClick={() => speakJapanese(r.replace(/[.-]/g,''),{rate:.82})}>
      {r.split('.')[0]}{r.includes('.') && <span>{r.split('.')[1]}</span>}
    </button>)}</div>
  </div>;
}

function WordsWith({ data, entry }: { data: Character; entry?: KanjiEntry }) {
  const { profile, enqueueCardToFSRS } = useStudy();
  const items = entry ? entry.compounds.map(c => ({
    id:'kanji-' + c.word + '-' + c.reading, word:c.word, reading:c.reading, meaning:c.meaningZh,
    hint:c.readingType, pitch:c.pitch,
  })) : data[5].map(([key, word, reading, meaning, level]) => ({
    id:'dict-'+key, word, reading, meaning, hint:level, pitch:undefined,
  }));
  if (!items.length) return null;
  return <section className="han-compounds">
    <h3>放进词里读</h3>
    {items.map(({ id, word, reading, meaning, hint, pitch }) => {
      const saved = !!profile.fsrsCards[id];
      return <div key={id}>
        <button lang="ja" className="compound" onClick={() => speakJapanese(reading)}><Volume2 /><b>{word}</b>{reading}</button>
        <div><p>{meaning}</p><small>{hint}</small></div>
        {pitch && <PitchAccentView pitch={pitch} compact showParticle={hint !== '訓読み' || word === '物語'} />}
        <button className="icon-button" aria-label={(saved ? '已加入复习 ' : '加入复习 ') + word}
          title={saved ? '已加入复习' : '加入复习'} disabled={saved}
          onClick={() => enqueueCardToFSRS(id, {word, reading, meaning, example:'',translation:''})}>
          {saved ? <Check /> : <Plus />}</button>
      </div>;
    })}
  </section>;
}

function CharacterView({ char, findRadical }: { char: string; findRadical: (s: string) => void }) {
  const [data, setData] = useState<{info:Character; paths?:string[]}>();
  const [message,setMessage] = useState('查找汉字…');
  const [expanded, expand] = useState(false);
  const entry = KANJI_ATELIER.find(k => k.char === char);
  useEffect(() => {
    const abort = new AbortController();
    characterInfo(char,abort.signal).then(value => {
      if (abort.signal.aborted) return;
      if (value.info) setData(value);
      else setMessage('没有收录「' + char + '」。请尝试日文常用字形。');
    }).catch(() => { if (!abort.signal.aborted) setMessage('字库加载失败，请重新选择。'); });
    return () => abort.abort();
  },[char]);
  if (!data) return <div className="han-message" role="status">{message}</div>;
  const { info,paths } = data;
  const [on,kun,meaning,strokes,level] = info;
  const commonOnly = !!entry && (on.length > entry.onyomi.length || kun.length > entry.kunyomi.length);
  return <article className="han-detail">
    <div className="han-summary">
      <div>
        <div className="han-heading"><h2 lang="ja">{char}</h2><div>
          <div className="text-caption">{level !== '其他' && level + '　·　'}
            {paths?.length&&paths.length!==strokes?'字典 '+strokes+' 画 · 字帖分 '+paths.length+' 笔':strokes+' 画'}</div>
          <p>{entry?.meaningZh || meaning}</p>
        </div></div>
        <ReadingRow name="音读" readings={!expanded && entry ? entry.onyomi : on}/>
        <ReadingRow name="训读" readings={!expanded && entry ? entry.kunyomi : kun}/>
        {commonOnly && <button className="text-link" onClick={() => expand(!expanded)}>{expanded ? '只看常用' : '全部读音'}</button>}
        {kun.some(k => k.includes('.')) && <p className="text-caption">朱色部分是写在汉字后的送假名。</p>}
      </div>
      {paths?.length ? <WritingPad char={char} paths={paths} /> :
        <p className="text-caption">此字没有收录笔顺，仍可听读音、看释义。</p>}
    </div>
    {entry && <div className="han-study">
      <div className="parts">{entry.radicals.map(r =>
        <button key={r.symbol} title={'查找包含「' + r.symbol + '」的精讲字'} onClick={() => findRadical(r.symbol)}>
          <b lang="ja">{r.symbol}</b>{r.meaning}</button>)}</div>
      <div><p>{entry.mnemonic}</p><details><summary>字形小记</summary>{entry.etymology}</details></div>
    </div>}
    <WordsWith data={info} entry={entry}/>
    <p className="text-caption">音读是从汉字读音传来的读法，通常用片假名标注。训读是对应的日语固有说法，通常用平假名标注。分级仅供参考。</p>
    <License />
    <a className="lexicon-credit" href="https://kanjivg.tagaini.net/" target="_blank" rel="noreferrer">笔顺 · KanjiVG / Ulrich Apel · CC BY-SA 3.0</a>
  </article>;
}

function Explorer({ initial }: { initial: string }) {
  const [selected,select] = useState(initial);
  const [showIndex, setIndexOpen] = useState(false);
  const [index, setIndex] = useState<Record<string,string>>({});
  const [readings, setReadings] = useState<Record<string,string>>();
  const [group,change] = useState(featured.includes(initial) ? '精讲' : 'N5');
  const [radical,filter] = useState('');
  const [query,search] = useState('');
  const [page,turn] = useState(1);
  const [error,setError] = useState('');
  const q = normalize(query).replaceAll('.','');
  const hasKanji = /\p{Script=Han}/u.test(q);
  useEffect(() => {
    const controller = new AbortController();
    loadIndex<Record<string,string>>('grades',controller.signal).then(grades => {
      if (controller.signal.aborted) return;
      setIndex(grades);
      if (!featured.includes(initial)) {
        const found = Object.entries(grades).find(([,v]) => v.includes(initial));
        if (found) { change(found[0]); turn(Math.floor(Array.from(found[1]).indexOf(initial)/40)+1); }
      }
    }).catch(() => { if (!controller.signal.aborted) setError('索引未能加载，请刷新。'); });
    return () => controller.abort();
  }, [initial]);
  const needReadings = !!q && !readings;
  useEffect(() => {
    if (!needReadings) return;
    const controller = new AbortController();
    loadIndex<Record<string,string>>('readings',controller.signal).then(setReadings)
      .catch(() => { if (!controller.signal.aborted) setError('读音索引未能加载。'); });
    return () => controller.abort();
  },[needReadings]);
  const results = q ? [...new Set([
    ...Array.from(q).filter(c => /\p{Script=Han}/u.test(c)),
    ...KANJI_ATELIER.filter(k => normalize([k.meaningEn,k.meaningZh,...k.onyomi,...k.kunyomi].join(' ')).includes(q)).map(k=>k.char),
    ...Object.keys(readings ?? {}).filter(c => readings![c].includes(q)),
  ])] : group === '精讲' ?
    KANJI_ATELIER.filter(k => !radical || k.radicals.some(r => r.symbol === radical)).map(k=>k.char) : Array.from(index[group] ?? '');
  const current = Math.max(1,Math.min(page,Math.ceil(results.length/40)));
  function changeGroup(value: string, part = '') {
    setIndexOpen(true);
    change(value); search(''); filter(part); turn(1);
    const first = value === '精讲' ? KANJI_ATELIER.find(k => !part || k.radicals.some(r => r.symbol === part))?.char :
      Array.from(index[value] ?? '')[0];
    if (first) select(first);
  }
  function choose(c: string) {
    stopJapaneseSpeech();
    select(c);
    if (matchMedia('(max-width:900px)').matches) document.querySelector('.character-panel')?.scrollIntoView({block:'start'});
  }
  return <>
    <div className="study-filters">
      <div className="choices">{groups.map(g => <button key={g} aria-pressed={group === g && !q} onClick={() => changeGroup(g)}>{g}</button>)}</div>
      <SearchField placeholder="输入汉字、读音或中文释义" query={query} change={s => {
        search(s); turn(1); setIndexOpen(true);
        const c = s.match(/\p{Script=Han}/u)?.[0];
        if (c) select(c);
      }}/>
    </div>
    <div className="han-explorer">
      <div className={'han-pick' + (showIndex ? ' expanded' : '')}>
        <button className="index-toggle" aria-expanded={showIndex} onClick={() => setIndexOpen(!showIndex)}>
          <span>{q ? '查询结果' : group + '字表'} · {results.length} 个字</span>
          {showIndex ? '收起' : '选字'}
        </button>
        {group === '精讲' && !q && <label className="radical-filter">按部件
          <select aria-label="按部件筛选" value={radical} onChange={e => changeGroup('精讲',e.target.value)}>
            <option value="">全部</option>{radicals.map(r => <option key={r}>{r}</option>)}</select></label>}
        {(group !== '精讲' || q) && <p className="text-caption mb-3">{error || (needReadings && !hasKanji ? '查询中…' : results.length + ' 个字')}</p>}
        <div className={'kanji-index ' + (group === '精讲' && !q ? 'featured' : '')}>
          {results.slice((current-1)*40,current*40).map(c => <button key={c} lang="ja" aria-pressed={selected === c} onClick={() => choose(c)}>{c}</button>)}
        </div>
        <ListPager page={current} pages={Math.ceil(results.length/40)} turn={n => {
          turn(n); select(results[(n-1)*40]); document.querySelector('.study-filters')?.scrollIntoView();
        }}/>
      </div>
      <div className="character-panel">
        <CharacterView key={selected} char={selected} findRadical={r => {
          changeGroup('精讲', r); document.querySelector('.study-filters')?.scrollIntoView();
        }}/>
      </div>
    </div>
  </>;
}

export function KanjiStudio() {
  const [tab,setTab] = useState<keyof typeof tabs>('learn');
  const [initial, setInitial] = useState(getRoute().rest[0]?.match(/\p{Script=Han}/u)?.[0] ?? '明');
  return <>
    <StudioHeading title="汉字研习" ja="漢字のかたち" tabs={tabs} current={tab} choose={setTab} />
    {tab === 'learn' ? <Explorer initial={initial}/> : <KanjiQuiz open={c => { setInitial(c); setTab('learn'); }}/>}
  </>;
}
