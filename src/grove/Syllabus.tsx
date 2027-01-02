import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, ChevronRight, Headphones, RotateCcw } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { SearchField } from '../components/ui/StudyTools';
import { normalize } from '../lib/lookup';
import { volumes, type Chapter, type Lesson } from './courseIndex';
import './syllabus.css';

const modes=['逐单元','综合听读','双文对读'];
const fold=(s:string)=>normalize(s).replace(/[\s～〜…]/g,'');

function Step({item,hint}:{item:Lesson;hint?:string}){
  const {profile:{traces}}=useStudy();
  const value=traces[item.key];
  const status=value?.answer===1?<Check className="trail-done" aria-label="已答对"/>:
    value?.answer===-1?<RotateCcw aria-label="待复习"/>:value?.seen?<BookOpen aria-label="读过"/>:<ChevronRight/>;
  return <a className={'trail-step'+(item.kind==='contrast'?'':' trail-read')} href={'#path/'+item.level+'/'+item.id}>
    {item.kind==='contrast'?<span><b lang="ja">{item.point[2][0]}</b><i>／</i><b lang="ja">{item.point[3][0]}</b></span>:
      <span>{item.kind==='reading'?<Headphones/>:<BookOpen/>}{item.name}</span>}
    <small>{item.kind==='contrast'?item.name:item.kind==='reading'?item.reading.genre+' · 两道题':
      '双文对读 · '+(value?.draft?.trim()?'回看手记':'举证与写作')}{hint&&<em>{hint}</em>}</small>
    {status}
  </a>;
}

export default function Syllabus({list,resume,review,backTo}:{
  list:Chapter[]; resume?:Lesson; review:boolean; backTo?:string;
}){
  const {profile:{traces}}=useStudy();
  const {level}=list[0];
  const advanced=level==='N2'||level==='N1';
  const volumesHere=advanced?volumes[level].map((label,i)=>({label,units:list.slice(i*4,i*4+4)})):[];
  const saved=history.state?.shoinIndex;
  const from=saved?.level===level?saved:undefined;
  const [query,search]=useState<string>(from?.query??'');
  const [band,switchBand]=useState<number>(from?.band??0);
  const [chapter,select]=useState<string>(from?.chapter??backTo??resume?.chapter??list[0].id);
  const area=useRef<HTMLDivElement>(null);
  const active=list.find(u=>u.id===chapter)??list[0];
  const current=list.indexOf(active);
  const q=review?'':fold(query);
  const single=advanced&&!review&&!q&&!band;

  useLayoutEffect(()=>{
    if(!backTo&&!from?.returnTo)return;
    const frame=requestAnimationFrame(()=>{
      const focus=Array.from(area.current?.querySelectorAll<HTMLAnchorElement>('.trail-step')??[])
        .find(a=>a.hash===from?.returnTo);
      if(focus){
        focus.focus({preventScroll:true});
        focus.scrollIntoView({block:'center'});
      }else area.current?.scrollIntoView({block:'start'});
    });
    return ()=>cancelAnimationFrame(frame);
  },[backTo,from?.returnTo]);

  function choose(unit:Chapter){
    select(unit.id);
    if(area.current && area.current.getBoundingClientRect().top<(document.querySelector('.masthead')?.getBoundingClientRect().bottom??0)){
      area.current.scrollIntoView({block:'start'});
    }
  }
  function tally(unit:Chapter){
    const complete=unit.lessons.filter(s=>traces[s.key]?.answer===1).length;
    return complete||active===unit?complete+' / '+unit.lessons.length:'';
  }
  const shown=(single?[active]:list).map(u=>{
    const entire=!q||fold(u.title).includes(q);
    const rows=u.lessons.flatMap(item=>{
      if(review && traces[item.key]?.answer!==-1)return [];
      if(!review && ((band===1 && item.kind!=='reading')||(band===2 && item.kind!=='duet')))return [];
      if(entire||item.labels.some(s=>fold(s).includes(q)))return [{item,hint:''}];
      const term=item.terms.find(w=>w.slice(0,3).some(s=>fold(s).includes(q)));
      return term?[{item,hint:term.slice(0,3).join(' · ')}]:[];
    });
    return {unit:u,rows};
  }).filter(group=>group.rows.length);

  return <div className="syllabus" ref={area} onClick={event=>{
    const link=(event.target as Element).closest<HTMLAnchorElement>('a.trail-step');
    if(link && !review)history.replaceState({...history.state,shoinIndex:{level,chapter,query,band,returnTo:link.hash}},'');
  }}>
    {advanced&&!review&&<div className="trail-filters">
      <div role="group" aria-label="研习方式">{modes.map((label,i)=>
        <button key={i} aria-pressed={i===band} onClick={()=>switchBand(i)}>{label}</button>)}</div>
      <SearchField query={query} change={search} placeholder="搜句型、题目或预习词"/>
    </div>}
    {single&&<div className="syllabus-compact">
      <select value={active.id} aria-label="选择单元" onChange={e=>select(e.target.value)}>
        {volumesHere.map(({label,units})=><optgroup key={label} label={label}>
          {units.map(u=><option key={u.id} value={u.id}>{u.title}　{tally(u)}</option>)}
        </optgroup>)}
      </select>
      <ChevronDown size={18}/>
    </div>}
    <div className={single?'syllabus-spread':undefined}>
      {single&&<nav className="syllabus-index" aria-label="分卷目录">
        {volumesHere.map(({label,units})=><div key={label}>
          <h3>{label}</h3>
          {units.map(u=><button key={u.id} aria-pressed={active===u} onClick={()=>choose(u)} aria-controls="unit-text">
            {u.title}<small>{tally(u)}</small>
          </button>)}
        </div>)}
      </nav>}
      <div className="trail-list" id="unit-text" aria-labelledby={single?'unit-heading':undefined}>
        {single&&<span className="sr-only" role="status">{active.title}，第 {current+1} 单元</span>}
        {!!q&&!review&&<p className="syllabus-hits" role="status">{shown.length?
          '找到 '+shown.reduce((n,u)=>n+u.rows.length,0)+' 节':'这一栏没有找到匹配的课程。'}
          {!shown.length&&<button className="grove-link" onClick={()=>{search('');switchBand(0);}}>回到单元目录</button>}
        </p>}
        {shown.map(({unit,rows})=><section key={unit.id}>
          <div><h2 id={single?'unit-heading':undefined}>{unit.title}</h2>
            {(!band||review)&&!q&&<p>{unit.aim}</p>}</div>
          <div>{rows.map(({item,hint})=><Step key={item.id} item={item} hint={hint}/>)}</div>
        </section>)}
        {single&&<div className="syllabus-turn">
          <button disabled={!current} onClick={()=>choose(list[current-1])}><ArrowLeft size={16}/>上一单元</button>
          <small>{current+1} / {list.length}</small>
          <button disabled={current===list.length-1} onClick={()=>choose(list[current+1])}>下一单元<ArrowRight size={16}/></button>
        </div>}
      </div>
    </div>
  </div>;
}
