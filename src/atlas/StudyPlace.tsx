import { useState } from 'react';
import { ArrowRight, Check, Plus, Volume2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { speakJapanese } from '../lib/audio';
import { currentRead, type Chapter, type Term } from './field';
import { travelLines } from './phrases';
import { AskMonth, Bearings, type CompassSheet } from './Orientation';
import type { Normals } from './Weather';
import { type City, type Gazetteer, useData } from './gazetteer';

export function Word({id,entry,example}:{id:string;entry:Term;example:[string,string]}) {
  const {profile,enqueueCardToFSRS}=useStudy();
  const [word,reading,meaning]=entry;
  const added=!!profile.fsrsCards[id];
  return <div className="place-word">
    <button aria-label={'听读：'+word} onClick={()=>speakJapanese(reading)} lang="ja"><Volume2/></button>
    <div><b lang="ja">{word}</b><span lang="ja">{reading}</span><small>{meaning}</small></div>
    <button onClick={()=>enqueueCardToFSRS(id,{word,reading,meaning,example:example[0],translation:example[1]})}
      disabled={added} aria-label={word+(added?'已加入复习':'加入复习')}>{added?<Check/>:<Plus/>}{added?'已收':'复习'}</button>
  </div>;
}

export function PlaceWord({db,city}:{db:Gazetteer;city:City}) {
  const loc=db.prefs[city.pref];
  const name=city.name.replace(' ','');
  const zh=city.zh||name;
  return <Word id={'atlas-'+city.id} entry={[name,currentRead(city),loc.zh+' · '+zh]}
    example={['ここは'+name+'です。','这里是'+zh+'。']}/>;
}

function Test({sample,options,label,reading,solved,match}:{sample:string;options:[string,string][];label:string;reading:string;solved:()=>void;match:boolean}) {
  const [pick,set]=useState('');
  const done=match;
  return <div className="atlas-question">
    <p>{label}</p>
    <div>{options.map(([key,text])=><button key={key} disabled={done} onClick={()=>{set(key);if(key===sample)solved();}}
      aria-pressed={pick===key} data-correct={done&&key===sample}>{text}{done&&key===sample&&<Check/>}</button>)}</div>
    <p aria-live="polite">{done?(pick===sample?'答对了。':'读作 ')+reading:pick?'再听一次，比较这几个词的发音。':''}</p>
  </div>;
}

function sampleScene(city:City,sheet:CompassSheet,climate:Normals){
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

export function StudyPlace({db,city,entry,sheet}:{db:Gazetteer;city:City;entry?:Chapter;sheet?:CompassSheet}) {
  const [matched,complete]=useState(false);
  const [revealed,reveal]=useState(false);
  const [translation,show]=useState(false);
  const {data}=useData<Record<string,Normals>>('weather/'+city.pref);
  const climate=data?.[city.id];
  const length=city.kana.length;
  const cost=(v:City)=>Math.abs(v.kana.length-length)+(v.name.at(-1)===city.name.at(-1)?0:2);
  const others=db.cities.filter(v=>v.pref===city.pref&&v.id!==city.id&&currentRead(v)!==currentRead(city)).sort((a,b)=>cost(a)-cost(b)).slice(0,2);
  const options=[...others,city].sort((a,b)=>a.id.localeCompare(b.id));
  const lesson=entry||(sheet&&climate?sampleScene(city,sheet,climate):null);
  const scene=lesson?.sentence;
  return <>
    <h2>先听地名</h2>
    <button className="place-call" onClick={()=>speakJapanese(currentRead(city),{rate:.88})}><Volume2/>慢速重听</button>
    <Test match={matched} solved={()=>complete(true)} label={'「'+city.name+'」的读法是？'} options={options.map(c=>[c.id,currentRead(c)])} sample={city.id} reading={currentRead(city)}/>
    {matched&&<PlaceWord db={db} city={city}/>}
    {!matched&&<button className="atlas-switch" onClick={()=>{complete(true);speakJapanese(currentRead(city));}}>看读音</button>}
    {lesson&&scene&&<>
      <section className="sentinel">
        <h2>在这里说一句</h2>
        <p className="local-sentence" lang="ja">{scene[0]}</p>
        <div className="atlas-tools">
          <button onClick={()=>speakJapanese(scene[0])}><Volume2/>听原句</button>
          <button onClick={()=>speakJapanese(scene[0],{rate:.76})}>慢放</button>
          <button aria-pressed={revealed} onClick={()=>reveal(!revealed)}>读音</button>
          <button aria-pressed={translation} onClick={()=>show(!translation)}>译文</button>
        </div>
        {revealed&&<p lang="ja">{scene[1]}</p>}
        {translation&&<p>{scene[2]}</p>}
        <p className="atlas-prose">{lesson.language}</p>
        {city.id===db.prefs[city.pref].capital&&<a className="atlas-switch" href={'#atlas/talk/'+city.id}>听完这句，试着接话 <ArrowRight/></a>}
        {lesson.words.map(item=><Word key={item[0]} id={'fudoki:'+item[0]+':'+item[1]} entry={item}
          example={scene[0].includes(item[0])?[scene[0],scene[2]]:[item[0],item[2]]}/>)}
      </section>
    </>}
    {sheet&&<Bearings db={db} sheet={sheet}/>}
    {climate&&<AskMonth climate={climate}/>}
    <a className="field-external" href="#fsrs">去单词复习 <ArrowRight/></a>
  </>;
}
