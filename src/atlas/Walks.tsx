import { useState } from 'react';
import { ArrowRight, ArrowLeft, BookOpen, Headphones, Route, Volume2 } from 'lucide-react';
import { bookById, fieldPage } from '../data/library';
import { speakJapanese } from '../lib/audio';
import { currentRead, type Chapter } from './field';
import { link, unpack, useData, type City, type Gazetteer, type Row } from './gazetteer';
import { LocalPhotograph, Photograph } from './Photography';
import { folioLink } from './folio';
import { useStudy } from '../context/StudyContext';
import { KisoPassage } from './RoadJournal';
import type { useRoad } from './postRoads';
import { shelves, trails, trailLink, type Shelf, type Trail } from './trails';
import './excursion.css';

function TrailCover({db,trail}:{db:Gazetteer;trail:Trail}){
  const [pid,id]=trail.cover;
  const {data}=useData<Row[]>('pictures/'+pid);
  const photo=data?.find(row=>row[0]===id);
  return photo?<Photograph db={db} photo={unpack('pictures',photo)}/>:<div className="blank-mount"/>;
}

function Practice({trail}:{trail:Trail}) {
  const {profile}=useStudy();
  const count=trail.stops.filter(([id])=>profile.atlasLines.includes(id)).length;
  return <a className="ear-open" href={trailLink(trail,'listen')}><Headphones/>
    <span>{count===trail.stops.length?'复习全程':count?'继续听读':'行旅听读'}</span>
    <small>{count?'读懂 '+count+' / '+trail.stops.length+' 句':trail.stops.length+' 句'}</small>
  </a>;
}

export function WalkIndex({db}:{db:Gazetteer}){
  const [shelf,pick]=useState<Shelf>();
  const list=shelf?trails.filter(t=>t.shelf===shelf):trails;
  return <div className="walk-index">
    <div className="atlas-pad">
      <a className="atlas-switch" href={link()}><ArrowLeft/>全国</a>
      <h1>主题行旅</h1>
      <p className="atlas-prose">每站读一个地方，听一句日语。也可以直接听读，答完再看地图。</p>
      <nav className="walk-filter" aria-label="行旅分类">
        <button aria-pressed={!shelf} onClick={()=>pick(undefined)}>全部</button>
        {shelves.filter(s=>trails.some(t=>t.shelf===s)).map(s=><button key={s} aria-pressed={shelf===s} onClick={()=>pick(s)}>{s}</button>)}
      </nav>
    </div>
    {list.map(trail=><section key={trail.key}>
      <TrailCover db={db} trail={trail}/>
      <div className="atlas-pad">
        <div className="atlas-shelfmark">{trail.theme} · {trail.stops.length} 站</div>
        <h2><a href={trailLink(trail)}>{trail.title}<ArrowRight/></a></h2>
        <p className="atlas-prose">{trail.lead}</p>
        <Practice trail={trail}/>
      </div>
    </section>)}
  </div>;
}

export function TrailsHere({city}:{city:City}){
  const entries=trails.filter(t=>t.stops.some(([id])=>id===city.id));
  return entries.length?<div className="walk-entrances">{entries.map(t=>
    <a href={trailLink(t,city.id)} key={t.key}><Route/><span>{t.title}</span><ArrowRight/></a>)}</div>:null;
}

function Listen({entry}:{entry:Chapter}){
  const [open,reveal]=useState(false);
  const [line,kana,meaning]=entry.sentence;
  return <section className="walk-listen">
    <button onClick={()=>speakJapanese(line)} lang="ja"><Headphones/>{line}</button>
    <div className="atlas-tools"><button onClick={()=>speakJapanese(line,{rate:.78})}>慢速</button>
      <button aria-expanded={open} onClick={()=>reveal(!open)}>{open?'收起注解':'读音与句意'}</button>
    </div>
    {open&&<><p lang="ja">{kana}</p><p>{meaning}</p><p className="atlas-prose">{entry.language}</p></>}
  </section>;
}

