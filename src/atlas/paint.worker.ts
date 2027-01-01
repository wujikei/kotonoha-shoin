/// <reference lib="webworker" />
import { shelf } from '../lib/online';
import { incoming } from './arrival';
import { inks, type BaseMap } from './cover';
import { unzlibSync } from 'fflate';
import type { ThemeId } from '../types';

type Palette = {
  sea: number[];
  land: number[];
  coast: number;
  distant: number;
  shadow: number;
  sun: number;
};
const colors: Record<ThemeId,Palette> = {
  anime:{
    sea:[0x98dcee,0x66bce1,0x438bc9,0x356fac],land:[0xf4e9c7,0xb6d796,0x74bc90,0x398b80,0x548c95,0x8faec8,0xe3e3ee,0xfffaf4],
    coast:0xfffcec,distant:0x5689b2,shadow:0x1d4a81,sun:0xffefae,
  },
  washi:{
    sea:[0xc4d8d2,0xa7c9c8,0x82adb8,0x709eae], land:[0xe1d9b1,0xb2bf89,0x81a071,0x557e61,0x587661,0x947955,0xd2b68a,0xfcf7e5],
    coast:0x678975,distant:0xa1b9a8,shadow:0x153744,sun:0xfff3cc,
  },
  ukiyo:{
    sea:[0x4b849a,0x286483,0x15496f,0x103b62],land:[0xf6e1b2,0xe3bd82,0xb4a865,0x808e58,0x527660,0x955f46,0xc9875d,0xfdebd4],
    coast:0xfff1c7,distant:0x5b7e84,shadow:0x172c44,sun:0xffefb4,
  },
  yozakura:{
    sea:[0x1f3b52,0x132940,0x0a1b2d,0x091626],land:[0x343b59,0x303e5d,0x2e455e,0x374c66,0x50536f,0x695a72,0xb57d80,0xf0c9aa],
    coast:0x6c808e,distant:0x202e44,shadow:0x030b20,sun:0xb4bce1,
  },
  glass:{
    sea:[0xb9e6ea,0x98d4e5,0x6aafda,0x5798c4],land:[0xf1edd4,0xc9dba8,0x85b997,0x579e87,0x609687,0x91aba9,0xf6f8f3,0xffffff],
    coast:0x558f96,distant:0xb9d4d1,shadow:0x073657,sun:0xffffff,
  },
};

function buildPalette(theme:ThemeId) {
  const palette=colors[theme];
  const result=new Uint8ClampedArray(256*256*4);
  const biome=new Uint8ClampedArray(result.length);
  const paint=inks[theme];
  const sea=new Uint8ClampedArray(256*3);
  for(let i=0;i<256;i++) {
    const e=i/255;
    const band=e*7,low=Math.min(6,Math.floor(band));
    const depth=e*3,water=Math.min(2,Math.floor(depth));
    for(let j=0;j<3;j++) {
      const channel=(v:number)=>(v>>(16-8*j))&255;
      const mix=(v:number,w:number,k:number)=>channel(v)*(1-k)+channel(w)*k;
      sea[3*i+j]=mix(palette.sea[water],palette.sea[water+1],depth-water);
      const cover=i>=32?mix(paint[i>>5],paint[(i>>2)&7],(i&3)/6):channel(palette.distant);
      const base=mix(palette.land[low],palette.land[low+1],band-low);
      for(let l=0;l<256;l++) {
        const shading=l-135;
        const light=Math.min(.8,Math.abs(shading)/(theme==='yozakura'?198:168));
        biome[(i*256+l)*4+j]=cover*(1-light)+channel(shading>0?palette.sun:palette.shadow)*light;
        result[(i*256+l)*4+j]=base*(1-light)+channel(shading>0?palette.sun:palette.shadow)*light;
      }
    }
  }
  return {lut:result,sea,biome};
}

