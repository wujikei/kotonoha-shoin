import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, ChevronUp, ChevronsDownUp, CircleHelp, FolderOpen, Headphones, Plus, RotateCw, Search as Glass, Shuffle, Sprout, Trash2, X } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { Dialog } from '../components/ui/Dialog';
import { License, WordNotes } from '../components/japanese/WordNotes';
import { stopJapaneseSpeech } from '../lib/audio';
import { normalize } from '../lib/lookup';
import type { Branch, Grove, Seed } from '../types';
import Canvas from './Canvas';
import BranchEar from './BranchEar';
import Crossing from './Crossing';
import Footnotes from './Footnotes';
import Ways from './Ways';
import { facetByWord } from './idioms';
import { sketchIndex } from './sketches';
import { coreMatches, draw, freeSeed, grammar, leafByWord, localShoots, matchesSeed, possible, related, search, syllables } from './garden';
import { plain } from './text';
import { hasLesson } from './studySeed';
import { GroveNav, Listen, Ruby } from './common';
import './tree.css';

const starts=['月','き','わけではない','雨','もののあはれ','ちょっと','お疲れさま','心','声','にほかならない','桜','間','察する','かねない','橋','選ぶ','木漏れ日','聴く','ともなく','大丈夫','水','間を置く','口','手','気を配る','糸','足','目'];
const starter=starts.map(k=>coreMatches(k)[0]);
const kind=(n:Seed)=>n.key.startsWith('k:')?'音':n.key.startsWith('p:')?'句型':n.key.startsWith('x:')?'原文':'词';
const seedId=()=>'g-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);

function SeedPicker({select,auto=false}:{select:(s:Seed)=>void;auto?:boolean}){
  const [value,change]=useState('');
  const [results,set]=useState<Seed[]>([]);
  const [state,status]=useState('');
  const [active,highlight]=useState(0);
  const [visible,show]=useState(false);
  const input=useRef<HTMLInputElement>(null);
  const term=value.trim();
  const submitted=useRef('');
  function pick(s:Seed){
    submitted.current='';
    show(false);change('');input.current?.blur();select(s);
  }
  const found=useEffectEvent((list:Seed[],error=false)=>{
    const choices=list.length?list:results;
    if(submitted.current===term && choices.length){
      pick(choices[0]);return;
    }
    submitted.current='';
    set(choices);
    highlight(i=>i?Math.max(0,choices.findIndex(s=>s.key===results[i]?.key)):0);
    status(choices.length?'':error?'词典暂时连不上。还可以从推荐种子开始。':'词典里还没找到。试试原形或读音。');
  });
  useEffect(()=>{
    if(!term)return;
    const controller=new AbortController();
    const t=window.setTimeout(()=>{
      search(term,controller.signal).then(list=>{
        if(!controller.signal.aborted)found(list);
      },()=>{if(!controller.signal.aborted)found([],true);});
    },150);
    return ()=>{clearTimeout(t);controller.abort();};
  },[term]);
  return <form className="seed-picker" role="search" onSubmit={e=>{
    e.preventDefault();
    if(!term)return;
    const row=results[active];
    if(!active && state==='正在查词…' && (!row || row.key.startsWith('x:') || !matchesSeed(row,term))){
      submitted.current=term;
      status('正在确认词条…');
    }else if(row && !submitted.current)pick(row);
  }} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)){submitted.current='';show(false);}}}>
    <Glass size={18}/>
    <input ref={input} autoFocus={auto} role="combobox" value={value} maxLength={52} placeholder="输入一个词、一个音或一个句型" aria-label="寻找词树种子"
      autoComplete="off" aria-controls="seed-matches" aria-expanded={Boolean(visible&&term)} aria-autocomplete="list"
      aria-activedescendant={visible && term && results[active]?'seed-'+active:undefined}
      onFocus={()=>show(true)}
      onChange={e=>{
        const v=e.target.value;
        submitted.current='';change(v);highlight(0);show(true);
        if(v.trim()!==term){
          const core=coreMatches(v).slice(0,7);
          const custom=freeSeed(v);
          if(!core.length&&custom)core.push(custom);
          set(core);status('正在查词…');
        }
      }}
      onKeyDown={e=>{
        if(e.nativeEvent.isComposing)return;
        if(e.key==='Escape' && visible && term){submitted.current='';e.stopPropagation();e.preventDefault();show(false);}
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){
          e.preventDefault();
          if(!results.length)return;
          const i=(active+(e.key==='ArrowDown'?1:-1)+results.length)%results.length;
          show(true);highlight(i);document.getElementById('seed-'+i)?.scrollIntoView({block:'nearest'});
        }
      }}/>
    {term && <button type="button" aria-label="清空输入" onClick={()=>{submitted.current='';change('');set([]);input.current?.focus();}}><X size={16}/></button>}
    <button className="seed-run" type="submit" aria-label="种下所选词" aria-busy={state==='正在确认词条…'} disabled={!term || !results.length && !state.startsWith('正在')}><ArrowRight size={20}/></button>
    <div role="listbox" id="seed-matches" hidden={!visible||!term}>
      {results.map((s,i)=><button type="button" role="option" key={s.key+':'+i} id={'seed-'+i} aria-selected={active===i}
        onMouseDown={e=>e.preventDefault()} onClick={()=>pick(s)}>
        <span>{kind(s)}</span><b lang="ja">{s.word}</b><small lang="ja">{s.reading}</small><span>{s.meaning}</span>
      </button>)}
      {(!results.length || state==='正在确认词条…') && <p role="status">{state}</p>}
    </div>
  </form>;
}

