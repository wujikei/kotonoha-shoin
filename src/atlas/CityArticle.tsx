import { Landscape } from './Landscape';
import { YearWheel } from './YearWheel';
import { LocalDirectory, LocalList, LocalText, LocalYears, type Records } from './LocalArchive';
import { Postcard } from './Postcard';
import { Aerial } from './Aerial';
import { type CSSProperties, useMemo } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, Check, Volume2 } from 'lucide-react';
import { bookById, fieldPage } from '../data/library';
import { useStudy } from '../context/StudyContext';
import { speakJapanese } from '../lib/audio';
import { link, nearest, region, useData, type City, type Gazetteer, type Layer, type Spot, type Era } from './gazetteer';
import { currentRead, includesTown, mapsLink, type Chapter, type LocalFacts, type Pair } from './field';
import { FocusCard, LocalPoints } from './Places';
import { LocalPhotograph } from './Photography';
import { CityLinks } from './AtlasIndex';
import { FormerNames, People, Timeline } from './Chronicle';
import { CulturalShelves, LocalPeople } from './CulturalShelves';
import { encounters, voiceLink } from './encounters';
import { StudyPlace } from './StudyPlace';
import { Weather } from './Weather';
import { LocationLines, type CompassSheet } from './Orientation';
import { AtCrossroads } from './RoadJournal';
import { TrailsHere } from './Walks';
import { Transect } from './Transect';

const chapters=[['','地方'],['period','沿革'],['people','人物'],['culture','风物'],['learn','日语']];
const shelves=[['culture','小志'],['products','食与器'],['festivals','祭与迹'],['arts','屏幕与展馆']];
const pos=(n:number,tail:string)=>Math.abs(n).toFixed(3)+'°'+tail;
function Gazette({city,area,office}:{city:City;area?:LocalFacts;office?:Pair}) {
  const facts=area?.towns[city.id];
  return <section className="gazette">
    <h2>山川与聚落</h2>
    <div className="atlas-shelfmark">
      <a href={mapsLink(city)} rel="noreferrer" target="_blank">{pos(city.lat,'N')}　{pos(city.lng,'E')} <ArrowUpRight/></a>
      <span>{city.name.split(' ').at(-1)?.at(-1)==='区'?'区':'市町村'}代码 {city.id}</span>
    </div>
    <Transect city={city}/>
    <Aerial anchor={city}/>
    {facts&&<><dl className="local-figures">
      {facts[1]!=null&&<div><dt>登记人口</dt><dd>{facts[1].toLocaleString('zh-CN')} 人</dd></div>}
      {facts[2]!=null&&<div><dt>总面积</dt><dd>{facts[2].toLocaleString('zh-CN')} km²</dd></div>}
      {facts[2]&&facts[3]!=null?<div><dt>可居住地占比</dt><dd>{(100*facts[3]/facts[2]).toFixed(1)}%</dd></div>:null}
    </dl>
    <p className="source-note">人口与面积据<a href="https://www.e-stat.go.jp/stat-search/files?layout=datalist&lid=000001484933" rel="noreferrer" target="_blank">总务省统计局</a> 2024 年数据。可居住地指扣除林野与主要湖沼后的面积。</p></>}
    <div className="map-resource">
      {office&&<a href={office[0]} target="_blank" rel="noreferrer">当地官网<ArrowUpRight/></a>}
      <a href={link(city.id,'nature')}>看山水<ArrowRight/></a>
      <a href={link(city.id,'rivers')}>沿河走<ArrowRight/></a>
      <a href={link(city.id,'stations')}>找车站<ArrowRight/></a>
    </div>
  </section>;
}

function Scope({entry,city,db}:{entry:Chapter;city:City;db:Gazetteer}) {
  if(entry.id===city.id)return null;
  return <div className="region-label">地方延读 · <a href={link(entry.id)} lang="ja">{db.byId.get(entry.id)?.name}<ArrowRight/></a></div>;
}

function Shelf({chapter}:{chapter:Chapter}) {
  const {books}=chapter;
  if(!books.length)return null;
  return <section><h2>读到此地</h2><div className="feature-list">
    {books.map(([id,focus,page])=>{
      const book=bookById(id);
      return book?<a key={id+String(page)} href={fieldPage(book,chapter.id,page)}>
        <span><b lang="ja">{book.title}</b><small>{page?'第 '+page+' 页 · ':''}{focus}</small></span><ArrowRight/>
      </a>:null;
    })}
  </div></section>;
}

function References({entry}:{entry?:Chapter}) {
  return entry?<details className="atlas-references">
    <summary>本篇参阅</summary>
    {entry.sources.map(([name,url])=><a key={url} href={url} target="_blank" rel="noreferrer">{name}<ArrowUpRight/></a>)}
  </details>:null;
}

function LocalVoice({city}:{city:City}) {
  const lesson=encounters[city.id];
  return lesson?<a className="atlas-switch" href={voiceLink(undefined,city.id)}>同一句话　{lesson.title} <ArrowRight/></a>:null;
}

