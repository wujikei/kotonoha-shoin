import { lazy, Suspense, useEffect, useState } from 'react';
import { BookOpen, ChevronDown, Plus, Repeat2 } from 'lucide-react';
import type { Seed } from '../types';
import { normalize } from '../lib/lookup';
import { hasReading } from '../lib/wordAudio';
import { evidence, type Evidence } from './evidence';
import { contrast, glossary, chin } from './garden';
import { Listen } from './common';

const Witness=lazy(()=>import('./Witness'));
type Link=(word:Seed,via:string)=>void;

function turn(index:number,total:number,next:(i:number)=>void) {
  return total>1 && <button className="next-example" onClick={()=>next((index+1)%total)}>
    <Repeat2 size={15}/>换一则　{index+1}/{total}
  </button>;
}

function Neighbors({words,connect,via}:{words:Seed[];connect:Link;via:string}){
  if(!words.length)return null;
  return <div className="slip-links">{words.map(s=><button key={s.key+s.reading} onClick={()=>connect(s,via)}>
    <b lang="ja">{s.word}</b><small lang="ja">{s.reading!==s.word?s.reading:''}</small><Plus size={13}/>
  </button>)}</div>;
}

function Usage({term,word,connect}:{term:string;word:Seed;connect:Link}) {
  const [example,show]=useState<Awaited<ReturnType<typeof contrast>>>();
  const [spoken,ready]=useState(false);
  const [failed,fail]=useState(false);
  const current=example?.[1].find(([w,r])=>w===word.word&&normalize(r)===normalize(word.reading));
  const line=current?.[4];
  useEffect(()=>{
    let live=true;
    contrast(term).then(data=>{if(live)show(data);},()=>{if(live)fail(true);});
    return ()=>{live=false;};
  },[term]);
  useEffect(()=>{
    if(!line)return;
    let live=true;
    hasReading(line).then(ok=>{if(live)ready(ok);},()=>{});
    return ()=>{live=false;};
  },[line]);
  if(!current || !example)return <p role="status">{failed?'暂时没能取到用例。':'正在翻词典…'}</p>;
  const others=example[1].filter(row=>row!==current).map(chin);
  return <>
    <div className="slip-topic">{term}　·　{current[3]||'用法'}</div>
    {line && <div className="slip-phrase"><b lang="ja">{line}</b>
      {spoken && <Listen line={line} label="听搭配" compact/>}
    </div>}
    <p>{current[2]}</p>
    <Neighbors words={others} via={'辨析 · '+term} connect={connect}/>
  </>;
}

function Contents({items,word,connect}:{items:Evidence;word:Seed;connect:Link}){
  const {quotes,pairs,terms}=items;
  const [a,turnPage]=useState(0);
  const [b,turnTerm]=useState(0);
  return <>
    {quotes.length>0 && <div className="tree-source">
      <Suspense fallback={<p>正在翻书…</p>}>
        <Witness quotes={quotes} index={a} pick={turnPage}>
          {turn(a,quotes.length,turnPage)}
        </Witness>
      </Suspense>
      <Neighbors words={quotes[a][6].map(glossary)} connect={connect} via="书中同句"/>
    </div>}
    {pairs.length>0 && <div className="tree-source">
      <header>自动词和他动词</header>
      {pairs.map(([,,other,left,right])=><div key={left+right}>
        <p lang="ja">{left}　／　{right}</p>
        <Neighbors words={[glossary(other)]} via="自他对照" connect={connect}/>
      </div>)}
    </div>}
    {terms.length>0 && <div className="tree-source">
      <header>从中文想日语{turn(b,terms.length,turnTerm)}</header>
      <Usage key={terms[b]} term={terms[b]} word={word} connect={connect}/>
    </div>}
    <a className="lexicon-credit" target="_blank" rel="noreferrer" href="/lexicon/NOTICE.txt">
      词例与辨析 · JMdict / Tomoshi（含机器辅助译文）
    </a>
  </>;
}

export default function Footnotes({word,connect}:{word:Seed;connect:Link}){
  const [items,set]=useState<Evidence>();
  const [open,toggle]=useState(false);
  useEffect(()=>{
    let live=true;
    evidence(word).then(data=>{if(live)set(data);},()=>{});
    return ()=>{live=false;};
  },[word]);
  if(!items)return null;
  const labels=[items.quotes.length && '在书中听',items.pairs.length && '自他对照',items.terms.length && '搭配辨析'].filter(Boolean);
  if(!labels.length)return null;
  return <details className="tree-slip book-slip" onToggle={e=>toggle(e.currentTarget.open)}>
    <summary><BookOpen size={16}/>{labels.join(' · ')}<ChevronDown size={15}/></summary>
    {open && <Contents items={items} word={word} connect={connect}/>}
  </details>;
}
