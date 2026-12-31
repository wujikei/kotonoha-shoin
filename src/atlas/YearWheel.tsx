import { useState } from 'react';
import { ChevronLeft, ChevronRight, Volume2 } from 'lucide-react';
import { speakJapanese } from '../lib/audio';
import { almanac,earliest,editionYear,entries,eraSounds } from './era';
import type { Era } from './gazetteer';

const sounds=eraSounds();
const years=Array.from({length:editionYear-earliest+1},(_,i)=>i+earliest);
const options=almanac.map(([, ,start],i)=>{
  const end=almanac[i+1]?.[2]??editionYear;
  return years.filter(y=>y>=start&&y<=end);
});

export function YearWheel({era}:{era:Era}){
  const initial=era==='kuni'?1912:era;
  const [year,setYear]=useState<number>(initial);
  const [index,setIndex]=useState(entries(initial).at(-1)!.index);
  const rows=entries(year);
  const pick=(n:number,i?:number)=>{
    const match=entries(n).at(-1);
    if(!match)return;
    setYear(n);
    setIndex(i??match.index);
  };
  return <section className="year-dial">
    <div className="atlas-shelfmark"><h2>读懂年号</h2><span>1873 — {editionYear}</span></div>
    <div className="nengo-controls">
      <button onClick={()=>pick(year-1)} aria-label="前一年" disabled={year===earliest}><ChevronLeft/></button>
      <label>公元<select aria-label="公元年份" value={year} onChange={e=>pick(+e.target.value)}>
        {years.map(y=><option key={y}>{y}</option>)}
      </select></label>
      <span>=</span>
      <div lang="ja"><select aria-label="日本年号" value={index} onChange={e=>pick(options[+e.target.value][0],+e.target.value)}>
        {almanac.map(([name],i)=><option key={name} value={i}>{name}</option>)}
      </select><select aria-label="年号年份" value={year} onChange={e=>pick(+e.target.value,index)}>
        {options[index].map(y=><option key={y} value={y}>{y===almanac[index][2]?'元':y-almanac[index][2]+1}年</option>)}
      </select></div>
      <button onClick={()=>pick(year+1)} aria-label="后一年" disabled={year===editionYear}><ChevronRight/></button>
    </div>
    <input type="range" aria-label="滑动查年号" min={earliest} max={editionYear} value={year} onChange={e=>pick(+e.target.value)}/>
    <div className="nengo-reading" aria-live="polite">{rows.map(({label,range})=><button key={label} lang="ja" onClick={()=>speakJapanese(label)}>
      <span>{label}<small>{sounds[label]}</small></span>{range&&<small>{range}</small>}<Volume2/>
    </button>)}</div>
    <p className="source-note">新年号的第一年读「元年・がんねん」。试试改元的年份：</p>
    <div className="era-ribbon">{almanac.slice(1).map(([, ,y])=><button key={y} aria-pressed={year===y} onClick={()=>pick(y)}>{y}</button>)}</div>
    <small className="source-note">日本从<a href="https://www.ndl.go.jp/koyomi/chapter1/s2.html" target="_blank" rel="noreferrer">明治六年</a>开始用公历。换算按改元生效日分段，原始文书中改元当天也可能仍用旧年号。</small>
  </section>;
}
