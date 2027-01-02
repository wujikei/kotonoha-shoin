import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Square, Volume2 } from 'lucide-react';
import starts from '../data/kanaCues.json';
import variantStarts from '../data/variantCues.json';
import { DAKUON_ROWS, SEION_KANA, SURVIVAL_PHRASES, YOON_ROWS } from '../data/kanaData';
import { getRoute, go } from '../data/navigation';
import { useStudy } from '../context/StudyContext';
import { localSpeech, playTactileSound, speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { readKana, warmKana } from '../lib/kanaBooklets';
import { shuffle } from '../lib/quiz';
import { InteractiveText } from '../components/japanese/InteractiveText';
import { PitchAccentView } from '../components/japanese/PitchAccentView';
import { writingHints } from '../data/writingHints';
import { kanaPairs, pairName } from '../data/kanaPairs';
import { KanaPairDesk } from './KanaPairDesk';
import { WritingPad } from '../components/japanese/WritingPad';
import { StudioHeading } from '../components/ui/StudyTools';
import { Dialog } from '../components/ui/Dialog';
import type { KanaChar, MorphemeToken } from '../types';
import '../styles/kana.css';

const RowWords = lazy(()=>import('./LessonWords').then(m=>({default:m.LessonWords})));
const tabs = { basic:'清音', variants:'浊音与拗音', pairs:'形近字', quiz:'听音选字', phrases:'旅行日语' };
type Script = 'hiragana' | 'katakana';
const main = SEION_KANA;
const vowels = ['a','i','u','e','o'];
const grid = ['あ','か','さ','た','な','は','ま','や','ら','わ'].map((r,i) => ({
  row:r+'行', lesson:i+1, cells:vowels.map(v => main.find(k => k.row === r+'行' && k.romaji.endsWith(v))),
}));
const origins:Record<string,string>={
  'つ':'%E3%81%A4-570135','ん':'%E3%82%93-666120','ま':'%E3%81%BE-632656',
};
type Sound = Pick<KanaChar,'hiragana'|'katakana'|'romaji'>;
const pickLabel = (k: Sound) => k.romaji === 'wo' ? 'wo · o' : k.romaji;
const firstFive = main.slice(0,5);
const pronunciation = (k:Sound) => k.romaji==='wo' ? 'o' : k.romaji;
const [voiced,glides]=[DAKUON_ROWS,YOON_ROWS].map(rows=>rows.flatMap(row=>
  row.items.map(({hira,kata,romaji})=>({hiragana:hira,katakana:kata,romaji}))));
const allSounds = [...main,...voiced,...glides];
const ranges = {first:'五个元音',known:'已掌握',basic:'全部清音',voiced:'浊音和半浊音',glides:'拗音',all:'全表混合'};

function ScriptSwitch({ script, change }: { script: Script; change: (s: Script) => void }) {
  return <div className="choices">
    <button aria-pressed={script === 'hiragana'} onClick={() => change('hiragana')}>平假名</button>
    <button aria-pressed={script === 'katakana'} onClick={() => change('katakana')}>片假名</button>
  </div>;
}

function KanaTrack({title, times, first, count, row, glyph, mark, expand}:{
  title:string; times:number[]; first:number; count:number; row:string;
  glyph?:string; mark:(i:number)=>void; expand?:()=>void;
}) {
  const [listening,listen]=useState<'row'|'all'>();
  useEffect(()=>{ warmKana(title); return stopJapaneseSpeech; },[title]);
  function sequence(range:'row'|'all') {
    if (listening===range) return stopJapaneseSpeech();
    const done=()=>listen(undefined);
    expand?.();
    speakJapanese(title,{
      recording:localSpeech(title),
      interval:range==='row'?[times[first],times[first+count]??Infinity]:undefined,
      cues:{starts:times,mark},onCancel:done,onEnd:done,
    });
    listen(range);
  }
  return <div className="kana-listen">
    <span>哈基米 <span lang="ja">{listening && glyph}</span></span>
    <button onClick={()=>sequence('row')}>{listening==='row'?<Square/>:<Volume2/>}
      {listening==='row'?'停止本行':'听'+row}</button>
    <button onClick={()=>sequence('all')}>{listening==='all'?<Square/>:<Volume2/>}
      {listening==='all'?'停止连读':'连读 '+times.length+' 音'}</button>
  </div>;
}

function KanaDesk({ script, change }: { script: Script; change: (s: Script) => void }) {
  const { profile,toggleKanaMastered,enqueueCardToFSRS } = useStudy();
  const [selected,select] = useState(main.find(k => k.romaji === getRoute().rest[0]) ?? main[0]);
  const [expanded,toggle] = useState(!getRoute().rest[0]);
  const [roman,showRoman] = useState(true);
  const [sounding,mark]=useState(-1);
  const [rowWords,showWords] = useState(false);
  const detail = useRef<HTMLElement>(null);
  const { sampleWord:sample, hiragana:hira } = selected;
  const char = selected[script];
  const paths = script === 'hiragana' ? selected.strokesHira : selected.strokesKata;
  const related = kanaPairs.map(pairName).filter(group=>group.includes(char));
  const known = profile.kanaMastered.includes(hira);
  const wordKey = 'kana-' + sample.word;
  const saved = !!profile.fsrsCards[wordKey];
  const index = main.indexOf(selected);
  const lesson = grid.find(r => r.row === selected.row)?.lesson ?? 10;

  function choose(k: KanaChar, fromTable = false) {
    select(k);
    readKana(k.hiragana);
    if (!fromTable && detail.current && detail.current.getBoundingClientRect().top < 0) {
      detail.current.scrollIntoView({block:'start'});
    }
  }
  function switchDesk() {
    stopJapaneseSpeech();
    toggle(!expanded);
    requestAnimationFrame(() => detail.current?.closest('.kana-work')?.scrollIntoView({block:'start'}));
  }
  function cell(k: KanaChar) {
    return <button key={k.hiragana} aria-pressed={(main[sounding]??selected) === k} lang="ja" onClick={() => choose(k,true)}>
      <b>{k[script]}</b>
      {roman && <small>{k.romaji}</small>}
      {profile.kanaMastered.includes(k.hiragana) && <i aria-label="已掌握"/>}
    </button>;
  }
  return <div className="kana-work">
    <div className="kana-table-wrap">
      <div className="kana-controls">
        <div className="kana-actions"><ScriptSwitch script={script} change={change} />
          <button className="kana-index-toggle text-link" aria-expanded={expanded} aria-controls="kana-table" onClick={switchDesk}>
            {expanded ? <>练写 <b lang="ja">{char}</b></> : '展开字表'}
          </button>
          <span className="text-caption">已掌握 {profile.kanaMastered.length} / 46</span>
        </div>
        <KanaTrack title="五十音・清音" times={starts} row={selected.row}
          first={main.findIndex(k=>k.row===selected.row)} count={main.filter(k=>k.row===selected.row).length}
          glyph={main[sounding]?.[script]} mark={mark} expand={()=>toggle(true)} />
      </div>
      <div id="kana-table" className={'kana-table' + (expanded ? ' open' : '')}>
        <div className="kana-grid">
          <span></span>{vowels.map(v => <span key={v}>{v}</span>)}
          {grid.map(r => <div key={r.row} className="contents">
            <a href={'#learn/' + r.lesson} title={'第 ' + r.lesson + ' 课'}>{r.row}</a>
            {r.cells.map((k,i) => k ? cell(k) : <span className="unused" key={i}/>)}
          </div>)}
          <span>拨音</span>{cell(main[45])}
          <div className="table-notes">「ん」单独占一拍，不接元音。</div>
        </div>
        <div className="kana-actions">
          <label><input type="checkbox" checked={roman} onChange={e => showRoman(e.target.checked)} />罗马音</label>
          <p className="text-caption">点行名进入对应课程</p>
        </div>
      </div>
    </div>
    <section className="kana-selected" ref={detail}>
      <div className="kana-ribbon">
        <button className="icon-button" aria-label="上一个假名" onClick={() => choose(main[(index+45)%46])}><ChevronLeft /></button>
        <button lang="ja" className="read-letter" aria-label={'朗读' + char} onClick={() => readKana(hira)}>
          <b>{char}</b><span>{pickLabel(selected)}</span><Volume2 />
        </button>
        <button className="icon-button" aria-label="下一个假名" onClick={() => choose(main[(index+1)%46])}><ChevronRight /></button>
        <button className={known ? 'button-outline' : 'primary-action'} aria-pressed={known} onClick={() => toggleKanaMastered(hira)}>
          <Check />{known ? '已掌握' : '标为掌握'}
        </button>
      </div>
      <WritingPad paths={paths} char={char}/>
      <div className="kana-note" key={char}>
        <p>{writingHints[char]}</p>
        {!!related.length && <div className="pair-neighbors">对比形近字
          {related.map(group=><a key={group} lang="ja" className="text-link" href={'#kana/pairs/'+group}>
            {[...group].join('・')}<ArrowRight/>
          </a>)}
        </div>}
        {hira === 'を' && <p>助词「を」在现代标准语里读作「お」，键盘输入 wo。</p>}
        {hira === 'は' && <p>作话题助词时读「わ」，如「わたしは」。</p>}
        {hira === 'へ' && <p>作方向助词时读「え」，如「山へ」。</p>}
        <details><summary>字形与联想</summary>
          <p>{script==='hiragana'?selected.mnemonicHira:selected.mnemonicKata}</p>
          {origins[hira]&&<a href={'https://kotobank.jp/word/'+origins[hira]} target="_blank" rel="noreferrer">查字源 · コトバンク「{hira}」</a>}
        </details>
      </div>
      <div className="kana-example">
        <button lang="ja" onClick={() => speakJapanese(sample.reading)}><Volume2 /><b>{sample.word}</b>{sample.reading}</button>
        <span>{sample.meaning}</span>
        {hira !== 'を' && <PitchAccentView pitch={sample.pitch} compact showParticle={hira !== 'し'} />}
      </div>
      <div className="button-row">
        <button className="text-link kana-row-words" onClick={()=>{stopJapaneseSpeech();showWords(true);}}>用这行读词</button>
        <button className="text-link" disabled={saved} onClick={() => enqueueCardToFSRS(wordKey,{
          word:sample.word, reading:sample.reading, meaning:sample.meaning, example:'', translation:'',
        })}>{saved ? <><Check />已加入复习</> : '把例词加入复习'}</button>
        <a className="text-link" href={'#tree/k:'+hira}>从「{char}」种词树<ArrowRight /></a>
        <a className="text-link" href={'#learn/' + lesson}>第 {lesson} 课<ArrowRight /></a>
      </div>
      {rowWords&&<Dialog title={'第 '+lesson+' 课 · 从「'+hira+'」读起'} className="word-dialog" close={()=>showWords(false)}>
        <Suspense fallback={<div className="loading-paper">正在打开本行词语…</div>}>
          <RowWords number={lesson} compact focusKana={hira}/>
        </Suspense>
      </Dialog>}
      <a className="lexicon-credit" href="https://kanjivg.tagaini.net/" target="_blank" rel="noreferrer">笔顺 · KanjiVG / Ulrich Apel · CC BY-SA 3.0</a>
    </section>
  </div>;
}

const variants = [
  { name:'浊音和半浊音', rows:DAKUON_ROWS, lesson:11,
    notes:['在「か」右上方加两点，变成「が」。嘴形接近，但念「が」的开头时声带会振动。','「は」加两点读「ば」，加小圆圈读「ぱ」。','现代标准语里，「じ／ぢ」与「ず／づ」通常各自同音。'] },
  { name:'拗音', rows:YOON_ROWS, lesson:12,
    notes:['把小写的「ゃ、ゅ、ょ」接到「き、し、ち」等假名后，一起读成一拍。','比较「きゃ」（一拍）和「きや」（两拍）。小字不是装饰，它改变读法。'] },
];

function Variants({ script, change }: { script: Script; change: (s: Script) => void }) {
  const [chosen,select] = useState(getRoute().rest[1]??'');
  const [tab,set] = useState(()=>YOON_ROWS.some(row=>row.items.some(k=>k.hira===chosen))?1:0);
  const [sounding,mark] = useState(-1);
  const current = variants[tab];
  const kind = tab ? '拗音' : '濁音';
  const cells = current.rows.flatMap(row=>row.items);
  const width = current.rows[0].items.length;
  const group = Math.max(0,current.rows.findIndex(row=>row.items.some(k=>k.hira===chosen)));
  const playing = cells[sounding];
  return <div className="workbench">
    <div>
      <div className="button-row mb-5 justify-between">
        <div className="choices">{variants.map((v,i) => <button key={v.name} aria-pressed={tab === i} onClick={() => { stopJapaneseSpeech();set(i); }}>{v.name}</button>)}</div>
        <ScriptSwitch script={script} change={change}/>
      </div>
      <KanaTrack title={'五十音・'+kind} times={variantStarts[kind]} row={current.rows[group].row.split(' ')[0]}
        first={group*width} count={width} mark={mark} glyph={script==='hiragana'?playing?.hira:playing?.kata}/>
      <div className={tab ? 'variant-grid trios' : 'variant-grid'}>
        {cells.map(k => <button key={k.hira} lang="ja" aria-pressed={k.hira === (playing?.hira ?? chosen)}
          onClick={() => { select(k.hira); readKana(k.hira); }}>
          <b>{script === 'hiragana' ? k.hira : k.kata}</b><small>{k.romaji}</small>
        </button>)}
      </div>
    </div>
    <aside className="studio-aside"><h2>{current.name}</h2>
      {current.notes.map(t => <p key={t}>{t}</p>)}
      <a className="text-link" href={'#learn/' + current.lesson}>学这一课<ArrowRight /></a>
    </aside>
  </div>;
}

function ListeningQuiz({ script, change }: { script:Script; change:(s:Script)=>void }) {
  const { profile } = useStudy();
  const [range,setRange] = useState<keyof typeof ranges>('first');
  const known = main.filter(k => profile.kanaMastered.includes(k.hiragana));
  const enough = new Set(known.map(pronunciation)).size>=4;
  const pool:Sound[] = {first:firstFive, known, basic:main, voiced, glides, all:allSounds}[range];
  const [round,setRound] = useState<{target:Sound; options:Sound[]}>();
  const [picked,setPick] = useState<Sound>();
  const [heard,hear] = useState(false);
  const [stats,score] = useState({right:0,total:0,streak:0});
  useEffect(()=>{
    if (range !== 'glides' && range !== 'voiced') warmKana('五十音・清音');
    if (range === 'voiced' || range === 'all') warmKana('五十音・濁音');
    if (range === 'glides' || range === 'all') warmKana('五十音・拗音');
  },[range]);
  function listen(k:Sound) {
    readKana(k.hiragana,{rate:.85,onStart:()=>hear(true)});
  }
  function next() {
    const distinct = [...new Map(shuffle(pool).map(k=>[pronunciation(k),k])).values()];
    const target = shuffle(distinct.filter(k=>!round || pronunciation(k)!==pronunciation(round.target)))[0];
    const others = shuffle(distinct.filter(k=>k!==target)).slice(0,3);
    setRound({target,options:shuffle([target,...others])});
    setPick(undefined);
    hear(false);
    listen(target);
  }
  return <div className="workbench">
    <div className="study-sheet sound-quiz">
      <div className="choices sound-ranges">{(Object.keys(ranges) as (keyof typeof ranges)[]).map(r =>
        <button aria-pressed={range === r} disabled={r==='known'&&!enough} key={r} onClick={() => {
          if(range===r)return;
          stopJapaneseSpeech();
          setRange(r); setRound(undefined); setPick(undefined); hear(false);
        }}>{ranges[r]}</button>)}</div>
      <div className="sound-script"><ScriptSwitch script={script} change={change}/></div>
      <button className="sound-target" onClick={() => round ? listen(round.target) : next()}>
        <Volume2 />{round ? '再听一次' : '开始听音'}</button>
      {round && <>
        <div className="quiz-grid">{round.options.map(k => <button lang="ja" key={k.hiragana} disabled={!heard||!!picked}
          className={!picked ? '' : k === round.target ? 'correct' : k === picked ? 'wrong' : ''}
          onClick={() => {
            const ok = k === round.target;
            playTactileSound(ok ? 'correct' : 'soft-error',profile.soundEnabled);
            setPick(k);
            score({total:stats.total+1,right:stats.right+Number(ok),streak:ok ? stats.streak+1 : 0});
          }}>{k[script]}</button>)}</div>
        {picked && <div role="status" className="explanation">
          <p>{picked === round.target ? '听对了！' : '再听听两者的区别。'}</p>
          <div className="button-row">
            <button className="text-link" onClick={() => readKana(round.target.hiragana)}><Volume2 />
              {round.target[script]}　{pickLabel(round.target)}</button>
            {picked !== round.target && <button className="text-link" onClick={() => readKana(picked.hiragana)}><Volume2 />{picked[script]}　{pickLabel(picked)}</button>}
            <button className="primary-action" onClick={next}>下一题<ArrowRight /></button>
          </div>
        </div>}
      </>}
    </div>
    <aside className="studio-aside">
      <h2>答对 {stats.right} / {stats.total}　连对 {stats.streak} 题</h2>
      <p>点喇叭播放一个音，选择对应的{script === 'hiragana' ? '平' : '片'}假名。刚开始可以只练「あいうえお」。</p>
      {!enough && <p>在清音表标记至少四个不同读音的假名，就能单独抽查它们。</p>}
      <p>「お／を」「じ／ぢ」「ず／づ」通常同音，每组在一道题里只会出现一个。</p>
    </aside>
  </div>;
}

const scenes = [...new Map(SURVIVAL_PHRASES.map(p => [p.scene,p.sceneZh] as const).reverse()).entries()].reverse();
function Phrases() {
  const { profile,knownBases, enqueueCardToFSRS } = useStudy();
  const [scene,set] = useState('');
  const [selected,select] = useState<MorphemeToken>();
  const [reveal,toggle] = useState(false);
  return <>
    <div className="study-filters">
      <div className="choices">
        <button aria-pressed={!scene} onClick={() => set('')}>全部</button>
        {scenes.map(([id,label]) => <button key={id} aria-pressed={scene === id} onClick={() => set(id)}>{label}</button>)}
      </div>
      <label className="roman-switch"><input type="checkbox" checked={reveal} onChange={e => toggle(e.target.checked)}/>罗马音</label>
    </div>
    <div className="phrase-list">
      {SURVIVAL_PHRASES.filter(p => !scene || scene === p.scene).map(p => {
        const token = selected && p.tokens.includes(selected) ? selected : undefined;
        const key = 'travel-' + p.id;
        const saved = !!profile.fsrsCards[key];
        return <article key={p.id}>
          <div className="shot-label"><span>{p.sceneJa}</span><span>{p.politeness.split(' ')[0]}</span></div>
          <InteractiveText tokens={p.tokens} furiganaMode={profile.furiganaMode} knownBases={knownBases}
            selectedIndex={token ? p.tokens.indexOf(token) : null} onSelectToken={t => select(t === token ? undefined : t)} size="lg" />
          {token && <p className="token-note">{token.reading}　{token.meaning}</p>}
          {reveal && <p className="text-caption">{p.romaji}</p>}
          <p>{p.translationZh}</p>
          <p className="text-caption">{p.cultureTip}</p>
          {p.pitchHighlight && <div className="my-2"><PitchAccentView pitch={p.pitchHighlight.pitch} compact /></div>}
          <div className="button-row">
            <button className="text-link" onClick={() => speakJapanese(p.japanese)}><Volume2 />原速</button>
            <button className="text-link" onClick={() => speakJapanese(p.japanese,{rate:.72})}>慢速</button>
            <button className="text-link" disabled={saved} onClick={() => enqueueCardToFSRS(key,{
              word:p.japanese, reading:p.tokens.map(t=>t.reading).join(''), meaning:p.translationZh,example:'',translation:'',
            })}>{saved ? '已加入复习' : '加入复习'}</button>
          </div>
        </article>;
      })}
    </div>
  </>;
}

export function KanaStudio() {
  const initial = getRoute().rest[0];
  const [tab,change] = useState<keyof typeof tabs>(Object.hasOwn(tabs,initial) ? initial as keyof typeof tabs : 'basic');
  const [script,set] = useState<Script>(getRoute().rest.at(-1)==='kata'?'katakana':'hiragana');
  useEffect(() => stopJapaneseSpeech,[tab]);
  function choose(next:keyof typeof tabs) {
    if(next===tab)return;
    if(next==='pairs'||tab==='pairs')go(next==='basic'?'kana':'kana/'+next);
    else {
      change(next);
      history.replaceState(history.state,'',next==='basic'?'#kana':'#kana/'+next);
    }
  }
  return <>
    <StudioHeading title="五十音" ja="かな" tabs={tabs} current={tab} choose={choose}/>
    {tab === 'basic' ? <KanaDesk script={script} change={set}/> : tab === 'variants' ? <Variants script={script} change={set}/> :
      tab === 'pairs' ? <KanaPairDesk /> : tab === 'quiz' ? <ListeningQuiz script={script} change={set}/> : <Phrases/>}
  </>;
}
