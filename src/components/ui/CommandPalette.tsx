import { useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import { ChineseIndex } from '../japanese/WordNotes';
import { Dictionary } from '../japanese/Dictionary';
import { Dialog } from './Dialog';
import { useStudy } from '../../context/StudyContext';
import type { Road } from '../../atlas/postRoads';
import { atlasEntries, quickSearch, type Entry } from '../../lib/quickSearch';
import { gazetteer, useData, type RawLocations } from '../../atlas/gazetteer';
import { useIndex } from '../../atlas/useIndex';

const modes={all:'全站',ja:'日中词典',zh:'中日辨析'};
const examples={all:['夏目漱石','きょうと','清明','アニメ'],ja:['言葉','つもり','たしかに'],zh:['车站','喜欢','看','吃']};

export function CommandPalette({ close }: { close: () => void }) {
  const {profile}=useStudy();
  const [input, edit] = useState('');
  const [mode, setMode] = useState<keyof typeof modes>('all');
  const field=useRef<HTMLInputElement>(null);
  const list=useRef<HTMLDivElement>(null);
  const all=mode==='all';
  const query=input.normalize('NFKC').trim().toLowerCase();
  const {data}=useData<RawLocations>('gazetteer');
  const db=useMemo(()=>data?gazetteer(data):undefined,[data]);
  const lookup=all&&query.length>1?'field':undefined;
  const {data:roads}=useData<Road[]>(lookup?'postroads':'');
  const matches=useIndex(db,lookup,query,4);
  const results=useMemo(()=>all?quickSearch(query,profile.savedWords,db,matches,roads):[],[query,profile.savedWords,db,matches,roads,all]);
  const related=all&&query?atlasEntries(query,matches):[];
  const split=query?4:results.length;
  function reset(){
    if(list.current)list.current.scrollTop=0;
    field.current?.focus();
  }
  function link([name,note,kind,url]:Entry){
    const writing=url.startsWith('#kana/')&&/^[ァ-ヶ]+$/.test(query);
    return <a key={url} href={url+(writing?'/kata':'')} onClick={close}>
      <span>{kind}</span><div><b>{name}</b>{note&&<small>{note}</small>}</div><ArrowUpRight/>
    </a>;
  }
  return <Dialog title="搜索与查词" close={close} className="finder">
    <div className="finder-body">
      <label className="search-field">
        <Search/><input type="search" ref={field} value={input} aria-label="搜索课程、书名、地名或日语词"
          placeholder={all?'课程、书名、地名或日语词':mode==='ja'?'日语单词或假名':'想用日语表达的中文词'}
          onChange={e=>{edit(e.target.value);reset();}} onKeyDown={e=>{
            if(e.nativeEvent.isComposing)return;
            if(e.key==='ArrowDown'){
              e.preventDefault();
              list.current?.querySelector<HTMLElement>('a,button:not(:disabled)')?.focus();
            }
            if(e.key==='Enter'&&all&&query&&(results.length||matches||!lookup)){
              e.preventDefault();
              list.current?.querySelector<HTMLAnchorElement>('.finder-results a')?.click();
            }
          }}/>
      </label>
      <div className="choices">
        {(Object.keys(modes) as Array<keyof typeof modes>).map(m=>
          <button key={m} aria-pressed={mode===m} onClick={()=>{setMode(m);reset();}}>{modes[m]}</button>)}
      </div>
      {!query&&<div className="finder-examples">{examples[mode].map(t=><button key={t} onClick={()=>{edit(t);reset();}}>{t}</button>)}</div>}
      <div className="finder-list" ref={list} onKeyDown={e=>{
        if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
        const elements=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('a,button:not(:disabled)'));
        const index=elements.indexOf(e.target as HTMLElement);
        if(index===-1)return;
        e.preventDefault();
        (elements[index+(e.key==='ArrowDown'?1:-1)]??field.current)?.focus();
      }}>
        {mode==='zh'&&<ChineseIndex input={input} choose={edit}/>}
        {mode==='ja'&&!query&&<p>输入日语单词或假名查释义，如「言葉」「ことば」。</p>}
        {all&&<div className="finder-results">{results.slice(0,split).map(link)}</div>}
        {mode!=='zh'&&query&&(!all||/^[ぁ-ゖァ-ヺ一-龥ー々]+$/.test(query))&&
          <Dictionary query={query} compact={all} quiet={results.length>0}/>}
        {all&&query&&<div className="finder-results finder-related">{related.map(link)}</div>}
        {results.length>split&&<div className="finder-results">{results.slice(split).map(link)}</div>}
      </div>
    </div>
  </Dialog>;
}