function FindBranch({nodes,jump}:{nodes:Branch[];jump:(i:number)=>void}){
  const [query,searchFor]=useState('');
  const q=normalize(query).toLowerCase();
  const matches=nodes.map((n,i)=>({n,i})).reverse().filter(({n})=>
    [n.word,n.reading,n.meaning,n.via,n.level??''].some(s=>normalize(s).toLowerCase().includes(q)));
  return <div className="tree-ledger twig-search">
    <input autoFocus value={query} type="search" aria-label="找树上的词" placeholder="词、读音、中文、级别或线索"
      onChange={e=>searchFor(e.target.value)} onKeyDown={e=>{
        if(!e.nativeEvent.isComposing && e.key==='Enter' && matches.length)jump(matches[0].i);
      }}/>
    {!matches.length && <p role="status">这棵树上还没有匹配的枝叶。</p>}
    {matches.map(({n,i})=><div key={i}>
      <button onClick={()=>jump(i)}>
        <b lang="ja">{n.word}</b>
        <span>{i?nodes[n.parent].word+' › '+n.via:'种子'}</span>
      </button>
    </div>)}
  </div>;
}

function WithLessons({word,connect}:{word:Seed;connect:(s:Seed,via:string)=>void}){
  const [slip,set]=useState<typeof import('./StudySlip')>();
  useEffect(()=>{
    let live=true;
    import('./StudySlip').then(m=>{if(live)set(m);},()=>{});
    return ()=>{live=false;};
  },[]);
  const Card=slip?.default;
  return Card?<Card word={word} connect={connect}/>:null;
}

