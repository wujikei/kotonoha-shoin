import { hosted, shelf } from '../../lib/online';
import { snapshot, subscribe } from '../../lib/pocket';
import { useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import { ArrowRight, Check, ExternalLink, Minus, Plus, Volume2 } from 'lucide-react';
import type { Book } from '../../data/library';
import { pictureStories, type PictureStory } from '../../data/ehon';
import { spokenToken, tokens, textOf } from '../../data/lines';
import { useStudy } from '../../context/StudyContext';
import { speakJapanese } from '../../lib/audio';
import { InteractiveText } from './InteractiveText';
import '../../styles/facsimile.css';

function Caption({story,n}:{story:PictureStory; n:number}) {
  const {profile,knownBases,enqueueCardToFSRS} = useStudy();
  const [reveal,translate] = useState(false);
  const [index,choose] = useState<number|null>(null);
  const row=story.lines[n-story.first];
  const note = useRef<HTMLDivElement>(null);
  const meaning = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(()=>{
    if (reveal && matchMedia('(max-width:900px)').matches) meaning.current?.scrollIntoView({block:'nearest'});
  },[reveal]);
  useLayoutEffect(()=>{
    if (index!==null && matchMedia('(max-width:900px)').matches) note.current?.scrollIntoView({block:'nearest'});
  },[index]);
  const link=<a className="text-link" href={'#reading/stories/'+story.id}>连读简写版<ArrowRight/></a>;
  if (!row) return <aside className="picture-caption">
    <small>{story.level} · 绘本简读</small>
    <h2 lang="ja">{story.name}</h2>
    <p>{n <= story.first ? story.intro : '画页已读完。把刚才的句子连起来，试着回答文末的问题。'}</p>
    {link}
  </aside>;
  const line=tokens(row[0]);
  const word=index===null ? null : line[index];
  const sentence=textOf(line);
  const key=word?'read-'+word.surface+'-'+word.reading:'';
  const saved=Boolean(profile.savedWords[key]);
  return <aside className="picture-caption">
    <small>{story.level} · 看图读句</small>
    <InteractiveText className="caption-words" tokens={line} furiganaMode={profile.furiganaMode}
      knownBases={knownBases} selectedIndex={index} onSelectToken={(token,i)=>{
        speakJapanese(spokenToken(token),{rate:.85}); choose(index===i?null:i);
      }}/>
    <div className="caption-controls">
      <button className="text-link" onClick={()=>speakJapanese(sentence)}><Volume2/>听例句</button>
      <button className="text-link" onClick={()=>speakJapanese(sentence,{rate:.75})}>慢速</button>
      <button className="text-link" aria-expanded={reveal} onClick={()=>translate(!reveal)}>{reveal?'收起中文':'看中文'}</button>
    </div>
    {reveal && <p className="translated" ref={meaning}>{row[1]}</p>}
    {word && <div ref={note} className="caption-note" role="status">
      <p><b lang="ja">{word.surface}</b>　{word.reading} · {word.meaning}</p>
      <button className="text-link" disabled={saved} onClick={()=>enqueueCardToFSRS(key,{
        word:word.surface,reading:word.reading,meaning:word.meaning,example:sentence,translation:row[1],
      })}>{saved?<><Check/>已加入复习</>:<><Plus/>加入复习</>}</button>
    </div>}
    <p className="caption-help">点词查义。例句为看图简写，并非原文转录。</p>
    {link}
  </aside>;
}

type View = 'spread' | 'right' | 'left' | 'detail';
const positions = { spread:'对开', right:'右页', left:'左页' };
export function Facsimile({ book, n, includeText, toggle, quiet }: { book:Book; n:number; includeText:boolean; toggle:()=>void; quiet:boolean }) {
  const scan = book.scan!;
  const edition = scan.year ? '日本国立国会图书馆　'+scan.year+' 年版' : '国文学研究資料館 · CODH　CC BY-SA 4.0';
  const story = !quiet && pictureStories.find(s=>s.original===book.id);
  const {width:imageWidth,height:imageHeight} = scan;
  const hasOCR = book.id === 'bunsho';
  const frame = useRef<HTMLDivElement>(null);
  const [width, resize] = useState(0);
  const [view, select] = useState<View>('spread');
  const [loaded, ready] = useState(0);
  const [failed, fail] = useState(false);
  const drag = useRef<{x:number;y:number;left:number;top:number} | null>(null);
  const anchor = useRef({ x:.5,y:.5 });
  const {packs}=useSyncExternalStore(subscribe,snapshot);
  function supplement(number:number) {
    if(!hasOCR)return;
    const volume=packs.filter(v=>v.scanStart && v.scanStart<=number).at(-1);
    if(volume && !volume.ready)return volume;
  }
  const missing=supplement(n);
  const needed=missing??supplement(n+1);
  function original(number:number) {
    const remote = hosted ? (hasOCR && number > 1) || (book.id.startsWith('e-') && number > 2)
      : !!supplement(number);
    return shelf('books',remote)+'/facsimile/'+book.id+'/'+String(number).padStart(3,'0')+'.jpg';
  }
  const src=original(n);
  function pageReady() {
    ready(n);
    fail(false);
    const connection=(navigator as Navigator & {connection?:{saveData?:boolean}}).connection;
    if (!(hosted || supplement(n+1)) || n>=book.meta.pages || connection?.saveData) return;
    const next=new Image();
    next.fetchPriority='low';
    next.src=original(n+1);
  }
  const numbers = hasOCR && n >= 11 && n <= 156 ? [n*2-22,n*2-21].filter(i=>i>0 && i<=290) : [];
  useLayoutEffect(()=>{
    if (view==='detail') return;
    const el = frame.current!;
    const fit = () => resize(view === 'spread'
      ? Math.floor(Math.min(el.clientWidth, el.clientHeight * imageWidth / imageHeight))
      : Math.round(el.clientWidth * 2));
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    fit();
    return ()=>observer.disconnect();
  },[view,imageWidth,imageHeight]);
  useLayoutEffect(()=>{
    const el=frame.current!;
    const p = view==='detail' ? anchor.current : {x:view==='left'?.25:view==='right'?.75:.5,y:0};
    el.scrollTo(width*p.x-el.clientWidth/2, width*imageHeight/imageWidth*p.y-el.clientHeight/2);
  },[view,width,n,imageWidth,imageHeight]);
  const scale = (factor:number, x?:number, y?:number)=>{
    const el=frame.current!;
    const image=el.querySelector('img')!.getBoundingClientRect();
    const box=el.getBoundingClientRect();
    anchor.current={x:((x ?? box.left+el.clientWidth/2)-image.left)/image.width,
      y:((y ?? box.top+el.clientHeight/2)-image.top)/image.height};
    const next=Math.round(width*factor);
    if (next<=Math.min(el.clientWidth,el.clientHeight*imageWidth/imageHeight)) select('spread');
    else {select('detail');resize(Math.min(next,imageWidth));}
  };
  const grab = (e:PointerEvent<HTMLDivElement>)=>{
    if (e.pointerType!=='mouse'||view==='spread'||e.button!==0) return;
    const el=e.currentTarget;
    el.setPointerCapture(e.pointerId);
    drag.current={x:e.clientX,y:e.clientY,left:el.scrollLeft,top:el.scrollTop};
  };
  return <div className={story?'printed-spread':''}><section className="facsimile" aria-label="影印本">
    <div className="scan-tools">
      <div className="choices">
        {(Object.keys(positions) as Exclude<View,'detail'>[]).map(v=>
          <button key={v} onClick={()=>select(v)} aria-pressed={view===v}>{positions[v]}</button>)}
      </div>
      <div>
        <button className="icon-button" aria-label="缩小图版" disabled={view==='spread'} onClick={()=>scale(1/1.5)}><Minus/></button>
        <output>{Math.round(width/imageWidth*100)}%</output>
        <button className="icon-button" aria-label="放大图版" disabled={width>=imageWidth} onClick={()=>scale(1.5)}><Plus/></button>
      </div>
      {hasOCR && <button className="text-link" aria-pressed={includeText} onClick={toggle}>{includeText?'隐藏识别文字':'显示识别文字'}</button>}
    </div>
    <div className="scan-stage" ref={frame} data-view={view} onPointerDown={grab} style={{aspectRatio:imageWidth+'/'+imageHeight}}
      onPointerMove={e=>{
        if (!drag.current) return;
        const {left,top,x,y}=drag.current;
        e.currentTarget.scrollTo(left+x-e.clientX,top+y-e.clientY);
      }} onLostPointerCapture={()=>{drag.current=null;}}
      onDoubleClick={e=>view==='spread'?scale(2.35,e.clientX,e.clientY):select('spread')}>
      <img src={src} key={n} alt={'《'+book.title+'》'+edition+'，第 '+n+' 幅'} draggable={false}
        style={{width:width+'px'}} width={imageWidth} height={imageHeight} decoding="async"
        onLoad={pageReady} onError={()=>fail(true)}/>
      {loaded!==n && <span role="status">{!failed ? '正在展开第 '+n+' 幅…' : missing
        ? '联网或装入「'+missing.title+'」即可看原图。' : '影印图未能载入。'}</span>}
    </div>
    <div className="scan-footer">
      <span>{numbers.length?'原书 '+numbers.join(' – ')+' 页　·　':''}{edition}</span>
      <a href={src} target="_blank" rel="noreferrer" className="text-link">看原图<ExternalLink/></a>
    </div>
    {needed && <p className="ocr-note">{missing?'此页':'下一页'}需联网取图。<a href="#vault/settings">装入「{needed.title}」</a>后可离线阅读。</p>}
    {includeText && <p className="ocr-note">以下为馆方 OCR 自动识别，可能有错字、漏字或栏序错误，查词前请以影印为准。</p>}
  </section>
    {story && <Caption key={n} story={story} n={n}/>}
  </div>;
}
