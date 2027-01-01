import { lazy, Suspense, useEffect, useEffectEvent, useRef, useState, type PointerEvent, type TouchEvent } from 'react';
import { ArrowLeft, ArrowRight, Expand, LayoutGrid, Square, Volume2 } from 'lucide-react';
import { exhibition, plateSizes, plateURL } from '../../data/gallery';
import { speakJapanese, stopJapaneseSpeech } from '../../lib/audio';
import { useStudy } from '../../context/StudyContext';

const PictureRoom = lazy(() => import('./PictureRoom'));

function SpokenCaption({line:[jp,zh]}:{line:[string,string,string?]}) {
  const [playing,play]=useState(false);
  const [meaning,show]=useState(false);
  useEffect(()=>stopJapaneseSpeech,[]);
  function listen(){
    if(playing)return stopJapaneseSpeech();
    const finish=()=>play(false);
    show(true);
    speakJapanese(jp,{onEnd:finish,onError:finish,onCancel:finish});
    play(true);
  }
  return <button className="film-line" onClick={listen} aria-label={(playing?'停止':'听一句')+'：'+jp}>
    {playing?<Square/>:<Volume2/>}<span lang="ja">{jp}</span>
    <small aria-live="polite">{meaning?zh:'听一句'}</small>
  </button>;
}

function refraction(e:PointerEvent<HTMLButtonElement>, focus=50) {
  const lens = e.currentTarget.querySelector<HTMLElement>('.glass-lens');
  const art = e.currentTarget.querySelector('img');
  if (!lens || !art?.naturalWidth || e.pointerType !== 'mouse') return;
  const box = e.currentTarget.getBoundingClientRect();
  const x = e.clientX - box.left, y = e.clientY - box.top;
  const scale = Math.max(box.width/art.naturalWidth, box.height/art.naturalHeight);
  const w = art.naturalWidth*scale, h = art.naturalHeight*scale;
  const left = x + (w-box.width)/2, top = y + (h-box.height)*focus/100;
  lens.style.transform = 'translate(' + x + 'px,' + y + 'px)';
  lens.style.backgroundImage = 'url("' + art.currentSrc + '")';
  lens.style.backgroundSize = w*1.52 + 'px ' + h*1.52 + 'px';
  lens.style.backgroundPosition = (66-left*1.52)+'px '+(66-top*1.52)+'px';
}

export function ArtLesson() {
  const {profile} = useStudy();
  const [choice, choose] = useState<number>();
  const [view, setView] = useState<'study'|'index'>();
  const [zoom, setZoom] = useState(false);
  const start = useRef<[number,number] | null>(null);
  const gallery = exhibition(profile.theme);
  const index = choice ?? Math.max(0, gallery.findIndex(p=>String(p.id)===profile.covers[profile.theme]));
  const item = gallery[index];
  const count = gallery.length;
  const change = (i:number) => {
    stopJapaneseSpeech();
    choose((i+count)%count);
    setZoom(false);
  };
  const navigate = useEffectEvent((e: KeyboardEvent) => {
    if (view==='study' && !zoom && ['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();
      change(index + (e.key==='ArrowLeft' ? -1 : 1));
    }
  });
  useEffect(() => {
    const key = (e:KeyboardEvent) => navigate(e);
    window.addEventListener('keydown',key);
    return () => window.removeEventListener('keydown',key);
  },[]);
  const swipe = {
    onTouchStart(e:TouchEvent) {
      start.current = e.touches.length===1 ? [e.touches[0].clientX,e.touches[0].clientY] : null;
    },
    onTouchEnd(e:TouchEvent) {
      if (!start.current) return;
      const dx=e.changedTouches[0].clientX-start.current[0];
      const dy=e.changedTouches[0].clientY-start.current[1];
      start.current=null;
      if (Math.abs(dx)>48 && Math.abs(dx)>Math.abs(dy)*1.5) change(index+(dx<0?1:-1));
    },
  };
  function show(next?:'study'|'index') {
    stopJapaneseSpeech();
    setZoom(false);
    setView(next);
  }
  const controls = <div className="art-controls">
    <button aria-label="上一幅" onClick={() => change(index-1)}><ArrowLeft /></button>
    <button className="art-index-trigger" aria-label={'图版目录，共'+count+'幅'} title="打开图版目录" onClick={()=>show('index')}>
      <span aria-live="polite">{index+1}<i>/</i>{count}</span><LayoutGrid />
    </button>
    <button aria-label="下一幅" onClick={() => change(index+1)}><ArrowRight /></button>
  </div>;
  return <figure className="frontispiece" data-picture={item.id}>
    <button className="print-window hero-art" aria-label={'看画学词：' + item.name} {...swipe}
      onPointerMove={profile.theme==='glass' && profile.ambient ? e=>refraction(e,item.focus) : undefined}
      onClick={() => show('study')}>
      <img src={plateURL(item)} srcSet={plateSizes(item)} decoding="async"
        sizes={profile.theme==='yozakura'||profile.theme==='anime'?'100vw':'(max-width: 760px) 92vw, min(54vw, 880px)'}
        style={item.focus ? { objectPosition:'50% '+item.focus+'%' } : undefined}
        alt={item.alt} fetchPriority="high" />
      {profile.ambient && item.id==='sakura' && <span className="petals" aria-hidden="true"><i/><i/><i/><i/><i/><i/></span>}
      {profile.ambient && profile.theme==='glass' && <span key={'lens'+item.id} aria-hidden="true" className="glass-lens"/>}
      {profile.ambient && profile.theme==='anime' && <span className="sun-motes" aria-hidden="true"><i/><i/><i/><i/><i/></span>}
      <span className="art-open"><Expand />看画学词</span>
    </button>
    <figcaption>
      <span lang="ja">{item.artist}<i> / </i>{item.name}</span>
      {profile.theme==='anime'&&<SpokenCaption key={item.id} line={item.examples[0]}/>}
      {controls}
    </figcaption>
    {view && <Suspense fallback={null}>
      <PictureRoom gallery={gallery} index={index} change={change} controls={controls} swipe={swipe}
        zoom={zoom} setZoom={setZoom} view={view} show={show} />
    </Suspense>}
  </figure>;
}
