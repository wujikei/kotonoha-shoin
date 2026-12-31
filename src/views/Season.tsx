import { onlinePhoto } from '../lib/online';
import { useEffect, useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowUpRight, CalendarDays, Check, ChevronLeft, ChevronRight, Expand, MapPin, Volume2 } from 'lucide-react';
import { LandscapeCredit } from '../components/ui/SeasonalWindow';
import { Dialog } from '../components/ui/Dialog';
import { almanac, seasonLink, seasons, terms, useTokyoDay, type SeasonPage } from '../lib/saijiki';
import { speakJapanese } from '../lib/audio';
import '../styles/season.css';

type Day=ReturnType<typeof almanac>;
const format=(d:Date)=>d.getUTCMonth()+1+' 月 '+d.getUTCDate()+' 日';

function Datebook({day,close}:{day:Day;close:()=>void}) {
  const [selected,set]=useState(Math.floor(day.index/18));
  return <Dialog close={close} title="七十二候" className="season-directory">
    <div className="term-picker">
      <nav aria-label="四季">{seasons.map((name,i)=><button type="button" key={name} onClick={()=>set(i)}
        lang="ja" aria-pressed={i===selected}>{name}</button>)}</nav>
      {terms.slice(selected*6,selected*6+6).map((t,i)=><div key={t.name} lang="ja">
        <span><i style={{backgroundColor:t.hue}}/>{t.name}</span>
        {t.leaves.map((leaf,j)=>{
          const pos=day.position-day.index+selected*18+i*3+j;
          return <a key={leaf.name} href={seasonLink(pos)} aria-current={day.position===pos?'page':undefined} onClick={close}>{leaf.name}</a>;
        })}
      </div>)}
      <a className="text-link" href="#season" onClick={close}>回到今天 <ArrowUpRight/></a>
    </div>
  </Dialog>;
}

function Listen({leaf}:{leaf:SeasonPage}) {
  const [pick,choose]=useState('');
  const [show,reveal]=useState(false);
  const chosen=pick===leaf.answer;
  const done=show||chosen;
  const [before,after]=leaf.example.split(leaf.answer);
  const [answers]=useState(()=>{
    const options=[...leaf.options];
    options.splice(Math.floor(Math.random()*3),0,leaf.answer);
    return options;
  });
  return <div className="season-listen">
    <header><h2>听音补句</h2>
      <button onClick={()=>speakJapanese(leaf.example)}><Volume2/>听句子</button>
    </header>
    <p lang="ja">{before}<strong>{done?leaf.answer:'　　'}</strong>{after}</p>
    {done?<div className="season-solution" role="status">
      <span lang="ja">{leaf.reading}</span>
      <span>{chosen&&<Check/>}{leaf.meaning}</span>
    </div>:<>
      <div className="season-answers" lang="ja">{answers.map(option=><button key={option} onClick={()=>{
        choose(option);
        if(option!==leaf.answer)speakJapanese(leaf.example,{rate:.82});
      }} aria-pressed={pick===option}>{option}</button>)}</div>
      <div className="season-reveal"><span role="status">{pick?'再听一遍，注意空格处的读音。':''}</span>
        <button onClick={()=>reveal(true)}>看原句</button></div>
    </>}
    {done&&<button className="season-again" onClick={()=>{choose('');reveal(false);}}>再练一次</button>}
  </div>;
}

export default function Season({route}:{route:string[]}) {
  const day=almanac(useTokyoDay(),route);
  const {index,position,term,leaf,part,current,start,last}=day;
  const {photo}=leaf;
  const [panel,open]=useState<'index'|'photo'>();
  const close=()=>open(undefined);
  useEffect(()=>{
    document.title=leaf.name+' · 七十二候 · 言の葉書院';
    window.scrollTo({top:0,behavior:'instant'});
  },[leaf]);
  return <div className="content-rail season" style={{'--dyestuff':term.hue} as CSSProperties}>
    <header className="season-mast">
      <a href="#atlas"><ArrowLeft/>风土志</a>
      <span>七十二候</span>
      <a aria-current={position===current?'date':undefined} href="#season">今天</a>
      <button onClick={()=>open('index')}><CalendarDays/>全年目录</button>
    </header>
    <section className="season-sheet" key={leaf.name}>
      <header className="season-title">
        <span>{term.name} · {part}</span>
        <h1 lang="ja">{leaf.name}</h1>
        <span lang="ja">{leaf.kana}</span>
      </header>
      <figure>
        <button className="season-print" aria-label="看风景原图" onClick={()=>open('photo')}>
          <img src={onlinePhoto(photo.src)} alt={photo.title} fetchPriority="high"/>
          <span><Expand/></span>
        </button>
        <figcaption>
          <a className="landscape-where" href={'#atlas/'+photo.cid} lang="ja"><MapPin/>{photo.region}　{photo.city}<ArrowUpRight/></a>
          <LandscapeCredit photo={photo}/>
        </figcaption>
      </figure>
      <article>
        <div className="season-today">
          <span>{start.getUTCFullYear()} · {format(start)} — {format(last)}</span>
          <button lang="ja" onClick={()=>speakJapanese(term.kana)}><Volume2/>{term.kana}</button>
        </div>
        <div className="season-voice">
          <h2>{leaf.gloss}</h2>
          <button onClick={()=>speakJapanese(leaf.kana)} aria-label="听候名"><Volume2/></button>
        </div>
        <p className="season-note">{leaf.guide}</p>
        <Listen leaf={leaf}/>
      </article>
    </section>
    <nav className="season-turn" aria-label="翻候">
      <a href={seasonLink(position-1)}><ChevronLeft/>上一候</a>
      <span><i/>{term.color}<b>{index+1}</b> / 72</span>
      <a href={seasonLink(position+1)}>下一候<ChevronRight/></a>
    </nav>
    <div className="term-strip">
      {terms.map((t,i)=><a key={t.name} lang="ja" style={{'--dyestuff':t.hue} as CSSProperties}
        href={seasonLink(position-index+i*3)} aria-current={t===term?'step':undefined}>{t.name}</a>)}
    </div>
    <details className="season-details"><summary>日期、候名与照片</summary>
      <p>从立春起，每个节气分初、次、末三候。按太阳视黄经每 5° 的交点取日本标准日，标到下一候的前一天。候名与读法有异文。颜色为本版选色。</p>
      <p>传统物候并不预报当地天气。每一候配一处日本风景，共 72 地，覆盖 47 都道府县。画面和文字互相参照，不代表拍摄于该候。{photo.date&&'此图的记录日期：'+photo.date+'。'}</p>
      <a href="https://eco2.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FBCB7BDBDC6F3B8F5.html" target="_blank" rel="noreferrer">国立天文台 · 七十二候 <ArrowUpRight/></a>
    </details>
    {panel==='index'&&<Datebook day={day} close={close}/>}
    {panel==='photo'&&<Dialog title={photo.city} close={close} className="season-full">
      <figure><img src={onlinePhoto(photo.src)} alt={photo.title}/><LandscapeCredit photo={photo}/></figure>
    </Dialog>}
  </div>;
}
