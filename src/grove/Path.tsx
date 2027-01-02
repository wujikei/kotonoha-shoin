import { lazy, Suspense, useState } from 'react';
import dictionary from '../data/lexicon.json';
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, Eye, EyeOff, Headphones, RotateCcw, Sprout, Square, Volume2 } from 'lucide-react';
import { levels, type JLPTLevel, type StudyProfile } from '../types';
import { gallery, plateURL } from '../data/gallery';
import { groveRecording } from './speech';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { useStudy } from '../context/StudyContext';
import { units, type Point } from './course';
import { passages, type Passage } from './passages';
import { duets } from './duets';
import { studyLinks } from './studyLinks';
import { Annotation, Preview } from './Primers';
import { GroveNav, Listen, Ruby } from './common';
import { plain } from './text';
import Crossing from './Crossing';
import './path.css';

const Comparison=lazy(()=>import('./Comparison'));
const Words=lazy(()=>import('./Words'));

const themes:Record<JLPTLevel,[string,string,number]> = {
  N5:['谁，在哪里','先听懂地点、时间和邀请。在车站与美术馆里，把听到的词连成行动。',154145],
  N4:['谁替谁做了什么','在便条和电话里，听懂动作的结果、他人的好意和消息的来处。',154155],
  N3:['看见和推测之间','从旅途的独白到渡口的请求，分辨事实、假设与说话人的态度。',103244],
  N2:['一句话的转折处','追踪否定的范围、条件的轻重和敬语的方向。再用通知、来信与工作邮件检验理解。',111643],
  N1:['没有明说的那一半','在短评、投书与散文中，沿着语气和视角追溯依据，分辨事实与解读。',111652],
};
const routeOf=(level:JLPTLevel,id='')=>'#path/'+level+(id?'/'+id:'');
const sequence=units.flatMap(u=>[...u.points.map(p=>({level:u.level,id:p[0],name:p[1],key:'path-'+p[0]})),
  ...passages.filter(p=>p.after===u.points.at(-1)![0]).flatMap(p=>[p,...duets.filter(d=>d.after===p.id)])
    .map(p=>({level:u.level,id:p.id,name:p.title,key:'read-'+p.id}))]);
const found=(logs:StudyProfile['traces'])=>sequence.filter(s=>logs[s.key]).sort((a,b)=>logs[b.key].at-logs[a.key].at)[0];

