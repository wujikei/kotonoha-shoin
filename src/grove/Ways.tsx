import { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, GitBranch, Plus } from 'lucide-react';
import type { Seed } from '../types';
import { glossary, wayfinder } from './garden';
import { markSense, pathName, resolveAddress, senseMark, type Address, type Pathway, type RouteBook } from './relations';
import './ways.css';

type Connect=(seed:Seed,via:string,origin?:string)=>void;

function Destinations({path,page,connect}:{path:Pathway;page:number;connect:Connect}){
  const [choice,set]=useState<Address[]>();
  const [failed,fail]=useState(false);
  const [attempt,retry]=useState(0);
  const [kind]=path;
  useEffect(()=>{
    let live=true;
    const tokens=path.slice(1+page*4,5+page*4);
    Promise.all(tokens.map(resolveAddress)).then(list=>{if(live)set(list);},()=>{if(live)fail(true);});
    return ()=>{live=false;};
  },[path,page,attempt]);
  if(!choice)return <div className="ways-state" role="status">{failed
    ?<button onClick={()=>{fail(false);retry(attempt+1);}}>没能翻到这一页，重试</button>:'正在翻词典…'}</div>;
  return <div className="ways-results">{choice.map(address=>{
    const leaf=markSense(glossary(address.word),address);
    return <button key={address.word[0]} onClick={()=>connect(leaf,pathName(kind))}
      aria-label={'连接「'+leaf.word+'」· '+pathName(kind)}>
      <span lang="ja">{leaf.word}</span>
      {leaf.reading!==leaf.word && <small lang="ja">{leaf.reading}</small>}
      <Plus size={14}/>
    </button>;
  })}</div>;
}

function Groups({paths,connect}:{paths:Pathway[];connect:Connect}){
  const [index,choose]=useState(0);
  const [page,turn]=useState(0);
  const path=paths[index];
  const total=Math.ceil((path.length-1)/4);
  return <>
    <div className="ways-groups">{paths.map(([kind,...tokens],i)=>
      <button key={kind} aria-pressed={index===i} onClick={()=>{choose(i);turn(0);}}>
        {pathName(kind)} <span>{tokens.length}</span>
      </button>)}</div>
    <Destinations key={index+':'+page} page={page} path={path} connect={connect}/>
    {total>1 && <div className="ways-more">
      <button onClick={()=>turn((page+total-1)%total)} aria-label="上一组词"><ChevronLeft size={15}/></button>
      <span>{page+1} / {total}</span>
      <button onClick={()=>turn((page+1)%total)} aria-label="下一组词"><ChevronRight size={15}/></button>
    </div>}
  </>;
}

function Passage({routes,connect,head}:{routes:RouteBook;connect:Connect;head:string}){
  const {senses,refs,start}=routes;
  const [at,choose]=useState(senses.length?start:-1);
  const count=senses.length;
  const [gloss,...paths]=at<0?['' as const,...refs] as const:senses[at];
  const origin=at<0?undefined:senseMark(routes.id,at+1);
  return <div className="ways-inner">
    {count>0 && <div className="ways-heading">
      <span lang="ja">{head}</span>
      {count>1 && <button aria-label="上一义项" onClick={()=>choose(at<=0?count-1:at-1)}><ChevronLeft size={16}/></button>}
      <label>
        {at===-1?'选择义项':(at+1)+' / '+count}
        <select aria-label="选择义项" value={at} onChange={e=>choose(Number(e.target.value))}>
          {senses.map(([line],i)=><option lang="ja" key={i} value={i}>{i+1}　{line}</option>)}
          {refs.length>0 && <option value={-1}>词条参照</option>}
        </select>
      </label>
      {count>1 && <button aria-label="下一义项" onClick={()=>choose((at+1)%count)}><ChevronRight size={16}/></button>}
    </div>}
    {gloss && <p className="ways-gloss" lang="ja">{gloss}</p>}
    <Groups paths={paths} key={at} connect={(seed,via)=>connect(seed,via,origin)}/>
    {count>0 && refs.length>0 && <button className="ways-other" onClick={()=>choose(at<0?start:-1)}>
      {at<0?'返回日文释义':'另看词条参照 · '+refs.reduce((n,r)=>n+r.length-1,0)}
    </button>}
    <p className="ways-source">{gloss?'同一词集不一定能互换。':'参照词可能来自其他义项。'}<a href="/relations/NOTICE.txt"
      target="_blank" rel="noreferrer">{gloss?'日本語 WordNet':'JMdict'}</a></p>
  </div>;
}

export default function Ways({word,connect}:{word:Seed;connect:Connect}){
  const [book,open]=useState<RouteBook>();
  const [failed,fail]=useState(false);
  const [attempt,retry]=useState(0);
  const [visible,show]=useState(!!word.sense);
  useEffect(()=>{
    let live=true;
    wayfinder(word).then(found=>{if(live)open(found);},()=>{if(live)fail(true);});
    return ()=>{live=false;};
  },[word,attempt]);
  if(!book)return failed?<button className="ways-state" onClick={()=>{fail(false);retry(attempt+1);}}>重新载入词义线索</button>:null;
  return <details className="tree-ways" open={visible} onToggle={e=>show(e.currentTarget.open)}>
    <summary>
      <GitBranch size={16}/>{book.senses.length?'按词义分枝':'词典参照'}
      <span>{book.senses.length?book.senses.length+' 个义项':book.refs.reduce((n,r)=>n+r.length-1,0)+' 个词'}</span>
      <ChevronDown size={14}/>
    </summary>
    {visible && <Passage routes={book} connect={connect} head={word.word}/>}
  </details>;
}
