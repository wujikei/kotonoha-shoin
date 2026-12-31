import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight, Headphones, MapPin, Pause, Volume2 } from 'lucide-react';
import { Dialog } from '../components/ui/Dialog';
import { useStudy } from '../context/StudyContext';
import { bookById, fieldPage } from '../data/library';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { shuffle } from '../lib/quiz';
import { useTokyoDay, WAFUU_MONTHS } from '../lib/saijiki';
import { dates, months } from './dateWords';
import { daybook, leap, type DayEntry } from './daybook';
import { currentRead, type Chapter } from './field';
import { link, useData, type Gazetteer } from './gazetteer';
import { LocalPhotograph } from './Photography';
import './daily.css';

const pad=(n:number)=>String(n).padStart(2,'0');
const dayKey=(m:number,d:number)=>pad(m)+pad(d);
const route=(key:string)=>'#atlas/day/'+key;
const calendar=daybook.map((m,i)=>i===1?[...m.items,leap]:m.items);
const year=calendar.flatMap((days,i)=>days.map((_,j)=>dayKey(i+1,j+1)));

function Contents({db,selected,today,close}:{db:Gazetteer;selected:string;today:string;close:()=>void}){
  const {profile}=useStudy();
  const [index,choose]=useState(Number(selected.slice(0,2))-1);
  const list=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const current=list.current?.querySelector('[aria-current]');
    if(current)current.scrollIntoView({block:'nearest'});
    else if(list.current)list.current.scrollTop=0;
  },[index]);
  const [name,kana]=WAFUU_MONTHS[index];
  const month=daybook[index];
  const learned=month.items.filter(([id])=>profile.atlasLines.includes(id)).length;
  return <Dialog title="风土日历" className="calendar-index" close={close} tools={<a href="#atlas/day" onClick={close}>回到今天</a>}>
    <nav aria-label="选择月份">
      {daybook.map((m,i)=><button key={m.title} aria-pressed={index===i} onClick={()=>choose(i)}>{i+1} 月</button>)}
    </nav>
    <div className="month-title">
      <div><span lang="ja">{name} · {kana}</span><h3>{month.title}</h3></div>
      <span>听懂 {learned} / {month.items.length}</span>
    </div>
    <div ref={list} className="month-cities">{calendar[index].map(([id],i)=>{
      const day=dayKey(index+1,i+1);
      const city=db.byId.get(id)!;
      const known=profile.atlasLines.includes(id);
      return <a key={day} href={route(day)} onClick={close} aria-current={day===selected?'page':undefined}>
        <span>{pad(i+1)}</span><span lang="ja">{city.name}</span>
        {day==='0229'?<small>闰日</small>:day===today&&<small>今天</small>}
        {known&&<Check aria-label="这句已听懂"/>}
      </a>;
    })}</div>
    <p>日期是选读顺序，不是活动日程。这里和「行旅听读」共用每一地的听读记录。</p>
  </Dialog>;
}

function DateVoice({m,d}:{m:number;d:number}){
  const [active,set]=useState(0);
  const [failed,fail]=useState(false);
  const end=()=>set(0);
  const error=()=>{end();fail(true);};
  function play(){
    if(active){stopJapaneseSpeech();return;}
    fail(false);
    speakJapanese(months[m-1],{onStart:()=>set(1),onError:error,onCancel:end,onEnd:()=>{
      speakJapanese(dates[d-1],{onStart:()=>set(2),onError:error,onCancel:end,onEnd:end});
    }});
  }
  return <button className="day-date" onClick={play} aria-label={(active?'停止朗读':'听日期')+'：'+m+'月'+d+'日'}>
    <span className="date-type" aria-hidden><span>{pad(m)}</span><i/><span>{pad(d)}</span></span>
    <span lang="ja"><span data-active={active===1}>{months[m-1]}</span><span data-active={active===2}>{dates[d-1]}</span></span>
    {active?<Pause/>:<Volume2/>}
    {failed&&<small role="alert">点此重试</small>}
  </button>;
}