function Detail({nodes,focus,close,grow,change,again,fold,connect,busy}:{
  nodes:Branch[];focus:number;close:()=>void;grow:(via?:string)=>void;change:(i:number)=>void;
  again:()=>void;fold?:()=>void;connect:(seed:Seed,via:string,origin?:string)=>void;busy:boolean;
}){
  const {profile,enqueueCardToFSRS}=useStudy();
  const n=nodes[focus];
  const [tall,expand]=useState(false);
  const leaf=n.key.startsWith('w:')?leafByWord.get(n.word):undefined;
  const concept=grammar.get(n.key);
  const facet=facetByWord.get(n.word);
  const isSound=syllables.some(s=>s.key===n.key);
  const dictionary=n.key.startsWith('d:')&&/^\d+$/.test(n.key.slice(2));
  const custom=n.key.startsWith('x:');
  const paths=[...new Set(possible(localShoots(n),nodes,focus).map(p=>p.via))];
  const context=dictionary?sketchIndex.get(n.key.slice(2)):undefined;
  const line=leaf?.[4]??concept?.example[2]??context?.line[2];
  const zh=leaf?.[5]??concept?.example[3]??context?.line[3];
  const oldCard='tree:'+n.key+':'+n.reading;
  const card=n.key.startsWith('u:')?'primer-'+n.word+'-'+n.reading:
    dictionary&&!profile.savedWords[oldCard]?'dict-'+n.key.slice(2):oldCard;
  const saved=Object.hasOwn(profile.fsrsCards,card);
  async function rememberWord(){
    const quote=n.key.startsWith('u:')?await import('./studySlips')
      .then(m=>m.studySlips(n).find(s=>s.entry.key===n.key)?.line,()=>undefined):undefined;
    enqueueCardToFSRS(card,{
      word:n.word,reading:n.reading||n.word,meaning:concept?.example[1]??n.meaning,
      level:n.level,example:plain(quote?.[0]??line??''),translation:quote?.[1]??zh??'',
    });
  }
  const route:number[]=[];
  for(let i=focus;i>=0;i=nodes[i].parent)route.unshift(i);
  return <aside className={'tree-detail'+(tall?' taller':'')} aria-label="枝上笔记">
    <div className="twig-cap">
      <span>{n.level && n.level+'　'}{focus?n.via:'种子'}</span>
      <button className="handle-note" onClick={()=>expand(!tall)}>{tall?'收起释义':'例句与释义'}{tall?<ChevronDown/>:<ChevronUp/>}</button>
      <button aria-label="关闭释义" onClick={close}><X size={18}/></button>
    </div>
    <div className="twig-scroll">
      <div className="twig-title">
        <h2 lang="ja">{n.word}</h2>
        {!concept && !custom && <Listen compact line={isSound || leaf?n.word:n.reading||n.word} label="听读音"/>}
        {n.reading && n.reading!==n.word && <small lang="ja">{n.reading}</small>}
      </div>
      <p className="twig-meaning">{n.meaning}</p>
      <div className="twig-inside">
        {(leaf||concept) && <p>{leaf?.[3]??concept?.example[1]}</p>}
        {line && <div className="twig-quote">
          <Ruby line={line}/>
          <p>{zh}</p>
          <Listen line={line} label="听例句"/><Listen line={line} label="慢放" rate={.75}/>
        </div>}
        {concept && <a className="grove-link" href={'#path/'+concept.unit.level+'/'+concept.point[0]}>
          对照「{concept.point[n.key.endsWith(':0')?3:2][0]}」<ArrowRight/></a>}
        {isSound && <a className="grove-link" href="#kana">五十音图与笔顺<ArrowRight/></a>}
        {dictionary&&n.level&&<a className="grove-link" href={'#path/'+n.level+'/words/entry/'+n.key.slice(2)}>
          {context?'六词小景 · '+context.sketch.title:'回到 '+n.level+' 词课'}<ArrowRight/>
        </a>}
        {facet && <a className="grove-link" href={'#scene/facets/'+facet.id}>一字多面 · {facet.title}<ArrowRight/></a>}
        <Crossing word={n.word} point={concept?.point[0]}/>
        {!isSound && !concept && !custom && <>
          {hasLesson(n.word)&&<WithLessons word={n} connect={connect}/>}
          <Ways word={n} connect={connect}/>
          <Footnotes word={n} connect={connect}/>
        </>}
        {dictionary && <WordNotes id={n.key.slice(2)}/>}
        {paths.length>0 && !n.closed && <div className="choose-shoot">
          <h3>顺着线索长一枝</h3>
          <div>{paths.map(label=><button key={label} disabled={busy} onClick={()=>{expand(false);grow(label);}}>
            {label}<Plus size={13}/>
          </button>)}</div>
        </div>}
        {route.length>1 && <nav className="twig-trail" aria-label="探索路径">{route.map(i=>
          <button disabled={i===focus} onClick={()=>change(i)} key={i} lang="ja">{nodes[i].word}</button>)}</nav>}
        <div className="twig-actions">
          {!isSound && !custom && <button disabled={saved} onClick={rememberWord}>{saved?<Check/>:<Plus/>}{saved?'已加入复习':'加入复习'}</button>}
          <button onClick={again}><Sprout/>以此另种</button>
          {n.offset && <span>已手动移位</span>}
        </div>
        {(dictionary||n.key.startsWith('c:')) && <License/>}
      </div>
    </div>
    <div className="twig-buttons">
      <button onClick={()=>{expand(false);grow();}} disabled={busy}><Plus size={16}/>{n.closed?'展开原枝':'再长一枝'}</button>
      {fold && !n.closed && <button onClick={fold}><ChevronsDownUp size={16}/>收枝</button>}
    </div>
  </aside>;
}

type Snapshot=Pick<Grove,'nodes'|'focus'>;