function ChapterText({label,text}:{label:string;text:string}) {
  return <section><h2>{label}</h2><p className="atlas-prose">{text}</p></section>;
}

export function CityArticle({group,db,city,spot,layer,era,page='',detail,cover,changeCover,search,backlink}:{backlink?:string;search:()=>void;group?:string;cover:boolean;changeCover:()=>void;page?:string;detail?:string;db:Gazetteer;city:City;spot?:Spot;layer:Layer;era:Era}) {
  const {profile,toggleAtlasPin}=useStudy();
  const {data:source,failed:noSource,retry:retrySource}=useData<Records>('local/'+city.id);
  const {data:area}=useData<LocalFacts>('culture/'+city.pref);
  const {data:regions}=useData<Record<string,CompassSheet>>('context/'+city.pref);
  const sheet=regions?.[city.id];
  const {data:offices}=useData<Record<string,Pair>>('offices/'+city.pref);
  const {data:field,failed,retry}=useData<Record<string,Chapter>>('field/'+city.pref);
  const pref=db.prefs[city.pref];
  const pinned=profile.atlasPins.includes(city.id);
  const wards=useMemo(()=>db.cities.filter(c=>c!==city&&includesTown(db,city,c.id)).map(c=>c.id),[city,db]);
  const chapter=useMemo(()=>{
    if (!field)return;
    const parent=city.name.includes(' ')&&db.cities.find(c=>c.pref===city.pref&&c.name===city.name.split(' ')[0]);
    const nearestEntry=nearest(db,city.x,city.y,db.cities.length,city.id).find(c=>c.pref===city.pref&&field[c.id]);
    return field[city.id]||(parent?field[parent.id]:null)||(nearestEntry?field[nearestEntry.id]:undefined);
  },[db,city,field]);
  const lead=chapter?.id===city.id?chapter:undefined;
  const neighbors=nearest(db,city.x,city.y,10,city.id).filter(c=>!wards.includes(c.id)).slice(0,5);
  const nearby=neighbors.length?neighbors:nearest(db,city.x,city.y,4,city.id);
  const office=offices?.[city.id];
  const topic=layer==='places'||layer==='period'?null:layer;
  const section=page==='letter'?4:layer==='period'||page==='history'?1:shelves.some(([id])=>id===page)?3:Math.max(0,chapters.findIndex(([id])=>id===page));
  const town=link(city.id);
  const shelf=page||'culture';
  const focused=layer==='places'&&/^s\d+$/.test(detail??'')&&[1,2,3].includes(section);
  const hit=focused?Number(detail!.slice(1)):-1;
  const years=source&&<LocalYears key={hit} data={source} index={hit} era={era}/>;
  const residents=<>{source&&<LocalList key={hit} data={source} index={hit} topic="people"/>}<LocalPeople db={db} wards={wards} city={city}/></>;
  return <>
    {spot&&<FocusCard key={spot.id} city={city} spot={spot} db={db} group={group}/>}
    <header className="atlas-pad town-heading">
      <div className="atlas-shelfmark">
        <a className="region-title" href={link()}><ArrowLeft/>全国</a>
        <span>{city.pref!=='01'&&region(city.pref)+' ・ '}<span lang="ja">{pref.name}</span></span>
        <button className="town-pin icon-button" onClick={()=>toggleAtlasPin(city.id)} aria-label={pinned?'取消收藏此地':'收藏此地'} aria-pressed={pinned}>
          <Bookmark fill={pinned?'currentColor':'none'}/>{pinned&&<Check/>}
        </button>
      </div>
      <h1 lang="ja">{city.name}</h1>
      <button type="button" className="place-call" lang="ja" onClick={()=>speakJapanese(currentRead(city))}>{section===4?'听地名':city.kana}<Volume2/></button>
    </header>
    <nav className="town-tabs" aria-label="地方志章节">
      {chapters.map(([key,text],i)=><a key={text} href={i===1?link(city.id,'period',layer==='period'?era:1920):key?town+'/'+key:town}
        aria-current={section===i?'page':undefined}>{text}</a>)}
    </nav>
    {failed&&<button className="more-fields" onClick={retry}>地方志未能读入，重试</button>}
    {noSource&&<button className="more-fields" onClick={retrySource}>当地史料未能载入，重试</button>}
    {(focused||backlink)&&<nav className="atlas-pad archive-return">
      {backlink?<a href={backlink}><ArrowLeft/>返回分布图</a>:<button onClick={search}><ArrowLeft/>人物风物检索</button>}
      {focused&&<a href={page==='history'?link(city.id,'period',era):town+'/'+page}>看全部条目 <ArrowRight/></a>}
    </nav>}
    <div className="town-body" key={section} style={{'--plate-aspect':lead?.aspect} as CSSProperties}>
      {section===0&&<>
        {topic&&<div className="atlas-pad"><LocalPoints key={topic} city={city} db={db} topic={topic} active={spot} group={group}/></div>}
        <LocalPhotograph db={db} city={city} lead={lead?.photo} pending={!field&&!failed}/>
        <div className="atlas-pad">
          {lead&&<ChapterText label={lead.title} text={lead.lead}/>}
          {!lead&&office?.[1]&&<section><h2>地方用语</h2><p className="local-quote" lang="ja">{office[1]}</p><small className="source-note">市町村名录所录的地方宣传语</small></section>}
          {!lead&&source&&<LocalText data={source}/>}
          <TrailsHere city={city}/>
          <AtCrossroads city={city}/>
          {sheet&&<LocationLines db={db} city={city} sheet={sheet}/>}
          {!lead&&<FormerNames db={db} city={city}/>}
          <Gazette city={city} area={area} office={office}/>
          <Landscape db={db} city={city} active={cover} change={changeCover}/>
          <Weather city={city}/>
          {lead&&source&&<LocalText data={source}/>}
          {chapter&&<>
            <Scope entry={chapter} db={db} city={city}/>
            {!lead&&<ChapterText label={chapter.title} text={chapter.lead}/>}
            <ChapterText label="换个角度看今天" text={chapter.now}/>
            <LocalVoice city={city}/>
            <Shelf chapter={chapter}/>
          </>}
          {wards.length>0&&<details className="atlas-references"><summary>市内的 {wards.length} 个区</summary><CityLinks db={db} list={wards.map(k=>db.byId.get(k)!)}/></details>}
          <h2>往附近走</h2><CityLinks list={nearby} db={db}/>
        </div>
      </>}
      {section===1&&<div className="atlas-pad">
        {focused&&years}
        <FormerNames db={db} city={city} era={layer==='period'?era:undefined}/>
        {lead&&<Timeline entry={lead}/>}
        <YearWheel key={era} era={era}/>
        {!focused&&years}
        {chapter&&!lead&&<><Scope entry={chapter} db={db} city={city}/><Timeline entry={chapter}/></>}
        <div className="map-resource"><a href={link(city.id,'old')}>找旧地名 <ArrowRight/></a><a href={link(city.id,'sites')}>看古迹 <ArrowRight/></a></div>
      </div>}
      {section===2&&<div className="atlas-pad">
        {(!lead||focused)&&residents}
        {chapter&&<><Scope entry={chapter} db={db} city={city}/>
          {chapter.people.map(([name,kana,bio])=><section key={name}>
            <h2 lang="ja">{name}<small>{kana}</small></h2><p className="atlas-prose">{bio}</p>
          </section>)}
          <Shelf chapter={chapter}/>
        </>}
        {lead&&!focused&&residents}
        {area&&<><h2 lang="ja" className="region-label">{pref.name} · 人物索引</h2><People area={area}/></>}
      </div>}
      {section===3&&<>
        <nav className="shelf-links" aria-label="风物分类">
          {shelves.map(([id,text])=><a key={id} href={town+'/'+id} aria-current={shelf===id?'page':undefined}>{text}</a>)}
        </nav>
        {shelf==='culture'&&<>
        <LocalPhotograph db={db} city={city} lead={lead?.photo} pending={!field&&!failed}/>
          <div className="atlas-pad">
            {source&&<LocalDirectory data={source} city={city}/>}
            {chapter&&<><Scope entry={chapter} db={db} city={city}/>
              <ChapterText label="手艺与文艺" text={chapter.art}/>
              <ChapterText label="风土的滋味" text={chapter.food}/>
              <ChapterText label="祭礼与庆典" text={chapter.festival}/>
              <ChapterText label="换个角度看今天" text={chapter.now}/>
              <LocalVoice city={city}/>
            </>}
            <div className="map-resource"><a href={town+'/products'}>看乡土料理与手工艺 <ArrowRight/></a><a href={town+'/arts'}>去动画巡礼 <ArrowRight/></a></div>
          </div>
        </>}
        {shelf!=='culture'&&<div className="atlas-pad" key={shelf}>
          {source&&<LocalList key={hit} data={source} index={hit} topic={shelf==='arts'?'works':shelf==='products'?'produce':'festivals'}/>}
          {area&&<CulturalShelves db={db} area={area} city={city} wards={wards} page={shelf}/>}</div>}
      </>}
      {section===4&&<>
        <nav className="shelf-links" aria-label="地方日语练习">
          <a href={town+'/learn'} aria-current={page!=='letter'?'page':undefined}>听读与问答</a>
          <a href={town+'/letter'} aria-current={page==='letter'?'page':undefined}>写明信片</a>
        </nav>
        {page==='letter'?<Postcard key={detail} city={city} wards={wards} target={detail}/>:<div className="atlas-pad">
        <LocalVoice city={city}/>
        <StudyPlace db={db} city={city} entry={lead} sheet={sheet}/>
        {chapter&&!lead&&<><Scope entry={chapter} db={db} city={city}/><p className="local-sentence" lang="ja">{chapter.sentence[0]}</p><p>{chapter.sentence[2]}</p><p className="atlas-prose">{chapter.language}</p><a className="field-external" href={link(chapter.id)}>去读这篇地方志 <ArrowRight/></a></>}
      </div>}
      </>}
      {page!=='letter'&&(section!==3||shelf==='culture')&&<div className="atlas-pad"><References entry={chapter}/></div>}
    </div>
  </>;
}
