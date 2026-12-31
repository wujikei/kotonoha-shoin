import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronRight, Headphones, Mic, Pause, Volume2 } from 'lucide-react';
import { VoiceNotebook, type Phase } from '../components/japanese/VoiceNotebook';
import { Dialog } from '../components/ui/Dialog';
import { useStudy } from '../context/StudyContext';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { shuffle } from '../lib/quiz';
import { talkLink, topics, exchanges, type Exchange } from './exchanges';
import { currentRead, type Chapter, type Term } from './field';
import { link, useData, type City, type Gazetteer } from './gazetteer';
import { LocalPhotograph } from './Photography';
import './talk.css';

type Topic=Exchange['topic'];
type Props={ db:Gazetteer; city?:City; cities:City[]; topic?:Topic };

function Rehearsal({line,prompt,answer,close}:{line:Term;prompt:string;answer:string;close:()=>void}) {
  const [phase,change]=useState<Phase>('idle');
  const [progress,move]=useState(0);
  useEffect(()=>stopJapaneseSpeech,[]);
  return <Dialog title="跟读我的回答" className="talk-recorder" close={close}>
    <div>
      <p lang="ja">{line[0]}</p>
      <p lang="ja">{line[1]}</p>
      <p>{line[2]}</p>
      <VoiceNotebook before={prompt} after={answer} line={{id:line[0],plainText:line[0]}} progress={progress} rate={1}
        play={()=>speakJapanese(line[0],{onProgress:move,onStart:()=>move(0),onEnd:()=>move(1)})}
        stop={stopJapaneseSpeech} phase={phase} setPhase={change}/>
    </div>
  </Dialog>;
}

function Dialogue({city,prompt,next,topic}:{city:City;prompt:Term;next?:City;topic?:Topic}) {
  const {markAtlasLine}=useStudy();
  const scene=exchanges[city.id];
  const [choices]=useState(()=>shuffle([scene.reply,scene.other]));
  const [answer,pick]=useState<Term>();
  const [kana,read]=useState(false);
  const [translated,translate]=useState(false);
  const [slow,pace]=useState(false);
  const [playing,setSound]=useState<Term>();
  const [record,open]=useState(false);
  const [failed,fail]=useState(false);
  const [whole,sequence]=useState(false);
  const result=useRef<HTMLDivElement>(null);
  const controls=useRef<HTMLDivElement>(null);
  const replies=useRef<HTMLDivElement>(null);
  const right=answer===scene.reply;

  useEffect(()=>{
    const note=result.current;
    if(!answer||!note)return;
    const pane=note.closest('.atlas-journal');
    note.focus({preventScroll:true});
    if(!pane)return;
    const delta=note.getBoundingClientRect().bottom-pane.getBoundingClientRect().bottom;
    if(delta>0)pane.scrollTop+=Math.min(delta+20,note.getBoundingClientRect().top-pane.getBoundingClientRect().top-24);
  },[answer]);
  useEffect(()=>stopJapaneseSpeech,[]);

  function play(rows:Term[],all=false) {
    function done(){setSound(undefined);sequence(false);}
    stopJapaneseSpeech();
    if(rows[0]===prompt&&!all){
      const pane=controls.current?.closest('.atlas-journal');
      if(pane&&controls.current&&replies.current){
        const viewport=pane.getBoundingClientRect();
        const start=controls.current.getBoundingClientRect().top-viewport.top;
        const end=replies.current.getBoundingClientRect().bottom-viewport.bottom;
        if(end>0&&start>0)pane.scrollTop+=Math.min(start,end+14);
      }
    }
    function turn(i:number){
      const row=rows[i];
      if(!row)return done();
      setSound(row);
      speakJapanese(row[0],{rate:slow ? .8 : 1,onEnd:()=>turn(i+1),onCancel:done,onError:()=>{done();fail(true);}});
    }
    fail(false);
    sequence(all);
    turn(0);
  }

  function listen(row:Term,who:string){
    const active=playing===row;
    return <button className="talk-hear" data-active={active} aria-label={(active?'停止':'听')+who}
      onClick={()=>active?stopJapaneseSpeech():play([row])}>{active?<Pause/>:<Volume2/>}</button>;
  }
  function words(row:Term){
    return <span className="talk-line" data-speaking={playing===row}>
      <b lang="ja">{row[0]}</b>
      {kana&&<span lang="ja">{row[1]}</span>}
      {translated&&<span>{row[2]}</span>}
    </span>;
  }

  function choose(row:Term) {
    if(right)return;
    pick(row);
    const correct=row===scene.reply;
    if(correct)markAtlasLine(city.id,'reply');
    play(correct?[row,scene.end]:[row]);
  }
  return <div className="atlas-pad talk-lesson">
    <div className="talk-controls" ref={controls}>
      <button aria-pressed={kana} onClick={()=>read(!kana)}>读音</button>
      <button aria-pressed={translated} onClick={()=>translate(!translated)}>译文</button>
      <button aria-pressed={slow} onClick={()=>{stopJapaneseSpeech();pace(!slow);}}>慢速</button>
    </div>
    <div className="talk-turn">
      {listen(prompt,'对方的第一句')}
      <button onClick={()=>play([prompt])}>{words(prompt)}</button>
    </div>
    <p className="talk-goal">{scene.goal}</p>
    <div className="talk-choices" ref={replies} aria-label="选择你的回答">
      {choices.map((row,i)=><div key={i} data-picked={answer===row} data-right={right&&answer===row}>
        <button onClick={()=>choose(row)} disabled={right} aria-pressed={answer===row}>
          {words(row)}{right&&answer===row&&<Check/>}
        </button>
        {listen(row,'回答'+(i+1))}
      </div>)}
    </div>
    {failed&&<p role="alert">这句暂时播不出来。可以打开读音，或点喇叭重试。</p>}
    {answer&&<div className="talk-result" ref={result} tabIndex={-1}>
      {right&&<div className="talk-turn">
        {listen(scene.end,'对方的回应')}
        <button onClick={()=>play([scene.end])}>{words(scene.end)}</button>
      </div>}
      <p role="status">{right?<><Check/>接上了</>:<>这句是“{answer[2]}”　再试一次。</>}</p>
      <p className="atlas-prose">{scene.note}</p>
    </div>}
    {right&&<div className="talk-actions">
      <button onClick={()=>{stopJapaneseSpeech();open(true);}}><Mic/>录下回答</button>
      <button onClick={()=>whole?stopJapaneseSpeech():play([prompt,scene.reply,scene.end],true)}>
        {whole?<Pause/>:<Headphones/>}{whole?'停止连听':'连听三句'}
      </button>
    </div>}
    <div className="walk-entrances">
      {next?<a href={talkLink(topic,next.id)}><span>{right?'下一站':'换一站'}　<span lang="ja">{next.name}</span></span><ArrowRight/></a>:
        <a href={talkLink()}><span>回到全部对话</span><ArrowRight/></a>}
      <a href={link(city.id)}><span>读<span lang="ja">{city.name}</span>地方志</span><ArrowRight/></a>
    </div>
    {record&&<Rehearsal line={scene.reply} prompt={prompt[0]} answer={scene.end[0]} close={()=>open(false)}/>}
  </div>;
}

