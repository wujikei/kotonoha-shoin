import { localSpeech } from '../lib/audio';
import { StreetTalk } from './StreetTalk';
import { districts, inGroup, matchStop } from './venues';
import { RailCompare, SourceLink } from './RailNames';
import { Aerial } from './Aerial';
import { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronRight, MapPin, Volume2, X } from 'lucide-react';
import { speakJapanese } from '../lib/audio';
import { regional, relative, topicName, mapsLink } from './field';
import { link, spotLink, useData, type City, type Gazetteer, type Row, type Spot, type Topic } from './gazetteer';
import { Photograph } from './Photography';

function spotSource(s:Spot) {
  switch(s.topic) {
    case 'venues':return ['© OpenStreetMap contributors','https://www.openstreetmap.org/'+(s.id[0]==='w'?'way':'node')+'/'+s.id.slice(1)];
    case 'sites':return ['历史地点原条目','https://geoshape.ex.nii.ac.jp/nrct-poi/resource/'+s.id.slice(0,2)+'/'+s.id+'.html'];
    case 'old':return ['历史地名原条目','https://geoshape.ex.nii.ac.jp/nrct/resource/'+s.id.slice(0,2)+'/'+s.id+'.html'];
    case 'stations':return ['国土数值信息 · 铁道','https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html'];
    case 'rivers':return ['国土数值信息 · 河流','https://nlftp.mlit.go.jp/ksj/jpgis/datalist/KsjTmplt-W05.html'];
    case 'nature':return s.id.startsWith('m')?['山岳资料 · 国土地理院','https://maps.gsi.go.jp/3d/mountain/mountain.html']:['湖沼资料 · 国土交通省','https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-W09-2005.html'];
  }
}

const info={
  venues:'据 OpenStreetMap 标注的场所或街区中心归入地方。只显示资料所附的假名。地点用途、开放状态可能变化。',
  rivers:'本地收录与现行区划相交、记有名称的河段。点水线可沿河找地方。流路据 2006—2009 年度资料，并非今日岸线。',
  pictures:'摄影位置依投稿资料标示，镜头中的景物可能在另一座城。',
  stations:'车站与线路据 2025 年国土数值信息，含后续更名或停运的车站。读音按地点和线路区分，不含额外的「駅」字。',
  sites:'读音保留《日本歴史地名大系》目录表记；大写的「つ、や、ゆ、よ」不一定表示今天的发音。',
  old:'旧地名多据江户末期的乡帐等编录。位置经过推定，不表示现行行政边界。',
  nature:'山峰与湖泊可能跨市、跨县。地图按标注点归入附近地区，不作归属判断。',
};

export function FocusCard({city,db,spot,group}:{group?:string;city:City;db:Gazetteer;spot:Spot}) {
  const source=spotSource(spot);
  const photo=spot.topic==='pictures';
  const reading=photo?'':spot.kana;
  const venue=spot.topic==='venues';
  const direct=venue&&localSpeech(reading)||spot.topic==='nature'||spot.topic==='stations';
  return <aside className="focus-card atlas-pad">
    <div className="atlas-shelfmark">
      <span>{topicName[spot.topic]}　{relative(city,spot)}</span>
      <a className="icon-button" href={link(city.id,spot.topic,group)} aria-label="收起地点详情"><X/></a>
    </div>
    {photo?<Photograph db={db} photo={spot}/>:<>
      <h2 lang="ja">{spot.name}</h2>
      {reading&&(direct?<button onClick={()=>speakJapanese(reading)} className="place-call" lang="ja">{reading}<Volume2/></button>:<p lang="ja">{reading}</p>)}
      {venue?<StreetTalk spot={spot}/>:<>
        <p lang="ja" className="spot-kind">{spot.kind}</p>
        <p lang="ja">{spot.detail}</p>
      </>}
    </>}
    <div className="place-meta">
      <a href={mapsLink(spot)} target="_blank" rel="noreferrer">地理院地图 <ArrowUpRight/></a>
      {spot.topic==='rivers'&&/^\d{6}$/.test(spot.kind.slice(-6))&&<a href={'https://geoshape.ex.nii.ac.jp/river/resource/'+spot.kind.slice(-6)+'/'} target="_blank" rel="noreferrer">流域索引 <ArrowUpRight/></a>}
      {spot.topic==='stations'&&<SourceLink spot={spot}/>}
      {source&&<a href={source[1]} target="_blank" rel="noreferrer">{source[0]} <ArrowUpRight/></a>}
    </div>
    {spot.topic==='stations'&&<RailCompare db={db} spot={spot}/>}
    <Aerial anchor={spot}/>
    <p className="source-note">{info[spot.topic]}</p>
  </aside>;
}

