import type { JLPTLevel, Seed } from '../types';
import headers from '../data/studyTerms.json';
import { normalize } from '../lib/lookup';
import type { Primer } from './course';
import type { WordNote } from './passages';

const indexed=new Set(headers.map(normalize));
export const hasLesson=(word:string)=>indexed.has(normalize(word));

export const studyKey=(id:string,reading:string)=>'u:'+id+':'+reading;
export function studySeed(id:string,level:JLPTLevel,[word,reading,meaning]:Primer|WordNote):Seed {
  return {key:studyKey(id,reading)+':'+word,word,reading,meaning,level};
}
