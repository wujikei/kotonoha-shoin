import { normalize } from './lookup';
import { atlasTables } from '../lib/atlasTables';
import { boundEdition, textIndex, unpackIndex } from '../lib/textIndex';
import { useEffect, useState } from 'react';
import { xy, type Place } from './space';

export type City = Place & {
  id:string; pref:string; kana:string; zh:string; latin:string; rank:number;
  x:number; y:number; label:string;
};
export type Prefecture = { id:string; name:string; kana:string; zh:string; latin:string; capital:string; url:string };
export type Gazetteer = { cities:City[]; byId:Map<string,City>; prefs: Record<string,Prefecture> };
type RawLocations = {
  places:[string,string,string,string,string,number,number,number][];
  prefs:[string,string,string,string,string,string][];
};

export const regions = [
  ['北海道',1,1],['东北',2,7],['关东',8,14],['中部',15,23],
  ['近畿',24,30],['中国地方',31,35],['四国',36,39],['九州・冲绳',40,47],
] as const;
export const region = (id:string)=>regions.find(([,l,h])=>+id>=l&&+id<=h)![0];

export function gazetteer(data:RawLocations): Gazetteer {
  const cities = data.places.map(([id,name,kana,zh,latin,lng,lat,rank])=>{
    const [x,y]=xy(lng,lat);
    const label=name.includes(' ') ? name.split(' ')[1] : name.replace(/市$/,'');
    return {id,name,kana,zh,latin,lng,lat,rank,x,y,pref:id.slice(0,2),label};
  });
  const prefs=Object.fromEntries(data.prefs.map(([name,kana,zh,latin,capital,url])=>{
    const id=capital.slice(0,2);
    return [id,{id,name,kana,zh,latin,capital,url}];
  }));
  return {cities,byId:new Map(cities.map(c=>[c.id,c])),prefs};
}

export { normalize };

export function searchCity(db:Gazetteer,query:string) {
  const q=normalize(query);
  if (!q) return [];
  const matches: [number,City][]=[];
  for(const c of db.cities) {
    const p=db.prefs[c.pref];
    const names=[c.name,c.kana,c.latin,c.zh,c.id,c.label];
    const keys=names.map(normalize);
    const area=[p.name,p.kana,p.latin,p.zh,p.name.replace(/[府県都]$/,''),p.zh.replace(/[府县都]$/,'')];
    const score=keys.includes(q) ? 0 : keys.some(k=>k.startsWith(q)) ? 1 :
      keys.some(k=>k.includes(q)) ? 2 :
      area.some(k=>normalize(k).startsWith(q)) ? 3 :
      [p.name+c.name,p.zh+(c.zh||c.name),p.kana+c.kana,p.latin+c.latin].some(k=>normalize(k).includes(q)) ? 4 : 5;
    if(score<5) matches.push([score,c]);
  }
  return matches.sort((a,b)=>a[0]-b[0]).map(([,c])=>c);
}

export const layers={
  places:'地名',venues:'街巷',nature:'山湖',rivers:'河川',stations:'铁道',pictures:'摄影',
  sites:'古迹',old:'旧地名',period:'区划沿革',
} as const;
export type Layer=keyof typeof layers;
export type Topic=Exclude<Layer,'places'|'period'>;
export const years=['kuni',1920,1950,1980,2000,2026] as const;
export type Era=typeof years[number];
export const eraTitle=(year:Era)=>year==='kuni'?'旧国':String(year);
export type LegacyIndex={names:Record<string,[string,string,string]>;towns:Record<string,[string,string]>};
export type Row=[string,string,number,number,string,string,string,string,number,string?,string?,string?];
export type Plate={page:string;source:string;article?:string;title:string;label:string;subject:string;name:string;credit:string;url:string;license:string};
export type Spot=Place & {plate?:Plate;x:number;y:number;id:string;cid:string;topic:Topic;kind:string;kana:string;detail:string;rank:number;date?:string;camera?:string;format?:string};

export function unpack(topic:Topic,[id,name,lng,lat,cid,kind,kana,detail,rank,date,camera,format]:Row):Spot {
  const [x,y]=xy(lng,lat);
  return {topic,id,name,lng,lat,cid,kind,kana,detail,rank,date,camera,format,x,y};
}

export type StationStop = [id:string, cid:string, kana:string, operator:string, lng:number, lat:number];
export type StationNames = Record<string,StationStop[]>;
export const firstStations = ['日本橋','木幡','神戸','青海','府中','八幡','神代','桂川','大山寺','柏原','小倉','別府','穴太'];

export function compareRoute(data:StationNames,code?:string) {
  const name=(code&&Object.keys(data).find(n=>data[n].some(s=>s[0]===code)))||firstStations[0];
  return data[name].map(([id,cid,kana,op,x,y])=>unpack('stations',[id,name,x,y,cid,'',kana,op,0]));
}

export function link(city?:string,layer:Layer='places',detail?:string|number) {
  return '#atlas'+(city?'/'+city:layer!=='places'?'/all':'')+
    (layer==='places'?'':'/'+layer+(detail?'/'+detail:''));
}
export function spotLink(spot:Spot){return spot.plate?link(spot.cid):link(spot.cid,spot.topic,spot.id);}

export async function getData<T>(file:string,signal?:AbortSignal,priority:RequestPriority='auto'):Promise<T> {
  if (file.startsWith('venue-cells/') && boundEdition) {
    // These cells exist only in the Pages build. Failure falls back to the complete prefecture.
    return unpackIndex<T>(await fetch('/atlas/'+file+'.idx',{signal,priority}));
  }
  if (atlasTables.includes(file.split('/',1)[0])) {
    return textIndex<T>('/atlas/'+file,undefined,signal,priority);
  }
  const req=await fetch('/atlas/'+file+'.json',{signal,priority});
  if (!req.ok) throw Error(file);
  return req.json();
}

export function useData<T>(file:string) {
  const [attempt,again]=useState(0);
  const [state,update]=useState<{file:string;value?:T;failed?:boolean}>();
  useEffect(()=>{
    if (!file) return;
    const abort=new AbortController();
    getData<T>(file,abort.signal).then(value=>{
      if (!abort.signal.aborted) update({file,value});
    }).catch(()=>{if(!abort.signal.aborted) update({file,failed:true});});
    return ()=>abort.abort();
  },[file,attempt]);
  return {data:state?.file===file?state?.value:undefined,failed:state?.file===file&&state?.failed,retry:()=>{update(undefined);again(n=>n+1);}};
}

export type { RawLocations };

export function nearest(db:Gazetteer,x:number,y:number,count:number,exclude?:string) {
  const d=(c:City)=>(c.x-x)**2+(c.y-y)**2;
  return db.cities.filter(c=>c.id!==exclude).sort((a,b)=>d(a)-d(b)).slice(0,count);
}
