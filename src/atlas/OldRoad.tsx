import { ArrowLeft, ArrowRight, BookOpen, ChevronLeft, ChevronRight, Expand, MapPin, Volume2 } from 'lucide-react';
import { bookById, fieldPage } from '../data/library';
import { speakJapanese } from '../lib/audio';
import { currentRead } from './field';
import { folioLink, itinerary } from './folio';
import { link, type City, type Gazetteer } from './gazetteer';
import './folio.css';

const book=bookById('hosomichi')!;
const print='/books/fig61619_02.png';

export function OldRoad({db,city}:{db:Gazetteer;city:City}) {
  const i=itinerary.findIndex(([id])=>id===city.id);
  const [,place,x,y,page,caption]=itinerary[i];
  return <div className="book-journey">
    <div className="atlas-pad">
      <div className="atlas-shelfmark"><a href="#atlas/trail/basho"><ArrowLeft/>跟芭蕉走东北</a><span>书末行程图 · 元禄二年</span></div>
      <h1 lang="ja">おくのほそ道</h1>
      <div className="folio-ruler">
        <button disabled={!i} onClick={()=>{window.location.hash=folioLink(itinerary[i-1][0]);}} aria-label="前一处"><ChevronLeft/></button>
        <select value={city.id} aria-label="切换行程图地点" onChange={e=>{window.location.hash=folioLink(e.target.value);}} lang="ja">
          {itinerary.map(([id,name],n)=><option key={id} value={id}>{n+1}　{name}</option>)}
        </select>
        <button disabled={i===itinerary.length-1} onClick={()=>{window.location.hash=folioLink(itinerary[i+1][0]);}} aria-label="后一处"><ChevronRight/></button>
      </div>
    </div>
    <a className="road-window" href={print} target="_blank" rel="noreferrer" aria-label="打开完整行程图">
      <img src={print} alt={'おくのほそ道行程圖・'+place} draggable={false} style={{transform:'translate('+(-x/12.64)+'%,'+(-y/7.22)+'%)'}}/>
      <span className="road-circle" aria-hidden/>
      <span className="road-full"><Expand/>全图</span>
    </a>
    <div className="atlas-pad">
      <div className="atlas-shelfmark">
        <span>图上第 {i+1} 处 / 选读 {itinerary.length} 处</span>
        <a href={fieldPage(book,city.id,page,'folio')}><BookOpen/>原文第 {page} 页</a>
      </div>
      <h2 lang="ja"><a href={link(city.id)}><MapPin/>{city.name}<ArrowRight/></a></h2>
      <button lang="ja" className="place-call" onClick={()=>speakJapanese(currentRead(city))}>{city.kana}<Volume2/></button>
      <p className="atlas-prose">{caption}</p>
      <p className="source-note">图中日期据《曾良随行日记》，用旧历。红圈标出图版局部，地图对照的是今天的市区町村。虚线连选读地点，不复原实际足迹。</p>
      <details className="atlas-references">
        <summary>图版与地名对照</summary>
        <a href="https://www.aozora.gr.jp/cards/002240/card61619.html" target="_blank" rel="noreferrer">青空文库 · 杉浦正一郎校注本</a>
        <a href="https://www.city.koto.lg.jp/103020/bunkasports/bunka/bunkazaisiseki/shiseki/16022.html" target="_blank" rel="noreferrer">江东区 · 采荼庵旧址</a>
        <a href="https://www.inishie.tochigi.jp/detail.html?course_id=5&id=0" target="_blank" rel="noreferrer">栃木县 · 名胜与歌枕</a>
        <a href="https://www.city.tagajo.miyagi.jp/bunkazai/shiseki/bunkazai/shitebunkazai/kunishite/fukechi.html" target="_blank" rel="noreferrer">多贺城市 · 奥之细道的风景地</a>
        <a href="https://www.kanazawa-kankoukyoukai.or.jp/article/detail_515.html" target="_blank" rel="noreferrer">金泽观光协会 · 芭蕉在金泽</a>
      </details>
      <a className="atlas-switch" href={link(city.id)}>现在的{db.prefs[city.pref].name} · {city.name}<ArrowRight/></a>
    </div>
  </div>;
}
