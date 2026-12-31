import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Headphones, MapPin, RotateCcw, Volume2, X } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { shuffle } from '../lib/quiz';
import { getData, link, type City, type Gazetteer } from './gazetteer';
import { type Chapter } from './field';
import { LocalPhotograph } from './Photography';
import { type Trail, trailLink } from './trails';

type Props={db:Gazetteer;trail:Trail;mark:(city?:City)=>void};
type Station=Pick<Chapter,'id'|'sentence'|'language'|'photo'>;

export function LessonWalk({trail,db,mark}:Props){
  const [lines,set]=useState<Station[]>();
  const [failed,fail]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    const ctl=new AbortController();
    const prefs=[...new Set(trail.stops.map(([id])=>id.slice(0,2)))];
    Promise.all(prefs.map(p=>getData<Record<string,Chapter>>('field/'+p,ctl.signal))).then(data=>{
      if(ctl.signal.aborted)return;
      const fields=Object.assign({},...data);
      set(trail.stops.map(([id])=>{
        const {sentence,language,photo}=fields[id];
        return {id,sentence,language,photo};
      }));
    }).catch(()=>{if(!ctl.signal.aborted)fail(true);});
    return ()=>{ctl.abort();mark();};
  },[trail,mark,attempt]);
  return <div className="atlas-pad ear-trip">
    <div className="atlas-shelfmark">
      <a href={trailLink(trail)}><ArrowLeft/>{trail.title}</a>
      <a href={trailLink()}>换条路线</a>
    </div>
    <h1>行旅听读</h1>
    {lines?<Session db={db} trail={trail} mark={mark} lines={lines}/>:failed?
      <button className="atlas-switch" onClick={()=>{fail(false);retry(n=>n+1);}}>练习没有载入 · 重试</button>:
      <p role="status">正在翻开沿途的例句…</p>}
  </div>;
}

function Session({db,lines,trail,mark}:Props&{lines:Station[]}) {
  const {profile}=useStudy();
  const [queue,order]=useState(()=>{
    const fresh=lines.filter(row=>!profile.atlasLines.includes(row.id));
    return shuffle(fresh.length?fresh:lines);
  });
  const [log,record]=useState<boolean[]>([]);
  const head=useRef<HTMLDivElement>(null);
  const current=queue[log.length];
  const missed=queue.filter((_,i)=>log[i]===false);
  const reset=()=>{
    stopJapaneseSpeech();
    mark();
    const pane=head.current?.closest('.atlas-journal');
    if(pane)pane.scrollTop=0;
    head.current?.focus({preventScroll:true});
  };
  return <>
    <div className="ear-log" ref={head} tabIndex={-1} aria-live="polite">
      <span>{current?'第 '+(log.length+1)+' 句':'听完了'} · 共 {queue.length} 句</span>
      <div aria-hidden>{queue.map((s,i)=><i key={s.id} data-state={i===log.length?'active':log[i]?'right':log[i]===false?'wrong':undefined}/>)}</div>
    </div>
    {current?<Question key={current.id} mark={mark} db={db} lines={lines} row={current}
      final={log.length+1===queue.length} next={right=>{record([...log,right]);reset();}}/>:<div>
      <p className="atlas-prose">这次读懂了 {queue.length-missed.length} 句。{missed.length?'重听没把握的几句，留心地点、动作和说话对象。':trail.closing}</p>
      <button className="atlas-switch" onClick={()=>{order(shuffle(missed.length?missed:lines));record([]);reset();}}>
        <RotateCcw/>{missed.length?'只重练 '+missed.length+' 句':'全程再听一次'}
      </button>
      <div className="walk-entrances">{queue.map(({id,sentence},i)=>
        <a key={id} href={trailLink(trail,id)}>{log[i]?<Check/>:<RotateCcw/>}
          <span lang="ja">{db.byId.get(id)!.name}<small>{sentence[0]}</small></span><ArrowRight/>
        </a>)}</div>
    </div>}
  </>;
}

function Question({row,lines,db,mark,final,next}:{
  row:Station;lines:Station[];db:Gazetteer;mark:Props['mark'];final:boolean;next:(right:boolean)=>void;
}){
  const {markAtlasLine}=useStudy();
  const [options]=useState(()=>shuffle([row,...shuffle(lines.filter(l=>l!==row)).slice(0,2)]));
  const [answer,choose]=useState<Station>();
  const [hiragana,read]=useState(false);
  const [playing,start]=useState(false);
  const [failed,fail]=useState(false);
  const [heard,listen]=useState(false);
  const line=useRef<HTMLElement>(null);
  const result=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const box=result.current;
    if(!answer||!box)return;
    const pane=box.closest('.atlas-journal');
    if(!pane)return;
    box.focus({preventScroll:true});
    const delta=box.getBoundingClientRect().bottom-pane.getBoundingClientRect().bottom;
    if(delta>0)pane.scrollTop+=delta+20;
  },[answer]);
  const [jp,kana,zh]=row.sentence;
  const city=db.byId.get(row.id)!;
  const done=!!answer;
  const right=answer===row;
  function play(rate=1){
    fail(false);
    speakJapanese(jp,{rate,onStart:()=>{start(true);listen(true);},onEnd:()=>start(false),
      onCancel:()=>start(false),onError:()=>{start(false);fail(true);},
      onProgress:n=>{if(line.current)line.current.style.transform='scaleX('+n+')';}});
  }
  function pick(chosen:Station){
    if(done)return;
    choose(chosen);
    mark(city);
    if(chosen===row)markAtlasLine(row.id);
  }
  return <div className="ear-card">
    <p>听一句日语，选出它的意思。</p>
    <div className="ear-sound">
      <button onClick={()=>play()} data-playing={playing}><Headphones/>{playing?'重新听':heard?'再听一次':'听原句'}<i ref={line}/></button>
      <button onClick={()=>play(.76)}><Volume2/>慢速</button>
      <button aria-pressed={hiragana} onClick={()=>read(!hiragana)}>看假名</button>
    </div>
    {failed&&<small role="alert">音频未能播放。可以重试或看假名作答。</small>}
    {(hiragana||done)&&<div lang="ja" className="ear-transcript">{done&&<b>{jp}</b>}{kana}</div>}
    <div className="ear-options">
      {options.map(o=><button key={o.id} onClick={()=>pick(o)} aria-pressed={o===answer}
        data-right={done&&o===row} disabled={done||!heard&&!hiragana}>
        {o.sentence[2]}{done&&(o===row?<Check/>:o===answer&&<X/>)}
      </button>)}
    </div>
    {done&&<><div ref={result} tabIndex={-1} className="ear-answer">
      <div role="status"><b>{right?'答对了':'正确句意：'+zh}</b> · <span lang="ja">{city.name}</span></div>
      <p className="atlas-prose">{row.language}</p>
      <div className="ear-actions">
        <a href={link(city.id)+'/learn'} className="atlas-switch"><MapPin/>当地词语</a>
        <button className="primary-action" onClick={()=>next(right)}>{final?'看回顾':'下一句'}<ArrowRight/></button>
      </div>
    </div><LocalPhotograph db={db} city={city} lead={row.photo}/></>}
  </div>;
}
