import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Headphones, Milestone, Search, Volume2, X } from 'lucide-react';
import { speakJapanese } from '../lib/audio';
import { shuffle } from '../lib/quiz';
import { link, useData, type City, type Gazetteer } from './gazetteer';
import { postLink, roadTerm, type Post, type Road, type useRoad } from './postRoads';
import { trailLink, type Trail } from './trails';
import { PrintStand } from './PrintStand';
import './roads.css';

type State=ReturnType<typeof useRoad>;
type Passage=[string,string,string,number,string];

export function AtCrossroads({city}:{city:City}){
  const {data}=useData<Record<string,Passage[]>>('passages/'+city.pref);
  const here=data?.[city.id];
  if(!here)return null;
  return <section>
    <div className="atlas-shelfmark"><h2>旧道上的地名</h2><a href={postLink()}>街道总览<ArrowRight/></a></div>
    <div className="way-refs">{here.map(([route,name,r,n,k])=>
      <a href={postLink(r,n)} key={r+n} lang="ja"><span>{name}<small>{k}</small></span><small>{route}</small><ArrowRight/></a>)}
    </div>
  </section>;
}

function CatalogNote(){
  return <p className="source-note">人文学开放数据中心（CODH） · <a href="https://codh.rois.ac.jp/historical-gis/edo-post/" target="_blank" rel="noreferrer">宿场</a>、<a href="https://codh.rois.ac.jp/historical-gis/edo-road/" target="_blank" rel="noreferrer">街道</a>　CC BY 4.0。按底本的次序、旧地名和读法编排，含起讫点与支路。今址按坐标对照现代行政区。</p>;
}

function TraceNote({state}:{state:State}){
  if(!state.road?.tracks)return <p className="source-note">此路只收录了地名点，不推测站与站之间的走向。</p>;
  if(state.line.failed)return <button className="atlas-switch" onClick={state.line.retry}>重新加载街道线</button>;
  return <p className="source-note">实线为历史街道复原线，底图是今天的地形。{state.posts?.length?'':'这条路有路线，尚无配对的宿场表。'}</p>;
}

export function KisoPassage({trail,state}:{trail:Trail;state:State}){
  const {posts,post}=state;
  if(!posts)return state.failed?<button className="atlas-switch" onClick={state.retry}>重试展开木曾路</button>:null;
  return <section className="kiso-road">
    <div className="atlas-shelfmark"><h2>木曾十一宿</h2><a href={postLink('R002')}>中山道全图<ArrowRight/></a></div>
    <nav lang="ja" aria-label="从马笼到贽川">{posts.map(p=>
      <a href={trailLink(trail,p.town.id)+'/'+p.order} key={p.id} aria-current={p===post?'step':undefined}>{p.name}</a>)}</nav>
    {post&&<div className="atlas-shelfmark"><button lang="ja" onClick={()=>speakJapanese(post.kana)}><Volume2/>{post.kana}</button>
      <a href={postLink(post.roadId,post.order)}>看{post.name}的驿站页<ArrowRight/></a></div>}
    <TraceNote state={state}/>
  </section>;
}

function PostList({posts}:{posts:Post[]}){
  return <div className="way-refs">{posts.map(p=>
    <a key={p.id} href={postLink(p.roadId,p.order)} lang="ja"><span>{p.name}<small>{p.kana}</small></span>
      <small>{p.town.name}</small><ArrowRight/></a>)}</div>;
}

