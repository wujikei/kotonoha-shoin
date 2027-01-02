import meta from '../data/relations.json';
import { textIndex } from '../lib/textIndex';
import type { Definition } from '../lib/lookup';
import type { Seed } from '../types';

export type Pathway = [kind:number,...tokens:number[]];
type Sense = [gloss:string,...groups:Pathway[]];
type Entry = [opposites:number[],see:number[],...senses:Sense[]];
export type RouteBook = {id:string; refs:Pathway[]; senses:Sense[]; start:number};
export type Address = {word:Definition; sense?:string};

const sheets=new Map<string,Promise<unknown>>();
function sheet<T>(name:string) {
  const cached=sheets.get(name);
  if(cached)return cached as Promise<T>;
  const request=textIndex<T>('/relations/'+name,meta.revision).catch(error=>{
    if(sheets.get(name)===request)sheets.delete(name);
    throw error;
  });
  if(sheets.size>=40)sheets.delete(sheets.keys().next().value!);
  sheets.set(name,request);
  return request;
}

const names:Record<string,string>={
  synonym:'同一词集', hypernym:'上位概念', hyponym:'细分类别', antonym:'反向意义', similar:'邻近意义',
  mero_part:'所含部分', holo_part:'所属整体', mero_member:'其中成员', holo_member:'所属群体',
  mero_substance:'构成物质', holo_substance:'构成的事物', causes:'引发的结果', is_caused_by:'来自什么',
  entails:'意味着', is_entailed_by:'被何者蕴含', instance_hypernym:'所属类别', instance_hyponym:'具体实例',
};

export function pathName(kind:number) {
  return kind===-2?'反义对照':kind===-1?'词典参见':names[meta.kinds[kind]];
}

export async function routes(id:string,mark?:string):Promise<RouteBook|undefined> {
  const book=await sheet<Record<string,Entry>>('ways-'+Number(id)%meta.shards);
  const row=book[id];
  if(!row)return;
  const [opposites,see,...senses]=row;
  const refs:Pathway[]=[];
  if(opposites.length)refs.push([-2,...opposites]);
  if(see.length)refs.push([-1,...see]);
  const [rev,source,at]=mark?.split(':')??[];
  const start=rev===meta.revision && source===id && senses[Number(at)-1]?Number(at)-1:0;
  return {id,refs,senses,start};
}

const volume=(token:number)=>Math.floor(token/100/meta.block);

export function senseMark(id:string,slot:number) {
  return meta.revision+':'+id+':'+slot;
}

export async function resolveAddress(token:number):Promise<Address> {
  const terms=await sheet<Definition[]>('terms-'+volume(token));
  const word=terms[Math.floor(token/100)%meta.block];
  const slot=token%100;
  return {word,sense:slot?senseMark(word[0],slot):undefined};
}

export function markSense(word:Seed,address:Address):Seed {
  return address.sense?{...word,sense:address.sense}:word;
}

export async function ideas({refs,senses,start}:RouteBook) {
  const choices=[...refs];
  const sense=senses[start];
  if(sense){
    const [, ...paths]=sense;
    choices.push(...paths);
  }
  const selected=choices.flatMap(([kind,...tokens])=>{
    const first=tokens[0], second=tokens[1+Math.floor(Math.random()*(tokens.length-1))];
    return (second!==undefined?[first,second]:[first]).map(token=>({kind,token}));
  });
  // Keep automatic growth to two small term files. A deliberate choice can open any group.
  const volumes=[...new Set(selected.map(v=>volume(v.token)))].sort((a,b)=>a-b).slice(0,2);
  const keep=selected.filter(v=>volumes.includes(volume(v.token)));
  const list=await Promise.allSettled(keep.map(v=>resolveAddress(v.token)));
  return list.flatMap((item,i)=>{
    if(item.status==='rejected')return [];
    const {kind}=keep[i];
    return [{address:item.value,via:pathName(kind),weight:kind===-2?24:kind===3?13:kind===-1?5:8}];
  });
}
