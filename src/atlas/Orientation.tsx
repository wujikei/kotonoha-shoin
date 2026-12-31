import { useState } from 'react';
import { ArrowRight, Compass, Volume2 } from 'lucide-react';
import { speakJapanese } from '../lib/audio';
import { link, type Gazetteer, type City, type Topic } from './gazetteer';
import { measures, months, questions, winds, travelLines } from './phrases';
import { currentRead } from './field';
import type { Normals } from './Weather';

type Waypoint=[string,string,string,number,number,number];
export type CompassSheet={
  toward:[string,number,number][];seat:[number,number];
  paths:Partial<Record<Topic,Waypoint>>;
};

const range=(km:number)=>km<.1?'地名点旁':km<1?km*1000+' m':km.toFixed(km<10?1:0)+' km';

export function LocationLines({city,db,sheet}:{city:City;db:Gazetteer;sheet:CompassSheet}) {
  const capital=db.byId.get(db.prefs[city.pref].capital)!;
  const [dir,distance]=sheet.seat;
  const heading=city.pref==='13'?'都厅':city.pref==='01'?'道厅':db.prefs[city.pref].name.endsWith('府')?'府厅':'县厅';
  const words:Record<string,string>={venues:'街巷',stations:'车站',nature:'山水',rivers:'河川',old:'旧地名',sites:'遗迹'};
  return <section className="atlas-roads">
    <h2>从这里出发</h2>
    {city!==capital&&distance>.1?<p className="atlas-prose">向{winds[dir][2]}约 {range(distance)}，是{heading}所在地
      <a href={link(capital.id)} lang="ja">{capital.name}</a>。</p>:null}
    {Object.entries(sheet.paths).map(([group,[id,name,place,num,angle,d]])=><div key={group}>
      <a href={link(city.id,group as Topic)}>{words[group]} <small>{num}</small></a>
      <a href={link(place,group as Topic,id)}><span lang="ja">{name}</span><small>{d>=.1&&winds[angle][2]+' · '}{range(d)}</small><ArrowRight/></a>
    </div>)}
    <p className="source-note">按现今地名点量直线距离。各列显示当地已收录的数量及其中距离最近的一处。</p>
  </section>;
}

export function sampleScene(city:City,sheet:CompassSheet,climate:Normals){
  const candidates=[1,2,6,10];
  if(city.name.endsWith('町')||city.name.endsWith('市'))candidates.push(7);
  if(sheet.paths.stations&&sheet.paths.stations[5]<2.5)candidates.push(0);
  if(climate.snow!==null&&climate.snow>=40)candidates.push(4,4);
  if(sheet.paths.nature?.[0].startsWith('m'))candidates.push(3);
  if(Math.max(...climate.rain)>=2500)candidates.push(5);
  if(city.name.includes('市'))candidates.push(9);
  if(sheet.paths.sites?.[1].endsWith('寺'))candidates.push(11);
  if(['47381','13421','46304','46303','13401','13402','13403','13404','13405','13406','13407','13408','13409','42383','42391','42382','42393','47382'].includes(city.id))return travelLines[8];
  return travelLines[candidates[Number(city.id)%candidates.length]];
}

export function Bearings({db,sheet}:{db:Gazetteer;sheet:CompassSheet}) {
  const [round,set]=useState(0);
  const [guess,choose]=useState(-1);
  const [help,hint]=useState(false);
  const [other,index,km]=sheet.toward[round];
  const b=db.byId.get(other)!;
  const win=guess===index;
  const q=questions[4];
  return <section className="compass-exercise">
    <div className="atlas-shelfmark"><h2>认方向</h2>
      {sheet.toward.length>1&&<button onClick={()=>{set((round+1)%sheet.toward.length);choose(-1);hint(false);}}>换个地点<ArrowRight/></button>}
    </div>
    <button className="place-call" onClick={()=>speakJapanese(currentRead(b))} lang="ja">{b.name}　{currentRead(b)}<Volume2/></button>
    <button className="field-line" onClick={()=>speakJapanese(q[0])} lang="ja">{q[0]}<Volume2/></button>
    <p className="source-note">从这里看，上面的地方在哪一边？按上北下南选。点方位听发音。</p>
    <div className="rose" aria-label="八方" role="group">
      {winds.map(([kanji,reading],i)=><button key={kanji} lang="ja" aria-pressed={guess===i} data-win={guess===i&&win}
        onClick={()=>{if(!win)choose(i);speakJapanese(reading);}}>
        {kanji}<small>{reading}</small></button>)}
      <Compass aria-hidden/>
    </div>
    <p aria-live="polite" className="atlas-prose">{win?(help?'答案是「':'对，日语说「')+winds[index][0]+'（'+winds[index][1]+'）」。两地相距约 '+range(km)+'。':
      guess>=0?'你选了'+winds[guess][2]+'。对照地图再试一次。':''}</p>
    {win?<a href={link(b.id)} className="field-external">去看{b.name}<ArrowRight/></a>:<button onClick={()=>{hint(true);choose(index);speakJapanese(winds[index][1]);}} className="field-external">听答案</button>}
  </section>;
}

export function AskMonth({climate}:{climate:Normals}) {
  const [turn,advance]=useState(0);
  const [pick,select]=useState(-1);
  const [show,reveal]=useState(false);
  const q=questions[turn];
  const data=[climate.heat,climate.heat,climate.rain,climate.sun][turn];
  const target=turn%2?Math.min(...data):Math.max(...data);
  const correct=data[pick]===target;
  return <section className="ask-month">
    <div className="atlas-shelfmark"><h2>四季听问</h2>
      <button onClick={()=>{advance((turn+1)%4);select(-1);reveal(false);}}>下一问<ArrowRight/></button>
    </div>
    <button className="field-line" onClick={()=>speakJapanese(q[0])} lang="ja">{q[0]}<Volume2/></button>
    <button onClick={()=>reveal(!show)} aria-pressed={show} className="atlas-switch">看提示</button>
    {show&&<p className="source-note">{q[1]}。<br/>{q[2]}可以去「地方」查看十二个月的气候图。</p>}
    <div className="month-answers">
      {months.map(([n,k],i)=><button key={n} onClick={()=>{select(i);speakJapanese(k);}}
        lang="ja" aria-pressed={pick===i} data-win={pick===i&&correct}>{n}<small>{k}</small></button>)}
    </div>
    <p className="source-note" aria-live="polite">{pick>=0?(correct?'答对了。':'再试一次。')+months[pick][0]+'的'+measures[[0,0,1,2][turn]][2]+'是 '+(data[pick]/10).toFixed(1)+[' ℃',' ℃',' mm',' 小时'][turn]+'。':'按当地平年值作答。点月份听读音。'}</p>
  </section>;
}
