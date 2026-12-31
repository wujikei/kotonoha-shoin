import { ArrowLeft, ArrowRight, MapPin, Search } from 'lucide-react';
import { useState } from 'react';
import { link, type City, type Gazetteer } from './gazetteer';
import { findLink, ledgers, type Answers, type AtlasFilter, type Result } from './lookup';
import { resultLink } from './useIndex';

const names={...ledgers,archive:'人物风物',field:'地方特写'};

export function Distribution({db,answer,retry,group,query,focus,open}:{
  db:Gazetteer; answer?:Answers; retry:()=>void; group:AtlasFilter; query:string; focus?:City; open:()=>void;
}) {
  const [limit,extend]=useState(40);
  const stories=group==='field';
  const places=answer?.locations??[];
  const all=findLink(group,query);
  const busy=!answer||answer.pending;
  const read=(item:Result)=>resultLink(item)+(item[0]==='field'?'/place/-':'')+'/find/'+group+'/'+encodeURIComponent(query);
  return <div className="plot-index">
    <header className="atlas-pad">
      <div>
        <a className="region-title" href={focus?all:link()}><ArrowLeft/>{focus?'返回分布':'全国'}</a>
        <button className="plot-link" onClick={open}><Search/>换个关键词</button>
      </div>
      <h1 lang={stories?'zh-CN':'ja'}>{focus?.name||query||names[group]}</h1>
      {focus&&<a href={link(focus.id)} lang="ja" className="plot-link">{db.prefs[focus.pref].name} ・ {focus.kana}<ArrowRight/></a>}
      <p role="status">{focus&&query&&<>「{query}」 · </>}{names[group]} · {busy?'正在查找…':<>
        {!focus&&places.length+' 个地方 · '}{answer.total.toLocaleString('zh-CN')} {stories?'篇':'条'}
      </>}</p>
      {!stories&&!focus&&<small>圆点大小按收录的匹配条数区分。点击一处，读当地资料。<br/>日语维基百科 · 关联索引 · CC BY-SA 4.0</small>}
      {answer?.failed&&<button className="plot-link" onClick={retry}>部分资料未载入 · 重试</button>}
    </header>
    <div className="atlas-matches">
      {!busy&&!answer.total&&<p>没有匹配的资料。试试用日语输入，或者将地名和关键词用空格分开。</p>}
      {!focus&&places.slice(0,limit).map(([cid,count,row])=>{
        const town=db.byId.get(cid)!;
        return <a href={count===1?read(row):findLink(group,query,cid)} key={cid}>
          <span>
            <b lang="ja">{town.name}</b><small lang="ja">{db.prefs[town.pref].name}</small>
            <small lang={stories?'zh-CN':'ja'}>{row[3]}</small>
          </span>
          {count>1?<em>{count} 条</em>:<ArrowRight/>}
        </a>;
      })}
      {focus&&answer?.items.map(item=><a href={read(item)} key={item[0]+item[1]}>
        <span>
          <small><MapPin/>{names[item[0] as AtlasFilter]}</small>
          <b lang={stories?'zh-CN':'ja'}>{item[3]}</b>
          {item[4]&&<small lang="ja">{item[4]}</small>}
        </span>
        <ArrowRight/>
      </a>)}
      {!focus&&places.length>limit&&<button className="atlas-switch" onClick={()=>extend(n=>n+60)}>再看 {Math.min(places.length-limit,60)} 个地方</button>}
    </div>
  </div>;
}
