import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, ChevronRight, RotateCcw, Sprout } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { shuffle } from '../lib/quiz';
import { stopJapaneseSpeech } from '../lib/audio';
import type { Trace } from '../types';
import { Listen, Ruby } from './common';
import { type Facet, facetKey, facets } from './idioms';
import { Still } from './theatre/Still';
import './facets.css';

const route='#scene/facets';
const book=(f:Facet)=>route+'/'+f.id;
const seed=(word:string)=>'#tree/'+encodeURIComponent(word);
const track=(f:Facet,i:number)=>facetKey(f)+'-'+i;

const sections=[
  {title:'察言观色',image:'diner',roots:'気 手 目 耳 口 顔'},
  {title:'身体里的心事',image:'eki',roots:'声 心 胸 腹 足 頭'},
  {title:'人与人之间',image:'engawa',roots:'首 肩 間 風 水 花'},
  {title:'写进句子里',image:'minato',roots:'言葉 道 息 音 光 糸'},
];

function record(f:Facet,traces:Record<string,Trace>){
  const all=f.lines.map((_,i)=>i);
  const missed=all.filter(i=>traces[track(f,i)]?.answer===-1);
  const unread=all.filter(i=>!traces[track(f,i)]?.answer);
  const at=Math.max(0,...all.map(i=>traces[track(f,i)]?.at??0));
  return {at,all,missed,unread};
}

function Contents(){
  const {profile:{traces}}=useStudy();
  const cards=facets.map(f=>({f,...record(f,traces)}));
  const last=cards.filter(c=>c.at && (c.unread.length || c.missed.length)).sort((a,b)=>b.at-a.at)[0];
  const [selected,select]=useState(last?.f??facets.find(f=>f.root==='水')!);
  const chapter=sections.find(s=>s.roots.split(' ').includes(selected.root))!;
  return <section className="facet-contents">
    <header>
      <h1>一字多面</h1>
      <p>从一个字出发，听六句话。先认说法，再听弦外之音，最后换你开口。</p>
      {last && <a className="grove-link" href={book(last.f)}>接着听 · {last.f.title}<ArrowRight/></a>}
    </header>
    <a href={book(selected)} className="facet-window">
      <Still name={chapter.image} priority/>
      <div><div className="facet-print" lang="ja"><span className={selected.root.length>1?'pair':''}>{selected.root}</span></div>
        <div>
          <h2>{selected.title}</h2>
          <p>{selected.hook}</p>
          <span className="grove-link">听这六句<ArrowRight/></span>
        </div>
      </div>
    </a>
    <div className="facet-index">{sections.map(s=><section key={s.title}>
      <h2>{s.title}</h2>
      {cards.filter(c=>s.roots.split(' ').includes(c.f.root)).map(({f,at,unread,missed})=>
        <a href={book(f)} key={f.id} onMouseEnter={()=>select(f)} onFocus={()=>select(f)}>
          <b className={f.root.length>1?'pair':''} lang="ja">{f.root}</b>
          <span>{f.title}<small>{at?(unread.length?'听过 '+(6-unread.length)+'/6':missed.length?missed.length+' 句待回听':'六句已听辨'):f.link}</small></span>
          {at&&!unread.length&&!missed.length?<Check/>:<ChevronRight/>}
        </a>
      )}
    </section>)}</div>
  </section>;
}

const usage:Record<string,[string,string]> = {
  水を向ける:['日本国語大辞典','https://kotobank.jp/word/%E6%B0%B4%E3%82%92%E5%90%91%E3%81%91%E3%82%8B-637760'],
  脚光を浴びる:['漢字ペディア','https://www.kanjipedia.jp/kotoba/0001353800'],
};

