import { useState } from 'react';
import { ArrowUpRight, Volume2 } from 'lucide-react';
import { speakJapanese } from '../lib/audio';
import { normalize, useData, type City, type Gazetteer } from './gazetteer';
import { type Collections, type LocalFacts } from './field';

type Item={name:string; notes?:string; tag?:string; reading?:string; href:string; local?:boolean; town?:string};
type Almanac={
  anime:[string,string,string,string][];
  crafts:[string[],string,string,string,string,string][];
  dishes:[string[],string,string,string,string][];
};
type Cluster={city:City; wards:string[]; db:Gazetteer};
type Ledger=Record<string,[string,string,string,string][]>;
const craftsPdf='https://kyokai.kougeihin.jp/wp/wp-content/uploads/2026/10/shitei-area_20261022.pdf';

function Catalogue({title,items,limit=4,caption,filter}:{title:string;items:Item[];limit?:number;caption?:string;filter?:string}) {
  const [count,more]=useState(limit);
  const [query,search]=useState('');
  const q=normalize(query);
  const matches=q?items.filter(x=>normalize([x.name,x.reading,x.tag,x.notes,x.town].join(' ')).includes(q)):items;
  if(!items.length)return null;
  return <section className="catalogue">
    <div className="atlas-shelfmark"><h2>{title}</h2><span aria-live="polite">{matches.length} 条</span></div>
    {caption&&<p className="source-note">{caption}</p>}
    {filter&&items.length>8&&<input aria-label={title+'检索'} type="search" className="area-query" placeholder={filter}
      value={query} onChange={e=>{search(e.target.value);more(limit);}}/>}
    <div className="feature-list">{matches.slice(0,count).map(({name,notes,href,reading,tag,local,town},i)=>
      <div className="reference-row" key={href+i}>
        {reading&&<button aria-label={'听读：'+name} className="icon-button" onClick={()=>speakJapanese(reading)}><Volume2/></button>}
        <a href={href} target="_blank" rel="noreferrer">
          <span lang="ja">{(tag||town)&&<small className={local?'nearby':''}>{[tag,town].filter(Boolean).join(' · ')}</small>}
            {name}{reading&&<small>{reading}</small>}{notes&&<small>{notes}</small>}
          </span><ArrowUpRight/>
        </a>
      </div>)}</div>
    {matches.length===0&&<p className="source-note">没有相符的条目。</p>}
    {count<matches.length&&<button className="more-fields" onClick={()=>more(n=>n+12)}>再看 {Math.min(matches.length-count,12)} 条</button>}
  </section>;
}

function LedgerList({kind,city,wards,db}:{kind:'people'|'works'|'studios'}&Cluster) {
  const {data,failed,retry}=useData<Ledger>('ledger/'+kind+'/'+city.pref);
  if(failed)return <button className="more-fields" onClick={retry}>索引未能加载，重试</button>;
  if(!data)return null;
  const codes=[city.id,...wards];
  const local=codes.filter(k=>data[k]?.length);
  if(!local.length&&kind==='people')return null;
  const scope=local.length?local:Object.keys(data);
  const list:Item[]=[];
  const seen=new Set<string>();
  for(const id of scope)for(const [item,name,notes,label] of data[id]){
    const key=item+label+(kind==='works'?id:'');
    if(seen.has(key))continue;
    list.push({name,notes,href:'https://www.wikidata.org/wiki/'+item,
      town:id!==city.id?db.byId.get(id)?.name:'',tag:kind==='people'&&label?label+' 年生':label});
    seen.add(key);
  }
  const [title,caption,filter]={
    people:['出生地索引','按 Wikidata 的出生地条目查找，可能采用今地名。艺术、人文相关人物优先。','姓名、职业或出生年'],
    works:['故事与镜头','区分作品的故事背景与实际拍摄地。各条目可回到 Wikidata 查证。','作品名、地名或类型'],
    studios:['剧场与展馆','据 Wikidata 的所在地记录整理，包含历史设施，不表示目前开放。','馆名、地名或类型'],
  }[kind];
  return <Catalogue title={(local.length?'':db.prefs[city.pref].name+' · ')+title}
    items={list} caption={caption} filter={filter}/>;
}