function Road({level}:{level:JLPTLevel}){
  const {profile:{traces}}=useStudy();
  const [heading,aim,art]=themes[level];
  const picture=gallery.find(g=>g.id===art)!;
  const list=units.filter(u=>u.level===level);
  const rail=sequence.filter(row=>row.level===level);
  const terms=Object.keys(traces).filter(k=>k.startsWith('term-'+level.toLowerCase()+'-'));
  const right=rail.filter(s=>traces[s.key]?.answer===1);
  const wrong=rail.filter(s=>traces[s.key]?.answer===-1);
  const [review,filter]=useState(false);
  const resume=rail.find(s=>traces[s.key] && !traces[s.key].answer)??rail.find(s=>!traces[s.key])??wrong[0];
  const chapters=list.flatMap(u=>u.points).length;
  const comparisons=duets.filter(d=>rail.some(r=>r.id===d.id)).length;
  const home=routeOf(level);
  return <div className="trail-rail">
    <nav className="trail-levels" aria-label="研习级别">{levels.map(label=>{
      const subset=sequence.filter(s=>s.level===label);
      return <a href={routeOf(label)} key={label} aria-current={label===level?'page':undefined}>
        <span>{label}</span><small>{subset.filter(s=>traces[s.key]?.answer===1).length}/{subset.length}</small>
      </a>;
    })}</nav>
    <header className="trail-hero">
      <div>
        <span className="trail-meta">{level}　{chapters} 组辨析 · {list.length} 篇听读{comparisons>0&&' · '+comparisons+' 组双文对读'}</span>
        <h1>{heading}</h1>
        <p>{aim}</p>
        <div>
          <a className="primary-action" href={resume?routeOf(level,resume.id):'#jlpt/'+level}>
            {resume ? right.length || wrong.length?'继续研习':'从第一组开始':'去做分级练习'}<ArrowRight/>
          </a>
          <a className="grove-link trail-word-course" href={routeOf(level,'words')}>
            <BookOpen size={17}/>分级词课 · {terms.length?terms.filter(k=>traces[k].answer===1).length+'/':''}{dictionary.levels[level].toLocaleString('zh-CN')} 词
          </a>
          {wrong.length>0 && <button className="grove-link" aria-pressed={review} onClick={()=>filter(!review)}>
            <RotateCcw/>{review?'查看全部':'重看错题 · '+wrong.length}</button>}
        </div>
      </div>
      <figure>
        <div className="print-window"><img src={plateURL(picture)} alt={picture.alt} fetchPriority="high"/></div>
        <figcaption><span lang="ja">{picture.name}</span>　{picture.artist} · {picture.date}</figcaption>
      </figure>
    </header>
    <div className="trail-list">
      {list.map(unit=>{
        const reading=passages.find(p=>p.after===unit.points.at(-1)![0])!;
        const rows=unit.points.filter(([id])=>!review || traces['path-'+id]?.answer===-1);
        const showReading=!review || traces['read-'+reading.id]?.answer===-1;
        const pair=duets.find(d=>d.after===reading.id && (!review || traces['read-'+d.id]?.answer===-1));
        if(!showReading && !rows.length && !pair)return null;
        return <section key={unit.title}>
          <div><h2>{unit.title}</h2><p>{unit.aim}</p></div>
          <div>
            {rows.map(([id,name,a,b])=><a key={id} className="trail-step" href={home+'/'+id}>
              <span><b lang="ja">{a[0]}</b><i>／</i><b lang="ja">{b[0]}</b></span>
              <small>{name}</small><Status id={'path-'+id}/>
            </a>)}
            {showReading && <a className="trail-step trail-read" href={home+'/'+reading.id}>
              <span><Headphones/>{reading.title}</span><small>{reading.genre} · 两道题</small><Status id={'read-'+reading.id}/>
            </a>}
            {pair && <a className="trail-step trail-read" href={home+'/'+pair.id}>
              <span><BookOpen/>{pair.title}</span><small>双文对读 · {traces['read-'+pair.id]?.draft?.trim()?'回看手记':'举证与写作'}</small>
              <Status id={'read-'+pair.id}/>
            </a>}
          </div>
        </section>;
      })}
    </div>
    <div className="trail-ref">
      <p>分级为书院编排，方便循序研习，不是官方语法清单。例句、短文与练习均为原创。</p>
      <a href="https://www.jlpt.jp/about/levelsummary.html" target="_blank" rel="noreferrer">日本語能力試験 · 认定目安 ↗</a>
      <a className="grove-link" href={'#jlpt/'+level}>{level} 分级练习<ArrowRight/></a>
    </div>
  </div>;
}

function Status({id}:{id:string}){
  const {profile:{traces}}=useStudy();
  const value=traces[id];
  return value?.answer===1?<Check className="trail-done" aria-label="已答对"/>:
    value?.answer===-1?<RotateCcw aria-label="待复习"/>:value?.seen?<BookOpen aria-label="读过"/>:<ChevronRight/>;
}

function revealNext(selector:string){
  requestAnimationFrame(()=>document.querySelector(selector)?.scrollIntoView({block:'nearest'}));
}

function Choice({good,other,onSelect,choice}:{good:string;other:string;onSelect:(yes:boolean)=>void;choice?:boolean}){
  const [order]=useState(()=>Math.random()<.5?[true,false]:[false,true]);
  return <div className="trail-choices">{order.map(yes=>
    <button key={String(yes)} className={choice===undefined?'':yes?'good':choice===false?'miss':''}
      disabled={choice!==undefined} onClick={()=>onSelect(yes)}>
      {yes?good:other}
      {choice!==undefined && (yes?<Check/>:!choice?<RotateCcw/>:null)}
    </button>)}
  </div>;
}

function Next({id,again}:{id:string;again:()=>void}){
  const at=sequence.findIndex(s=>s.id===id);
  const item=sequence[at+1];
  const practice=Object.keys(studyLinks).find(k=>studyLinks[k][0]==='path/'+sequence[at].level+'/'+id);
  return <div className="trail-next">
    <button className="grove-link" onClick={again}><RotateCcw/>再试一次</button>
    {practice&&<a className="grove-link" href={'#jlpt/'+practice}>换一道考题试试<ArrowRight/></a>}
    <a className="primary-action" href={item?routeOf(item.level,item.id):'#jlpt/N1'}>{item?item.level+' · '+item.name:'完成研习，去做综合练习'}<ArrowRight/></a>
  </div>;
}

