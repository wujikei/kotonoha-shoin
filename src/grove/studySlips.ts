import { JLPT_QUESTIONS } from '../data/jlptData';
import { normalize } from '../lib/lookup';
import type { JLPTLevel, Seed } from '../types';
import { sequence } from './courseIndex';
import { examLessons } from './examLessons';
import { studyKey, studySeed } from './studySeed';
import { plain } from './text';

type Line=readonly [string,string,...string[]];
type Source={
  id:string; level:JLPTLevel; name:string; href:string; section:string;
  lines:Line[]; terms:Seed[];
};
type Slip={source:Source; entry:Seed; line?:Line; excerpt:string; note?:string};
const index=new Map<string,Slip[]>();

function lookup(word:string,reading:string){
  return normalize(word)+'|'+normalize(reading);
}

function spokenAs(jp:string,entry:Seed){
  const start=plain(jp).indexOf(entry.word);
  if(start<0)return false;
  const end=start+entry.word.length;
  let kana='',offset=0;
  for(const [chunk,base,reading] of jp.matchAll(/([一-龯々]+)\[([ぁ-ゖー]+)\]|./gu)){
    const last=offset+(base??chunk).length;
    if(offset>=start && last<=end)kana+=reading??chunk;
    offset=last;
    if(offset>=end)break;
  }
  return normalize(kana)===normalize(entry.reading);
}

function add(source:Source, notes?:string[][]){
  for(const [i,entry] of source.terms.entries()){
    const key=lookup(entry.word,entry.reading);
    const notesForWord=notes?.[i];
    const excerpt=notesForWord?.[3]??entry.word;
    const line=source.lines.find(([jp])=>notesForWord?plain(jp).includes(excerpt):spokenAs(jp,entry));
    if(!index.has(key))index.set(key,[]);
    index.get(key)!.push({source,entry,line,excerpt,note:notesForWord?.[4]});
  }
}

for(const item of sequence){
  const {id,level,name}=item;
  const terms=item.terms.map(row=>studySeed(id,level,row));
  const lesson={id,level,name,href:'#path/'+level+'/'+id,terms};
  switch(item.kind){
    case 'contrast':
      add({...lesson,section:'句型辨析',lines:[item.point[2],item.point[3]].map(row=>[row[2],row[3]])});
      break;
    case 'reading':
      add({...lesson,section:'综合听读',lines:item.reading.lines},item.reading.vocab);
      break;
    case 'duet':
      add({...lesson,section:'双文对读',lines:item.pair.sides.flatMap(s=>s.lines)});
  }
}
for(const {id,level} of JLPT_QUESTIONS){
  const lesson=examLessons[id];
  add({id,level,name:lesson.title,href:'#jlpt/'+id,section:'考前例句',
    terms:lesson.words.map(row=>studySeed(id,level,row)),lines:[[lesson.sample,lesson.zh]]});
}

export function fromLesson(word:string,key:string){
  const [,id,reading]=key.split(':');
  if(!reading || key!==studyKey(id,reading))return;
  return index.get(lookup(word,reading))?.find(s=>s.source.id===id&&s.entry.word===word)?.entry;
}

export function studySlips(word:Seed) {
  const slips=index.get(lookup(word.word,word.reading||word.word))??[];
  const score=(s:Slip)=>s.entry.key===word.key?3:s.line?2:1;
  return [...slips].sort((a,b)=>score(b)-score(a));
}

export function otherWords(s:Slip){
  return s.source.terms.filter(t=>t!==s.entry);
}