export function LocalPeople(props:Cluster) {
  return <LedgerList kind="people" {...props}/>;
}

function Traditions({city,wards,db,area}:Cluster&{area:LocalFacts}) {
  const {data,failed,retry}=useData<Collections>('collection/'+city.pref);
  if(failed)return <button onClick={retry}>文化财条目未能加载，重试</button>;
  if(!data)return null;
  const codes=[city.id,...wards];
  const positions=codes.filter(c=>data.places[c]?.length);
  const scope=positions.length?positions:Object.keys(data.places);
  const prefix=db.prefs[city.pref].name+' · ';
  function records(rows:Collections['season'],town?:string) {
    return rows.map(([type,id,name,what,note,date])=>({
      name,tag:what,notes:[note,date&&date.slice(0,4)+' 年'].filter(Boolean).join(' · '),
      href:'https://kunishitei.bunka.go.jp/heritage/detail/'+type+'/'+id,town,
    }));
  }
  return <>
    <Catalogue items={scope.flatMap(c=>records(data.places[c],c===city.id?'':db.byId.get(c)?.name))}
      title={positions.length?'当地文化财':prefix+'文化财'} filter="名称、地名、时代或类型"
      caption="文化厅「国指定文化財等データベース」。年份为指定或登记年份，并非起源年代。"/>
    <Catalogue items={records(data.season)} title={prefix+'民俗行事'} filter="祭礼名、类型或年代"/>
    <Catalogue items={area.heritage.map(([name,subtitle,era,href])=>({name,notes:[subtitle,era].join(' '),href}))} title={prefix+'日本遗产'}/>
  </>;
}

export function CulturalShelves(props:Cluster&{area:LocalFacts;page:string}) {
  const {city,wards,db,page}=props;
  const {data,failed,retry}=useData<Almanac>(page==='festivals'?'':'almanac/'+city.pref);
  if(page==='festivals')return <Traditions {...props}/>;
  if(failed)return <button onClick={retry}>地方条目未能读入，重试</button>;
  if(!data)return null;
  const pref=db.prefs[city.pref].name;
  const here=(ids:string[])=>ids.some(k=>k===city.id||wards.includes(k));
  const first=(a:Item,b:Item)=>Number(!!b.local)-Number(!!a.local);
  if(page==='arts')return <>
    <Catalogue title={pref+' · 动画巡礼'} items={data.anime.map(([id,name,town,href])=>({
      name,town:town||pref,href,local:here([id]),
    })).sort(first)} filter="作品名、设施或地名" caption="日本动画旅游协会 2026 年版的作品与相关设施。地名按协会表记，点开可读巡礼缘由。"/>
    <LedgerList kind="works" {...props}/>
    <LedgerList kind="studios" {...props}/>
  </>;
  return <>
    <Catalogue title={pref+' · 乡土料理'} items={data.dishes.map(([ids,name,area,ingredients,href])=>({
      name,notes:ingredients,town:area,href,local:here(ids),
    })).sort(first)} filter="料理名、食材或地名" caption="看日文地名和用料，点菜名读农林水产省的食谱。优先列出资料中明确提到本地的条目。"/>
    <Catalogue title={pref+' · 传统工艺'} items={data.crafts.map(([ids,name,reading,tag,area,slug])=>({
      name,reading,tag,notes:area&&'主な産地：'+area,href:slug?'https://kougeihin.jp/craft/'+slug+'/':craftsPdf,local:here(ids),
    })).sort(first)} filter="工艺名、假名或产地" caption="按 2026 年 10 月指定表列出本地区的工艺，产区有时跨越县界。点开查看材料和技法。"/>
    <a className="field-external" href={craftsPdf} target="_blank" rel="noreferrer">传统工艺指定品目表 · PDF <ArrowUpRight/></a>
  </>;
}
