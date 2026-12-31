import { useState } from 'react';
import { Volume2 } from 'lucide-react';
import { speakJapanese } from '../lib/audio';
import { months, measures } from './phrases';
import { useData, type City } from './gazetteer';

export type Normals={mesh:string;heat:number[];rain:number[];sun:number[];snow:number|null};
const units=['℃','mm','h','cm'];

function Cycle({series}:{series:Normals}) {
  const [month,select]=useState(()=>Number(new Intl.DateTimeFormat('en-US',{month:'numeric',timeZone:'Asia/Tokyo'}).format(new Date()))-1);
  const [name,kana,traditional]=months[month];
  const values=[series.heat[month]/10,series.rain[month]/10,series.sun[month]/10];
  const crest=Math.max(2000,...series.rain);
  const high=Math.max(...series.heat);
  const low=Math.min(...series.heat);
  const heatY=(n:number)=>13+72*(high-n)/Math.max(high-low,100);
  const path=series.heat.map((t,i)=>((i+.5)*24)+','+heatY(t)).join(' ');
  return <section className="weather-cycle">
    <div className="atlas-shelfmark"><h2>十二个月</h2>
      <button className="place-call" onClick={()=>speakJapanese(kana)} lang="ja">{name}　{kana}<Volume2/></button>
    </div>
    <div className="climate-keys">
      <span>月均气温</span><span>月降水量</span><small lang="ja">旧历月名 · {traditional}</small>
    </div>
    <div className="climate-rhythm" role="group" aria-label="切换月份，查看气温和降水">
      <svg viewBox="0 0 288 100" preserveAspectRatio="none" aria-hidden>
        <polyline fill="none" stroke="var(--accent-primary)" strokeWidth="1.75" points={path}/>
        {series.heat.map((t,i)=><circle key={i} cx={(i+.5)*24} cy={heatY(t)} r={month===i?3.6:2}
          fill={month===i?'var(--accent-primary)':'var(--bg-canvas)'} stroke="var(--accent-primary)" strokeWidth="1.5"/>)}
      </svg>
      {series.rain.map((r,i)=><button key={i} type="button" aria-label={months[i][0]+'的气候'} aria-pressed={i===month}
        onClick={()=>select(i)} onKeyDown={e=>{
          if(!['ArrowRight','ArrowLeft'].includes(e.key))return;
          e.preventDefault();
          const j=(i+(e.key==='ArrowRight'?1:11))%12;
          select(j);e.currentTarget.parentElement!.querySelectorAll('button')[j].focus();
        }}>
        <i style={{height:Math.max(.4,88*r/crest)+'%'}}/><span>{i+1}</span>
      </button>)}
    </div>
    <dl className="climate-stats" aria-live="polite">{values.map((n,i)=><div key={i}>
      <dt><button aria-label={'听读：'+measures[i][0]} lang="ja" onClick={()=>speakJapanese(measures[i][1])}>{measures[i][0]}<Volume2/></button></dt>
      <dd>{n.toFixed(1)} <span>{units[i]}</span></dd>
    </div>)}</dl>
    <p className="source-note">{series.snow!==null&&'年最大积雪深度的平年值约 '+series.snow+' cm。'}
      据<a href="https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-G02-v3_0.html" target="_blank" rel="noreferrer">日本气象厅、国土交通省</a> 1991—2020 年资料，按地名点所在约 1 km 网格估计。两条刻度独立，点月份读数。</p>
  </section>;
}

export function Weather({city}:{city:City}){
  const {data}=useData<Record<string,Normals>>('weather/'+city.pref);
  return data?.[city.id]?<Cycle series={data[city.id]}/>:null;
}
