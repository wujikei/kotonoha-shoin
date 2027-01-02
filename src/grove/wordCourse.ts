import type { JLPTLevel, StudyProfile } from '../types';
import type { Definition } from '../lib/lookup';
import { sketches, type StudyLine } from './sketches.ts';

export type LessonWord = {
  id:string; word:string; reading:string; meaning:string; level:JLPTLevel; line?:StudyLine;
};
export type WordLesson = { id:string; title:string; link?:string; words:LessonWord[] };
type Traces = StudyProfile['traces'];

export const wordKey=({level,id}:LessonWord)=>'term-'+level.toLowerCase()+'-'+id;
export const readWord=(item:LessonWord,log:Traces)=>!!(log[wordKey(item)]?.seen & 1);
export const result=(item:LessonWord,log:Traces)=>log[wordKey(item)]?.answer;

export function arrange(level:JLPTLevel,deck:Definition[]):WordLesson[]{
  const remaining=new Map(deck.map(row=>[row[0],row]));
  function take(id:string,line?:StudyLine):LessonWord{
    const [,word,reading,meaning]=remaining.get(id)!;
    remaining.delete(id);
    return {id,word,reading,meaning:line?.[1]??meaning,level,line};
  }
  const groups:WordLesson[]=sketches.filter(scene=>scene.level===level).map(({id,title,link,lines})=>({
    id,title,link,words:lines.map(row=>take(row[0],row)),
  }));
  // Balance the last few lessons too: a lone leftover cannot make a listening question.
  const keys=[...remaining.keys()];
  const groupsLeft=Math.ceil(keys.length/6);
  let start=0;
  for(let g=1;g<=groupsLeft;g++){
    const end=Math.round(keys.length*g/groupsLeft);
    const words=keys.slice(start,end).map(id=>take(id));
    groups.push({id:'w'+keys[start],title:words[0].word+' — '+words.at(-1)!.word,words});
    start=end;
  }
  return groups;
}

export function progress(lesson:WordLesson,log:Traces){
  const {words}=lesson;
  const answers=words.map(w=>result(w,log));
  const known=words.filter(w=>readWord(w,log)).length;
  const right=answers.filter(a=>a===1).length;
  const wrong=answers.filter(a=>a===-1).length;
  const at=Math.max(...words.map(w=>log[wordKey(w)]?.at??0));
  return {known,right,wrong,at,done:right===words.length};
}

function shuffled<T>(list:T[]){
  const a=[...list];
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}

function sound(kana:string){
  return kana.normalize('NFKC').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))
    .replaceAll('ぢ','じ').replaceAll('づ','ず').replace(/([おこごそぞとどのほぼぽもよろょ])う/g,'$1ー')
    .replace(/([えけげせぜてでねへべぺめれ])い/g,'$1ー');
}

export function listenRound(words:LessonWord[],targets:LessonWord[]){
  return shuffled(targets).map(item=>{
    const options=[item];
    for(const other of shuffled(words)){
      if(options.some(w=>sound(w.reading)===sound(other.reading)||w.word===other.word))continue;
      options.push(other);
      if(options.length===3)break;
    }
    return {item,options:shuffled(options)};
  });
}
