import { useEffect, useRef, useState } from 'react';
import { link, type Gazetteer, type Topic } from './gazetteer';
import { ledgers, normalize, type Ledger, type Catalog, type Answers, type Result } from './lookup';

export function resultLink([topic,id,cid]:Result) {
  if(topic in ledgers) {
    const tab={people:'people',works:'arts',produce:'products',festivals:'festivals',years:'history'}[topic as Ledger];
    return link(cid)+'/'+tab+'/s'+id;
  }
  if(topic==='postal')return link(cid)+'/letter/'+id;
  return topic==='field'?link(cid):link(cid,topic as Topic,id);
}

export function useIndex(db:Gazetteer|undefined,group:Catalog|undefined,text:string,limit:number,attempt=0,focus?:string) {
  const [matches,respond]=useState<{key:string;source:string;answer:Answers}>();
  const worker=useRef<Worker>(null);
  const id=useRef(0);
  const source=JSON.stringify([group,text,attempt]);
  const key=JSON.stringify([source,limit,focus]);
  useEffect(()=>()=>{
    worker.current?.terminate();
    worker.current=null;
  },[]);
  useEffect(()=>{
    if(!group||!db){
      if(!group&&focus!==undefined){
        worker.current?.terminate();
        worker.current=null;
      }
      return;
    }
    const idx=++id.current;
    const check=window.setTimeout(()=>{
      let cities;
      if(!worker.current){
        worker.current=new Worker(new URL('./lookup.worker.ts',import.meta.url),{type:'module'});
        cities=Object.fromEntries(db.cities.map(c=>{
          const p=db.prefs[c.pref];
          return [c.id,[c.name,c.kana,c.zh,c.latin,p.name,p.kana,p.zh,p.latin,...c.name.split(' ')].map(n=>'|'+normalize(n)).join('')];
        }));
      }
      const current=worker.current;
      current.onmessage=({data}:MessageEvent<Answers>)=>{if(data.id===idx&&worker.current===current)respond({key,source,answer:data});};
      current.onerror=()=>{
        current.terminate();
        worker.current=null;
        respond({key,source,answer:{failed:true,id:idx,total:0,items:[]}});
      };
      current.postMessage({id:idx,cities,text,group,limit,focus});
    },text?110:0);
    return ()=>window.clearTimeout(check);
  },[db,key,source,text,group,limit,focus]);
  if(matches?.key===key)return matches.answer;
  if(matches?.source===source&&matches.answer.locations&&focus!==undefined)
    return {...matches.answer,pending:true,items:[]};
}
