/// <reference lib="webworker" />
import { unzlibSync } from 'fflate';
import { archiveKeys, categories, normalize, type Answers, type PlaceSummary, type Query, type Result } from './lookup';

type RecordLine=[string,string,string,string,string];
type Row={line:Result;name:string;kana:string;extra:string};
const lists=new Map<string,Promise<Row[]>>();
let places:Record<string,string>={};
let active=0;

function catalog(topic:Result[0]) {
  const loaded=lists.get(topic);
  if(loaded)return loaded;
  const task=fetch('/atlas/lookup/'+topic+'.dat').then(async response=>{
    if(!response.ok)throw Error(topic);
    const zipped=new Uint8Array(await response.arrayBuffer());
    const rows:RecordLine[]=JSON.parse(new TextDecoder().decode(unzlibSync(zipped)));
    return rows.map(([id,cid,label,yomi,extra]):Row=>({
      line:[topic,id,cid,label,yomi,topic==='postal'?extra.slice(0,7):undefined],
      name:normalize(label),kana:normalize(yomi),extra:normalize(extra),
    }));
  }).catch(error=>{lists.delete(topic);throw error;});
  lists.set(topic,task);
  return task;
}

self.onmessage=async ({data}:MessageEvent<Query>)=>{
  const {id,group,text,limit,cities,focus}=data;
  active=id;
  if(cities)places=cities;
  const targets=group==='all'?categories:group==='archive'?archiveKeys:[group];
  const groups=await Promise.allSettled(targets.map(catalog));
  if(id!==active)return;
  const parts=(group==='postal'?text.replace(/[〒−ー–]/g,c=>c==='ー'&&!/[\d０-９]/.test(text)?c:''):text).trim().split(/\s+/).map(normalize).filter(Boolean);
  const counts:Result[][]=[[],[],[],[],[]];
  const locations=focus===undefined?null:new Map<string,PlaceSummary>();
  const ranks=new Map<string,number>();
  let failed=false;
  let total=0;
  for(const item of groups){
    if(item.status==='rejected'){failed=true;continue;}
    for(const row of item.value) {
      const [topic,,cid]=row.line;
      let score=0;
      for(const term of parts){
        const q=topic==='stations'&&term.length>1?term.replace(/[駅站]$/,''):term;
        const value=parts.length>1&&places[cid]?.includes('|'+q)?0:row.name===q||row.kana===q||row.line[5]===q?0:row.name.startsWith(q)||row.kana.startsWith(q)?1:
          row.name.includes(q)||row.kana.includes(q)?2:row.extra.includes(q)?3:places[cid]?.includes('|'+q)?4:-1;
        if(value<0){score=-1;break;}
        score=Math.max(score,value);
      }
      if(score>=0){
        if(locations){
          const current=locations.get(cid);
          const best=ranks.get(cid)??Infinity;
          if(!current||score<best) {
            ranks.set(cid,score);
            locations.set(cid,[cid,(current?.[1]??0)+1,row.line]);
          }else current[1]++;
          if(focus&&focus!==cid)continue;
        }
        total++;
        if(counts[score].length<limit)counts[score].push(row.line);
      }
    }
  }
  const result:Answers={id,items:counts.flat().slice(0,limit),total,failed};
  if(locations)result.locations=[...locations.values()].sort(([a,m],[b,n])=>ranks.get(a)!-ranks.get(b)!||n-m||Number(a)-Number(b));
  self.postMessage(result);
};