function Pair({point:[id,name,a,b,test]}:{point:Point}){
  const {practice}=useStudy();
  const [line,right,foil,why,preview]=test;
  const [trial,open]=useState(false);
  const [choice,pick]=useState<boolean>();
  const [show,reveal]=useState(false);
  const [ready,allow]=useState(false);
  const [opening,reading]=useState(false);
  const [attempt,retry]=useState(0);
  const key='path-'+id;
  const done=choice!==undefined;
  function heard(){
    reading(false);allow(true);revealNext('.trail-probe');
  }
  function start(){
    open(true);allow(false);pick(undefined);reveal(false);retry(attempt+1);
    practice(key,{seen:3});
    stopJapaneseSpeech();
    reading(true);
    revealNext('.trail-probe');
    const text=plain(line);
    speakJapanese(text,{
      recording:groveRecording(text),onEnd:heard,onError:()=>{reveal(true);heard();},
      onCancel:()=>reading(false),
    });
  }
  return <>
    <h1>{name}</h1>
    <div className="trail-pair">{[a,b].map(([form,guide,example,meaning],i)=><article key={form}>
      <h2 lang="ja">{form}</h2>
      <p>{guide}</p>
      <div className="trail-model">
        <Ruby line={example}/><p>{meaning}</p>
        <div><Listen line={example} label="听例句" after={()=>practice(key,{seen:1<<i})}/><Listen line={example} label="慢放" rate={.74}/>
          <a href={'#tree/p:'+id+':'+i} aria-label={'在词树里展开'+form}><Sprout/>词树</a>
        </div>
      </div>
    </article>)}</div>
    <div className="trail-bench">
      <Preview words={preview}/>
      {!trial?<button className="primary-action" onClick={start}>
        <Headphones/>准备好了，听一句新的</button>:
        <section className="trail-probe" aria-label="换句试试">
          <h3>这句话怎么理解？</h3>
          <div className="trail-player">
            {opening?<button className="grove-sound playing" onClick={stopJapaneseSpeech}><Square/>停止播放</button>:
              <Listen line={line} label="听新句" after={ready?undefined:heard}/>}
            <Listen line={line} label="慢放" rate={.74} after={ready?undefined:heard}/>
            {!done && <button className="grove-link" onClick={()=>{reveal(!show);allow(true);revealNext('.trail-probe');}}>{show?<EyeOff/>:<Eye/>}{show?'隐藏文字':'看原句'}</button>}
          </div>
          {(show||done) && <Ruby line={line}/>}
          {ready && <Choice key={attempt} good={right} other={foil} choice={choice} onSelect={yes=>{
            stopJapaneseSpeech();pick(yes);practice(key,{answer:yes?1:-1,seen:7});revealNext('.trail-answer');
          }}/>}
          {done && <div role="status" className="trail-answer">
            <b>{choice?'理解正确。':'再辨一遍。'}</b>{why}
            <Crossing point={id}/>
            <Next id={id} again={start}/>
          </div>}
        </section>}
    </div>
  </>;
}

