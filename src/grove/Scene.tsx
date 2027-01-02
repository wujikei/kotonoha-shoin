import { lazy, Suspense, useState } from 'react';
import { ArrowLeft, ArrowRight, BookMarked, Check, ChevronRight, Play } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import Facets from './Facets';
import { facets, facetKey } from './idioms';
import { duets } from './duets';
import { GroveNav } from './common';
import { episodes } from './theatre/episodes';
import { acts, nextAct, nextKey, openingStill, type Episode } from './theatre/stage';
import { Still } from './theatre/Still';
import { Playhouse } from './theatre/Playhouse';
import './theatre/scene.css';

const SecondAct=lazy(()=>import('./theatre/SecondAct'));

function Night() {
  const [sky,set]=useState(false);
  return <header className="cinema-lead">
    <Still name={sky?'scope':'tsuki'} priority/>
    <div>
      <div className="cinema-switch" aria-label="换个地方听">
        <button aria-pressed={!sky} onClick={()=>set(false)}>鸭川边</button>
        <button aria-pressed={sky} onClick={()=>set(true)}>天文台</button>
      </div>
      <h1 lang="ja">月が綺麗ですね。</h1>
      <p>{sky?'她从目镜前抬起头，招手叫同伴过来。':'到了该分别的桥口，同行的人放慢脚步。'}</p>
      <a href={'#scene/'+(sky?'scope':'moon')}><Play size={15} fill="currentColor"/>听这句，试着接话</a>
    </div>
  </header>;
}

function Directory({chapter}:{chapter?:number}){
  const {profile:{traces}}=useStudy();
  const log=(id:string)=>traces['scene-'+id];
  const latest=episodes.flatMap(e=>[
    {e,at:log(e.id)?.at??0,to:'#scene/'+e.id},
    ...e.replies.map((_,i)=>({e,at:traces[nextKey(e,i)]?.at??0,to:nextAct(e,i)})),
  ]).filter(row=>row.at).sort((a,b)=>b.at-a.at)[0];
  function endings(e:Episode) {
    return e.replies.reduce((total,_,i)=>{
      const bits=traces[nextKey(e,i)]?.seen??0;
      return total+Number(!!(bits&8))+Number(!!(bits&16));
    },0);
  }
  const [act,select]=useState(chapter??latest?.e.act??0);
  const list=episodes.filter(e=>e.act===act);
  const [hover,show]=useState('');
  const preview=list.find(e=>e.id===hover)??list[0];
  return <>
    {chapter===undefined && <Night/>}
    <div className="playbill">
      <header>
        <h2>情境听说</h2>
        <a className="grove-link" href="#scene/facets">一字多面 · 惯用语听辨<ArrowRight/></a>
        {latest && <a className="grove-link" href={latest.to}>
          接着上次 · {latest.e.title}<ArrowRight/>
        </a>}
      </header>
      <nav aria-label="场景主题">
        {acts.map(([section],i)=><button key={section} aria-pressed={i===act} onClick={()=>select(i)}>
          {section}
        </button>)}
      </nav>
      <div className="theatre-program" key={act}>
        <div>
          <p>{acts[act][1]}</p>
          <figure>
            <div><Still name={openingStill(preview)}/></div>
            <figcaption>{preview.at}　·　{preview.role}</figcaption>
          </figure>
        </div>
        <ol>
          {list.map(e=>{
            const marks=log(e.id)?.seen??0;
            const tried=e.replies.filter((_,i)=>marks & (8<<i)).length;
            const count=endings(e);
            return <li key={e.id}>
              <a href={'#scene/'+e.id} onFocus={()=>show(e.id)} onMouseEnter={()=>show(e.id)}>
                <b>{e.title}</b>
                <span>{count?<>第二幕 · {count}/{2*e.replies.length} 种收尾</>:tried?<>已试 {tried}/{e.replies.length} 种回应</>:e.role}</span>
                {count===2*e.replies.length?<Check size={19}/>:<ChevronRight size={18}/>}
              </a>
            </li>;
          })}
        </ol>
      </div>
      <div className="playbill-bottom">
        <p>{episodes.length} 场原创对话。你的第一句回应，决定第二幕会发生什么。</p>
        <a className="grove-link" href="#shadowing">去跟读练习<ArrowRight/></a>
      </div>
    </div>
  </>;
}

function Notes(){
  const {profile:{traces}}=useStudy();
  const list=[
    ...episodes.map(e=>({title:e.title,to:'#scene/'+e.id+'/note',note:traces['scene-'+e.id],action:'回到这场对话'})),
    ...facets.map(f=>({title:f.title,to:'#scene/facets/'+f.id+'/write',note:traces[facetKey(f)],action:'回到一字多面'})),
    ...duets.map(d=>({title:d.title,to:'#path/'+d.level+'/'+d.id,note:traces['read-'+d.id],action:'回到双文对读'})),
  ].filter(row=>row.note?.draft?.trim()).sort((a,b)=>b.note.at-a.note.at);
  return <section className="playbook-notes">
    <h1>我的手记</h1>
    {!list.length && <p>对话、惯用语和双文对读里的回应、短诗或随笔，会收在这里。<a className="grove-link" href="#scene/umbrella">从借一把伞开始<ArrowRight/></a></p>}
    {list.map(({title,to,note,action})=><a className="playbook-note" key={to} href={to}>
      <small>{title}　·　{new Date(note.at).toLocaleDateString('zh-CN')}</small>
      <p>{note.draft}</p>
      <span className="grove-link">{action}<ArrowRight/></span>
    </a>)}
  </section>;
}

export default function Scene({route}:{route:string[]}) {
  const episode=episodes.find(e=>e.id===route[0]);
  const notes=route[0]==='notes';
  const branch=route[1]==='after' && /^[1-3]$/.test(route[2])?Number(route[2])-1:-1;
  const chapter=acts.findIndex((_,i)=>route[0]==='act-'+i);
  return <div className="grove theatre">
    <GroveNav active="scene">
      <a className="grove-link" href={notes||episode?'#scene':'#scene/notes'}>
        {notes||episode?<><ArrowLeft/>全部场景</>:<><BookMarked/>我的手记</>}
      </a>
    </GroveNav>
    {route[0]==='facets'?<Facets route={route}/>:notes?<Notes/>:
      episode?.replies[branch]?<Suspense fallback={<p className="loading-paper">正在换场…</p>}>
        <SecondAct key={route.join('/')} e={episode} index={branch}/>
      </Suspense>:episode?<Playhouse key={route.join('/')} e={episode} journal={route[1]==='note'}/>:
      <Directory key={chapter} chapter={chapter>=0?chapter:undefined}/>}
  </div>;
}
