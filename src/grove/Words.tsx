import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, RotateCcw } from 'lucide-react';
import { License } from '../components/japanese/WordNotes';
import { ListPager, SearchField } from '../components/ui/StudyTools';
import { useStudy } from '../context/StudyContext';
import { exhibition, plateURL } from '../data/gallery';
import { loadIndex, normalize, type Definition } from '../lib/lookup';
import { levels, type JLPTLevel } from '../types';
import { arrange, progress, result, type LessonWord, type WordLesson } from './wordCourse';
import WordSession from './WordSession';
import './words.css';

const size=12;
const bands=['全部词课','六词小景','待重听'] as const;
const courseURL=(level:JLPTLevel)=>'#path/'+level+'/words';

function Contents({level,groups}:{level:JLPTLevel;groups:WordLesson[]}){
  const {profile:{traces,theme}}=useStudy();
  const [filter,select]=useState(0);
  const [query,search]=useState('');
  const [page,turn]=useState(1);
  const section=useRef<HTMLDivElement>(null);
  const home=courseURL(level);
  const summary=useMemo(()=>groups.map(group=>({...progress(group,traces),group})),[groups,traces]);
  const last=summary.filter(s=>s.at&&!s.done).sort((x,y)=>y.at-x.at)[0];
  const step=last??summary.find(s=>!s.done);
  const right=summary.reduce((n,s)=>n+s.right,0);
  const errors=summary.reduce((n,s)=>n+s.wrong,0);
  const total=summary.reduce((n,s)=>n+s.group.words.length,0);
  const q=normalize(query);
  const matches=(w:LessonWord)=>normalize(w.word+' '+w.reading+' '+w.meaning).includes(q);
  const visible=summary.filter(({group,wrong})=>{
    if(filter===1&&!group.link || filter===2&&!wrong)return false;
    return !q||normalize(group.title).includes(q)||group.words.some(matches);
  });
  const pages=Math.ceil(visible.length/size);
  const current=Math.max(1,Math.min(page,pages));
  const picture=exhibition(theme)[levels.indexOf(level)];
  return <>
    <header className="trail-hero word-hero">
      <div>
        <span className="trail-meta">{level}　{total.toLocaleString('zh-CN')} 词 · 已答对 {right.toLocaleString('zh-CN')} 词</span>
        <h1>分级词课</h1>
        <p>先逐词读，再听声音选词。前 {summary.filter(s=>s.group.link).length} 组每组六句，连起来听是一个故事。</p>
        <div>
          <a className="primary-action" href={home+'/'+(step?.group??groups[0]).id}>
            {last?'继续学':step?'开始学':'从头再听'} · {(step?.group??groups[0]).title}<ArrowRight/>
          </a>
          <a className="grove-link" href="#fsrs"><RotateCcw size={16}/>间隔复习</a>
        </div>
      </div>
      <figure>
        <div className="print-window"><img src={plateURL(picture)} alt={picture.alt}/></div>
        <figcaption><span lang="ja">{picture.name}</span>　{picture.artist} · {picture.date}</figcaption>
      </figure>
    </header>
    <div className="word-filter trail-filters" ref={section}>
      <div>{bands.map((label,i)=><button key={label} aria-pressed={filter===i}
        onClick={()=>{select(i);turn(1);}}>{label}{i===2&&errors>0?' '+errors:''}</button>)}</div>
      <SearchField query={query} change={q=>{search(q);turn(1);}} placeholder="查日语、读音或中文"/>
    </div>
    <div className="word-lessons">
      {visible.slice((current-1)*size,current*size).map(({group,done,known,right,wrong})=>{
        const first=q?group.words.find(matches):filter===2?group.words.find(w=>result(w,traces)===-1):null;
        return <a className="word-set" key={group.id} href={home+'/'+group.id+(first?'/'+first.id:'')}>
          <div>
            <h2 lang={group.link?'zh-CN':'ja'}>{group.title}</h2>
            <p lang="ja">{group.words.map(w=><span key={w.id}
              className={q&&matches(w)?'match':result(w,traces)===-1?'mistook':''}>{w.word}</span>)}</p>
          </div>
          <div className="word-state">{done?<><Check size={17}/>答对</>:wrong?'重听 '+wrong:
            right?'答对 '+right:known?'认读 '+known+'/'+group.words.length:group.link?'听故事':group.words.length+' 词'}
            <ChevronRight size={16}/>
          </div>
        </a>;
      })}
    </div>
    {!visible.length&&<p className="word-empty" role="status">
      {q?'这一栏没有找到相符的词。': '目前没有听错的词。完成一组听辨后，需要重听的词会留在这里。'}
    </p>}
    <ListPager page={current} pages={pages} turn={n=>{turn(n);section.current?.scrollIntoView({block:'start'});}}/>
  </>;
}

export default function Words({level,slug,selected}:{level:JLPTLevel;slug?:string;selected?:string}){
  const [attempt,retry]=useState(0);
  const [groups,set]=useState<WordLesson[]|null>();
  useEffect(()=>{
    const controller=new AbortController();
    loadIndex<Definition[]>('deck-'+level,controller.signal).then(data=>{
      if(!controller.signal.aborted)set(arrange(level,data));
    }).catch(()=>{if(!controller.signal.aborted)set(null);});
    return ()=>controller.abort();
  },[level,attempt]);
  const index=groups?.findIndex(g=>slug==='entry'?g.words.some(w=>w.id===selected):g.id===slug)??-1;
  const lesson=groups?.[index];
  const home=courseURL(level);
  return <div className="trail-lesson word-course">
    <nav className="trail-chapter">
      <a href={lesson?home:'#path/'+level}><ArrowLeft size={16}/>{level} {lesson?'词课':'目录'}</a>
      <span>{lesson?'第 '+(index+1)+' 组 · 共 '+groups?.length+' 组':'分级词课'}</span>
      {lesson&&index>0&&<a href={home+'/'+groups![index-1].id}>上一组</a>}
    </nav>
    {!groups?groups===null?<button className="grove-link" onClick={()=>{set(undefined);retry(attempt+1);}}>
      <RotateCcw/>词库没有载入，再取一次</button>:<p role="status">正在取词…</p>:
      lesson?<WordSession lesson={lesson} selected={selected} home={home} next={groups[index+1]}/>:
      <Contents level={level} groups={groups}/>}
    <footer className="word-credit">
      <BookOpen size={15}/><License/>
    </footer>
  </div>;
}