function RoadIndex({data,db,query,edit}:{data:Road[];db:Gazetteer;query:string;edit:(value:string)=>void}){
  const term=roadTerm(query).replace(/(宿場|宿|駅)$/,'');
  const matches=useMemo(()=>data.flatMap((r,i)=>{
    if(!term||roadTerm([r.name,r.alt,r.id,i===1?'木曽街道 木曽海道 岐阻街道':''].join(' ')).includes(term))
      return [{r,found:[]}];
    const found:number[]=[];
    r.posts.forEach(([,name,kana,old,cid],n)=>{
      const c=db.byId.get(cid)!;
      const pref=db.prefs[c.pref];
      if([name,kana,old,c.name,c.kana,c.zh,pref.name,pref.zh].some(v=>roadTerm(v).includes(term)))found.push(n);
    });
    return found.length||roadTerm(r.origin+' '+r.dest).includes(term)?[{r,found}]:[];
  }),[data,db,term]);
  return <div className="atlas-pad way-index">
    <div className="atlas-shelfmark"><a href={link()}><ArrowLeft/>全国</a><span lang="ja">街道と宿場</span></div>
    <h1>江户街道</h1>
    <p className="atlas-prose">从日本桥出发，去京都有两条路。走海边的东海道，还是翻过木曾的山岭？</p>
    <label className="way-search"><Search/>
      <input type="search" aria-label="查找街道与宿场" value={query} onChange={e=>edit(e.target.value)} placeholder="街道、宿名、旧国或今天的城市"/>
      {query&&<button aria-label="清空街道检索" onClick={()=>edit('')}><X/></button>}
    </label>
    <div className="atlas-shelfmark"><span aria-live="polite">{term?'找到 '+matches.length+' 条街道':'五街道'}</span>
      {!term&&<a href="#atlas/trail/kiso">随藤村走木曾路<ArrowRight/></a>}
    </div>
    {!matches.length&&<p className="atlas-prose">试试日文汉字或假名，如「奈良井」「ならい」。</p>}
    <ol className="road-shelf">{matches.map(({r,found},i)=>
      <li key={r.id}>
        {!term&&i===5&&<h2>各地街道</h2>}
        <a href={postLink(r.id)}>
          <span lang="ja">{r.name}<small>{r.origin} — {r.dest}</small></span>
          <small>{r.posts.length?r.posts.length+' 处':'仅路线'}{r.tracks&&r.posts.length?' · 有图线':''}</small><ArrowRight/>
        </a>
        {found.length>0&&<nav lang="ja">{found.map(n=><a key={n} href={postLink(r.id,n+1)}>{r.posts[n][1]}</a>)}</nav>}
      </li>)}</ol>
    <CatalogNote/>
  </div>;
}

function RoadEar({posts}:{posts:Post[]}){
  const [deck]=useState(()=>shuffle(posts).slice(0,5));
  const [n,turn]=useState(0);
  const [missed,miss]=useState<Post[]>([]);
  const [answer,select]=useState<Post>();
  const p=deck[n];
  const [choices,setChoices]=useState(()=>options(p));
  function options(post:Post){
    const used=new Set([post.kana,post.name]);
    const others=shuffle(posts).filter(q=>{
      if(used.has(q.name)||used.has(q.kana))return false;
      used.add(q.kana);used.add(q.name);return true;
    });
    return shuffle([post,...others.slice(0,2)]);
  }
  if(!p)return <div className="road-ear" role="status">
    <h2>听对了 {deck.length-missed.length} / {deck.length}</h2>
    {missed.length>0&&<><p>再到图上认一认</p><PostList posts={missed}/></>}
  </div>;
  return <div className="road-ear">
    <div className="atlas-shelfmark"><button onClick={()=>speakJapanese(p.kana)}><Volume2/>听地名</button>
      <span>第 {n+1} / {deck.length} 题</span><button onClick={()=>speakJapanese(p.kana,{rate:.72})}>慢速</button></div>
    <div className="ear-pick">{choices.map(c=><button key={c.id} disabled={!!answer} lang="ja"
      data-result={answer?c===p?'right':answer===c?'wrong':'':undefined}
      onClick={()=>{select(c);if(c!==p)miss([...missed,p]);}}>{c.name}{answer&&<small>{c.kana}</small>}</button>)}</div>
    <div className="atlas-shelfmark" aria-live="polite">{answer&&<>
      <span>{answer===p?'听对了':'这一站是'} · <a href={postLink(p.roadId,p.order)} lang="ja">{p.name}</a></span>
      <button onClick={()=>{
        turn(n+1);select(undefined);
        const next=deck[n+1];if(next)setChoices(options(next));
      }}>{n+1===deck.length?'查看结果':'下一题'}<ArrowRight/></button></>}</div>
  </div>;
}