export function Talk({db,city,cities,topic}:Props) {
  const {profile}=useStudy();
  const done=new Set(profile.atlasReplies);
  const rest=cities.filter(c=>!done.has(c.id));
  const starter=rest.find(c=>c.id==='03201')??rest[0]??cities[0];
  const current=city??starter;
  const {data,failed,retry}=useData<Record<string,Chapter>>('field/'+current.pref);
  const entry=data?.[current.id];
  const scene=exchanges[current.id];
  const index=cities.indexOf(current);
  const queue=cities.slice(index+1).concat(cities.slice(0,index));
  const next=queue.find(c=>!done.has(c.id));
  const pref=db.prefs[current.pref];
  return <div className="talk" data-city={current.id}>
    <div className="atlas-pad talk-head">
      <div className="atlas-shelfmark">
        <a href={city?talkLink(topic):link()}><ArrowLeft/>{city?'一城一答':'风土志'}</a>
        <span>{cities.length-rest.length} / {cities.length} 处已练习</span>
      </div>
      {city?<div className="talk-place">
        <h1>{scene.title}</h1>
        <button onClick={()=>speakJapanese(currentRead(city))} lang="ja">{pref.name} ・ {city.name} <Volume2/></button>
      </div>:<>
        <h1>一城一答</h1>
        <p>从地图上选座城，听一句日语，接一句话。</p>
        <nav aria-label="对话情景">
          <a aria-current={!topic?'page':undefined} href={talkLink()}>全部</a>
          {topics.map(t=><a key={t} aria-current={topic===t?'page':undefined} href={talkLink(t)}>{t}</a>)}
        </nav>
      </>}
    </div>
    {entry?<LocalPhotograph key={current.id} db={db} city={current} lead={entry.photo}/>:!failed&&<div className="blank-mount"/>}
    {failed&&<button className="atlas-switch" onClick={retry}>重试载入对话</button>}
    {city?entry&&<Dialogue city={city} prompt={entry.sentence} topic={topic} next={rest.length?next:queue[0]}/>:<div className="atlas-pad talk-list">
      <a className="talk-next" href={talkLink(topic,current.id)}>
        <span><small lang="ja">{pref.name} ・ {current.name}</small>
          <b>{scene.title}</b></span>
        <span>{!rest.length?'再练一次':done.size?'继续接话':'试一段'} <ArrowRight/></span>
      </a>
      <ul>{cities.map(c=><li key={c.id}><a href={talkLink(topic,c.id)}>
        <span lang="ja">{c.name}</span>
        <span>{exchanges[c.id].title}</span>
        {done.has(c.id)?<Check aria-label="已练习"/>:<ChevronRight/>}
      </a></li>)}</ul>
    </div>}
  </div>;
}
