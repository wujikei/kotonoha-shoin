import hashes from '../data/weave.json';
import { normalize, type Definition } from '../lib/lookup';
import type { Seed } from '../types';

type Pair = [id:string, kana:string, other:Definition, vi:string, vt:string];
export type Citation = [kana:string, book:string, page:number, cue:number, line:string, form:string, peers:Definition[]];
type Entry = { p?:Pair[]; b?:Citation[]; c?:[term:string,kana:string][] };
const shards=new Map<number,Promise<Record<string,Entry>>>();

async function entries(word:string) {
  const id=word.codePointAt(0)!%hashes.length;
  const cached=shards.get(id);
  if(cached)return cached;
  const data=fetch('/weave/'+id+'.json?v='+hashes[id]).then(r=>{
    if(!r.ok)throw Error('词树索引 '+r.status);
    return r.json() as Promise<Record<string,Entry>>;
  });
  shards.set(id,data);
  try{return await data;}
  catch(error){shards.delete(id);throw error;}
}

export async function evidence(word:Seed) {
  const data=await entries(word.word);
  const row=Object.hasOwn(data,word.word)?data[word.word]:undefined;
  const yomi=normalize(word.reading||word.word);
  const pairs=row?.p?.filter(([id,r])=>r===yomi && (!word.key.startsWith('d:') || id===word.key.slice(2)))??[];
  const quotes=row?.b?.filter(([r])=>r===yomi)??[];
  const terms=row?.c?.filter(([,r])=>r===yomi).map(([term])=>term)??[];
  return {pairs,quotes,terms};
}

export type Evidence=Awaited<ReturnType<typeof evidence>>;
