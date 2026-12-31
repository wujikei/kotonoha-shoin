import calls from '../../data/calls.json';
import { speakJapanese } from '../../lib/audio';
import { ArrowRight, ArrowUpRight, MapPin, Volume2 } from 'lucide-react';
import { almanac, type SeasonPage } from '../../lib/saijiki';
import '../../styles/season-window.css';

export function LandscapeCredit({photo}:{photo:SeasonPage['photo']}) {
  return <div className="landscape-credit">
    <a href={'https://find47.jp/ja/i/'+photo.key} target="_blank" rel="noreferrer" lang="ja">
      {photo.title} © {photo.artist} / FIND/47
    </a><a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
  </div>;
}

export function SeasonalWindow({today}:{today:number}) {
  const {term,leaf,part}=almanac(today);
  const date=new Date(today*86400000);
  const {photo}=leaf;
  const [id,city,phrase]=calls[photo.cid.slice(0,2) as keyof typeof calls];
  return <section className="home-block landscape-window">
    <div className="block-title"><h2>日本风土志</h2><a href="#atlas/day" className="window-day">风土日历<span>　{date.getUTCMonth()+1} 月 {date.getUTCDate()} 日</span><ArrowRight/></a><a className="text-link" href="#atlas">打开立体地图<ArrowUpRight/></a></div>
    <div className="landscape-window-grid">
      <a className="print-window" href={'#atlas/'+photo.cid+'/pictures/'+photo.pid}>
        <img loading="lazy" decoding="async" src={photo.src} alt={photo.title}/>
      </a>
      <div>
        <a className="day-stamp" href="#season">
          <span><i style={{backgroundColor:term.hue}}/>七十二候　/　{term.name} · {part}</span>
          <h3 lang="ja">{leaf.name}</h3>
          <span lang="ja">{leaf.kana}</span>
          <p>{leaf.gloss}</p>
          <span>听今天的日语 <ArrowRight/></span>
        </a>
        <a className="landscape-where" href={'#atlas/'+photo.cid} lang="ja"><MapPin/>{photo.region}　{photo.city}<ArrowUpRight/></a>
      </div>
    </div>
    <LandscapeCredit photo={photo}/>
    <div className="seasonal-talk">
      <a href="#atlas/talk">一城一答　<span lang="ja">{city}</span></a>
      <button lang="ja" onClick={()=>speakJapanese(phrase)}><Volume2/>{phrase}</button>
      <a className="text-link" href={'#atlas/talk/'+id}>试着接话 <ArrowRight/></a>
    </div>
  </section>;
}
