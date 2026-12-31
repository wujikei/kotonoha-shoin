import { useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Headphones, Volume2 } from 'lucide-react';
import { speakJapanese, stopJapaneseSpeech } from '../lib/audio';
import { link, unpack, useData, type Gazetteer, type Spot } from './gazetteer';
import './rail.css';

type Stop = [id:string, cid:string, kana:string, operator:string, lng:number, lat:number];
export type Names = Record<string,Stop[]>;
const first = ['日本橋','木幡','神戸','青海','府中','八幡','神代','桂川','大山寺','柏原','小倉','別府','穴太'];
const order = (groups:Names)=>[...first,...Object.keys(groups).filter(n=>!first.includes(n))];
const location = (db:Gazetteer,cid:string) => db.prefs[cid.slice(0,2)].name+'　'+db.byId.get(cid)!.name;

export function compareRoute(data:Names,code?:string) {
  const name=(code&&Object.keys(data).find(n=>data[n].some(s=>s[0]===code)))||first[0];
  return data[name].map(([id,cid,kana,op,x,y])=>unpack('stations',[id,name,x,y,cid,'',kana,op,0]));
}

export function SourceLink({spot}:{spot:Spot}) {
  const {data}=useData<Record<string,string>>('railnotes/'+spot.cid.slice(0,2));
  const src=data?.[spot.id];
  if (!src) return null;
  const [url,label]=src==='JM'?['https://www.edrdg.org/enamdict/enamdict_doc.html','JMnedict']:
    src.startsWith('Q')?['https://www.wikidata.org/wiki/'+src,'Wikidata']:
    src.startsWith('W')?['https://ja.wikipedia.org/w/index.php?oldid='+src.slice(1),'日文维基百科']:
    [src,'站点资料'];
  return <a href={url} target="_blank" rel="noreferrer">读音参考 · {label}</a>;
}

function Board({db,stops,current}:{db:Gazetteer;stops:Stop[];current?:string}) {
  return <div className="stop-board">{stops.map(([id,cid,kana,op],i)=>
    <div key={id}>
      <a href={link(cid,'stations',id)} aria-current={id===current?'location':undefined} lang="ja">
        <span className="stop-numeral" aria-label={'地点 '+(i+1)}>{i+1}</span><span>{location(db,cid)}<small>{op}</small></span>
      </a>
      <button onClick={()=>speakJapanese(kana)} className="place-call" lang="ja">{kana}<Volume2/></button>
    </div>)}</div>;
}

export function RailCompare({db,spot}:{db:Gazetteer;spot:Spot}) {
  const {data}=useData<Names>('rail-variants');
  const list=data?.[spot.name];
  return list?<div className="rail-compare">
    <h3>同名异读</h3><Board db={db} stops={list} current={spot.id}/>
    <a className="atlas-switch" href={link(undefined,'stations',spot.id)}>去猜站名 <ArrowRight/></a>
  </div>:null;
}

function Ticket({db,name,group,start}:{db:Gazetteer;name:string;group:Stop[];start?:Stop}) {
  const [stop,pick] = useState(()=>start??group[Math.floor(Math.random()*group.length)]);
  const [answer,choose] = useState('');
  const [byEar,listen] = useState(false);
  const [id,cid,kana,operator]=stop;
  const spoken=byEar&&name!=='穴太';
  const solved=answer===kana;
  const tested=!!answer;
  const choices=Array.from(new Set(group.map(s=>s[2])));
  const change=(next:Stop)=>{
    stopJapaneseSpeech();
    choose('');
    pick(next);
  };
  return <>
    <div className="fare-switch">
      <button aria-pressed={!spoken} onClick={()=>{change(stop);listen(false);}}>看车票选读音</button>
      <button disabled={name==='穴太'} aria-pressed={spoken} onClick={()=>{change(stop);listen(true);speakJapanese(kana);}}>听读音找车站</button>
    </div>
    <section className="ticket-leaf" lang="ja">
      <div>
        <span>{spoken&&!tested?'行先はどこ？':location(db,cid)}</span>
        <h2>{name}</h2>
        {spoken||tested?<button onClick={()=>speakJapanese(kana)} lang="zh-CN"><Headphones/>{tested?kana:'播放站名'}</button>:<span>{operator}</span>}
      </div>
      <div className="ticket-stub"><b>乗車券</b><small>普通</small></div>
    </section>
    {tested?<div className="ticket-end">
      <p role="status">{solved?'答对了。':spoken?'你选的车站读作「'+answer+'」。':'这个车站读作「'+kana+'」。'}
        {name==='穴太'?' 两种写法都读成长音。':name==='木幡'?' 留心宇治市的两家公司。':null}</p>
      <Board db={db} stops={group} current={id}/>
      <button className="atlas-switch" onClick={()=>change(group[(group.indexOf(stop)+1)%group.length])}>
        试试同名的另一站 <ArrowRight/>
      </button>
    </div>:<div className={'rail-choices'+(spoken?' by-ear':'')}>
      {spoken?group.map(([key,city,yomi,company])=><button key={key} onClick={()=>choose(yomi)} lang="ja">
        {location(db,city)}<small>{company}</small>
      </button>):choices.map(reading=><button key={reading} onClick={()=>{choose(reading);speakJapanese(kana);}} lang="ja">{reading}</button>)}
    </div>}
  </>;
}

export function Railway({db,code,data,name}:{db:Gazetteer;code?:string;data:Names;name:string}) {
  const names=order(data);
  const i=names.indexOf(name);
  const go=(next:string)=>{
    stopJapaneseSpeech();
    const rows=data[next];
    window.location.hash=link(undefined,'stations',rows[Math.floor(Math.random()*rows.length)][0]);
  };
  return <div className="atlas-pad rail-lesson">
    <div className="atlas-shelfmark"><a href={link()}><ArrowLeft/>日本风土志</a><span>铁道 · {names.length} 组同名站</span></div>
    <h1>同名，异读。</h1>
    <div className="ticket-picker">
      <button onClick={()=>go(names[(i+names.length-1)%names.length])} aria-label="上一组站名"><ChevronLeft/></button>
      <select value={name} onChange={e=>go(e.target.value)} aria-label="选择同名站" lang="ja">
        {names.map((n,j)=><option key={n} value={n}>{j+1}　{n}</option>)}
      </select>
      <button onClick={()=>go(names[(i+1)%names.length])} aria-label="下一组站名"><ChevronRight/></button>
    </div>
    <Ticket key={name} db={db} name={name} group={data[name]} start={data[name].find(s=>s[0]===code)}/>
    <p className="source-note">站名和线路按 2025 年铁道资料收录，含后续改名或停运的车站。点揭晓后的地名，查看车站位置与读音来源。</p>
  </div>;
}
