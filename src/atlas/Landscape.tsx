import { useMemo, useState } from 'react';
import { ArrowUpRight, Layers3, Volume2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { speakJapanese } from '../lib/audio';
import { useData,nearest,link,type City,type Gazetteer } from './gazetteer';
import { landTerms,inks,swatch } from './cover';
import './landscape.css';

const percent=(n:number)=>(n/10).toFixed(1)+'%';

function CompareLand({city,db,data}:{city:City;db:Gazetteer;data:Record<string,number[]>}){
  const [answer,pick]=useState('');
  const [round,next]=useState(0);
  const lessons=useMemo(()=>{
    const candidates=nearest(db,city.x,city.y,150,city.id).filter(c=>
    c.pref===city.pref&&data[c.id]&&c.name.split(' ')[0]!==city.name.split(' ')[0]);
    return candidates.flatMap(place=>{
    const choices=[0,3,4,7,2,8].map(i=>({i,n:data[city.id][i],m:data[place.id][i]})).sort((a,b)=>Math.abs(b.n-b.m)-Math.abs(a.n-a.m));
    const {i,n,m}=choices[0];
    return Math.abs(n-m)>=65?[{place,i,n,m}]:[];
    }).slice(0,10);
  },[city,db,data]);
  if(!lessons.length)return null;
  const {place,i,n,m}=lessons[round%lessons.length];
  const right=n>m?city:place;
  const [name,kana]=landTerms[i];
  const label=(c:City)=>c.name.replace(' ','');
  const pair=city.id<place.id?[city,place]:[place,city];
  return <details className="biome-quiz">
    <summary>比较两地 · 练「ほうが」</summary>
    <p lang="ja">{label(city)}と{label(place)}では、<ruby>{name}<rt>{kana}</rt></ruby>{i===4?'など':''}の<ruby>割合<rt>わりあい</rt></ruby>が高いのはどちらですか。</p>
    <span>哪一处的{landTerms[i][2]}占当地面积的比例更高？</span>
    <div>{pair.map(c=><button lang="ja" key={c.id} aria-pressed={answer===c.id} onClick={()=>pick(c.id)}>{label(c)}</button>)}</div>
    {answer&&<div className="biome-answer" role="status">
      <b>{answer===right.id?'答对了':'再看看两地比例'}</b>
      <span lang="ja">{label(city)} {percent(n)} ／ <a href={link(place.id)}>{label(place)} {percent(m)} <ArrowUpRight/></a></span>
      <p lang="ja">{label(right)}のほうが高いです。</p>
      <span>「A のほうが」把 A 从两者中挑出来，表示 A 在这一点上程度更高。</span>
      {lessons.length>1&&<button className="more-fields" onClick={()=>{next(r=>r+1);pick('');}}>再比一处</button>}
    </div>}
  </details>;
}

export function Landscape({db,city,active,change}:{db:Gazetteer;city:City;active:boolean;change:()=>void}){
  const {profile}=useStudy();
  const {data}=useData<Record<string,number[]>>('biomes/'+city.pref);
  const [index,pick]=useState<number>();
  const [all,list]=useState(false);
  const ratio=data?.[city.id];
  if(!data||!ratio)return null;
  const palette=inks[profile.theme];
  const sorted=ratio.map((value,i)=>({value,i})).filter(r=>r.value>0).sort((a,b)=>b.value-a.value);
  const focus=index??sorted[0].i;
  const [title,kana,,,text]=landTerms[focus];
  return <section className="land-cover">
    <div className="atlas-shelfmark"><h2>地表分布</h2>
      <button onClick={change} aria-pressed={active}><Layers3/>{active?'收起地表图':'在地图上看'}</button>
    </div>
    <div aria-hidden className="biome-strip">{sorted.map(({i,value})=><i key={i} style={{background:swatch(palette,landTerms[i][3]),width:value/10+'%'}}/>)}</div>
    <div className="biome-keys">{sorted.slice(0,all?sorted.length:4).map(({value,i})=>{
      const [jp,,cn,k]=landTerms[i];
      return <button key={i} aria-pressed={focus===i} onClick={()=>pick(i)}>
        <i style={{background:swatch(palette,k)}}/><span>{cn}</span><span lang="ja">{jp}</span><b>{percent(value)}</b>
      </button>;
    })}</div>
    {sorted.length>4&&<button className="more-cover" onClick={()=>{if(all)pick(undefined);list(!all);}}>{all?'收起':'其余 '+(sorted.length-4)+' 类'}</button>}
    <div className="land-detail" aria-live="polite">
      <button lang="ja" onClick={()=>speakJapanese(kana)}>{title}　{kana}<Volume2/></button>
      <p>{text}</p>
    </div>
    <CompareLand city={city} db={db} data={data}/>
    <p className="source-note">按现行区界内的卫星分类面积估算，非土地登记数据。<a target="_blank" href="https://doi.org/10.5281/zenodo.7254221" rel="noreferrer">ESA WorldCover 2021</a></p>
  </section>;
}