function Reading({page}:{page:Passage}){
  const {practice}=useStudy();
  const [mode,toggle]=useState<'hide'|'ja'|'zh'>('ja');
  const [playing,set]=useState(-1);
  const [rate,speed]=useState(1);
  const [choices,answer]=useState<boolean[]>([]);
  const [trial,begin]=useState(false);
  const [attempt,retry]=useState(0);
  const key='read-'+page.id;
  const done=choices.length===page.questions.length;
  const highlight=new Set(page.questions.slice(0,choices.length).map(q=>q[3]));
  function queue(i:number,all=false){
    const reset=()=>set(-1);
    stopJapaneseSpeech();
    set(i);
    const text=plain(page.lines[i][0]);
    speakJapanese(text,{rate,recording:groveRecording(text),
      onEnd:()=>{
        practice(key,{seen:1<<i});
        if(all && i+1<page.lines.length)queue(i+1,true);
        else reset();
      },onError:reset,onCancel:reset,onStart:()=>set(i),
    });
  }
  return <>
    <span className="trail-meta">{page.genre}　·　整篇听读</span>
    <h1>{page.title}</h1>
    <p className="trail-lead">{page.lead}</p>
    <div className="trail-paper">
      <article className="trail-lines">
        <div className="trail-audio">
          {playing===-1?<button className="primary-action" onClick={()=>queue(0,true)}><Headphones/>连听全文</button>:
            <button className="primary-action" onClick={stopJapaneseSpeech}><Square/>停止连听</button>}
          <button onClick={()=>{stopJapaneseSpeech();speed(rate===1?.75:1);}} aria-label="切换语速">{rate}×</button>
          <div className="choices">{(['hide','ja','zh'] as const).map((item,i)=>
            <button key={item} aria-pressed={mode===item} onClick={()=>toggle(item)}>{['只听','原文','对照'][i]}</button>)}</div>
        </div>
        {page.lines.map(([line,zh],i)=><div key={i} className={'trail-row'+(playing===i?' active':'')+(highlight.has(i)?' clue':'')}>
          <button onClick={()=>playing===i?stopJapaneseSpeech():queue(i)} aria-label={'听第'+(i+1)+'句'}>
            {playing===i?<Square/>:<Volume2/>}
          </button>
          {mode!=='hide'?<div><Ruby line={line}/>{mode==='zh'&&<p>{zh}</p>}</div>:<span>第 {i+1} 句</span>}
        </div>)}
      </article>
      <div className="trail-reading">
        <Annotation page={page} rate={rate} playing={playing} queue={queue}/>
        {!trial?<button className="grove-link" onClick={()=>{begin(true);practice(key,{seen:128});revealNext('.trail-probe');}}>读过了，开始辨析<ArrowRight/></button>:
          <div className="trail-probe">{page.questions.slice(0,choices.length+1).map(([q,right,foil,c,why],i)=>
            <section key={i+'-'+attempt}>
              <h3>{q}</h3>
              <Choice good={right} other={foil} choice={choices[i]} onSelect={yes=>{
                stopJapaneseSpeech();
                const next=[...choices,yes];answer(next);
                revealNext('.trail-probe section:nth-child('+(i+1)+') .trail-answer');
                if(!yes || next.length===page.questions.length)practice(key,{answer:next.every(Boolean)?1:-1,seen:128});
              }}/>
              {i<choices.length && <div className="trail-answer" role="status">
                <button className="grove-link" onClick={()=>playing===c?stopJapaneseSpeech():queue(c)}>
                  {playing===c?<Square/>:<Volume2/>}听依据 · 第 {c+1} 句
                </button>
                <blockquote><Ruby line={page.lines[c][0]}/><p>{page.lines[c][1]}</p></blockquote>
                <p>{why}</p>
              </div>}
            </section>)}
          </div>}
      </div>
    </div>
    {done && <Next id={page.id} again={()=>{stopJapaneseSpeech();retry(attempt+1);answer([]);revealNext('.trail-probe');}}/>}
  </>;
}

export default function Path({route}:{route:string[]}){
  const {profile:{traces}}=useStudy();
  const latest=found(traces);
  const level=levels.find(l=>l===route[0]?.toUpperCase())??latest?.level??'N2';
  const unit=units.find(u=>u.level===level && u.points.some(p=>p[0]===route[1]));
  const point=unit?.points.find(p=>p[0]===route[1]);
  const page=passages.find(p=>p.id===route[1] && sequence.some(s=>s.level===level && s.id===p.id));
  const index=sequence.findIndex(s=>s.id===route[1] && s.level===level);
  const pair=index<0?undefined:duets.find(d=>d.id===route[1]);
  const [version,retry]=useState(0);
  const back=sequence[index-1];
  return <div className="grove trail">
    <GroveNav active="path">
      <a className="go-test" href={'#jlpt/'+level}>{level} 考级练习<ArrowRight size={15}/></a>
    </GroveNav>
    {route[1]==='words'?<Suspense fallback={<div className="trail-lesson" role="status">正在取词…</div>}>
      <Words level={level} slug={route[2]} selected={route[3]}/>
    </Suspense>:point || page || pair?<div className="trail-lesson">
      <nav className="trail-chapter">
        <a href={routeOf(level)}><ArrowLeft size={16}/>{level} 目录</a>
        <span>{unit?.title??(pair?'进阶写作':'综合听读')}</span>
        {back && <a href={routeOf(back.level,back.id)}>上一节</a>}
      </nav>
      {point?<Pair point={point}/>:page?<Reading page={page}/>:pair&&
        <Suspense fallback={<p role="status">正在取两篇原文…</p>}>
          <Comparison key={pair.id+version} page={pair}
            following={<Next id={pair.id} again={()=>{
              stopJapaneseSpeech();retry(version+1);
              requestAnimationFrame(()=>document.querySelector('.duet-toolbar')?.scrollIntoView({block:'start'}));
            }}/>}/>
        </Suspense>}
    </div>:<Road level={level}/>}
  </div>;
}
