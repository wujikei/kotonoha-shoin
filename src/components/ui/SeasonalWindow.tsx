import { ArrowRight, ArrowUpRight, MapPin } from 'lucide-react';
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
  const {photo}=leaf;
  return <section className="home-block landscape-window">
    <div className="block-title"><h2>日本风土志</h2><a className="text-link" href="#atlas">打开立体地图<ArrowUpRight/></a></div>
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
  </section>;
}
