import { hosted, shelf } from '../lib/online';
import { installed, photographPack } from '../lib/pocket';
import type { City, Gazetteer, Row, Spot, Topic, Plate } from './gazetteer';
import { unpack } from './gazetteer';
import photographs from './fronts.json';

export const fronts:Record<string,Plate>=photographs;

export type Pair=[string,string];
export type Term=[string,string,string];
export type Chapter={
  id:string; title:string; photo:string; aspect:number; lead:string; timeline:Pair[];
  people:Term[]; art:string;food:string;festival:string;now:string;
  words:Term[];sentence:Term;language:string;books:[string,string,number?][];sources:Pair[];
};
export type People=[string,string,string,string,string,number][];
export type LocalFacts={
  birthPage:string;foodPage:string;people:People;dishes:Pair[];
  heritage:[string,string,string,string][];towns:Record<string,(number|null)[]>;
};
export type Exhibit=[string,string,string,string,string,string,string];
export type Collections={season:Exhibit[];places:Record<string,Exhibit[]>};

export const topicName:Record<Topic,string>={
  venues:'街巷与去处',pictures:'摄影图版',sites:'史迹与建筑',old:'历史地名',rivers:'河川与水系',nature:'山峰与湖泊',stations:'铁路车站',
};
export function includesTown(db:Gazetteer,city:City,id:string) {
  return city.id===id||city.name.endsWith('市')&&city.pref===id.slice(0,2)&&db.byId.get(id)?.name.startsWith(city.name+' ');
}

export function distance(city:City,item:Spot) {
  const dx=(item.lng-city.lng)*Math.cos(city.lat*Math.PI/180);
  return Math.hypot(dx,item.lat-city.lat)*111.195;
}

export function regional(data:Row[],topic:Topic,city:City,db:Gazetteer) {
  const all=data.map(r=>unpack(topic,r)).sort((a,b)=>distance(city,a)-distance(city,b));
  const local=all.filter(x=>includesTown(db,city,x.cid));
  return {all,local};
}

export function relative(city:City,spot:Spot){
  const km=distance(city,spot);
  if(km<.12)return '地名点附近';
  const compass=['北','东北','东','东南','南','西南','西','西北'];
  const angle=Math.atan2((spot.lng-city.lng)*Math.cos(city.lat*Math.PI/180),spot.lat-city.lat);
  const dir=compass[(Math.round(angle*4/Math.PI)+8)%8];
  return dir+' · 约 '+(km<1?Math.round(km*1000)+' m':km.toFixed(km<10?1:0)+' km');
}

export function plateSpot(plate:Plate,city:City):Spot {
  const name=plate.label||city.name;
  return {...city,plate,id:'c'+plate.page,cid:city.id,topic:'pictures',name,
    kana:'',kind:plate.credit,detail:plate.title};
}

const builtIn=(s:Spot)=>s.plate&&fronts[s.cid]?.page===s.plate.page;

export function neededVolume(s:Spot) {
  if(builtIn(s))return;
  const pack=photographPack(s.id,s.cid,!!s.plate);
  return pack&&!installed(pack)?pack:undefined;
}

export function imagePath(s:Spot) {
  if(hosted&&s.plate&&!builtIn(s))return s.plate.source;
  if (neededVolume(s)) return s.plate?s.plate.source:'https://raw.githubusercontent.com/code4fukui/find47/main/photo/'+s.id+'.jpg';
  return s.plate?(builtIn(s)?'/atlas/fronts/':'/atlas/album/')+s.plate.name:shelf('views')+'/atlas/photo/'+s.id+'.'+(s.format||'jpg');
}
export const credit=(s:Spot)=>s.plate?'https://commons.wikimedia.org/?curid='+s.plate.page:'https://find47.jp/ja/i/'+s.kana;
export const mapsLink=(s:Spot|City)=>'https://maps.gsi.go.jp/#14/'+s.lat+'/'+s.lng+'/';
export const currentRead=(city:City)=>city.kana.replaceAll(' ','');
export const anchors:Record<string,string>={
  '07546':'双叶站所在的町中心','47381':'竹富岛聚落','46303':'竹岛','46304':'中之岛',
};
