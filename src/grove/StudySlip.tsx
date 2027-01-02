import { useState } from 'react';
import { ArrowRight, BookMarked, ChevronDown, Plus, Repeat2 } from 'lucide-react';
import type { Seed } from '../types';
import { Listen, Ruby } from './common';
import { otherWords, studySlips } from './studySlips';

type Visit=ReturnType<typeof studySlips>[number];

function Sample({visit,connect}:{visit:Visit;connect:(s:Seed,via:string)=>void}){
  const {source,line,excerpt,note}=visit;
  const [start,begin]=useState(0);
  const peers=otherWords(visit);
  return <>
    <a className="grove-link study-source" href={source.href}>{source.name}<ArrowRight/></a>
    {line&&<div className="twig-quote">
      <Ruby line={line[0]} highlight={excerpt}/><p>{line[1]}</p>
      <Listen line={line[0]} label="听课中原句"/><Listen line={line[0]} label="慢听原句" rate={.75}/>
    </div>}
    {note&&<p>{note}</p>}
    {peers.length>0&&<>
      <div className="slip-topic study-topic">同课的词
        {peers.length>4&&<button onClick={()=>begin(start+4>=peers.length?0:start+4)}>
          <Repeat2 size={14}/>换一组　{1+start/4}/{Math.ceil(peers.length/4)}
        </button>}
      </div>
      <div className="slip-links">{peers.slice(start,start+4).map(s=><button key={s.key}
        onClick={()=>connect(s,'同课 · '+source.name)} aria-label={'连到同课词「'+s.word+'」'}>
        <b lang="ja">{s.word}</b><small lang="ja">{s.word!==s.reading?s.reading:''}</small><Plus size={13}/>
      </button>)}</div>
    </>}
  </>;
}

export default function StudySlip({word,connect}:{word:Seed;connect:(s:Seed,via:string)=>void}){
  const items=studySlips(word);
  const [index,next]=useState(0);
  const [open,toggle]=useState(word.key.startsWith('u:'));
  if(!items.length)return null;
  const entry=items[index];
  return <details className="tree-slip study-slip" open={open} onToggle={e=>toggle(e.currentTarget.open)}>
    <summary><BookMarked size={16}/>课中相遇 · {items.length} 节<ChevronDown size={15}/></summary>
    {open&&<div className="tree-source">
      <header>{entry.source.level} · {entry.source.section}
        {items.length>1&&<button className="next-example" onClick={()=>next((index+1)%items.length)}>
          <Repeat2 size={15}/>换一课　{index+1}/{items.length}
        </button>}
      </header>
      <Sample key={entry.source.id} visit={entry} connect={connect}/>
    </div>}
  </details>;
}
