import { units, type Point } from './course.ts';
import { passages, type Passage } from './passages.ts';
import { duets, type Duet } from './duets.ts';

type Exercise =
  | {kind:'contrast'; point:Point}
  | {kind:'reading'; reading:Passage}
  | {kind:'duet'; pair:Duet};

function entry(exercise:Exercise){
  if(exercise.kind==='contrast'){
    const [id,name,a,b,quiz]=exercise.point;
    return {...exercise,id,name,key:'path-'+id,terms:quiz[4],labels:[name,a[0],b[0]]};
  }
  const text=exercise.kind==='reading'?exercise.reading:exercise.pair;
  return {...exercise,id:text.id,name:text.title,key:'read-'+text.id,
    terms:'vocab' in text?text.vocab:text.words,labels:[text.title,'genre' in text?text.genre:'双文对读']};
}

export const outline=units.map(({title,level,aim,points})=>{
  const reading=passages.find(p=>p.after===points.at(-1)![0])!;
  const pair=duets.find(d=>d.after===reading.id);
  const id=points[0][0];
  const lessons=[
    ...points.map(point=>entry({kind:'contrast',point})),
    entry({kind:'reading',reading}),
    ...(pair?[entry({kind:'duet',pair})]:[]),
  ].map(item=>({...item,level,chapter:id,title}));
  return {id,title,level,aim,lessons};
});
export const sequence=outline.flatMap(u=>u.lessons);
export type Chapter=typeof outline[number];
export type Lesson=typeof sequence[number];

export const volumes={
  N2:['听懂语气和分寸','判断消息与进展','作决定也作回应'],
  N1:['读出立场与视角','从证据重建事件','从新闻读到物哀'],
};