export function LocalPoints({db,city,topic,active,group:facet}:{group?:string;db:Gazetteer;city:City;topic:Topic;active?:Spot}) {
  const {data,failed,retry}=useData<Row[]>(topic+'/'+city.pref);
  const {data:banks,failed:noBanks,retry:again}=useData<Record<string,Row[]>>(topic==='rivers'?'banks/'+city.pref:'');
  const [q,query]=useState('');
  const [limit,expand]=useState(6);
  const group=useMemo(()=>{
    if(!data||topic==='rivers'&&!banks)return;
    const rows=regional(data,topic,city,db);
    if(topic==='rivers'&&banks){
      rows.local=regional(banks[city.id]||[],topic,city,db).all;
      const found=new Set(rows.local.map(x=>x.id));
      rows.all=rows.local.concat(rows.all.filter(x=>!found.has(x.id)));
    }
    return rows;
  },[city,db,topic,data,banks]);
  const local=!!group?.local.length;
  const search=q.trim();
  const venue=topic==='venues';
  const base=search?group?.all.filter(x=>[x.name,x.kind,x.kana].some(f=>f.includes(search))||(venue?matchStop(x.detail,search):x.detail.includes(search))):local?group.local:group?.all;
  const items=facet?base?.filter(x=>inGroup(x.detail,facet)):base;
  if(noBanks&&topic==='rivers')return <button type="button" onClick={again}>河段索引未能加载，重试</button>;
  if(failed)return <button type="button" onClick={retry}>资料未能加载，重试</button>;
  if(!group||!items)return <p className="source-note">正在读入{topicName[topic]}…</p>;
  return <div className="local-points">
    <header className="atlas-shelfmark"><h2>{topicName[topic]}</h2><span>{search?items.length+' 条':local?items.length+' 处':'同都道府县'}</span></header>
    {venue&&<nav className="map-facets" aria-label="筛选地图上的街巷">
      {['全部',...districts].map((label,i)=>{
        const key=i?'g'+(i-1):undefined;
        return <a key={label} href={link(city.id,'venues',key)} aria-current={facet===key?'true':undefined}
          onClick={()=>expand(6)}>{label}</a>;
      })}
    </nav>}
    <input aria-label={'在'+db.prefs[city.pref].name+'内查找'+topicName[topic]} type="search"
      placeholder={db.prefs[city.pref].name+'内检索'} value={q} onChange={e=>{query(e.target.value);expand(6);}}/>
    <div className="feature-list">{items.slice(0,limit).map(item=><a href={spotLink(item)+(facet?'/'+facet:'')} key={item.id} aria-current={active?.id===item.id?'location':undefined}>
      <MapPin/><span lang="ja">{item.name}<small>{(item.topic==='stations'||venue)&&!!item.kana&&item.kana+' · '}{item.kind} · {db.byId.get(item.cid)?.name}</small></span>
      <em>{relative(city,item)}</em><ChevronRight/>
    </a>)}</div>
    {!items.length&&<p className="source-note">{search?'没有找到相符的记录。':'这个地区没有收录相应条目。'}</p>}
    {items.length>limit&&<button onClick={()=>expand(n=>n+24)} className="more-fields">再看 {Math.min(items.length-limit,24)} 条</button>}
    {venue&&<a className="source-note" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors · ODbL</a>}
    <small className="source-note">{info[topic]}</small>
  </div>;
}
