import type { StudyProfile } from '../types';

export function continuation<T extends {key:string}>(list:T[],traces:StudyProfile['traces']){
  let last=-1;
  for(let i=0;i<list.length;i++){
    const trace=traces[list[i].key];
    if(trace && (last<0 || trace.at>traces[list[last].key].at))last=i;
  }
  if(last<0)return list[0];
  if(!traces[list[last].key].answer)return list[last];
  const loop=[...list.slice(last+1),...list.slice(0,last+1)];
  return loop.find(s=>!traces[s.key]?.answer)??loop.find(s=>traces[s.key]?.answer===-1);
}