const tables=new Map<ThemeId,ReturnType<typeof buildPalette>>();
function colorize(data:Uint8Array,theme:ThemeId,mode:BaseMap,extra:Uint8Array|undefined,weight:number) {
  if (!tables.has(theme)) tables.set(theme,buildPalette(theme));
  const {lut,sea,biome}=tables.get(theme)!;
  const lights=mode==='lights'?extra:undefined;
  const cover=mode==='cover'?extra:undefined;
  const count=data.length/4;
  const output = new Uint8ClampedArray(count*4);
  const palette = colors[theme];
  const terrain = data.subarray(0,count), lighting=data.subarray(count,2*count);
  const depths=data.subarray(2*count,3*count),mask=data.subarray(3*count);
  for(let i=0;i<count;i++) {
    const base=i*4;
    const m=mask[i],l=lighting[i],alt=terrain[i],d=depths[i];
    const idx=(alt*256+l)*4;
    const lum=lights&&m>0?lights[i]/255:0;
    const strength=(.68*lum+.32*Math.sqrt(lum))*weight;
    const ink=cover?(cover[i]*256+l)*4:-1;
    for(let j=0;j<3;j++) {
      let v;
      if(m===255) v=ink<0?lut[idx+j]:biome[ink+j]*.92+lut[idx+j]*.08;
      else if(m===110) v=((palette.distant>>(16-8*j))&255)+(l-135)*.22;
      else {
        const water=sea[d*3+j]+(l-135)*.11;
        const coast=(palette.coast>>(16-8*j))&255;
        if(m>0) v=(coast*.5+lut[idx+j]*.5)*(m/255)+water*(1-m/255);
        else v=water;
      }
      output[base+j]=v+((j===0?255:j===1?151+69*lum:90+69*lum)-v)*strength;
    }
    output[base+3]=alt;
  }
  return output;
}

// Only the outer fringe of the z6 sheet lies beyond the more detailed surveys.
function feather(id:string,pixels:Uint8ClampedArray,theme:ThemeId) {
  const [tx,ty]=id.slice(2).split('-').map(Number);
  const ox=(tx-26)*512,oy=(ty-11)*512;
  const sea=colors[theme].sea[3];
  for(let y=0;y<514;y++){
    const row=oy+y-1;
    const edge=Math.min(row,2047-row);
    if(edge>=128&&tx>26&&tx<29)continue;
    for(let x=0;x<514;x++){
      const col=ox+x-1;
      const distance=Math.min(col,2047-col,edge);
      if(distance>=128)continue;
      const f=Math.max(0,distance/128);
      const ratio=f*f*(3-2*f);
      for(let j=0;j<3;j++){
        const k=(y*514+x)*4+j;
        pixels[k]=pixels[k]*ratio+((sea>>(16-8*j))&255)*(1-ratio);
      }
    }
  }
}

async function tile(path:string,id:string,channels:number,signal:AbortSignal,port?:MessagePort) {
  let buffer=port ? await incoming(port) : null;
  if(!buffer){
    const fine=id.startsWith('12/');
    const response=await fetch(new URL((fine?shelf('relief'):'')+'/atlas/'+path+'/'+id+'.dat',self.origin),{signal,priority:fine||id.startsWith('10/')?'low':'auto'});
    if(!response.ok)throw Error('tile');
    buffer=await response.arrayBuffer();
  }
  const samples=unzlibSync(new Uint8Array(buffer));
  const edge=id.startsWith('12/')?1026:514;
  if(samples.length!==edge*edge*channels)throw Error('size');
  return samples;
}

const worker = self as unknown as DedicatedWorkerGlobalScope;
const pending=new Map<string,AbortController>();
worker.onmessage=async ({data}:{data:{abort:string}|{id:string;theme:ThemeId;mode:BaseMap;port?:MessagePort;lights?:MessagePort}})=>{
  if ('abort' in data) return pending.get(data.abort)?.abort();
  const {id,theme,mode}=data;
  const controller=new AbortController();
  pending.set(id,controller);
  try {
    const [source,extra]=await Promise.all([
      tile('terrain',id,4,controller.signal,data.port),
      mode!=='terrain'?tile(mode,id,1,controller.signal,data.lights):undefined,
    ]);
    const weight=id.startsWith('6/')?1.02:id.startsWith('8/')?.62:.205;
    const pixels=colorize(source,theme,mode,extra,weight);
    if(id.startsWith('6/'))feather(id,pixels,theme);
    const cover=mode==='cover'?extra:undefined;
    worker.postMessage({id,theme,pixels,cover},cover?[pixels.buffer,cover.buffer]:[pixels.buffer]);
  } catch {
    worker.postMessage({id,theme,cancelled:controller.signal.aborted});
  } finally {
    pending.delete(id);
  }
};