function Terms({f}:{f:Facet}){
  const {profile:{traces}}=useStudy();
  const [opened,toggle]=useState(-1);
  return <div className="facet-terms">
    {f.lines.map(([word,kana,gloss,note,line,zh],i)=>{
      const active=opened===i;
      const answer=traces[track(f,i)]?.answer;
      return <div className="facet-term" key={word}>
        <div>
          <Listen compact line={word} label={'听读音 · '+word}/>
          <button className="facet-definition" aria-expanded={active} onClick={()=>{stopJapaneseSpeech();toggle(active?-1:i);}}>
            <span lang="ja">{word}<small>{kana}</small></span>
            <span>{gloss}{answer===-1&&<em>回听</em>}</span>
            <ChevronDown size={16}/>
          </button>
        </div>
        {active && <section>
          <p>{note}</p><Ruby line={line}/><p>{zh}</p>
          <div className="facet-tools">
            <Listen line={line} label="听例句"/><Listen line={line} label="慢放" rate={.75}/>
            <a className="grove-link" href={seed(word)}>带去词树<Sprout/></a>
            {usage[word] && <a href={usage[word][1]} className="grove-link" target="_blank" rel="noreferrer">
              {usage[word][0]}<ArrowUpRight/>
            </a>}
          </div>
        </section>}
      </div>;
    })}
  </div>;
}

function Pen({f}:{f:Facet}){
  const {practice,profile:{traces}}=useStudy();
  const key=facetKey(f);
  const draft=traces[key]?.draft??'';
  const [revealed,show]=useState(false);
  const [task,model,zh,why]=f.turn;
  return <section className="facet-pen">
    <h2>换你来说</h2>
    <label htmlFor="facet-draft">{task}</label>
    <textarea id="facet-draft" lang="ja" rows={3} maxLength={1200} value={draft}
      onChange={e=>practice(key,{draft:e.target.value})}/>
    <div className="facet-tools">
      <button className="grove-link" aria-expanded={revealed}
        onClick={()=>{stopJapaneseSpeech();show(!revealed);}}>{revealed?'收起示例':'看一种写法'}<ChevronDown/></button>
      {draft.trim()?<a className="grove-link" href="#scene/notes">回看我的手记<ArrowRight/></a>:<small>输入后自动保存在本机</small>}
    </div>
    {revealed && <div className="facet-model">
      <Ruby line={model}/><p>{zh}</p>
      <div className="facet-tools">
        <Listen line={model} label="听示例"/><Listen line={model} label="慢放" rate={.75}/>
      </div>
      <p>{why}</p>
    </div>}
  </section>;
}

function Question({f,index,next,last}:{f:Facet;index:number;next:()=>void;last:boolean}){
  const {practice}=useStudy();
  const [choices]=useState(()=>shuffle([index,...shuffle(f.lines.map((_,i)=>i).filter(i=>i!==index)).slice(0,2)]));
  const [selected,pick]=useState(-1);
  const [revealed,reveal]=useState(false);
  const [ready,showChoices]=useState(false);
  const [word,kana,,note,line,zh]=f.lines[index];
  const done=selected>=0;
  return <section className="facet-quiz">
    <h2>这句话透露了什么？</h2>
    <div className="facet-tools">
      <Listen line={line} label="听这一句" after={()=>showChoices(true)}/>
      <Listen line={line} rate={.75} label="慢放" after={()=>showChoices(true)}/>
      {!done && <button className="grove-link" aria-expanded={revealed} onClick={()=>{reveal(!revealed);showChoices(true);}}>
        {revealed?'收起日语':'显示日语'}
      </button>}
    </div>
    {(revealed||done)&&<div className="facet-line"><Ruby line={line}/>{done && <p>{zh}</p>}</div>}
    {!ready?<p className="facet-wait">听完再看选项。也可以先显示日语。</p>:<div className="facet-choices">
      {choices.map(i=><button key={i} disabled={done} aria-pressed={i===selected}
        className={done && i===index?'right':''} onClick={()=>{
          if(done)return;
          pick(i);practice(track(f,index),{seen:1,answer:i===index?1:-1});
        }}>
        <span>{f.clues[i]}</span>
        {done && (i===index?<Check size={19} aria-label="本句含义"/>:i===selected?<small>你的选择</small>:null)}
      </button>)}
    </div>}
    {done && <div className="facet-review">
      <p role="status">{selected===index?'听对了。':<>你选的更接近「<span lang="ja">{f.lines[selected][0]}</span>」。</>}
        这里听到的是「<span lang="ja">{word}</span>」。</p>
      <p>{note}</p>
      <div className="facet-tools">
        <Listen line={word} label={kana}/>
        {selected!==index && <Listen line={f.lines[selected][0]} label={'对比 · '+f.lines[selected][0]}/>}
      </div>
      <div className="facet-tools">
        <button className="primary-action" onClick={next}>{last?'回看这组':'下一句'}<ArrowRight/></button>
        <a className="grove-link" href={seed(word)}>带去词树<Sprout/></a>
      </div>
    </div>}
  </section>;
}