export default function Tree({route}:{route:string[]}){
  const {profile,saveGrove}=useStudy();
  const shelf=Object.entries(profile.groves).sort(([,a],[,b])=>b.at-a.at);
  const initial=route[0]?.trim()??'';
  const definition=route[1];
  const [id,open]=useState(()=>initial?'':shelf[0]?.[0]??'');
  const [seed,choose]=useState(()=>initial?coreMatches(initial).find(s=>matchesSeed(s,initial))??freeSeed(initial)??starter[0]:starter[0]);
  const [resolving,pending]=useState(()=>Boolean(initial && (definition || !coreMatches(initial).some(s=>matchesSeed(s,initial)))));
  const [attempt,retry]=useState(0);
  const [offset,shift]=useState(1);
  const [dialog,panel]=useState<'seeds'|'help'|'trees'|'find'|'ear'>();
  const [confirm,request]=useState('');
  const [message,notify]=useState('');
  const [detail,show]=useState(true);
  const [busy,wait]=useState(-1);
  const [history,remember]=useState<Snapshot[]>([]);
  const controller=useRef<AbortController|null>(null);
  const active=profile.groves[id];
  const {nodes,focus}=active??{nodes:[],focus:0};
  useEffect(()=>{
    if(!resolving)return;
    const job=new AbortController();
    controller.current=job;
    search(initial,job.signal,definition).then(list=>{
      if(job.signal.aborted)return;
      if(list.length){
        choose(list[0]);pending(false);
      }else notify('未找到「'+initial+'」，可以输入别的词。');
    },()=>{if(!job.signal.aborted)notify('暂时无法查词，点种子再试一次。');});
    return ()=>job.abort();
  },[initial,definition,resolving,attempt]);
  useEffect(()=>()=>controller.current?.abort(),[]);
  function cancel(){
    controller.current?.abort();
    wait(-1);notify('');stopJapaneseSpeech();
  }
  function enter(key:string){
    cancel();pending(false);panel(undefined);open(key);remember([]);show(true);
  }
  function edit(next:Snapshot){
    remember(old=>[...old.slice(-39),{nodes,focus}]);
    saveGrove(id,next);
  }
  function unroll(i:number){
    cancel();show(true);
    edit({nodes:nodes.map((n,j)=>i===j?{...n,closed:!n.closed}:n),focus:i});
  }
  async function explore(k:number,start?:Seed,one=false,via?:string){
    cancel();show(true);
    if(!start && nodes[k].closed){unroll(k);return;}
    const current=start?[{...start,parent:-1,via:''}]:nodes;
    const tree=start?seedId():id;
    if(start){
      if(initial)window.history.replaceState(null, '', '#tree');
      enter(tree);choose(start);
    }
    saveGrove(tree,{nodes:current,focus:k});
    wait(k);
    const task=new AbortController();
    controller.current=task;
    const last=start?shelf.find(([,g])=>g.nodes[0].key===start.key)?.[1].nodes:undefined;
    try{
      const here=current[k];
      const count=one?1:start?4:3;
      const nearby=localShoots(here).filter(s=>!via||s.via===via);
      const known=possible(nearby,current,k);
      const enough=known.filter(s=>s.via!=='同一行').length>=count;
      const preferLocal=via || here.key.startsWith('p:') || !here.key.startsWith('u:') && enough && !current.some(n=>n.parent===k);
      let adds=preferLocal?draw(known,current,k,last,count):[];
      if(!via && (adds.length<count || last && adds.every(t=>last.some(n=>n.parent===0&&n.key===t.key)))){
        const pool=await related(here,task.signal);
        if(task.signal.aborted)return;
        adds=draw(pool,current,k,last,count);
      }
      if(!adds.length){notify('这处的线索都已展开。点一片新叶，或以此另种。');return;}
      remember(old=>[...old.slice(-39),{nodes:current,focus:start?0:focus}]);
      saveGrove(tree,{nodes:[...current,...adds],focus:k});
    }catch{
      if(!task.signal.aborted)notify('这一枝没能载入，点词重试。已有的枝叶还在。');
    }finally{
      if(!task.signal.aborted)wait(-1);
    }
  }
  function undo(){
    const prior=history.at(-1);
    if(prior){cancel();remember(prev=>prev.slice(0,-1));saveGrove(id,prior);show(true);}
  }
  function inspect(i:number){
    if(i<0){show(false);return;}
    cancel();saveGrove(id,{nodes,focus:i});show(true);
  }
  function jump(i:number){
    cancel();panel(undefined);show(true);
    const reveal=new Set<number>();
    for(let p=nodes[i].parent;p>=0;p=nodes[p].parent)if(nodes[p].closed)reveal.add(p);
    if(reveal.size)edit({focus:i,nodes:nodes.map((n,k)=>reveal.has(k)?{...n,closed:false}:n)});
    else saveGrove(id,{nodes,focus:i});
  }
  function connect(seed:Seed,via:string,origin?:string){
    const matches=(n:Branch)=>n.word===seed.word && normalize(n.reading)===normalize(seed.reading);
    let found=nodes.findIndex(n=>n.parent===focus && matches(n));
    for(let i=nodes[focus].parent;found<0 && i>=0;i=nodes[i].parent)if(matches(nodes[i]))found=i;
    cancel();
    const updated=nodes.slice();
    const anchor=nodes[focus];
    updated[focus]={...anchor,closed:false,sense:origin??anchor.sense};
    if(found<0){
      edit({focus:nodes.length,nodes:[...updated,{...seed,via,parent:focus}]});
      return;
    }
    const target=nodes[found];
    if(seed.sense)updated[found]={...target,sense:seed.sense,via:target.parent===focus?via:target.via};
    if(anchor.closed || updated[focus].sense!==anchor.sense || updated[found].sense!==target.sense)edit({focus:found,nodes:updated});
    else saveGrove(id,{focus:found,nodes});
  }
  function fresh(){
    enter('');
    choose(starter[(offset+4)%starter.length]);
    shift((offset+5)%starter.length);
  }
  const plant=(s:Seed)=>{void explore(0,s);};
  return <div className={'grove tree '+(active?'grown':'unplanted')}>
    <GroveNav active="tree">
      <div className="tree-index">
        {!active && <a href="#scene/facets">一字多面</a>}
        {active && <button aria-label="新种子" onClick={()=>panel('seeds')}><Sprout/><span>新种子</span></button>}
        {shelf.length>0 && <button onClick={()=>{request('');panel('trees');}} aria-label="我的词树"><FolderOpen/><span>我的词树</span></button>}
        <button onClick={()=>panel('help')} aria-label="词树怎么玩"><CircleHelp/></button>
      </div>
    </GroveNav>
    {!active?<div className="seed-blank">
      <div className="seed-start">
        <header><span className="seed-mark" aria-hidden="true">0 <i>⟶</i> ∞</span>
          <h1>无限词树</h1></header>
        <button className="seed-orb" aria-label={resolving?'重新查词':'从'+seed.word+'开始探索'}
          disabled={resolving&&!message} aria-busy={resolving&&!message} key={seed.key}
          onClick={()=>{if(resolving){notify('');retry(i=>i+1);}else plant(seed);}}>
          <span lang="ja" style={{fontSize:'clamp(18px,'+Math.max(3.4,Math.min(12,27/seed.word.length))+'vmin,'+Math.min(89,169/seed.word.length)+'px)'}}>{resolving?initial:seed.word}</span>
          {!resolving && seed.reading && <small lang="ja">{seed.reading}</small>}
        </button>
        <p role="status">{resolving?message||'正在对照词典…':<>点一下「<span lang="ja">{seed.word}</span>」，看看会长出什么。</>}</p>
        <SeedPicker select={plant}/>
        <div className="seed-bowl">
          {[0,1,2,3].map(i=>{
            const opt=starter[(offset+i)%starter.length];
            return <button key={opt.key} lang="ja" onClick={()=>plant(opt)}>{opt.word}</button>;
          })}
          <button aria-label="换一批种子" title="换一批种子" onClick={()=>shift((offset+4)%starter.length)}><Shuffle size={16}/></button>
        </div>
      </div>
    </div>:<div className={'tree-desk'+(detail?' opened':'')}>
      <Canvas key={id} nodes={nodes} focus={focus} busy={busy} undo={history.length?undo:undefined} tap={explore}
        inspect={inspect} reposition={(i,dx,dy)=>{
          cancel();
          const [x,y]=nodes[i].offset??[0,0];
          edit({nodes:nodes.map((n,j)=>j===i?{...n,offset:[x+dx,y+dy]}:n),focus});
        }}/>
      <div className="tree-meta">
        <button onClick={()=>inspect(0)}><span lang="ja">{nodes[0].word}</span>　{nodes.length} 个节点</button>
        <button aria-label="在树中查找" title="在树中查找" onClick={()=>panel('find')}><Glass size={15}/></button>
        {nodes.length>1&&<button className="ear-open" aria-label="沿枝听辨" title="沿枝听辨" onClick={()=>{
          stopJapaneseSpeech();panel('ear');
        }}><Headphones size={15}/>听辨</button>}
        {nodes.some(n=>n.offset) && <button onClick={()=>{
          cancel();edit({nodes:nodes.map(n=>({...n,offset:undefined})),focus});
        }}><RotateCw size={13}/>整理</button>}
      </div>
      {detail && <Detail key={id+'-'+focus} connect={connect} nodes={nodes} focus={focus} busy={busy>=0} change={inspect}
        again={()=>plant(nodes[focus])} close={()=>show(false)} grow={via=>explore(focus,undefined,true,via)}
        fold={nodes.some(n=>n.parent===focus)?()=>unroll(focus):undefined}/>}
      {!detail && <button className="tree-reopen" onClick={()=>show(true)}><ChevronUp size={16}/>查看「{nodes[focus].word}」</button>}
    </div>}
    {!resolving && (busy>=0 || message) && <div className="twig-message" role="status">
      {busy>=0?'正在找线索…':message}{message && <button onClick={()=>notify('')} aria-label="知道了"><X size={15}/></button>}
    </div>}
    {dialog && <Dialog title={dialog==='ear'?'沿枝听辨':dialog==='help'?'词树怎么玩':dialog==='trees'?'我的词树':dialog==='find'?'在树中查找':'另种一棵'} close={()=>panel(undefined)} className="grove-dialog">
      {dialog==='ear'?<BranchEar nodes={nodes} focus={focus} jump={jump}/>:dialog==='find'?<FindBranch nodes={nodes} jump={jump}/>:dialog==='help'?<div className="seed-help">
        <p><b>从一个音、一句话里的词或句型开始。</b>试试「き」「月」「わけではない」。也可以输入片假名、罗马音或中文释义来检索。</p>
        <p>词典里没有的日语短句，也能按原文种下。遇到「原文」标签，先试着从里面认字或认假名，这一项没有自动猜出的读音和释义。</p>
        <p>点一片叶，长出几种有来由的联系。再点它，会优先长出没见过的分枝。想细看一个方向，可在释义里选一条线索，或点「再长一枝」。可以随时收枝、撤回，或拿这片叶另种一棵。</p>
        <p>打开「在书中听」或「搭配辨析」，可以从读到的原句选一个词，亲手接到这片叶子上。</p>
        <p>打开「按词义分枝」，用左右箭头换义项。比如从「月」的「月の光」点进「月光」，会直接落到对应的解释。再点回「月」会回到原枝。</p>
        <p>拖空白移动，拖节点挪枝，滚轮或双指缩放。键盘用方向键、＋、－和 0，Tab 到词后回车。展开时分枝的注记会说明连接方式；同音段不保证重音相同。</p>
        <p>每棵树保存在本机的学习记录里，可从<a className="grove-link" href="#vault/settings">记录与备份</a>导出。词典的中文释义含机器辅助译文。</p>
        <License/>
      </div>:dialog==='seeds'?<div className="new-seed">
        <SeedPicker select={plant} auto/>
        <button className="grove-link" onClick={fresh}><Shuffle/>看看推荐种子</button>
      </div>:<div className="tree-ledger">
        <button className="grove-link" onClick={fresh}><Plus/>另种一棵</button>
        {shelf.map(([key,t])=><div key={key}>
          <button onClick={()=>enter(key)}><b lang="ja">{t.nodes[0].word}</b><span>{t.nodes.length} 个节点 · {new Date(t.at).toLocaleDateString('zh-CN')}</span></button>
          {confirm===key?<><button onClick={()=>request('')}>取消</button><button onClick={()=>{
            if(id===key)enter('');
            saveGrove(key,null);request('');
          }}>确定删除</button></>:<button aria-label={'删除词树 '+t.nodes[0].word} onClick={()=>request(key)}><Trash2 size={16}/></button>}
        </div>)}
      </div>}
    </Dialog>}
  </div>;
}
