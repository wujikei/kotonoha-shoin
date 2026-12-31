import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronRight, Headphones, Lightbulb, Pause, RotateCcw, Undo2, Volume2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { shuffle } from '../lib/quiz';
import { encounters, intents, voiceLink, whole, type Intent, type Voice } from './encounters';
import { currentRead, type Chapter } from './field';
import { link, useData, type City, type Gazetteer } from './gazetteer';
import { LocalPhotograph } from './Photography';
import { Word } from './StudyPlace';
import './voices.css';

type Props={ db:Gazetteer; city?:City; cities:City[]; intent?:Intent };

function count(done:Set<string>,id:string) {
  return Number(done.has(id+':0'))+Number(done.has(id+':1'));
}

function inView(el:HTMLElement|null){
  const page=el?.closest('.atlas-journal');
  if(!el||!page)return;
  const box=el.getBoundingClientRect();
  const frame=page.getBoundingClientRect();
  if(box.top<frame.top)page.scrollTop+=box.top-frame.top-12;
  else if(box.bottom>frame.bottom)page.scrollTop+=Math.min(box.top-frame.top-12,box.bottom-frame.bottom+18);
}

function Reading({text,kana}:{text:string;kana?:string}) {
  if(!kana)return text;
  const visible=text.replace(/[、。？]$/,'');
  let end=visible.length;
  let last=kana.length;
  while(end&&last&&visible[end-1]===kana[last-1]){end--;last--;}
  if(!end)return text;
  return <><ruby>{text.slice(0,end)}<rt>{kana.slice(0,last)}</rt></ruby>{text.slice(end)}</>;
}

function Line({line,other,kana}:{line:Voice;other:Voice;kana:boolean}) {
  const rest=other[1].split(' ');
  const chunks=line[1].split(' ');
  const readings=line[2].split(' ');
  return <span className="voice-line" lang="ja">
    {chunks.map((part,i)=>
      <span key={part} data-new={i===chunks.length-1&&!rest.includes(part)}><Reading text={part} kana={kana?readings[i]:undefined}/></span>)}
  </span>;
}

function Assembly({line,kana,win,cancel}:{line:Voice;kana:boolean;win:()=>void;cancel:()=>void}) {
  const parts=line[1].split(' ');
  const yomi=line[2].split(' ');
  const word=(i:number)=>parts[i].replace(/[、。？]$/,'');
  const [bank]=useState(()=>{
    const order=shuffle(parts.map((_,i)=>i));
    if(order.every((v,i)=>i===v))order.push(order.shift()!);
    return order;
  });
  const [used,place]=useState<number[]>([]);
  const [hint,light]=useState(false);
  const exercise=useRef<HTMLDivElement>(null);
  const full=used.length===bank.length;
  const mistake=used.findIndex((v,i)=>v!==i);
  const clue=mistake<0?used.length:mistake;
  useEffect(()=>{
    exercise.current?.focus({preventScroll:true});
    inView(exercise.current?.closest('.voice-stage')??null);
  },[]);
  useEffect(()=>{
    if(full||hint)inView(exercise.current);
  },[full,hint]);

  function pick(i:number){
    const next=[...used,i];
    light(false);
    if(next.length===bank.length&&next.every((v,j)=>v===j))win();
    else place(next);
  }

  function undo(start:number){
    place(used.slice(0,start));
    light(false);
  }

  return <div className="voice-puzzle" ref={exercise} tabIndex={-1} aria-label="听后拼句">
    <div className="voice-strip" aria-live="polite">
      {used.length?used.map((part,i)=>
        <button key={part} lang="ja" data-off={(full||hint)&&i===mistake}
          onClick={()=>undo(i)} title="从这里重拼">{word(part)}</button>):
        <span>按听到的顺序，点选下方词块。</span>}
      {!full&&<i aria-hidden/>}
    </div>
    <div className="voice-pieces" aria-label="打乱的词块">
      {bank.map(i=><button lang="ja" key={i} disabled={used.includes(i)} data-hint={hint&&i===clue}
        onClick={()=>pick(i)}><Reading text={word(i)} kana={kana?yomi[i]:undefined}/></button>)}
    </div>
    <div className="voice-tools">
      <button onClick={()=>undo(-1)} disabled={!used.length}><Undo2/>退一格</button>
      <button onClick={()=>light(!hint)} aria-pressed={hint}><Lightbulb/>提示</button>
      <button onClick={cancel}>看原句</button>
    </div>
    <div className="voice-feedback" role="status">
      {(full||hint)&&(mistake>=0?<><p>录音里第 {mistake+1} 块和你拼的不同。</p>
        <button onClick={()=>undo(mistake)}><RotateCcw/>从这里重拼</button></>:<p>下一块是「{word(clue)}」。</p>)}
    </div>
  </div>;
}