function Lesson({f,write}:{f:Facet;write:boolean}){
  const {profile:{traces}}=useStudy();
  const {all,missed,unread}=record(f,traces);
  const [queue,plan]=useState<number[]|null>(write?[]:null);
  const [pos,step]=useState(0);
  const reading=queue && pos<queue.length;
  const next=facets[(facets.indexOf(f)+1)%facets.length];
  const panel=useRef<HTMLDivElement>(null);
  function go(order:number[]|null,i=0) {
    stopJapaneseSpeech();
    plan(order);step(i);
    requestAnimationFrame(()=>{
      const el=panel.current;
      if(!el)return;
      el.focus({preventScroll:true});
      if(el.getBoundingClientRect().top<65)el.scrollIntoView({block:'start',behavior:'instant'});
    });
  }
  return <article className="facet-study">
    <header>
      <a href={route} className="grove-link"><ArrowLeft/>一字多面</a>
      <div className="facet-print" lang="ja">{f.root}</div>
      <h1>{f.title}</h1>
      <p>{f.hook}</p>
      <a className="grove-link" href={seed(f.root)}>在词树展开「{f.root}」<Sprout/></a>
    </header>
    <div className="facet-sheet" ref={panel} tabIndex={-1}>
      <div className="facet-strap">
        {queue===null?<><h2>先认识这六种说法</h2><small>点开看例句</small></>:<>
          <button className="grove-link" onClick={()=>go(null)}><ArrowLeft/>回看六词</button>
          <span>{reading?'听辨 '+(pos+1)+' / '+queue.length:'已听辨 '+(6-unread.length)+' / 6'}</span>
        </>}
      </div>
      {queue===null?<><Terms f={f}/>
        <div className="facet-tools">
          <button className="primary-action" onClick={()=>go(unread.length?unread:all)}>
            {unread.length===6?'开始听辨':unread.length?'接着听辨':'重新听六句'}<ArrowRight/>
          </button>
          {!!missed.length&&<button className="grove-link" onClick={()=>go(missed)}>回听错过的 {missed.length} 句</button>}
          {(!unread.length || traces[facetKey(f)]?.draft)&&<button className="grove-link" onClick={()=>go([])}>换你来说</button>}
        </div>
      </>:reading?<Question key={queue[pos]} f={f} index={queue[pos]} next={()=>go(queue,pos+1)} last={pos===queue.length-1}/>:<>
        {!!missed.length && <button className="grove-link facet-retry" onClick={()=>go(missed)}><RotateCcw/>再辨一次 · {missed.length} 句</button>}
        {!!unread.length && <button className="grove-link" onClick={()=>go(unread)}>接着听剩下的 {unread.length} 句<ArrowRight/></button>}
        <Pen f={f}/>
        <a href={book(next)} className="grove-link facet-next">下一组 · {next.root} · {next.title}<ArrowRight/></a>
      </>}
    </div>
  </article>;
}

export default function Facets({route}:{route:string[]}){
  const f=facets.find(v=>v.id===route[1]);
  return f?<Lesson key={f.id} f={f} write={route[2]==='write'}/>:<Contents/>;
}