export function Walk({db,trail,city,state}:{state:ReturnType<typeof useRoad>;db:Gazetteer;trail:Trail;city?:City}) {
  const index=trail.stops.findIndex(([id])=>id===city?.id);
  const next=trail.stops[index+1];
  const {data,failed,retry}=useData<Record<string,Chapter>>(city?'field/'+city.pref:'');
  const entry=city?data?.[city.id]:undefined;
  const stop=trail.stops[index];
  const book=trail.book&&bookById(trail.book);
  const readings=entry?.books.filter(([id])=>id===trail.book)??[];
  const nextLink=next&&trailLink(trail,next[0]);
  const where=(id:string)=>db.byId.get(id)!.label;
  return <div className="walk">
    <div className="atlas-pad">
      <div className="atlas-shelfmark">
        <a href={trailLink()}><ArrowLeft/>主题行旅</a>
        <a href={city?trailLink(trail):link()}>{city?'看全程':'全国'}<Route/></a>
      </div>
      {city?<><a href={trailLink(trail)} className="walk-kicker">{trail.title}　{index+1} / {trail.stops.length}</a>
        <h1 lang="ja">{city.name}</h1>
        <button className="place-call" onClick={()=>speakJapanese(currentRead(city))} lang="ja">{city.kana}<Volume2/></button>
      </>:<><p className="walk-kicker">{trail.theme} · {trail.stops.length} 站</p><h1>{trail.title}</h1></>}
    </div>
    {city?data?<LocalPhotograph db={db} city={city} lead={entry?.photo}/>:!failed&&<div className="blank-mount"/>:<TrailCover db={db} trail={trail}/>}
    <div className="atlas-pad">
      {city&&stop?<div className="walk-reading">
        <h2>{stop[1]}</h2>
        <p className="atlas-prose">{stop[2]}</p>
        {failed&&<button className="atlas-switch" onClick={retry}>重试读取</button>}
        {entry&&<>
          <p className="atlas-prose">{stop[3]==='past'?entry.timeline[0][1]:entry[stop[3]]}</p>
          <Listen entry={entry}/>
          {book&&readings.map(([id,guide,page])=><div key={id+'-'+page} className="walk-edition">
            <a className="atlas-switch" href={fieldPage(book,entry.id,page,trail.key)}><BookOpen/>{book.title}{page?' · 第 '+page+' 页':''}</a>
            <p>{guide}</p>
          </div>)}
        </>}
        <div className="map-resource">
          <a href={link(city.id)}>地方志与出处<ArrowRight/></a>
          <a href={link(city.id)+'/learn'}>到这里学日语<ArrowRight/></a>
        </div>
      </div>:<p className="atlas-prose">{trail.lead}</p>}
      {trail.key==='kiso'&&<KisoPassage trail={trail} state={state}/>}
      {trail.key==='basho'&&<a className="atlas-switch" href={folioLink(city?.id)}><Route/>对读书末行程图 · 江户至大垣</a>}
      {!next&&<div className="walk-end"><p className="atlas-prose">{trail.closing}</p>
        {book&&!readings.length&&city&&<a className="atlas-switch" href={fieldPage(book,city.id,1,trail.key)}><BookOpen/>读《{book.title}》</a>}
      </div>}
      <nav className="walk-next" aria-label="行程">
        {city&&<a href={index?trailLink(trail,trail.stops[index-1][0]):trailLink(trail)}><ArrowLeft/>{index?'上一站':'全程'}</a>}
        {next?<a href={nextLink}>{city?'下一站':'出发'}　{where(next[0])}<ArrowRight/></a>:<a href={trailLink()}>另选一条线<ArrowRight/></a>}
      </nav>
      {(!city||!next)&&<Practice trail={trail}/>}
      <ol className="walk-stops">{trail.stops.map(([id,headline])=>
        <li key={id}><a href={trailLink(trail,id)} aria-current={id===city?.id?'step':undefined}>
          <b lang="ja">{where(id)}</b><span>{headline}</span>
        </a></li>)}</ol>
      {trail.key!=='kiso'&&<p className="source-note">虚线只表示阅读顺序，落点取当地的地名点。</p>}
    </div>
  </div>;
}
