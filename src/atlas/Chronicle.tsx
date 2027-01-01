import { Aerial } from './Aerial';
import { shelf } from '../lib/online';
import { useState } from 'react';
import { ArrowUpRight, Volume2 } from 'lucide-react';
import { speakJapanese } from '../lib/audio';
import { link, useData, years, eraTitle, type LegacyIndex, type City, type Gazetteer, type Era } from './gazetteer';
import { anchors, type Chapter, type LocalFacts } from './field';

export function FormerNames({city,era,db}:{city:City;era?:Era;db:Gazetteer}) {
  const {data,failed,retry}=useData<Record<string,string[]>>('period/names');
  const {data:councils}=useData<Record<string,string>>(city.name.endsWith('市')?'period/councils':'');
  const {data:index}=useData<LegacyIndex>('period/kuni/index');
  const names=data?.[city.id];
  const codes=(index?.towns[city.id]||[]).filter(Boolean);
  const old=codes.map(k=>index?.names[k][0]).join(' ・ ');
  if(failed)return <button onClick={retry}>未能读入旧地名，重试</button>;
  if(!names)return null;
  const current=(db.byId.get(councils?.[city.id]||'')??city).name.replace(' ','');
  return <section className="paper-history">
    <h2>同一地点，历年地名</h2>
    <div>{years.map((n,i)=><a key={n} href={link(city.id,'period',n)} aria-current={n===era?'date':undefined}>
      <b>{eraTitle(n)}</b><span lang="ja">{n===2026?current:n==='kuni'?old||'—':names[i-1]||'—'}</span>
    </a>)}</div>
    {era!==undefined&&<Aerial anchor={city}/>}
    {era==='kuni'&&<section>
      <h2>旧国与旧郡</h2>
      {codes.map((id,i)=>{
        const [name,original,kana]=index!.names[id];
        return <div className="kuni-name" key={id}>
          <a lang="ja" href={'https://geoshape.ex.nii.ac.jp/kg/resource/'+id+'.html'} target="_blank" rel="noreferrer">
            <small>{i?'旧郡':'旧国'}</small>{name}<ArrowUpRight/>
          </a>
          <span lang="ja">
            {kana&&<button type="button" onClick={()=>speakJapanese(kana)}>{kana}<Volume2/></button>}
            {original&&original!==kana&&<small>原注　{original}</small>}
          </span>
        </div>;
      })}
      <p className="source-note">原注保留旧假名和异读，能核准现代读法的另附语音。放大看郡界，缩小看旧国。这里的「国」是历史地理单位，不是各藩的领地。</p>
    </section>}
    <p className="source-note">点年份看当时的区划。放大后可开启「今昔对照」，拖动白线，左边是所选年代，右边是 2026 年。以{anchors[city.id]||'今天的地名点'}落入的历史区划取名；横线表示该点未匹配，并不表示当时无人居住。地形使用现代数据。</p>
  </section>;
}

export function Timeline({entry}:{entry:Chapter}) {
  return <section className="timeline">
    <h2>地方沿革</h2>
    <ol>{entry.timeline.map(([date,text])=><li key={date}>
      <h3>{date}</h3><p className="atlas-prose">{text}</p>
    </li>)}</ol>
  </section>;
}

export function People({area}:{area:LocalFacts}) {
  const [limit,expand]=useState(6);
  const [search,ask]=useState('');
  const matches=area.people.filter(x=>!search||[x[1],x[2],x[4]].some(t=>t.replaceAll(' ','').includes(search.trim().replaceAll(' ',''))));
  return <>
    <div className="atlas-shelfmark"><h2>近代日本人の肖像</h2><span>{matches.length} 人</span></div>
    <p className="source-note">国立国会图书馆按出身地编目，范围为整个都道府县。点选姓名可读原传。</p>
    {area.people.length>8&&<input type="search" className="area-query" value={search} placeholder="姓名、假名或职业" onChange={e=>{ask(e.target.value);expand(6);}}/>}
    <div className="portrait-gallery">{matches.slice(0,limit).map(([id,name,kana,year,job,img])=>
      <a href={'https://www.ndl.go.jp/portrait/datas/'+id} key={id} lang="ja" target="_blank" rel="noreferrer">
        {img===1&&<img src={shelf('exhibits')+'/atlas/people/'+id+'.jpg'} loading="lazy" alt={name}/>}
        <span><b>{name}</b><small>{kana}</small><small>{year}</small><em>{job}</em></span>
        <ArrowUpRight/>
      </a>)}</div>
    {matches.length>limit&&<button className="more-fields" onClick={()=>expand(n=>n+16)}>再看 {Math.min(matches.length-limit,16)} 位</button>}
    <a className="field-external" href={area.birthPage} lang="ja" target="_blank" rel="noreferrer">出典：国立国会図書館「近代日本人の肖像」<ArrowUpRight/></a>
  </>;
}
