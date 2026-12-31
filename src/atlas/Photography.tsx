import { Landmark } from './Landmark';
import { snapshot } from '../lib/pocket';
import { Lens } from './Lens';
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Expand, MapPin } from 'lucide-react';
import { Dialog } from '../components/ui/Dialog';
import { spotLink, type City, type Gazetteer, type Plate, type Row, type Spot, useData } from './gazetteer';
import { credit, fronts, imagePath, neededVolume, includesTown, plateSpot, regional } from './field';

export function PlateCredit({name,detail}:{name:string;detail:Plate}) {
  return <span className="plate-credit">
    {detail.article?<a href={'https://ja.wikipedia.org/w/index.php?oldid='+detail.article} lang="ja" target="_blank" rel="noreferrer">{name}</a>:detail.subject?<a href={'https://www.wikidata.org/wiki/'+detail.subject} lang="ja" target="_blank" rel="noreferrer">{name}</a>:<span lang="ja">{name}</span>}
    {' · '}<a href={'https://commons.wikimedia.org/?curid='+detail.page} title={detail.title} target="_blank" rel="noreferrer">{detail.credit} / Wikimedia Commons</a>
    {' · '}<a href={detail.url} target="_blank" rel="noreferrer">{detail.license}</a>
  </span>;
}

export function PhotoCredit({photo}:{photo:Spot}) {
  const detail=photo.plate;
  if(detail)return <PlateCredit name={photo.name} detail={detail}/>;
  return <span className="plate-credit">
    <a href={credit(photo)} lang="ja" target="_blank" rel="noreferrer">{photo.name} © {photo.kind} / FIND/47</a>
    {' · '}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
  </span>;
}

function Viewer({db,images,index,close}:{db:Gazetteer;images:Spot[];index:number;close:()=>void}) {
  const [current,move]=useState(index);
  const n=images.length;
  const item=images[current];
  const town=db.byId.get(item.cid);
  const shift=(step:number)=>move(i=>(i+step+n)%n);
  return <Dialog className="fudoki-lightbox" title="日本风物摄影" close={close} tools={n>1?<div className="plate-turn">
    <button className="icon-button" aria-label="前一张" onClick={()=>shift(-1)}><ChevronLeft/></button>
    <span>{current+1} / {n}</span>
    <button className="icon-button" aria-label="后一张" onClick={()=>shift(1)}><ChevronRight/></button>
  </div>:undefined}>
    <Lens key={item.id} src={imagePath(item)} alt={item.name} turn={n>1?shift:undefined}/>
    <div className="plate-label">
      <div><PhotoCredit photo={item}/>
        <p>{item.detail}{item.date&&' · '+item.date.split(' ')[0]}{item.camera&&' · '+item.camera}</p>
      </div>
      <a href={spotLink(item)} lang="ja" onClick={close}><MapPin/>{town?.name}</a>
    </div>
  </Dialog>;
}

export function Photograph({db,photo,images,caption}:{db:Gazetteer;photo:Spot;images?:Spot[];caption?:string}) {
  const [open,show]=useState(false);
  const volume=neededVolume(photo);
  const missing=volume&&snapshot().packs.find(v=>v.key===volume);
  const town=db.byId.get(photo.cid);
  const lot=images?.length?images:[photo];
  return <figure className="field-photo">
    <button className="photo-mount" onClick={()=>show(true)} aria-label={(missing?'联网看原片：':'放大图版：')+photo.name}>
      {missing?<Landmark photo={photo} city={town?.name??photo.name}/>:
        <img src={imagePath(photo)} alt={photo.name} fetchPriority="high" decoding="async"/>}
      <span><Expand/>{missing&&'联网看原片'}{lot.length>1&&<small>{lot.length}</small>}</span>
    </button>
    {missing&&<a className="missing-plate" href="#vault/settings">当前显示地势 · 装入「{missing.title}」可离线看图</a>}
    <figcaption>{caption&&<b>{caption}</b>}<PhotoCredit photo={photo}/></figcaption>
    {open&&<Viewer db={db} images={lot} index={Math.max(0,lot.findIndex(s=>s.id===photo.id))} close={()=>show(false)}/>}
  </figure>;
}
export function LocalPhotograph({db,city,lead,pending}:{db:Gazetteer;city:City;lead?:string;pending?:boolean}) {
  const {data:images,failed}=useData<Row[]>('pictures/'+city.pref);
  const {data:plates,failed:noPlate}=useData<Record<string,Plate>>('plates/'+city.pref);
  const album=useMemo(()=>images?regional(images,'pictures',city,db):undefined,[images,city,db]);
  const entry=plates?.[city.id];
  const front=fronts[city.id];
  if(front) {
    const photo=plateSpot(front,city);
    const roll=[photo,...(album?.local??[])];
    if(entry&&entry.page!==front.page)roll.push(plateSpot(entry,city));
    return <Photograph db={db} photo={photo} images={roll}/>;
  }
  if(pending||(!album&&!failed)||(!entry&&!album?.local.length&&!plates&&!noPlate))return <div className="blank-mount" aria-hidden/>;
  const photo=album?.all.find(p=>p.id===lead)||album?.local[0]||(entry?plateSpot(entry,city):album?.all[0]);
  if(!photo)return null;
  const local=includesTown(db,city,photo.cid);
  const collection=photo.plate?[photo]:local?album?.local:album?.all;
  const caption=photo.plate?.article?'地方条目配图':photo.plate?'关联图版':!local?'同地区图版 · '+db.byId.get(photo.cid)?.name:undefined;
  return <Photograph db={db} photo={photo} images={collection} caption={caption}/>;
}
