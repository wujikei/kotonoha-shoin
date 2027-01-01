import { useMemo, useState } from 'react';
import { ArrowRight, Bookmark, CalendarDays, CalendarRange, MessagesSquare, Speech, Milestone, Route, Volume2 } from 'lucide-react';
import { trailLink, trails } from './trails';
import { useStudy } from '../context/StudyContext';
import { speakJapanese } from '../lib/audio';
import { Photograph } from './Photography';
import { link, unpack, useData, type City, type Gazetteer, type Row } from './gazetteer';
import { currentRead, type Term } from './field';

const covers={
  washi:['22','2613'],ukiyo:['22','47'],glass:['26','2549'],yozakura:['01','1074'],
  anime:['37','1800'],
};
const distinct=[['06323','24343'],['30362','40544'],['01644','20481']];

export function CityLinks({list,db,headings}:{list:City[];db:Gazetteer;headings?:Map<string,string>}) {
  return <div className="place-links">{list.map(c=><a key={c.id} href={link(c.id)}>
    <span lang="ja">{c.name}</span><small>{headings?.get(c.id)??db.prefs[c.pref].name}</small><ArrowRight/>
  </a>)}</div>;
}

export function TownPair({db}:{db:Gazetteer}){
  const [i,step]=useState(0);
  const cities=distinct[i].map(id=>db.byId.get(id)!);
  return <div className="atlas-pair">
    <div><h2>同名异读</h2>
      <button className="atlas-switch" onClick={()=>step(n=>(n+1)%distinct.length)}>换一组 <ArrowRight/></button>
    </div>
    <p>同样写作「{cities[0].name}」，末尾的「町」怎么读？</p>
    <div>{cities.map(c=><div key={c.id}>
      <a href={link(c.id)} lang="ja">{db.prefs[c.pref].name} <b>{c.name}</b></a>
      <button lang="ja" onClick={()=>speakJapanese(currentRead(c))}><span>{c.kana.slice(0,c.kana.endsWith('まち')?-2:-3)}<b>{c.kana.slice(c.kana.endsWith('まち')?-2:-3)}</b></span><Volume2/></button>
    </div>)}</div>
  </div>;
}

export function AtlasIndex({db,directory,stories}:{db:Gazetteer;directory:()=>void;stories:()=>void}) {
  const {profile}=useStudy();
  const [pid,id]=covers[profile.theme];
  const {data}=useData<Row[]>('pictures/'+pid);
  const {data:index}=useData<Term[]>('field/index');
  const photo=useMemo(()=>data?.find(x=>x[0]===id),[data,id]);
  const pinned=profile.atlasPins.flatMap(id=>db.byId.get(id)??[]);
  const headings=new Map(index?.map(([k,t])=>[k,t]));
  const go=(keys:string[])=>keys.flatMap(k=>db.byId.get(k)??[]);
  return <div className="field-cover">
    <div className="atlas-pad">
      <div className="atlas-shelfmark"><span lang="ja">地図とことば</span>
        <button onClick={directory}>47 都道府县 <ArrowRight/></button>
      </div>
      <h1 lang="ja">日本風土誌</h1>
    </div>
    {photo?<Photograph db={db} photo={unpack('pictures',photo)}/>:<div className="blank-mount"/>}
    <div className="atlas-pad">
      <p className="cover-caption">点选地名，听它的日语读法。可以沿铁道找车站，也能翻到旧国与旧郡，在同一处比较地名的变迁。</p>
      <div className="walk-entrances">
        <a href="#atlas/day"><CalendarRange/><span>风土日历　一日一景</span><ArrowRight/></a>
        <a href="#atlas/voice"><Speech/><span>同一句话　听语气，拼句子</span><ArrowRight/></a>
        <a href="#atlas/talk"><MessagesSquare/><span>一城一答　47 段日语对话</span><ArrowRight/></a>
        <a href={trailLink()}><Route/><span>主题行旅　{trails.length} 条路线</span><ArrowRight/></a>
        <a href="#atlas/road"><Milestone/><span>江户街道　沿驿站读版画</span><ArrowRight/></a>
        <a href="#season"><CalendarDays/><span>七十二候　听四季日语</span><ArrowRight/></a>
        <button className="atlas-switch" onClick={stories}>浏览地方特写{index?'　'+index.length+' 篇':''}<ArrowRight/></button>
      </div>
      {pinned.length>0&&<div className="pin-list"><h2><Bookmark/>收下的地方</h2><CityLinks db={db} list={pinned}/></div>}
      <TownPair db={db}/>
      <a className="atlas-switch" href={link(undefined,'stations')}>「日本橋」在哪一站？去听站名 <ArrowRight/></a>
      <div className="cover-stories">
        <div className="atlas-shelfmark"><h2>从一座城开始</h2><button onClick={stories}>全部{index?' '+index.length+' 篇':''} <ArrowRight/></button></div>
        <CityLinks db={db} headings={headings} list={go(['26100','01203','22207','13104','01459'])}/>
      </div>
    </div>
  </div>;
}