function Listen({item,entry,next}:{item:DayEntry;entry:Chapter;next:string}){
  const {profile,markAtlasLine}=useStudy();
  const [id,question,answer,other,note]=item;
  const [jp,kana,translation]=entry.sentence;
  const [alternatives]=useState(()=>shuffle([answer,other]));
  const [rate,set]=useState(0);
  const [failed,fail]=useState(false);
  const [heard,hear]=useState(false);
  const [script,show]=useState(false);
  const [choice,select]=useState('');
  const track=useRef<HTMLSpanElement>(null);
  const feedback=useRef<HTMLDivElement>(null);
  const right=choice===answer;
  const ready=heard||script;
  const end=()=>set(0);
  function play(speed:number){
    if(speed===rate){stopJapaneseSpeech();return;}
    if(track.current)track.current.style.transform='scaleX(0)';
    fail(false);
    speakJapanese(jp,{rate:speed,onStart:()=>{hear(true);set(speed);},onEnd:end,onCancel:end,
      onError:()=>{end();fail(true);show(true);},
      onProgress:v=>{if(track.current)track.current.style.transform='scaleX('+v+')';}});
  }
  function pick(text:string){
    select(text);
    if(text===answer)markAtlasLine(id);
  }
  useEffect(()=>{
    if(!choice||!feedback.current)return;
    feedback.current.focus({preventScroll:true});
    feedback.current.scrollIntoView({block:'nearest'});
  },[choice]);
  return <section className="day-question">
    <h2>{question}</h2>
    <div className="day-voices">
      <button className="day-play" data-playing={rate!==0} onClick={()=>play(1)}>
        {rate===1?<Pause/>:<Headphones/>}{rate===1?'停止':heard?'再听一次':'听原句'}<span ref={track}/>
      </button>
      <button onClick={()=>play(.74)} aria-pressed={rate===.74}>{rate===.74?<Pause/>:<Volume2/>}慢听</button>
      {!right&&<button onClick={()=>show(!script)} aria-expanded={script}>{script?'收起原文':'看原文'}</button>}
    </div>
    {failed&&<p role="alert">这次没能播放，已展开原文。可以再试一次。</p>}
    {(script||right)&&<div className="day-script" lang="ja"><b>{jp}</b><span>{kana}</span>{right&&<p lang="zh-CN">{translation}</p>}</div>}
    <div className="day-answers">
      {alternatives.map((text,i)=><button key={text} onClick={()=>pick(text)} disabled={!ready||right}
        data-result={choice===text?(right?'right':'miss'):undefined}>
        <span aria-hidden>{right&&text===answer?<Check/>:i?'B':'A'}</span>{text}
      </button>)}
    </div>
    <div ref={feedback} className="day-feedback" tabIndex={-1} aria-live="polite">
      {choice?<><p><b>{right?'答对了':'再选一次'}</b>{note}</p>
        {right&&<a className="text-link" href={route(next)}>翻到下一天 <ArrowRight/></a>}</>:
        <small>{!ready?'听一句或展开原文，就能作答。':profile.atlasLines.includes(id)?'这句曾经读懂过，再试一次。':'选一个最贴切的答案。'}</small>}
    </div>
  </section>;
}

function Leaf({db,item,m,d,next}:{db:Gazetteer;item:DayEntry;m:number;d:number;next:string}){
  const city=db.byId.get(item[0])!;
  const {data,failed,retry}=useData<Record<string,Chapter>>('field/'+city.pref);
  const entry=data?.[city.id];
  const [reading,focus,page]=entry?.books[0]??[];
  const book=reading&&bookById(reading);
  const [month,readingMonth]=WAFUU_MONTHS[m-1];
  useLayoutEffect(()=>{
    document.title=m+' 月 '+d+' 日 · '+city.name+' · 风土日历 · 言の葉書院';
    window.scrollTo({top:0,behavior:'instant'});
    return stopJapaneseSpeech;
  },[city,m,d]);
  return <article className="day-leaf">
    <div className="day-plate">
      <header>
        <DateVoice m={m} d={d}/>
        <div className="month-topic"><span lang="ja">{month}　{readingMonth}</span>{item===leap?'闰日加页':daybook[m-1].title}</div>
      </header>
      <div style={{'--plate-aspect':entry?.aspect} as CSSProperties} className="day-image">
        <LocalPhotograph db={db} city={city} lead={entry?.photo} pending={!entry&&!failed}/>
      </div>
    </div>
    <div className="day-page">
      <div className="day-where">
        <a href={link(city.id)}><MapPin/><span lang="ja">{db.prefs[city.pref].name}</span></a>
        <button lang="ja" onClick={()=>speakJapanese(currentRead(city))}><b>{city.name}</b><span>{city.kana}</span><Volume2/></button>
      </div>
      {entry?<><h1>{entry.title}</h1>
        <p className="day-lead">{entry.lead}</p>
        <Listen item={item} entry={entry} next={next}/>
      </>:failed?<button className="text-link" onClick={retry}>没有打开这页，重试</button>:<p role="status">正在翻到这一天…</p>}
    </div>
    <footer>
      <a href={link(city.id)}><MapPin/>在地图上读<span lang="ja">{city.name}</span><ArrowUpRight/></a>
      <a href={link(city.id)+'/learn'}>学当地词语<ArrowUpRight/></a>
    </footer>
    {book&&<a className="day-edition" href={fieldPage(book,city.id,page)}>
      <BookOpen/><span>翻开《<span lang="ja">{book.title}</span>》{page?'第 '+page+' 页':''}<small>{focus}</small></span><ArrowUpRight/>
    </a>}
  </article>;
}

export default function Daily({db,date}:{db:Gazetteer;date?:string}){
  const today=new Date(useTokyoDay()*86400000);
  const current=dayKey(today.getUTCMonth()+1,today.getUTCDate());
  const key=date&&year.includes(date)?date:current;
  const m=Number(key.slice(0,2)),d=Number(key.slice(2));
  const days=key==='0229'||new Date(Date.UTC(today.getUTCFullYear(),2,0)).getUTCDate()===29?year:year.filter(k=>k!=='0229');
  const index=days.indexOf(key);
  const previous=days[(index+days.length-1)%days.length],next=days[(index+1)%days.length];
  const [browse,open]=useState(false);
  return <div className="daybook content-rail">
    <nav className="day-tools" aria-label="日历翻页">
      <a href="#atlas" aria-label="返回日本风土志"><ArrowLeft/><span>风土志</span></a>
      <b>一日一景</b>
      {key===current?<span>东京 · 今天</span>:<a href="#atlas/day"><span>回</span>今天</a>}
      <button onClick={()=>open(true)}><CalendarDays/>选日期</button>
      <a href={route(previous)} aria-label="前一天"><ChevronLeft/></a>
      <a href={route(next)} aria-label="后一天"><ChevronRight/></a>
    </nav>
    <Leaf key={key} db={db} m={m} d={d} next={next} item={calendar[m-1][d-1]}/>
    {browse&&<Contents db={db} selected={key} today={current} close={()=>open(false)}/>}
  </div>;
}
