import { lazy, Suspense, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ArrowLeft, ArrowRight, BookA, Bookmark, BookmarkCheck, Check, ChevronLeft, ChevronRight, Headphones, Info, List, MapPin, Maximize2, Minimize2, Pause, Play, RotateCcw, Search, SkipBack, SkipForward, Settings2, Square, Volume2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { bookURL, companions, type Edition, type Book, type BookPage } from '../data/library';
import { Dialog } from '../components/ui/Dialog';
import { alongURL, isNarrated, pageStarts, pageTracks } from '../data/lantern';
import { stories } from '../data/recordedStories';
import { duration, pageRecording, recitalFor } from '../data/recitals';
import { RubyPicker, VoicePicker } from '../components/ui/Preferences';
import { usePageVoice } from '../lib/readingVoice';
import { Dictionary } from '../components/japanese/Dictionary';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';

import { binding, useBookPages } from '../lib/bookParts';
import destinations from '../data/literaryPlaces.json';
import { annotation, plain, voiced, probe, useBoundaries, type Picked } from '../lib/reading';

const Facsimile = lazy(()=>import('../components/japanese/Facsimile').then(m=>({default:m.Facsimile})));
const Jiguchi = lazy(()=>import('../components/japanese/Jiguchi'));

type Origin = {city:string;trail?:string};
type ReaderProps = {book:Book;targetPage:number;fromAlong?:number;origin?:Origin;back?:string};
type Annotation = {page:number;line:string;label:string};
type ReadNote = (page:number,index:number,label:string)=>void;
const places:Record<string,(string|number)[][]> = destinations;
const readingRates = [0.7,0.85,1,1.2];

function renderLine(line: string, mode: string, known: Set<string>, match: string, readNote?:ReadNote,
  spoken?:[number,number?]):ReactNode {
  if (spoken) {
    const [from, end=line.length] = spoken;
    const to=from+line.slice(from,end).trimEnd().length;
    return <>{renderLine(line.slice(0,from),mode,known,match,readNote)}
      <span className="reading-phrase">{renderLine(line.slice(from,to),mode,known,match,readNote)}</span>
      {renderLine(line.slice(to),mode,known,match,readNote)}</>;
  }
  let pos = 0;
  let cursor = 0;
  const nodes: ReactNode[] = [];
  const plainLine = plain(line);
  const hits: number[] = [];
  if (match) {
    let start = plainLine.indexOf(match);
    while (start >= 0) {
      hits.push(start);
      start = plainLine.indexOf(match, start + match.length);
    }
  }
  const append = (s: string, reading?: string) => {
    if (!s) return;
    const from = cursor;
    cursor += s.length;
    const cut=reading?.startsWith('@cut:');
    if (cut) reading=reading?.slice(5);
    const visible = reading && mode !== 'none' && !(mode === 'unknown' && known.has(s));
    const body: ReactNode[] = [];
    let offset = 0;
    for (const hit of hits) {
      const a = Math.max(0,hit-from);
      const b = Math.min(s.length, hit + match.length - from);
      if (a >= b) continue;
      body.push(s.slice(offset,a), <mark key={from+':'+hit}>{s.slice(a,b)}</mark>);
      offset = b;
    }
    body.push(s.slice(offset));
    const text = cut ? [<span key={'sort'+from} className="type-sort" title="按底本外字说明重组字形">{body}</span>] : body;
    if (visible) nodes.push(<ruby key={from} className={mode === 'hover' ? 'furigana-hover' : ''}>
      {text}<rt>{reading}</rt>
    </ruby>);
    else nodes.push(...text);
  };
  for (const m of line.matchAll(annotation)) {
    append(line.slice(pos,m.index));
    const [base,rt] = [m[1],m[2]];
    const plate = /^@fig:(fig\d+_\d+\.png):(\d{1,4}):(\d{1,4})$/.exec(rt);
    if (plate) {
      const [,name,w,h]=plate;
      const src='/books/'+name;
      const inline=Number(w)<100 && Number(h)<115;
      const img=<img src={src} width={Number(w)} height={Number(h)} alt={base} decoding="async" />;
      nodes.push(inline
        ? <span className="type-cut" key={m.index} title={base} onClick={e=>e.stopPropagation()}>{img}</span>
        : <a className="woodcut-figure" key={m.index} href={src} target="_blank" rel="noreferrer" onClick={e=>e.stopPropagation()}>{img}</a>);
    } else if (readNote && rt.startsWith('@note:')) {
      const [,p,n] = rt.split(':').map(Number);
      nodes.push(<sup className="note-key" key={'n'+m.index}><button aria-label={'原注 '+base} onClick={e=>{
        e.stopPropagation();
        readNote(p,n,base);
      }}>{base}</button></sup>);
    } else if (rt==='@kaeriten') nodes.push(<sub key={'k'+m.index} className="kanbun">{base}</sub>);
    else if (rt==='@superscript'||rt==='@subscript'||rt==='@okurigana') {
      nodes.push(rt!=='@subscript'?<sup key={cursor}>{base}</sup>:<sub key={cursor}>{base}</sub>);
      cursor+=base.length;
    } else append(base,rt);
    pos=m.index+m[0].length;
  }
  append(line.slice(pos));
  return nodes;
}

type Sheet = 'toc' | 'settings' | 'search' | 'marks' | 'source' | 'lookup' | 'note' | 'voice';

function minuteClock(ms:number) {
  const seconds = Math.floor(ms/1000);
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}

function PagePosition({player,length,jump}:{
  player:RefObject<HTMLAudioElement|undefined>; length:number; jump:(ms:number)=>void;
}) {
  const [ms,setMs] = useState(0);
  useEffect(()=>{
    const audio=player.current;
    if (!audio) return;
    const progress=()=>setMs(Math.round(audio.currentTime*1000));
    audio.addEventListener('timeupdate',progress);
    audio.addEventListener('seeking',progress);
    return ()=>{
      audio.removeEventListener('timeupdate',progress);
      audio.removeEventListener('seeking',progress);
    };
  },[player]);
  return <div className="return-place page-position">
    <span>{minuteClock(ms)}</span>
    <input type="range" aria-label="本页朗读进度" aria-valuetext={minuteClock(ms)+' / '+minuteClock(length)}
      style={{backgroundImage:'linear-gradient(to right,var(--accent-primary) '+(ms/length*100)+'%,var(--border-hairline) 0)'}}
      min={0} max={length} step={250} value={ms} onChange={e=>{
        const at=e.target.valueAsNumber;
        jump(at);
        setMs(at);
      }}/>
    <span>{minuteClock(length)}</span>
  </div>;
}

function Contents({ pages, current, go }: { pages: BookPage[]; current: number; go: (n: number) => void }) {
  const chapters=useMemo(()=>pages.flatMap((p,i)=>p.start?[{title:p.title,i,head:p.title.split('　')[0]}]:[]),[pages]);
  const plates=useMemo(()=>pages.flatMap((p,i)=>p.lines.flatMap(line=>
    Array.from(line.matchAll(/￹([^￺]+)￺@fig:(fig\d+_\d+\.png):(\d{3,}):\d+￻/gu),
      m=>({title:m[1].replace('のキャプション付きの図',''),src:'/books/'+m[2],i})))),[pages]);
  const [filter, setFilter] = useState('');
  const [art, gallery]=useState(false);
  const active=chapters.findLast(p=>p.i<=current);
  const selected=active?.i;
  const heads=[...new Set(chapters.map(p=>p.head))];
  const volumes=chapters.length>56 && heads.length>1 && heads.length<chapters.length;
  const [part,select]=useState(active?.head??'');
  const entries=art?plates.filter(plate=>plate.title.includes(filter)):chapters.filter(p=>
    filter?p.title.includes(filter):!volumes || !part || p.head===part);
  return <>
    <form className="page-jump" onSubmit={e => {
      e.preventDefault();
      const n = Number(new FormData(e.currentTarget).get('page'));
      if (Number.isInteger(n) && n > 0 && n <= pages.length) go(n-1);
    }}>
      <label>转到第 <input type="number" name="page" min={1} max={pages.length} required defaultValue={current + 1} /> / {pages.length} 页</label>
      <button className="button-outline">跳转<ArrowRight /></button>
    </form>
    <div className="bookends"><button onClick={() => go(0)}>回到开篇</button><button onClick={() => go(pages.length - 1)}>最后一页</button></div>
    {!!plates.length && <div className="choices plate-selector">
      <button aria-pressed={!art} onClick={()=>{gallery(false);setFilter('');}}>目录</button>
      <button aria-pressed={art} onClick={()=>{gallery(true);setFilter('');}}>书中图版 · {plates.length}</button>
    </div>}
    {!art && volumes && <label className="volume-index">分卷
      <select value={filter?'':part} onChange={e=>{select(e.target.value);setFilter('');}}>
        <option value="">全书</option>
        {heads.map(head=><option key={head} value={head}>{head}</option>)}
      </select>
    </label>}
    {((art?plates:chapters).length>12 || filter) && <input type="search" className="index-search" placeholder={art?'筛选图版':'筛选全书章节'}
      aria-label={art?'筛选图版':'筛选章节'} value={filter} onChange={e => setFilter(e.target.value)} />}
    <div className={'toc'+(art?' plate-browser':'')}>
      {entries.map((p,index) =>
        <button key={index} lang="ja" aria-current={(art?current:selected) === p.i ? 'location' : undefined} onClick={() => go(p.i)}>
          {'src' in p && <img loading="lazy" src={p.src} alt=""/>}
          <span>{p.title}</span><small>{p.i + 1}</small></button>)}
      {!entries.length && <p>{art?'没有符合的图版。':'未找到这个章节。'}</p>}
    </div>
  </>;
}

function SearchBook({ pages, initial, choose }: {
  pages: BookPage[]; initial: string; choose: (page: number, word: string) => void;
}) {
  const [query, setQuery] = useState(initial);
  const [term, search] = useState(initial);
  const [limit, show] = useState(40);
  useEffect(() => {
    const timer = setTimeout(() => { search(query.trim()); show(40); }, 220);
    return () => clearTimeout(timer);
  }, [query]);
  const texts = useMemo(() => pages.map(p => plain(p.lines.join('\n'))), [pages]);
  const matches = useMemo(() => {
    if (!term) return [];
    return texts.flatMap((s,i) => {
      const index = s.indexOf(term);
      return index < 0 ? [] : [{ i, text:s, index }];
    });
  }, [texts, term]);
  return <>
    <input className="index-search" type="search" placeholder="输入原文，如「銀河」" value={query}
      onChange={e => setQuery(e.target.value)} aria-label="搜索全书" />
    {term && <p role="status">在 {matches.length} 页找到「{term}」</p>}
    <div className="toc matches">{matches.slice(0,limit).map(m =>
      <button key={m.i} onClick={() => choose(m.i,term)}>
        <div><small>{pages[m.i].title} · 第 {m.i+1} 页</small>
          <p lang="ja">{m.text.slice(Math.max(0,m.index - 14),m.index)}<mark>{term}</mark>{m.text.slice(m.index + term.length,m.index + term.length + 26)}</p></div>
      </button>)}
    </div>
    {matches.length > limit && <button className="text-link" onClick={() => show(limit+40)}>再看 40 页</button>}
  </>;
}

function OpenBook({ book, edition, targetPage, fromAlong, origin, back }: ReaderProps & {edition:Edition}) {
  const { profile, knownBases, setBookPage, toggleBookmark, setReaderPrefs, markPassageRead } = useStudy();
  const length = edition.pages.length;
  const scan = book.scan;
  const imageOnly = scan && book.id!=='bunsho';
  const variants = companions(book.id);
  const [page, setPage] = useState(Number.isInteger(targetPage) && targetPage>=1 && targetPage<=length
    ? targetPage-1 : Math.min(length - 1,profile.bookPages[book.id] ?? (book.id==='bunsho' ? 2 : 0)));
  const [visiting,visit]=useState(!!origin||!!fromAlong);
  const [previous]=useState(profile.bookPages[book.id]);
  const [note,setNote]=useState<Annotation>();
  const [ocr, showOCR] = useState(false);
  const boundaries = useBoundaries(book,page);
  const [sheet, open] = useState<Sheet | null>(null);
  const [match, highlight] = useState('');
  const [lookup, setLookup] = useState<Picked>({ text:'', scan:false, sentence:'' });
  const [playing, play] = useState<number | null>(null);
  const [rate, speed] = useState(1);
  const [quiet, focus] = useState(false);
  const puzzle = book.id==='jiguchi' && !quiet;
  const original = scan && <Facsimile book={book} n={page+1} includeText={ocr} quiet={quiet}
    toggle={()=>{showOCR(!ocr);highlight('');}}/>;
  const textRef = useRef<HTMLDivElement>(null);
  const {pages,pending,needsText,failed,reload}=useBookPages(book,edition,page,sheet==='search');
  const current = pages[page];
  const included = useMemo(()=>isNarrated(book.id) && !book.local
    ? pageTracks(stories[book.id], book.id, page, current.lines.map(plain)) : undefined,[book,page,current]);
  const recital = book.local ? undefined : recitalFor(book.id);
  const track = recital?.pages[page];
  const [phrase,setPhrase] = useState(0);
  const currentPhrase = track?.phrases[phrase];
  const following = track?.phrases[phrase+1];
  const spoken:[number,number?] | undefined = currentPhrase && currentPhrase[1]===playing
    ? [currentPhrase[2], following?.[1]===playing ? following[2] : undefined] : undefined;
  const player = useRef<HTMLAudioElement | undefined>(undefined);
  const [transport,setTransport] = useState<'loading'|'playing'|'paused'>('loading');
  const ready = transport!=='loading';
  const paused = transport==='paused';
  const recorded = Boolean(included || recital || scan);
  const script = useMemo(()=>recorded ? [] : current.lines.map(voiced),[recorded,current]);
  const voice = usePageVoice('《'+book.title+'》第 '+(page+1)+' 页',script);
  const connections = places[book.id] ?? [];
  const near = connections.filter(([,,p])=>!p || p===page+1 || pages[Number(p)-1]?.title===current.title && current.title!=='本文');
  const twin=book.id==='ugetsu' && /^(現代語訳|校注)　/.test(current.title)
    ? pages.findIndex(p=>p.start && p.title.startsWith(current.title.startsWith('校注')?'現代語訳':'校注')
      && p.title.split('　').at(-1)?.split('（')[0]===current.title.split('　').at(-1)?.split('（')[0])
    : -1;
  const printURL='#atlas/folio/'+(near[0]?.[0]??'');
  const sourceCity = connections.find(([id])=>id===origin?.city)?.[1];
  const last = page === pages.length - 1;
  const marks = (profile.bookmarks[book.id] ?? []).filter(n => n < pages.length);
  const marked = marks.includes(page);
  const done = profile.passagesRead.includes('book:' + book.id);
  const { vertical, readerSize, furiganaMode } = profile;
  const stop = () => { stopJapaneseSpeech(); play(null); };
  const readNote:ReadNote = (p,n,label) => {
    const line=pages[p]?.lines[n];
    if(!line)return;
    stop();
    setNote({page:p,line,label});
    open('note');
  };
  const go = (n: number, word = '') => {
    if (n < 0 || n >= pages.length) return;
    stop();
    setPage(n);
    visit(false);
    if (targetPage) history.replaceState(null, '', bookURL(book));
    open(null);
    highlight(word);
    if (scan && word) showOCR(true);
  };
  const savePage = useEffectEvent(setBookPage);
  useEffect(() => {
    if (pending) return;
    if (!visiting) savePage(book.id,page);
    window.scrollTo({top:0,behavior:'instant'});
    if (textRef.current) textRef.current.scrollLeft = 0;
    if (match) requestAnimationFrame(() => textRef.current?.querySelector('mark')?.scrollIntoView({block:'center',inline:'center'}));
  }, [book.id,page,match,visiting,pending]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.shiftKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]') || (e.target instanceof HTMLInputElement)) return;
      if (e.key === 'Escape') { focus(false); stop(); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const dir = (e.key === 'ArrowRight') !== (vertical||scan) ? 1 : -1;
        go(page + dir);
      }
    };
    window.addEventListener('keydown',onKey);
    return () => window.removeEventListener('keydown',onKey);
  });
  useEffect(() => {
    if (playing===null || pending) return;
    const paragraph = textRef.current?.children[playing];
    const span = paragraph?.querySelector('.reading-phrase') ?? paragraph;
    span?.scrollIntoView({block:'nearest',inline:'nearest'});
  }, [playing,phrase,pending,page]);
  useEffect(()=>{
    const text = textRef.current;
    if (!vertical || !text) return;
    const wheel = (e:WheelEvent)=>{
      if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX)>Math.abs(e.deltaY)) return;
      const before=text.scrollLeft;
      text.scrollLeft-=e.deltaY*(e.deltaMode===1 ? 30:1);
      if (text.scrollLeft!==before) e.preventDefault();
    };
    text.addEventListener('wheel',wheel,{passive:false});
    return ()=>text.removeEventListener('wheel',wheel);
  },[vertical,page,ocr,pending]);
  function readPage(index:number, continuous:boolean, prepared?:HTMLAudioElement, tempo=rate) {
    if (!recital) return;
    const piece = recital.pages[index];
    const hasNext = continuous && index+1<recital.pages.length;
    const connection = (navigator as Navigator & {connection?:{saveData?:boolean}}).connection;
    let next:HTMLAudioElement | undefined;
    const finish = () => {
      if (next) {
        next.removeAttribute('src');
        next.load();
      }
      player.current=undefined;
      setTransport('loading');
      setPhrase(0);
      play(null);
    };
    play(piece.lines[0]);
    speakJapanese('', {
      rate:tempo, recording:prepared ?? pageRecording(recital,index),
      cues:{starts:piece.phrases.map(([ms])=>ms),mark:i=>{
        if (i<0) return;
        setPhrase(i);
        play(piece.phrases[i][1]);
      }},
      onProgress:hasNext && !connection?.saveData ? progress=>{
        if (next || player.current?.paused || (1-progress)*piece.length>15000*(player.current?.playbackRate ?? tempo)) return;
        next = new Audio(pageRecording(recital,index+1));
        next.preload='auto';
      } : undefined,
      onStart:audio=>{
        if (!audio) return;
        player.current=audio;
        setTransport('playing');
        audio.onplay=()=>{ if (player.current===audio) setTransport('playing'); };
        audio.onpause=()=>{ if (player.current===audio) setTransport('paused'); };
      },
      onError:finish, onCancel:finish,
      onEnd:()=>{
        const nextTempo = player.current?.playbackRate ?? tempo;
        const reserved = next?.error ? undefined : next;
        next=undefined;
        finish();
        if (hasNext) {
          go(index+1);
          readPage(index+1,true,reserved,nextTempo);
        }
      },
    });
  }
  const cue = track && playing!==null ? track.lines.indexOf(playing) : -1;
  function jump(ms:number) {
    // Chromium can lose the last FLAC frame's timestamp on seek. Each page ends in 330 ms of silence.
    if (player.current && track) player.current.currentTime=Math.min(ms,track.length-330)/1000;
  }
  function moveCue(delta:number) {
    if (track) jump(track.starts[cue+delta]);
  }
  function replayPhrase() {
    const audio = player.current;
    if (!audio || !currentPhrase) return;
    jump(currentPhrase[0]);
    if (audio.paused) togglePause();
  }
  function togglePause() {
    const audio = player.current;
    if (!audio) return;
    if (audio.paused) audio.play().catch(()=>{ if (player.current===audio) stop(); });
    else audio.pause();
  }
  function listen(i: number, device:boolean) {
    if (included) {
      const take = included[i];
      if (!take) { play(null); return; }
      play(take.lines[0]);
      speakJapanese('', {
        rate, excerpt:take.voice, interval:take.interval,
        cues:{starts:take.starts, mark:n=>{ if (n>=0) play(take.lines[n]); }},
        onEnd:()=>listen(i+1,false), onError:()=>play(null), onCancel:()=>play(null),
      });
      return;
    }
    if (device) while (i<script.length && !script[i].trim()) i++;
    const take = device ? undefined : voice.clips?.[i];
    const line = take?.line ?? i;
    if (device ? i >= script.length : !take) { play(null); return; }
    stopJapaneseSpeech();
    play(line);
    speakJapanese(script[line], {
      rate, recording:take?.recording, deviceNarration:device,
      onEnd:() => listen(i + 1,device), onError:() => play(null), onCancel:() => play(null),
    });
  }
  const icon = (label: string, child: ReactNode, action: () => void, active = false, disabled = false) =>
    <button className="icon-button" title={label} aria-label={label} data-active={active} onClick={action} disabled={disabled}>{child}</button>;
  const title = {voice:'本页朗读',note:'底本原注 · '+(note?.label??''),toc:'目录与跳页', settings:'阅读设置', search:'书内搜索', marks:'本书书签', source:'版本与出处', lookup:'日中查词'};
  const status=failed ? <div role="alert" className="empty-shelf"><p>取书失败，阅读进度已保留。</p>
    <button className="button-outline" onClick={reload}>重新载入</button></div>
    : <p role="status" className="loading-paper">{needsText?'正在展开全书索引…':'正在翻到第 '+(page+1)+' 页…'}</p>;
  return <div className={'reader ' + (quiet ? 'quiet ' : '') + (scan ? 'scan-book' : '') + (imageOnly ? ' ehon' : '')}>
    <div className="read-bar">
      <a className="text-link" href={book.local ? '#reading/local' : back ?? '#reading'} title="返回书架"><ArrowLeft />书架</a>
      <h1 lang="ja">{book.title}</h1>
      {track && playing!==null && <button className="text-link phrase-replay" onClick={replayPhrase} disabled={!ready}>
        <RotateCcw/>重听这句
      </button>}
      {track && playing!==null ? <div className="reader-tools recital-controls" role="group" aria-label="全本朗读">
        <span>{ready ? '第 '+(page+1)+' 页 · '+(cue+1)+' / '+track.starts.length+' 段' : '正在取音…'}</span>
        <select aria-label="朗读速度" className="recital-rate" value={rate} disabled={!ready} onChange={e=>{
          const value=Number(e.target.value);
          if (player.current) player.current.playbackRate=value;
          speed(value);
        }}>
          {readingRates.map(r=><option key={r} value={r}>{r}×</option>)}
        </select>
        <button className="icon-button" title="上一段" aria-label="上一段" disabled={!ready||cue<1} onClick={()=>moveCue(-1)}><SkipBack/></button>
        <button className="icon-button" title={paused?'继续朗读':'暂停朗读'} aria-label={paused?'继续朗读':'暂停朗读'}
          disabled={!ready} onClick={togglePause}>{paused?<Play/>:<Pause/>}</button>
        <button className="icon-button" title="下一段" aria-label="下一段" disabled={!ready||cue+1>=track.starts.length} onClick={()=>moveCue(1)}><SkipForward/></button>
        {icon('停止朗读',<Square/>,stop,true)}
      </div> : <div className="reader-tools">
        {icon('目录与跳页',<List />,() => open('toc'))}
        {!imageOnly && icon('书内搜索',<Search />,() => open('search'))}
        {icon('日中查词',<BookA />,() => { setLookup({text:'',scan:false,sentence:''}); open('lookup'); })}
        {icon('本书书签',marked ? <BookmarkCheck /> : <Bookmark />,() => open('marks'), marked)}
        {!imageOnly && icon('阅读设置',<Settings2 />,() => open('settings'))}
        {icon('版本与出处',<Info />,() => open('source'))}
        {icon(quiet ? '退出专注' : '专注阅读',quiet ? <Minimize2 /> : <Maximize2 />,() => focus(!quiet))}
      </div>}
    </div>
    <section className="reading-room">
      {!scan && <div className="reader-margin">
        <div className="marginal">
          <img src={'/prints/' + book.print + '.jpg'} alt="" />
          <h2>{book.title}</h2>
          <p>{book.author}</p>
          <p>{book.focus}</p>
          {book.id==='hosomichi'&&<a className="text-link" href={printURL}><MapPin/>对读行程图</a>}
          {book.guide && <a className="text-link" href={'#reading/guide/' + book.guide}>对照精读选段<ArrowRight /></a>}
          {book.id === 'hojouki' && <a href="#reading/book/hojo-modern" className="text-link">读现代译本<ArrowRight /></a>}
          {book.id === 'hojo-modern' && <a href="#reading/book/hojouki" className="text-link">读古典原文<ArrowRight /></a>}
          <button className="text-link" onClick={() => open('source')}>版本与出处<Info /></button>
        </div>
      </div>}
      <article className="leaf">
        {recital && track && !quiet && (playing!==null && ready
          ? <PagePosition key={'position:'+page} player={player} length={track.length} jump={jump}/>
          : <div className="return-place recital-start">
            <button className="text-link" onClick={()=>readPage(page,true)} disabled={pending||playing!==null}><Headphones/>从本页连听</button>
            <span>哈基米朗读 · 全书 {duration(recital)}</span>
          </div>)}
        {isNarrated(book.id)&&!quiet&&<div className="return-place">
          <a className="text-link" href={alongURL(book.id)+'/'+(visiting&&fromAlong?fromAlong:pageStarts[book.id][page]+1)}>
            <Headphones/>{visiting?'回到伴读':'从本页听读'}</a>
          {visiting?<span>翻页后开始记进度</span>:<span>逐句注音与中译</span>}
          {visiting&&previous!=null&&page!==previous&&<button className="text-link" onClick={()=>go(previous)}>续读第 {previous+1} 页</button>}
        </div>}
        {origin&&!quiet&&<div className="return-place">
          <a className="text-link" href={origin.trail==='folio'?'#atlas/folio/'+origin.city:origin.trail?'#atlas/trail/'+origin.trail+'/'+origin.city:'#atlas/'+origin.city}>
            <MapPin/>{origin.trail==='folio'?'回到行程图':origin.trail?'回到行旅':'回到风土志'}{sourceCity?' · '+sourceCity:''}
          </a>
          {visiting&&<span>翻页后开始记进度</span>}
          {previous!=null&&page!==previous&&<button className="text-link" onClick={()=>go(previous)}>续读第 {previous+1} 页</button>}
        </div>}
        <div className="leaf-top">
          <span lang="ja">{current.title === '本文' ? book.title : current.title}</span>
          <div>
            {!scan && !pending && !(recital && playing!==null) && icon(playing === null ? '朗读此页' : '停止朗读',playing === null ? <Volume2 /> : <Square />,
              () => {
                if (playing!==null) return stop();
                if (recital) return readPage(page,false);
                if (included) return listen(0,false);
                const device = voice.choice === 'system';
                if (!device && !voice.clips) return open('voice');
                listen(0,device);
              },playing !== null, playing===null && !included && !recital && voice.checking && voice.choice!=='system')}
            {icon(marked ? '移除此页书签' : '添加此页书签',<Bookmark fill={marked ? 'currentColor' : 'none'} />,
              () => toggleBookmark(book.id,page), marked)}
          </div>
        </div>
        {twin>=0 && !quiet && <button className="text-link twin-cut" onClick={()=>go(twin)}>
          {current.title.startsWith('校注')?'读同篇现代日语译文':'对读本篇校注原文'}<ArrowRight/></button>}
        {scan && <Suspense fallback={<p>正在展开影印本…</p>}>
          {puzzle ? <Jiguchi frame={page+1} go={n=>go(n-1)} sources={()=>open('source')}>{original}</Jiguchi> : original}
        </Suspense>}
        {match && <button className="text-link" onClick={() => highlight('')}>清除「{match}」的高亮 ×</button>}
        {pending && status}
        {(!scan || ocr) && <div className={'original-lines' + (vertical ? ' tategaki-book' : '')+(book.genre==='诗歌'?' verse-leaf':'')} lang="ja" ref={textRef}
          style={{ fontSize:readerSize }} key={page + '-' + vertical}>
          {current.lines.map((s,i) => book.id==='hosomichi' && ['素龍清書本の図','行程図'].includes(s) ?
            <a className="woodcut-figure" key={i} href={'/books/fig61619_0'+(s==='行程図'?2:1)+'.png'} target="_blank" rel="noreferrer">
              <img alt={s} src={'/books/fig61619_0'+(s==='行程図'?2:1)+'.png'} /></a> :
            <p key={i} className={(playing === i ? 'speaking ' : '')+(current.commentary!=null&&i>=current.commentary?'endnote':'')} onClick={e => {
            const picked = probe(e,s,boundaries?.[i]);
            if (!picked) return;
            stop();
            setLookup(picked);
            open('lookup');
          }}>{renderLine(s,furiganaMode,knownBases,match,['hosomichi','ugetsu'].includes(book.id)?readNote:undefined,playing===i?spoken:undefined)}</p>)}
          {scan && !current.lines[0] && <p>本幅没有识别文字。</p>}
        </div>}
        {current.notes && <details key={'notes:'+page} className="editorial-notes">
          <summary>底本与录入注记 · {current.notes.length}</summary>
          {current.notes.map(note=><p lang="ja" key={note}>{note}</p>)}
        </details>}
        {book.id==='hosomichi'&&!quiet&&<div className="related-editions"><span>行程图</span>
          <a className="text-link" href={printURL}>古今地名对照<ArrowRight/></a>
          <a className="text-link" href="#atlas/trail/basho">跟芭蕉走东北<ArrowRight/></a>
        </div>}
        {near.length>0&&!quiet&&<div className="related-editions"><span>书中风土</span>{near.map(([id,name])=>
          <a className="text-link" key={id} href={'#atlas/'+id}><MapPin/>{name}</a>)}</div>}
        {!!variants.length && !quiet && <div className="related-editions"><span>对照阅读</span>{variants.map(b=>
          <a className="text-link" key={b.id} href={bookURL(b)}><span>{b.scan?b.scan.year+' 年绘本':b.author.split(/[／・]/)[0]} · {b.title}</span><ArrowRight/></a>)}</div>}
        {last && <div className="end-of-book">
          <span>完</span><button className="button-outline" disabled={done} onClick={() => markPassageRead('book:' + book.id)}>
            <Check />{done ? '全本已读' : '标为读完全本'}</button>
          <button onClick={() => open('source')}>核对底本</button>
        </div>}
        <div className="page-hint">{puzzle ? '← 翻到下一幅' : scan ? '双击放大或还原，放大后拖动查看 · ← 翻到下一幅' :
          <>点字或选中短语查词 · {vertical ? '按从右至左的顺序阅读，← 翻到下一页' : '← → 翻页'}</>} · {visiting?'临时翻阅':'进度自动保存'}</div>
      </article>
      {!scan && <aside className="reader-side">
        <div className="marginal">
          <span>{book.author}</span>
          <span>{book.local ? '本地' : '全本'}　{book.meta.chars.toLocaleString()} 字</span>
        </div>
      </aside>}
    </section>
    <nav className={'page-turn ' + (vertical||scan ? 'reverse' : '')} aria-label="翻页">
      <button aria-label="上一页" disabled={page === 0} onClick={() => go(page-1)}>
        {vertical||scan ? <ChevronRight /> : <ChevronLeft />}上一页</button>
      <button className="reader-count" onClick={() => open('toc')} aria-label="按页码跳转">
        {page + 1} / {pages.length}
        <span style={{width: ((page+1) / pages.length) * 100 + '%'}}/>
      </button>
      <button aria-label="下一页" disabled={last} onClick={() => go(page+1)}>下一页{vertical||scan ? <ChevronLeft /> : <ChevronRight />}</button>
    </nav>
    {sheet && <Dialog title={title[sheet]} close={() => open(null)} className="reader-dialog">
      <div className="reader-panel">
        {sheet==='voice'&&<VoicePicker page={voice.page} ready={!!voice.clips} checking={voice.checking} start={device=>{open(null);listen(0,device);}}/>}
        {sheet==='note'&&note&&<>
          <p lang="ja" className="endnote-pane">{renderLine(note.line,furiganaMode,knownBases,'')}</p>
          <p>第 {note.page+1} 页 · {pages[note.page].title}</p>
          <button className="button-outline" onClick={()=>open(null)}><ArrowLeft/>接着读</button>
        </>}
        {sheet==='toc'&&book.id==='hosomichi'&&<a className="text-link" href={printURL}><MapPin/>对读书末行程图</a>}
        {sheet === 'toc' && <Contents pages={pages} current={page} go={go} />}
        {sheet === 'search' && scan && <p>检索馆方 OCR 文字，旧字形和识别误差可能影响结果。</p>}
        {sheet === 'search' && (needsText ? status : <SearchBook pages={pages} initial={match} choose={go} />)}
        {sheet === 'lookup' && <>
          <input className="index-search" type="search" aria-label="输入日语" placeholder="输入日语词或假名"
            value={lookup.text} onChange={e => setLookup({text:e.target.value, scan:false, sentence:''})}/>
          {lookup.original && lookup.original!==lookup.text && <p lang="ja">原文「{lookup.original}」　→　{lookup.text}</p>}
          {lookup.text ? <Dictionary query={lookup.text} scan={lookup.scan} sentence={lookup.sentence} /> :
            <p>点击正文里的字，或选中日语词查释义。自动分词、变形还原会有误差，也可以手动输入词典形。</p>}
        </>}
        {sheet === 'settings' && <>
          {scan && <p>以下设置调整辅助文字，不影响原书影印。</p>}
          <h3>排版方向</h3><div className="choices">{['横排','竖排'].map((s,i) => <button key={s}
            aria-pressed={Boolean(i) === vertical} onClick={() => setReaderPrefs({vertical:Boolean(i)})}>{s}</button>)}</div>
          <h3>字号 · {readerSize} px</h3>
          <input aria-label="正文字号" type="range" min={17} max={31} step={2} value={readerSize} onChange={e => setReaderPrefs({readerSize:Number(e.target.value)})} />
          <h3>底本振假名</h3><RubyPicker />
          <h3>下一次朗读速度</h3>
          <div className="choices">{readingRates.map(r => <button key={r} aria-pressed={rate===r} onClick={() => speed(r)}>{r} ×</button>)}</div>
          {recital ? <p>全书使用哈基米预制录音。扬声器只读本页，「从本页连听」会自动翻页。点正文查词时停止朗读。</p> : included ? <p>全书已配哈基米录音。点页首的扬声器听本页，或从伴读进入逐句对照。</p> : <>
            <VoicePicker page={voice.page} ready={!!voice.clips} checking={voice.checking} start={device=>{open(null);listen(0,device);}}/>
            <p>依底本注音朗读。未标音的古语和人名读法可能有出入。</p>
          </>}
        </>}
        {sheet === 'marks' && <>
          <button className="button-outline" onClick={() => toggleBookmark(book.id,page)}>
            {marked ? '移除本页书签' : '在第 ' + (page+1) + ' 页添加书签'}</button>
          {!marks.length && <p>书签可以保留多处位置。上次读到的页码另行自动记住。</p>}
          <div className="toc">{marks.map(n => <button key={n} onClick={() => go(n)}>
            <div><small>{pages[n].title} · 第 {n+1} 页</small><p lang="ja">{plain(pages[n].lines[0] || '').slice(0,38)}</p></div>
          </button>)}</div>
        </>}
        {sheet === 'source' && <>
          <h3>{book.title} · {book.author}</h3><p>{book.focus}</p>
          {scan ? <p>全书 {pages.length} 幅，原图尺寸 {scan.width} × {scan.height}。{imageOnly ?
            '影印保留原书图文与馆藏标记。古字、草体请以画面为准，可手动输入词语查词。' :
            '初次打开从第 3 幅扉页开始，前两幅含封面与校色标板。影印包含原书末尾的出版信息和广告。'}原书多为左右对开，先右后左。</p>
            : <p>共 {pages.length} 个阅读页，按段落与句子重新分页，非纸书页码。{!book.local && '标音随底本，外字尽可能转为文字。保留页内录入注记，省去网页导航、书后录入说明和原页版式。'}</p>}
          {book.local && <p>图案为书院配图。电子书只保存在本机，导出学习记录不会包含正文。</p>}
          {book.guide && <a className="text-link" href={'#reading/guide/' + book.guide}>查看精读选段<ArrowRight /></a>}
          {edition.sources.map(([name,by,url]) => <div key={url} className="source-record">
            <a href={url} target="_blank" rel="noreferrer">{book.id==='jiguchi' ? '' : (scan ? 'NDL' : url.includes('aozora') ? '青空文庫' : 'UVA JTI')+' · '}{name} ↗</a>
            <p>{by}</p></div>)}
          {['hosomichi','hokuetsu','ugetsu','yoake','nayami'].includes(book.id) && <p>个别外字依录入说明重组字形，不作原书摹本。可在相应页末查看底本注记。</p>}
        </>}
      </div>
    </Dialog>}
  </div>;
}

export default function BookReader({ book, targetPage, fromAlong, origin, back }: ReaderProps) {
  const [edition, setEdition] = useState<Edition>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    binding(book,controller.signal).then(data => {
        if (!controller.signal.aborted) setEdition(data);
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [book,attempt]);
  if (failed) return <div className="empty-shelf">
    <p>未能打开《{book.title}》，之前的进度还在。</p>
    <button className="button-outline" onClick={() => {setFailed(false);retry(attempt+1);}}>重新载入</button>
    <a href="#reading">返回书架</a>
  </div>;
  if (!edition) return <div className="loading-paper" role="status">正在打开《{book.title}》…</div>;
  return <OpenBook book={book} edition={edition} targetPage={targetPage} fromAlong={fromAlong} origin={origin} back={back}/> ;
}