function Practice({city,done,next,intent}:{city:City;done:Set<string>;next?:City;intent?:Intent}){
  const {markAtlasLine}=useStudy();
  const {lines,note,goal,word}=encounters[city.id];
  const [who,select]=useState(done.has(city.id+':0')&&!done.has(city.id+':1')?1:0);
  const [phase,show]=useState<'read'|'assemble'|'done'>('read');
  const [sound,playing]=useState<'sample'|'both'>();
  const [failed,warn]=useState(false);
  const [kana,read]=useState(false);
  const [translated,translate]=useState(false);
  const [slow,pace]=useState(false);
  const result=useRef<HTMLDivElement>(null);
  const stage=useRef<HTMLDivElement>(null);
  const line=lines[who];
  const other=lines[1-who];
  const building=phase==='assemble';

  useEffect(()=>stopJapaneseSpeech,[]);
  useEffect(()=>{
    if(phase==='done'){
      result.current?.focus({preventScroll:true});
      inView(stage.current);
    }
  },[phase]);
  useEffect(()=>{
    if(kana||translated)inView(stage.current);
  },[kana,translated]);

  function play(index=who,both=false,rate=slow) {
    stopJapaneseSpeech();
    warn(false);
    function turn(i:number){
      select(i);
      playing(both?'both':'sample');
      speakJapanese(whole(lines[i]),{rate:rate ? .78 : 1,
        onEnd:()=>{if(both&&i===0)turn(1);else playing(undefined);},
        onCancel:()=>playing(undefined),
        onError:()=>{playing(undefined);warn(true);},
      });
    }
    turn(index);
  }
  function switchTo(i:number){
    show('read');
    play(i);
  }
  function start(){
    show('assemble');
    play();
  }
  function win(){
    markAtlasLine(city.id+':'+who,'voice');
    show('done');
    play();
  }
  return <div className="voice-practice atlas-pad">
    <div className="voice-stage" ref={stage}>
      <p className="voice-goal">{goal}</p>
      <div className="voice-parts" role="group" aria-label="换一个说话对象">
        {lines.map(([role],i)=><button key={role} aria-pressed={who===i}
          onClick={()=>i===who?play():switchTo(i)}>
          {role}{done.has(city.id+':'+i)&&<Check aria-label="已拼好"/>}
        </button>)}
      </div>
      <div className="voice-current" data-puzzle={building}>
        <button className="voice-play" data-playing={!!sound} onClick={()=>sound?stopJapaneseSpeech():play()}
          aria-label={sound?'停止播放':'听这句话'}>{sound?<Pause/>:<Volume2/>}</button>
        {!building?<button className="voice-sample" onClick={()=>play()} aria-label={'听：'+whole(line)}>
          <Line key={who} line={line} other={other} kana={kana}/>
        </button>:<button onClick={()=>play()}>{sound?'正在听…':'再听一次'}</button>}
        {translated&&<p key={line[3]}>{line[3]}</p>}
      </div>
      <div className="voice-tools">
        <button aria-pressed={slow} onClick={()=>{pace(!slow);play(who,false,!slow);}}>慢速</button>
        <button aria-pressed={kana} onClick={()=>read(!kana)}>读音</button>
        <button aria-pressed={translated} onClick={()=>translate(!translated)}>译文</button>
        {!building&&<button aria-pressed={sound==='both'} onClick={()=>{show('read');if(sound==='both')stopJapaneseSpeech();else play(0,true);}}>
          <Headphones/>对听
        </button>}
      </div>
      {failed&&<p role="alert">这句暂时播不出来。点读音看假名，或重试播放。</p>}
      {building?<Assembly line={line} kana={kana} win={win} cancel={()=>show('read')}/>:phase==='done'?
        <div className="voice-win" ref={result} tabIndex={-1}>
          <span role="status"><Check/>{count(done,city.id)===2?'两种说法都拼好了':'和录音一样'}</span>
          {!done.has(city.id+':'+(1-who))?<button onClick={()=>switchTo(1-who)}>换个人说 <ArrowRight/></button>:
            next?<a href={voiceLink(intent,next.id)}>下一站 <ArrowRight/></a>:<a href={voiceLink(intent)}>回到目录 <ArrowRight/></a>}
        </div>:<button className="voice-begin" onClick={start}>{done.has(city.id+':'+who)?'再拼一次':'听后拼句'} <ArrowRight/></button>}
    </div>
    {!building&&<>
      {phase==='done'&&<button className="atlas-switch" onClick={start}><RotateCcw/>再拼一次</button>}
      <div className="voice-compare">
        <button onClick={()=>switchTo(1-who)}><span>{other[0]} <Volume2/></span>
          <Line line={other} other={line} kana={kana}/>
          {translated&&<small>{other[3]}</small>}
        </button>
        <p className="atlas-prose">{note}</p>
      </div>
      <Word entry={word} id={'fudoki:'+word[0]+':'+word[1]} example={[whole(line),line[3]]}/>
    </>}
  </div>;
}

