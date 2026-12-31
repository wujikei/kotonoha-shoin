/// <reference lib="webworker" />
import { shelf } from '../lib/online';
import { rangeHeaders } from '../lib/range';
import earcut from 'earcut';
import { unzlibSync } from 'fflate';
import { spans, type Address, type Geometry, type ReadRequest } from './streetGrid';

const worker=self as unknown as DedicatedWorkerGlobalScope;

function tessellate(raw:Int16Array,gpu:boolean):Geometry {
  const sets=new Map<number,number[]>();
  let limit=0;
  for(let k=0;k<raw.length;) {
    const n=raw[k],tag=raw[k+1],kind=tag&63;
    for(let i=k+6;i<k+4+2*n;i++)raw[i]+=raw[i-2];
    let paths=sets.get(tag);
    if(!paths)sets.set(tag,paths=[]);
    paths.push(k);
    limit+=kind>=31?9*n:kind>=20?3*n:6*n;
    k+=4+2*n;
  }
  if(!gpu)return {blocks:[],mesh:new Int16Array(0),raw};
  const buf=new Int16Array(limit*4);
  let size=0;
  function vertex(x:number,y:number,z:number,a:number) {
    buf[size++]=x;buf[size++]=y;buf[size++]=z;buf[size++]=a;
  }
  const blocks=[];
  for(const [tag,paths] of sets) {
    const kind=tag&63;
    const first=size/4;
    for(const k of paths) {
      const n=raw[k];
      const p=raw.subarray(k+4,k+4+n*2);
      if(kind>=20) {
        const house=kind>=31;
        const high=house?Math.abs(raw[k+2])||58:0;
        const low=raw[k+3];
        const shade=house?2000+Math.abs((p[0]*19+p[1]*89)%155):0;
        const tri=earcut(p);
        for(const t of tri)vertex(p[t*2],p[t*2+1],high,shade);
        if(!house)continue;
        for(let i=2;i<p.length;i+=2) {
          const x=p[i-2],y=p[i-1],u=p[i],v=p[i+1];
          const dx=u-x,dy=v-y,d=Math.hypot(dx,dy);
          if(!d)continue;
          const face=Math.round(460+Math.abs(dx*.43+dy*.88)/d*350);
          vertex(x,y,low,face);vertex(x,y,high,face);vertex(u,v,high,face);
          vertex(x,y,low,face);vertex(u,v,high,face);vertex(u,v,low,face);
        }
      } else {
        let a=0,b=0,nx=0,ny=0;
        for(let i=0;i<p.length;i+=2) {
          const x=p[i],y=p[i+1];
          let dx=i+2<p.length?p[i+2]-x:x-p[i-2],dy=i+2<p.length?p[i+3]-y:y-p[i-1];
          const length=Math.hypot(dx,dy)||1;
          dx/=length;dy/=length;
          let u=-dy,v=dx;
          if(i>0) {
            const div=Math.max(.66,1+u*nx+v*ny);
            u=(u+nx)/div;v=(v+ny)/div;
          }
          nx=-dy;ny=dx;
          const r=Math.round(u*4096),s=Math.round(v*4096);
          if(i>0) {
            const px=p[i-2],py=p[i-1];
            vertex(px,py,-a,-b);vertex(px,py,a,b);vertex(x,y,r,s);
            vertex(px,py,-a,-b);vertex(x,y,r,s);vertex(x,y,-r,-s);
          }
          a=r;b=s;
        }
      }
    }
    blocks.push({tag,first,count:size/4-first});
  }
  return {mesh:buf.subarray(0,size),blocks};
}

type Header={table:Uint32Array;full?:ArrayBuffer};
type Index={tiers:Record<string,number>[]};
const books=new Map<string,Promise<Header>>();
let index:Promise<Index>|undefined;
async function read(path:string,start:number,end:number) {
  const r=await fetch(path,{headers:rangeHeaders(start,end-1)});
  if(!r.ok)throw Error('Street data '+r.status);
  const bytes=await r.arrayBuffer();
  return r.status===206?bytes:bytes.slice(start,end);
}

async function load(tier:number,bundle:number,tiles:Address[],gpu:boolean) {
  const side=128/spans[tier];
  const id=(t:Address)=>(t.ty%side)*side+t.tx%side;
  const path=(tier>=2?shelf('streets'):'')+'/atlas/streets/'+tier+'/'+bundle+'.dat';
  const head=4*(side*side+1);
  index??=fetch('/atlas/streets/index.json').then(r=>r.json());
  const length=(await index).tiers[tier][bundle];
  if(!length) {
    for(const {key} of tiles)worker.postMessage({key});
    return;
  }
  let existing=books.get(path);
  if(!existing) {
    const whole=length<125000;
    existing=read(path,0,whole?length:head).then(buf=>({
      table:new Uint32Array(buf,0,head/4),full:whole?buf:undefined,
    }));
    if(books.size>=90)books.delete(books.keys().next().value!);
    books.set(path,existing);
  }
  const {table,full}=await existing;
  const pending=tiles.sort((a,b)=>id(a)-id(b));
  for(let i=0;i<pending.length;){
    const start=table[id(pending[i])];
    let end=table[id(pending[i])+1];
    let j=i+1;
    while(j<pending.length&&(full||table[id(pending[j])]-end<4096))end=table[id(pending[j++])+1];
    const chunk=full??(end>start?await read(path,start,end):undefined);
    for(;i<j;i++){
      const key=pending[i].key;
      const t=id(pending[i]);
      const count=table[t+1]-table[t];
      if(!count){worker.postMessage({key});continue;}
      const payload=new Uint8Array(chunk!,table[t]-(full?0:start),count);
      const values=unzlibSync(payload);
      const raw=new Int16Array(values.buffer,values.byteOffset,values.byteLength/2);
      const data=tessellate(raw,gpu);
      worker.postMessage({key,data},{transfer:[(data.raw??data.mesh).buffer]});
    }
  }
}

let waiting:Address[]=[];
let active=0;
const busy=new Set<string>();
function schedule(gpu:boolean) {
  while(waiting.length&&active<6){
    const {tier,tx,ty}=waiting[0];
    const side=128/spans[tier];
    const key=(x:number,y:number)=>Math.floor(x/side)*512+Math.floor(y/side);
    const bundle=key(tx,ty);
    const batch:Address[]=[];
    waiting=waiting.filter(t=>{
      if(t.tier!==tier||key(t.tx,t.ty)!==bundle||batch.length===12)return true;
      busy.add(t.key);batch.push(t);return false;
    });
    active++;
    load(tier,bundle,batch,gpu).catch(()=>{
      for(const {key} of batch)worker.postMessage({key,error:true});
    }).finally(()=>{
      active--;
      for(const {key} of batch)busy.delete(key);
      schedule(gpu);
    });
  }
}
worker.onmessage=({data:{tiles,gpu}}:MessageEvent<ReadRequest>)=>{
  waiting=tiles.filter(t=>!busy.has(t.key));
  schedule(gpu);
};
