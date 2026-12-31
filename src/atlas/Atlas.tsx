import type { BaseMap } from './cover';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Maximize2, PanelsTopLeft } from 'lucide-react';
import { OldRoad } from './OldRoad';
import { folioLink, itinerary } from './folio';
import { Directory, type FindState } from './Directory';
import { Distribution } from './Distribution';
import { findFilter, findLink } from './lookup';
import { useIndex } from './useIndex';
import { LessonWalk } from './LessonWalk';
import { Walk, WalkIndex } from './Walks';
import { trails, trailLink } from './trails';
import { AtlasIndex } from './AtlasIndex';
import { Railway } from './RailNames';
import { MapNotes } from './MapNotes';
import { CityArticle } from './CityArticle';
import { compareRoute, gazetteer, layers, link, unpack, useData, years, type City, type Gazetteer, type Layer, type RawLocations, type Row, type StationNames } from './gazetteer';
import { streetTag } from './venues';
import { isPost, postLink, useRoad } from './postRoads';
import { PostRoads } from './RoadJournal';
import { MapPane } from './MapPane';
import './atlas.css';
import './journal.css';

type Select=(city?:City)=>void;

function AtlasView({db,route}:{db:Gazetteer;route:string[]}) {
  const filter=findFilter(route);
  const term=filter?route[2]??'':'';
  const focus=filter?db.byId.get(route[3]):undefined;
  const [attempt,again]=useState(0);
  const answer=useIndex(db,filter,term,focus?10000:0,attempt,focus?.id??'');
  const locations=answer?.locations;
  const matches=useMemo(()=>locations?.length?locations.map(([id])=>db.byId.get(id)!):undefined,[db,locations]);
  const spread=useMemo(()=>locations?.length?new Map(locations.map(([id,count])=>[id,count])):undefined,[locations]);
  const from=findFilter(route.slice(3));
  const backlink=from?findLink(from,route[5]??''):undefined;
  const folio=route[0]==='folio';
  const walking=route[0]==='trail';
  const trail=walking?trails.find(w=>w.key===route[1]):undefined;
  const listening=!!trail&&route[2]==='listen';
  const kiso=trail?.key==='kiso'&&!listening;
  const road=useRoad(db,route,kiso);
  const [lessonMark,mark]=useState<City>();
  const path=useMemo(()=>(folio?itinerary:trail?.stops)?.map(([id])=>db.byId.get(id)!),[db,trail,folio]);
  const city=folio?(path!.find(c=>c.id===route[1])??path![0]):walking?path?.find(c=>c.id===route[2]):db.byId.get(route[0]);
  const layer=!walking&&Object.hasOwn(layers,route[1])?route[1] as Layer:'places';
  const era=years.find(y=>String(y)===route[2])??1920;
  const group=layer==='venues'?streetTag(route[3])??streetTag(route[2]):undefined;
  const key=group&&route[2]===group?undefined:route[2];
  const railClass=!city&&layer==='stations';
  const {data:variants,failed:railError,retry:reload}=useData<StationNames>(railClass?'rail-variants':'');
  const stops=useMemo(()=>variants?compareRoute(variants,key):undefined,[variants,key]);
  const article=layer==='places'?route[1]:undefined;
  const {data}=useData<Row[]>(city&&key&&layer!=='places'&&layer!=='period'?layer+'/'+city.pref:'');
  const {data:banks,failed:noBanks}=useData<Record<string,Row[]>>(city&&key&&layer==='rivers'?'banks/'+city.pref:'');
  const spot=useMemo(()=>{
    if(layer==='places'||layer==='period'||layer==='rivers'&&!banks&&!noBanks)return;
    const row=(city?banks?.[city.id]?.find(r=>r[0]===key):undefined)??data?.find(r=>r[0]===key);
    return row&&unpack(layer,row);
  },[data,layer,key,banks,city,noBanks]);
  const [base,changeBase]=useState<BaseMap>();
  const [panel,set]=useState<''|'search'|'field'|'info'|'archive'>('');
  const [recent,remember]=useState<FindState>();
  const [layout,expand]=useState<'both'|'reading'|'map'>('both');
  const page=useRef<HTMLElement>(null);
  const select:Select=c=>{
    remember(undefined);
    set('');
    expand('both');
    if(isPost(c))window.location.hash=kiso?trailLink(trail,c.town.id)+'/'+c.order:postLink(c.roadId,c.order);
    else if(c&&filter&&spread?.has(c.id))window.location.hash=findLink(filter,term,c.id);
    else if (c&&path?.includes(c)) window.location.hash=folio?folioLink(c.id):trailLink(trail,c.id);
    else window.location.hash=c?link(c.id,layer,layer==='period'?era:group):link();
  };
  useEffect(()=>{
    page.current!.scrollTop=0;
    document.title=(road.road?(road.post?.name??road.road.name)+' · ':road.active?'江户街道 · ':filter?(focus?.name||term||'地方特写')+' · ':city?city.name+' · ':trail?trail.title+' · ':'')+'日本风土志 · 言の葉書院';
  },[city,spot,layer,trail,walking,stops,filter,term,focus,listening,road.active,road.road,road.post]);
  useEffect(()=>{
    const pageBody=page.current!;
    const tabs=pageBody.querySelector<HTMLElement>('.town-tabs');
    if(key?.startsWith('s')&&layer==='places') pageBody.scrollTop=0;
    else if(tabs&&pageBody.scrollTop>0) pageBody.scrollTop=Math.min(pageBody.scrollTop,tabs.previousElementSibling?.clientHeight||0);
  },[article,key,group,layer]);
  function journal() {
    if(road.active)return <PostRoads db={db} state={road}/>;
    if(filter)return <Distribution key={[filter,term,focus?.id].join('/')} db={db} group={filter} query={term} answer={answer} focus={focus}
      retry={()=>again(n=>n+1)} open={()=>set(filter==='field'?'field':'archive')}/>;
    if(folio&&city)return <OldRoad db={db} city={city}/>;
    if(trail&&listening)return <LessonWalk key={trail.key} db={db} trail={trail} mark={mark}/>;
    if(trail)return <Walk key={trail.key+city?.id} trail={trail} city={city} db={db} state={road}/>;
    if(walking)return <WalkIndex db={db}/>;
    if(city)return <CityArticle key={city.id+':'+layer} db={db} city={city} spot={spot} group={group} layer={layer} era={era} page={article} detail={key} backlink={backlink} search={()=>set('archive')} cover={base==='cover'}
      changeCover={()=>{changeBase(base==='cover'?undefined:'cover');expand('both');}}/>;
    if(railClass){
      if(variants&&stops)return <Railway key={key} name={stops[0].name} data={variants} code={key} db={db}/>;
      return <div className="atlas-pad">{railError?<button onClick={reload}>重试加载站名</button>:'正在打开站名索引…'}</div>;
    }
    return <AtlasIndex db={db} stories={()=>set('field')} directory={()=>set('search')}/>;
  }
  return <div className={'atlas-desk'+(listening?' listen-desk':'')+(layout==='reading'?' open-page':layout==='map'?' open-map':'')}>
    <MapPane db={db} reveal={()=>expand('both')} base={base} changeBase={changeBase} selected={listening?lessonMark:road.post??focus??city} path={road.posts??matches??path??stops} roadLines={road.paths} spread={spread} spot={spot} group={group} layer={layer} era={era} select={select} directory={()=>set(filter==='field'?'field':filter||recent?'archive':'search')} info={()=>set('info')}/>
    <div className="atlas-grip">
      <button type="button" onClick={()=>expand(layout==='map'?'both':'map')}>
        {layout==='map'?<><PanelsTopLeft/>分屏阅读</>:<><Maximize2/>展开地图</>}
      </button>
      <button type="button" onClick={()=>expand(layout==='reading'?'both':'reading')}>
        {layout==='reading'?<>返回地图<ChevronDown/></>:<>展开阅读<ChevronUp/></>}
      </button>
    </div>
    <article className="atlas-journal" ref={page} aria-label={road.post?.name||road.road?.name||city?.name||'日本风土志'} tabIndex={0}>
      {journal()}
    </article>
    {(panel==='search'||panel==='field'||panel==='archive')&&<Directory initial={panel==='search'?'cities':panel}
      recent={filter?{query:term,category:filter==='field'?'archive':filter}:recent} follow={state=>{remember(state);set('');expand('reading');}} db={db} select={select} close={()=>{set('');remember(undefined);if(layout==='map')expand('both');}}/>}
    {panel==='info'&&<MapNotes close={()=>set('')}/>}
  </div>;
}

export function Atlas({route}:{route:string[]}) {
  const {data,failed,retry}=useData<RawLocations>('gazetteer');
  const db=useMemo(()=>data?gazetteer(data):null,[data]);
  if(!db) return <div className="loading-paper" role="status">{failed?<button onClick={retry}>地名索引未能加载，点此重试</button>:'正在打开地名索引…'}</div>;
  return <AtlasView db={db} route={route}/>;
}