export default function Voices({db,city,cities,intent}:Props) {
  const {profile}=useStudy();
  const done=new Set(profile.atlasVoices);
  const remaining=(c:City)=>count(done,c.id)<2;
  const current=city??cities.find(remaining)??cities[0];
  const index=cities.indexOf(current);
  const queue=cities.slice(index+1).concat(cities.slice(0,index));
  const next=queue.find(remaining);
  const n=cities.reduce((sum,c)=>sum+count(done,c.id),0);
  const {data,failed,retry}=useData<Record<string,Chapter>>('field/'+current.pref);
  const entry=data?.[current.id];
  const item=encounters[current.id];
  const source=typeof item.source==='number'?entry?.sources[item.source]:item.source;
  const plate=failed?<button className="atlas-switch" onClick={retry}>重试载入地方图版</button>:
    entry?<LocalPhotograph key={current.id} db={db} city={current} lead={entry.photo}/>:<div className="blank-mount"/>;
  const progress=<span>{n} / {cities.length*2} 句已拼</span>;
  useEffect(()=>stopJapaneseSpeech,[]);
  if(!city)return <div className="voices voice-home" data-city={current.id}>
    <div className="atlas-pad">
      <div className="atlas-shelfmark"><a href={link()}><ArrowLeft/>风土志</a>{progress}</div>
      <h1>同一句话</h1>
      <p>换个说话对象，听听语气怎么变。</p>
      <nav aria-label="说话的目的">
        <a aria-current={!intent?'page':undefined} href={voiceLink()}>全部</a>
        {intents.map(action=><a key={action} aria-current={intent===action?'page':undefined} href={voiceLink(action)}>{action}</a>)}
      </nav>
    </div>
    <div className="voice-cover">
      {plate}
      <a className="voice-feature" href={voiceLink(intent,current.id)}>
        <span><small><span lang="ja">{current.name}</span> · {item.intent}</small><b>{item.title}</b></span>
        <span>{n===cities.length*2?'再练一遍':n?'接着听':'试着听'} <ArrowRight/></span>
      </a>
    </div>
    <div className="atlas-pad">
      <ul>{cities.map(c=>{
        const scene=encounters[c.id];
        const solved=count(done,c.id);
        return <li key={c.id}><a href={voiceLink(intent,c.id)}>
          <span lang="ja">{c.name}</span><span>{scene.title}</span>
          {solved===2?<Check aria-label="两句已拼"/>:solved?<small>1 / 2</small>:<ChevronRight/>}
        </a></li>;
      })}</ul>
    </div>
  </div>;
  return <div className="voices voice-open" data-city={city.id}>
    <div className="atlas-pad voice-top">
      <div className="atlas-shelfmark"><a href={voiceLink(intent)}><ArrowLeft/>同一句话</a>{progress}</div>
      <div className="voice-title"><h1>{item.title}</h1>
        <button onClick={()=>speakJapanese(currentRead(city))} lang="ja">{city.name} <Volume2/></button>
      </div>
    </div>
    {plate}
    <Practice city={city} done={done} next={next} intent={intent}/>
    <div className="atlas-pad voice-back">
      <h2 lang="ja">{db.prefs[city.pref].name} <span>・</span> {city.name}</h2>
      <p className="atlas-prose">{item.scene}</p>
      {source&&<a className="field-external" href={source[1]} target="_blank" rel="noreferrer">{source[0]} <ArrowUpRight/></a>}
      <div className="walk-entrances">
        <a href={link(city.id)+'/culture'}>读{city.name}风物志 <ArrowRight/></a>
        {next?<a href={voiceLink(intent,next.id)}>下一站　{next.name} <ArrowRight/></a>:<a href={voiceLink()}>回到全部情景 <ArrowRight/></a>}
      </div>
    </div>
  </div>;
}
