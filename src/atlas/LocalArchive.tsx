import { useState } from 'react';
import { ArrowRight, ArrowUpRight, BookA, ChevronLeft, ChevronRight } from 'lucide-react';
import { Dictionary } from '../components/japanese/Dictionary';
import { Dialog } from '../components/ui/Dialog';
import { probe, type Picked } from '../lib/reading';
import { link, normalize, type City, type Era } from './gazetteer';
import type { Pair, Term } from './field';
import './local.css';

export type Records={
  title:string;revision:string;date:string;short:Pair[];years:[number,string,string][];
  people:Term[];works:Term[];produce:Term[];festivals:Term[];
};

const revision=(entry:Records)=>'https://ja.wikipedia.org/w/index.php?oldid='+entry.revision;
const url=(title:string)=>'https://ja.wikipedia.org/wiki/'+encodeURIComponent(title.replaceAll(' ','_'));

function Credit({data}:{data:Records}) {
  return <small className="local-imprint">
    <a href={revision(data)} lang="ja" target="_blank" rel="noreferrer">Wikipedia「{data.title}」</a>
    <a href={'https://ja.wikipedia.org/w/index.php?action=history&title='+encodeURIComponent(data.title)} target="_blank" rel="noreferrer">贡献者</a>
    <span>{data.date} 版 · 节编</span>
    <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>
  </small>;
}

function Passage({text}:{text:string}) {
  const [picked,look]=useState<Picked>();
  return <>
    <p lang="ja" className="archival-line" onClick={e=>{
      const word=probe(e,text);
      if(word)look(word);
    }}>{text}</p>
    <button className="archival-dict" onClick={()=>look({text:'',scan:false,sentence:text})}><BookA/>查词</button>
    {picked&&<Dialog title="从日文原句查词" close={()=>look(undefined)} className="archive-dictionary">
      <p lang="ja" className="archival-line" onClick={e=>{const word=probe(e,text);if(word)look(word);}}>{text}</p>
      <input value={picked.text} type="search" className="area-query" aria-label="日中查词" placeholder="点句中词语，或直接输入" onChange={e=>look({...picked,text:e.target.value,scan:false})}/>
      {picked.text&&<Dictionary query={picked.text} scan={picked.scan} sentence={picked.sentence} compact/>}
    </Dialog>}
  </>;
}

export function LocalText({data}:{data:Records}) {
  const [i,turn]=useState(0);
  const count=data.short.length;
  if(!count)return null;
  const [caption,line]=data.short[i];
  return <section className="archive-leaf">
    <header className="atlas-shelfmark">
      <h2>日文摘读<small lang="ja">{caption}</small></h2>
      {count>1&&<div className="leaf-page">
        <button aria-label="前一句" onClick={()=>turn((i+count-1)%count)}><ChevronLeft/></button>{i+1} / {count}
        <button aria-label="后一句" onClick={()=>turn((i+1)%count)}><ChevronRight/></button>
      </div>}
    </header>
    <div className="archive-frame" key={i}><Passage text={line}/></div>
    <Credit data={data}/>
  </section>;
}

const epochs=[
  [0,'至 1184'],[1185,'1185–1602'],[1603,'1603–1867'],[1868,'1868–1944'],[1945,'1945–1988'],[1989,'1989 至今'],
] as const;

