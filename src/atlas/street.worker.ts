/// <reference lib="webworker" />
import { shelf } from '../lib/online';
import { incoming } from './arrival';
import { rangeHeaders } from '../lib/range';
import earcut from 'earcut';
import { unzlibSync } from 'fflate';
import { spans, type Address, type AtlasIndex, type Geometry, type ReadRequest } from './streetGrid';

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
let index: AtlasIndex;
const headers=new Map<string,Promise<Header>>();
const pages=new Map<string,Promise<ArrayBuffer>>();
const inFlight=new Map<string,{request:AbortController;tiles:Set<string>}>();
let firstPage:{path:string;data:Promise<ArrayBuffer|null>}|undefined;
const active=new Set<string>();
const delivered=new Set<string>();
let waiting:Address[]=[];
let needed=new Set<string>();

function remember<T>(cache:Map<string,Promise<T>>,key:string,limit:number,read:()=>Promise<T>) {
  const existing=cache.get(key);
  if(existing)return existing;
  const entry=read().catch(err=>{
    if(cache.get(key)===entry)cache.delete(key);
    throw err;
  });
  if(cache.size>=limit)cache.delete(cache.keys().next().value!);
  cache.set(key,entry);
  return entry;
}

async function range(path:string,start:number,end:number) {
  const response=await fetch(new URL(path,self.origin),{headers:rangeHeaders(start,end-1)});
  if(!response.ok)throw Error('Street data '+response.status);
  const data=await response.arrayBuffer();
  if(response.status===206&&data.byteLength!==end-start)throw Error('Incomplete street range');
  return data;
}

function bytes(encoded:string) {
  return Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
}

async function original(tier:number,bundle:number,id:number,side:number) {
  const path=(tier>=2?shelf('streets'):'')+'/atlas/streets/'+tier+'/'+bundle+'.dat';
  const head=4*(side*side+1);
  const {table,full}=await remember(headers,path,48,async():Promise<Header>=>{
    if('blocks' in index&&tier<2) {
      return {table:new Uint32Array(bytes(index.blocks[tier][bundle]).buffer)};
    }
    const length='tiers' in index?index.tiers[tier][bundle]:0;
    const buffer=await range(path,0,length&&length<125000?length:head);
    const table=new Uint32Array(buffer,0,head/4);
    return {table,full:buffer.byteLength===table[side*side]?buffer:undefined};
  });
  const start=table[id],end=table[id+1];
  if(start===end)return;
  const data=full??await range(path,start,end);
  return new Uint8Array(data,data.byteLength===end-start?0:start,end-start);
}

async function streetPage(version:string,tier:number,bundle:number,flags:Uint8Array,id:number,side:number,key:string) {
  const x=id%side,y=Math.floor(id/side);
  const layout=flags[Math.floor(y/2)*(side/2)+Math.floor(x/2)];
  if(!(layout & 1<<((y%2)*2+x%2)))return;
  const width=1<<(layout>>4);
  const first=id-(y%width)*side-x%width;
  const slot=(y%width)*width+x%width;
  const path='/kotonoha-shoin/'+version+'/'+tier+'/'+bundle+'/'+first+'.dat';
  const page=remember(pages,path,28,async()=>{
    let payload=firstPage?.path===path ? await firstPage.data : null;
    if(!payload){
      const request=new AbortController();
      inFlight.set(path,{request,tiles:new Set([key])});
      try {
        const response=await fetch(new URL(path,self.origin),{signal:request.signal,priority:tier===3?'high':'auto',cache:'force-cache'});
        if(!response.ok)throw Error('Street page '+response.status);
        payload=await response.arrayBuffer();
      } finally {
        if(inFlight.get(path)?.request===request)inFlight.delete(path);
      }
    }
    const table=new Uint32Array(payload,0,width*width+1);
    if(table[0]!==table.byteLength||table[width*width]!==payload.byteLength)throw Error('Invalid street page');
    return payload;
  });
  inFlight.get(path)?.tiles.add(key);
  const body=await page;
  const [lo,hi]=new Uint32Array(body,slot*4,2);
  return new Uint8Array(body,lo,hi-lo);
}