function FullRoute({state}:{state:State}){
  const {road,posts}=state;
  const [open,toggle]=useState(false);
  if(!road||!posts)return null;
  return <div className="atlas-pad way-route">
    <div className="atlas-shelfmark"><a href={postLink()}><ArrowLeft/>江户街道</a>
      {posts.length>0&&<span>沿线 {posts.length} 处</span>}</div>
    <h1 lang="ja">{road.name}</h1>
    <p className="road-ends" lang="ja">{road.origin} — {road.dest}</p>
    {road.alt&&<p className="source-note">又称　<span lang="ja">{road.alt.replaceAll('/','、')}</span></p>}
    <PrintStand road={road}/>
    <TraceNote state={state}/>
    {road.id==='R002'&&<a className="atlas-switch" href="#atlas/trail/kiso"><Milestone/>沿《黎明之前》走木曾十一宿</a>}
    {posts.length>=3&&<>
      <button style={{width:'100%'}} className="ear-open" aria-expanded={open} onClick={()=>toggle(!open)}><Headphones/>
        {open?'结束听读':'听地名，选写法'}<small>{Math.min(5,posts.length)} 题</small></button>
      {open&&<RoadEar posts={posts}/>}</>}
    <PostList posts={posts}/>
    <CatalogNote/>
  </div>;
}

function Station({db,state,post}:{db:Gazetteer;state:State;post:Post}){
  const {road,posts,data}=state;
  if(!road||!posts||!data)return null;
  const {town,code,order}=post;
  const before=posts[order-2], after=posts[order];
  const also=data.flatMap(r=>r.posts.flatMap(([sid],i)=>sid===post.sid&&r.id!==road.id?[[r,i+1] as const]:[]));
  return <div className="way-station">
    <div className="atlas-pad">
      <div className="atlas-shelfmark"><a href={postLink(road.id)} lang="ja"><ArrowLeft/>{road.name}</a>
        <span>{code.startsWith('S')?'起点':code.startsWith('E')?'终点':'第 '+code+' 宿'}</span></div>
      <h1 lang="ja">{post.name}</h1>
      <button className="place-call" lang="ja" onClick={()=>speakJapanese(post.kana)}>{post.kana}<Volume2/></button>
    </div>
    <PrintStand road={road} order={order}/>
    <div className="atlas-pad">
      <nav className="walk-next" aria-label="按宿场表翻页">
        {before?<a href={postLink(road.id,order-1)}><ArrowLeft/>{before.name}</a>:<a href={postLink(road.id)}><ArrowLeft/>全程</a>}
        {after?<a href={postLink(road.id,order+1)}>{after.name}<ArrowRight/></a>:<a href={postLink()}>另选街道<ArrowRight/></a>}
      </nav>
      <dl className="station-layers">
        <dt>旧国郡</dt><dd lang="ja">{post.old}</dd>
        <dt>今址</dt><dd lang="ja"><a href={link(town.id)}>{db.prefs[town.pref].name}　{town.name}<ArrowRight/></a></dd>
      </dl>
      {road.id==='R002'&&order>=34&&order<=44&&<a className="atlas-switch" href={'#atlas/trail/kiso/'+town.id+'/'+order}>在小说里走木曾路<ArrowRight/></a>}
      {also.length>0&&<section><h2>在这里换路</h2>
        <div className="way-refs">{also.map(([r,n])=><a key={r.id+n} lang="ja" href={postLink(r.id,n)}>
          <span>{r.name}<small>{r.posts[n-1][1]}</small></span><small>{r.origin} — {r.dest}</small><ArrowRight/></a>)}</div>
      </section>}
      <TraceNote state={state}/>
      <CatalogNote/>
    </div>
  </div>;
}

export function PostRoads({db,state}:{db:Gazetteer;state:State}){
  const [query,edit]=useState('');
  if(!state.data)return <div className="atlas-pad">{state.failed?<button className="atlas-switch" onClick={state.retry}>重新加载驿站</button>:'展开街道图…'}</div>;
  if(state.post)return <Station db={db} state={state} post={state.post}/>;
  if(state.road)return <FullRoute key={state.road.id} state={state}/>;
  return <RoadIndex data={state.data} db={db} query={query} edit={edit}/>;
}