export function LocalYears({data,era,index}:{data:Records;era:Era;index:number}) {
  const [selected,set]=useState(-1);
  const [limit,expand]=useState(4);
  const [term,type]=useState('');
  const q=normalize(term);
  const groups=epochs.map(([from,title],n)=>{
    const until=epochs[n+1]?.[0]??Infinity;
    return {from,until,title,years:data.years.filter(([y])=>y>=from&&y<until)};
  }).filter(v=>v.years.length>0);
  if(!data.years.length)return null;
  const date=typeof era==='number'?era:-1;
  const group=groups.find(v=>v.from===selected);
  const entry=data.years[index];
  const rows=entry?[entry]:(group?.years??data.years).filter(r=>!q||normalize(r.join(' ')).includes(q));
  return <section className="year-reader">
    <div className="atlas-shelfmark"><h2>当地年表摘读</h2><span aria-live="polite">{rows.length} 则</span></div>
    <p className="source-note">日文社区资料，按公元年份编排。点词查义，旧历月日按原注，不换算成公历。</p>
    {!entry&&groups.length>1&&<div className="era-ribbon">
      <button type="button" aria-pressed={selected===-1} onClick={()=>{set(-1);expand(4);}}>全部</button>
      {groups.map(({from,until,title})=><button key={from} aria-pressed={selected===from}
        title={date>=from&&date<until?'圆点对应地图年份 '+era:undefined} onClick={()=>{set(from);expand(4);}}>
        {title}{date>=from&&date<until&&<i aria-label="当前地图对应的大致时期"/>}
      </button>)}
    </div>}
    {!entry&&data.years.length>6&&<input type="search" className="area-query" value={term}
      onChange={e=>{type(e.target.value);expand(4);}} aria-label="检索年表" placeholder="输入年份或日文关键词"/>}
    {!rows.length&&<p>没有相符的年条。试试其他时期。</p>}
    {rows.slice(0,limit).map(([year,local,line],n)=><div className="archive-frame" key={year+':'+n+line.slice(0,12)}>
      <header><b>{year}</b><span lang="ja">{local}</span></header><Passage text={line}/>
    </div>)}
    {limit<rows.length&&<button className="more-fields" onClick={()=>expand(v=>v+12)}>再读 {Math.min(12,rows.length-limit)} 则</button>}
    <Credit data={data}/>
  </section>;
}

const ledgers={
  people:['相关人物','这里也收录在本地居住、工作过的人，并不都出生于此。','people'],
  produce:['当地物产','乡土食物、农产与工艺的日文名。','products'],
  festivals:['岁时与庆典','包括过去举办的活动，不能用来查询今年的日程。','festivals'],
  works:['创作与取景','原条目中的作品、故事背景与拍摄线索，不一定是同一类关联。','arts'],
};
type Index=keyof typeof ledgers;

export function LocalList({data,topic,index}:{data:Records;topic:Index;index:number}) {
  const [term,change]=useState('');
  const [limit,extend]=useState(topic==='people'?5:4);
  const [heading,note]=ledgers[topic];
  const q=normalize(term);
  const entries=data[topic];
  if(!entries.length)return null;
  const entry=entries[index];
  const rows=entry?[entry]:q?entries.filter(([name,remark])=>normalize(name+remark).includes(q)):entries;
  return <section className="local-register">
    <div className="atlas-shelfmark"><h2>{heading}</h2><span aria-live="polite">{rows.length} 条</span></div>
    <p className="source-note">{note}</p>
    {!entry&&entries.length>7&&<input type="search" className="area-query" placeholder="输入日文关键词" aria-label={heading+'检索'}
      value={term} onChange={e=>{change(e.target.value);extend(5);}}/>}
    {rows.slice(0,limit).map(([name,remark,slug])=>
      <a className="archive-entry" key={name} lang="ja" href={slug||topic==='people'?url(slug||name):revision(data)} target="_blank" rel="noreferrer">
        <span>{name}{remark&&<small>{remark}</small>}</span><ArrowUpRight/>
      </a>)}
    {!rows.length&&<p>未找到相关条目。</p>}
    {rows.length>limit&&<button className="more-fields" onClick={()=>extend(x=>x+15)}>再看 {Math.min(rows.length-limit,15)} 条</button>}
    <Credit data={data}/>
  </section>;
}

export function LocalDirectory({data,city}:{data:Records;city:City}) {
  const topics=(['produce','festivals','works']as const).filter(t=>data[t].length>0);
  if(!topics.length)return null;
  return <section className="archive-topics">
    <h2 lang="ja">{city.label}の風物</h2>
    {topics.map(t=><a key={t} href={link(city.id)+'/'+ledgers[t][2]}>
      <b>{ledgers[t][0]} <ArrowRight/></b><span lang="ja">{data[t].slice(0,3).map(row=>row[0]).join(' ・ ')}</span>
    </a>)}
    <Credit data={data}/>
  </section>;
}