const decoded=new Map<string,Uint8Array>();
async function read({tier,tx,ty,key}:Address) {
  const side=128/spans[tier];
  const bundle=Math.floor(tx/side)*512+Math.floor(ty/side);
  const id=(ty%side)*side+tx%side;
  if('blocks' in index){
    const entry=index.blocks[tier][bundle];
    if(!entry)return;
    if(tier>=2) {
      let flags=decoded.get(entry);
      if(!flags)decoded.set(entry,flags=bytes(entry));
      try {
        return await streetPage(index.version,tier,bundle,flags,id,side,key);
      } catch(error) {
        if(error instanceof DOMException&&error.name==='AbortError')throw error;
        // The edition may have changed while an older tab still has its street directory.
        return original(tier,bundle,id,side);
      }
    }
  } else if(!index.tiers[tier][bundle])return;
  return original(tier,bundle,id,side);
}

async function load(tile:Address,gpu:boolean) {
  const {key}=tile;
  active.add(key);
  try {
    const payload=await read(tile);
    if(!needed.has(key))return;
    if(!payload){worker.postMessage({key});delivered.add(key);return;}
    const values=unzlibSync(payload);
    const raw=new Int16Array(values.buffer,values.byteOffset,values.byteLength/2);
    const data=tessellate(raw,gpu);
    worker.postMessage({key,data},{transfer:[(data.raw??data.mesh).buffer]});
    delivered.add(key);
  } catch {
    if(needed.has(key))worker.postMessage({key,error:true});
  } finally {
    active.delete(key);
    schedule(gpu);
  }
}
function schedule(gpu:boolean) {
  while(waiting.length&&active.size<('blocks' in index&&waiting[0].tier<2?2:5))void load(waiting.shift()!,gpu);
}

// A town centre can straddle four large street pages. Use original coordinates
// so each full mesh can replace its own section without redrawing its neighbours.
async function openDoor({port,path}:NonNullable<ReadRequest['door']>,gpu:boolean) {
  const bytes=await incoming(port);
  if (!bytes || bytes.byteLength<4) return;
  const view=new DataView(bytes);
  const format=view.getUint32(0);
  if(format!==0x4b544131 && format!==0x4b544132)return;
  const layers=format===0x4b544132;
  for(let i=4;i+(layers?9:8)<=bytes.byteLength;) {
    const tier=layers?view.getUint8(i++):3;
    const tx=view.getUint16(i,true),ty=view.getUint16(i+2,true),length=view.getUint32(i+4,true);
    i+=8;
    if(tier>3||!length||i+length>bytes.byteLength)return;
    const key=tier+'/'+tx+'/'+ty;
    if(!delivered.has(key)){
      const raw=unzlibSync(new Uint8Array(bytes,i,length));
      const data=tessellate(new Int16Array(raw.buffer,raw.byteOffset,raw.length/2),gpu);
      const door={path,address:{tier,tx,ty,key}};
      worker.postMessage({key,data,door},{transfer:[(data.raw??data.mesh).buffer]});
    }
    i+=length;
  }
}

worker.onmessage=({data}:MessageEvent<ReadRequest>)=>{
  if(data.first)firstPage={path:data.first.path,data:incoming(data.first.port)};
  if(data.door)void openDoor(data.door,data.gpu).catch(()=>{ /* Full tiles still arrive normally. */ });
  if(data.index)index=data.index;
  needed=new Set(data.tiles.map(t=>t.key));
  // A page can carry up to sixteen neighbours. Retain it if any is still in view.
  for(const [path,{request,tiles}] of inFlight){
    if([...tiles].some(key=>needed.has(key)))continue;
    pages.delete(path);
    request.abort();
  }
  // A mesh can already be on its way to the next frame when another viewport arrives.
  for(const key of delivered)if(!needed.has(key))delivered.delete(key);
  waiting=data.tiles.filter(t=>!active.has(t.key)&&!delivered.has(t.key));
  schedule(data.gpu);
};
