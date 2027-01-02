import type { ThemeId } from '../types';
import { hosted } from '../lib/online';
import { arrival } from './arrival';
import StreetWorker from './street.worker?worker&inline';
import { detailAt, precision, spans, type Address, type AtlasIndex, type Block, type Result } from './streetGrid';
import { lift, metersAt, project, unproject, type Camera, type Point, type Viewport } from './space';
import { paints, type Stroke } from './streetArt';
import { program } from './gl';
import { streetVertex, streetFragment } from './streetShader';

type Tile=Address & {
  x:number;y:number;bytes:number;
  door?:string;
  blocks:Block[];
  buffer?:WebGLBuffer;
  paths?:Map<number,Path2D>;
};
type Terrain={x:number;y:number;span:number;texture?:WebGLTexture};
type Batch={tile:Tile;part:Block;style:Stroke};

function visible(view:Viewport) {
  const {scale,w,h}=view;
  const extent=Math.min(360,lift(view)*3200);
  const upper=-extent,lower=h+extent+scale*.89*Math.sin(view.tilt);
  const corners=[[0,upper],[w,upper],[w,lower],[0,lower]].map(([x,y])=>unproject(view,x,y));
  const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
  const tiles:Address[]=[];
  for(let tier=0;tier<spans.length;tier++) {
    if(scale<detailAt[tier])break;
    const s=spans[tier];
    const extra=tier===3?.15:0;
    const radius=Math.SQRT2*(.5+extra)*s*scale;
    const v=radius*Math.cos(view.tilt);
    const top=tier===3?upper:-extent;
    const bottom=tier===3?lower:h+extent;
    for(let tx=Math.floor(Math.min(...xs)/s-extra);tx<=Math.floor(Math.max(...xs)/s+extra);tx++)
      for(let ty=Math.floor(Math.min(...ys)/s-extra);ty<=Math.floor(Math.max(...ys)/s+extra);ty++){
        const [x,y]=project(view,(tx+.5)*s,(ty+.5)*s);
        if(x< -radius||x>w+radius||y<top-v||y>bottom+v)continue;
        tiles.push({tier,tx,ty,key:tier+'/'+tx+'/'+ty});
      }
  }
  const distance=({tier,tx,ty}:Address)=>Math.hypot(tx+.5-view.x/spans[tier],ty+.5-view.y/spans[tier]);
  return tiles.sort((a,b)=>distance(a)-distance(b)||a.tier-b.tier);
}

function approach(destination:Camera|undefined,centered:boolean,saveData:boolean) {
  if(!destination)return [];
  const tiles:Address[]=[];
  for(const tier of [3,2,1,0]){
    const early=destination.scale<(saveData?detailAt:[5,10,16,12])[tier];
    if(early&&!(centered&&!saveData&&tier===3))continue;
    const x=destination.x/spans[tier],y=destination.y/spans[tier];
    const margin=early?.2:tier===3?.38:.12;
    const focus=(tx:number,ty:number)=>({tier,tx,ty,key:tier+'/'+tx+'/'+ty});
    tiles.push(focus(Math.floor(x),Math.floor(y)));
    if(early&&hosted&&window.atlasDoor)continue;
    for(let tx=Math.floor(x-margin);tx<=x+margin;tx++)
      for(let ty=Math.floor(y-margin);ty<=y+margin;ty++)
        if(tx!==Math.floor(x)||ty!==Math.floor(y))tiles.push(focus(tx,ty));
  }
  return tiles;
}

function makeRenderer(gl:WebGL2RenderingContext,theme:ThemeId) {
  const shader=program(gl,streetVertex,streetFragment);
  const vao=gl.createVertexArray();
  const at=(key:string)=>gl.getUniformLocation(shader,key);
  const camera=at('camera'),screen=at('screen'),tileParam=at('tile'),tint=at('tint'),mode=at('mode'),cell=at('cell');
  function draw(view:Viewport,items:Batch[],height:(x:number,y:number)=>Terrain|undefined,datum:number) {
    gl.useProgram(shader);
    const meters=metersAt(view.y);
    gl.uniform4f(camera,Math.cos(view.rotation),Math.sin(view.rotation),view.scale,view.scale*Math.cos(view.tilt));
    gl.uniform4f(screen,view.w,view.h,lift(view),datum);
    gl.bindVertexArray(vao);
    gl.enableVertexAttribArray(0);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    let previous:Tile|undefined;
    let pass=0;
    let style:Stroke|undefined;
    let current:WebGLTexture|undefined;
    for(const {tile,part,style:brush} of items) {
      if(part.count===0)continue;
      if(brush.mode!==pass){
        pass=brush.mode;
        if(pass>1){
          gl.enable(gl.DEPTH_TEST);
          gl.clear(gl.DEPTH_BUFFER_BIT);
          gl.depthFunc(pass===3?gl.LESS:gl.LEQUAL);
        }
      }
      if(tile!==previous){
        gl.bindBuffer(gl.ARRAY_BUFFER,tile.buffer!);
        gl.vertexAttribPointer(0,4,gl.SHORT,false,0,0);
        const base=height(tile.x,tile.y);
        if(base?.texture) {
          if(current!==base.texture) {
            current=base.texture;
            gl.bindTexture(gl.TEXTURE_2D,current);
          }
          gl.uniform4f(cell,(tile.x-base.x)/base.span,(tile.y-base.y)/base.span,1/base.span,1);
        } else gl.uniform4f(cell,0,0,0,0);
      }
      if(style!==brush) {
        const rgb=parseInt(brush.ink.slice(1),16);
        gl.uniform4f(tint,(rgb>>16)/255,((rgb>>8)&255)/255,(rgb&255)/255,brush.alpha);
        gl.uniform4f(mode,brush.mode,Math.sin(view.tilt)*view.scale/meters,meters,theme==='yozakura'?1:0);
      }
      if(style!==brush||tile!==previous)gl.uniform4f(tileParam,tile.x-view.x,tile.y-view.y,precision[tile.tier],brush.width);
      gl.drawArrays(gl.TRIANGLES,part.first,part.count);
      style=brush;
      previous=tile;
    }
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
  }
  return {draw,dispose:()=>{gl.deleteProgram(shader);gl.deleteVertexArray(vao);}};
}

function paths(tile:Tile,raw:Int16Array) {
  tile.paths=new Map();
  for(let i=0;i<raw.length;){
    const n=raw[i],tag=raw[i+1];
    let path=tile.paths.get(tag);
    if(!path){
      path=new Path2D();tile.paths.set(tag,path);
      tile.blocks.push({tag,first:0,count:1});
    }
    path.moveTo(raw[i+4],raw[i+5]);
    for(let p=1;p<n;p++)path.lineTo(raw[i+4+p*2],raw[i+5+p*2]);
    if((tag&63)>=20)path.closePath();
    i+=4+2*n;
  }
}

function flat(ctx:CanvasRenderingContext2D,view:Viewport,items:Batch[]) {
  ctx.save();
  ctx.resetTransform();
  ctx.scale(view.ratio,view.ratio);
  ctx.translate(view.w/2,view.h/2);
  ctx.scale(view.scale,view.scale*Math.cos(view.tilt));
  ctx.rotate(view.rotation);
  ctx.lineJoin='round';
  for(const {tile,style,part} of items){
    ctx.save();
    const shift=style.mode===3?5/metersAt(view.y):0;
    ctx.translate(tile.x-view.x+shift,tile.y-view.y+shift);
    const z=precision[tile.tier];
    ctx.scale(1/z,1/z);
    const path=tile.paths!.get(part.tag)!;
    ctx.globalAlpha=style.alpha;
    if(style.mode===1) {
      ctx.lineWidth=style.width*z/view.scale;
      ctx.strokeStyle=style.ink;
      ctx.stroke(path);
    } else {
      ctx.fillStyle=style.ink;
      ctx.fill(path);
      if(style.mode===2) {
        ctx.strokeStyle='#463d465c';ctx.lineWidth=.7*z/view.scale;ctx.stroke(path);
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

export function streets(gl:WebGL2RenderingContext|null,ctx:CanvasRenderingContext2D|null,
    theme:ThemeId,refresh:()=>void,fail:()=>void) {
  const controller=new AbortController();
  const indexFile=hosted?'pages':'index';
  const workers=new Map<boolean,Worker>();
  const indexed=new Set<boolean>();
  let directory:AtlasIndex|undefined;
  const renderer=gl&&makeRenderer(gl,theme);
  const cache=new Map<string,Tile>();
  let need=new Map<string,Address>();
  let onscreen=new Set<string>();
  let last='';
  let opening='';
  let bytes=0;
  async function readIndex(){
    const early = hosted && await window.atlasPages;
    if(early)return early;
    const r=await fetch('/atlas/streets/'+indexFile+'.json',{signal:controller.signal});
    if(!r.ok)throw Error('Street directory '+r.status);
    return r.json();
  }
  readIndex().then((value:AtlasIndex)=>{
    if(controller.signal.aborted)return;
    directory=value;
    requestTiles();
  }).catch(()=>{if(!controller.signal.aborted)fail();});

  // Building triangulation should not queue behind the road layers we cross while zooming.
  function requestTiles(){
    // The arrival file has its own tile coordinates. Don't make the first roofs wait for the national directory.
    const missing=directory?[...need.values()].filter(a=>!cache.has(a.key)||cache.get(a.key)?.door):[];
    for(const buildings of [true,false]){
      const tiles=missing.filter(a=>(a.tier===3)===buildings);
      let worker=workers.get(buildings);
      const door=buildings&&hosted&&window.atlasDoor?.path!==opening ? arrival('door') : undefined;
      if(!directory&&!door)continue;
      if(!worker){
        if(!tiles.length&&!door)continue;
        worker=new StreetWorker();
        worker.onerror=fail;
        worker.onmessage=receive;
        workers.set(buildings,worker);
      }
      const initial=!!directory&&!indexed.has(buildings);
      if(initial)indexed.add(buildings);
      const first=buildings&&directory&&(initial||door)?arrival('street'):undefined;
      if(door) opening=door.path;
      const ports=[first,door].flatMap(item=>item?[item.port]:[]);
      worker.postMessage({gpu:!!gl,tiles,index:initial?directory:undefined,first,door},ports);
    }
  }
  function receive({data:{key,data,error,door}}:MessageEvent<Result>){
    const a=door?.address??need.get(key);
    const previous=cache.get(key);
    if(!a||previous&&!previous.door||door&&door.path!==opening)return;
    if(error){if(onscreen.has(key))fail();return;}
    if(previous) {
      if(previous.buffer)gl?.deleteBuffer(previous.buffer);
      bytes-=previous.bytes;
    }
    const tile:Tile={...a,door:door?.path,x:(a.tx+.5)*spans[a.tier],y:(a.ty+.5)*spans[a.tier],
      blocks:data?.blocks??[],bytes:0};
    if(data?.raw) {
      tile.bytes=data.raw.byteLength*4;paths(tile,data.raw);
    } else if(gl&&data?.mesh?.length) {
      tile.bytes=data.mesh.byteLength;
      tile.buffer=gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER,tile.buffer);
      gl.bufferData(gl.ARRAY_BUFFER,data.mesh,gl.STATIC_DRAW);
    }
    bytes+=tile.bytes;
    cache.set(key,tile);
    if(onscreen.has(key))refresh();
  }
  const saveData=(navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData;
  function draw(view:Viewport|undefined,height:(x:number,y:number)=>Terrain|undefined,datum:number,destination:Camera|undefined,centered:boolean,hint?:Point) {
    const wanted=view?visible(view):[];
    const ahead=approach(destination,centered,!!saveData);
    if(!saveData&&hint&&destination){
      const tx=Math.floor(hint[0]/spans[3]),ty=Math.floor(hint[1]/spans[3]);
      ahead.push({tier:3,tx,ty,key:'3/'+tx+'/'+ty});
    }
    const signature=(window.atlasDoor?.city??'')+'|'+ahead.map(a=>a.key).join()+'|'+wanted.map(a=>a.key).join();
    if(last!==signature) {
      last=signature;
      onscreen=new Set(wanted.map(a=>a.key));
      need=new Map([...ahead,...wanted].map(a=>[a.key,a]));
      requestTiles();
    }
    const budget=view?72e6:18e6;
    if(bytes>budget||cache.size>165) {
      for(const [key,t] of cache) {
        if(bytes<=budget&&cache.size<=144)break;
        if(need.has(key))continue;
        if(t.buffer)gl?.deleteBuffer(t.buffer);
        cache.delete(key);bytes-=t.bytes;
      }
    }
    if(!view)return;
    const styles=paints(view,theme);
    const items:Batch[]=[];
    for(const item of wanted){
      const tile=cache.get(item.key);
      if(!tile)continue;
      cache.delete(item.key);cache.set(item.key,tile);
      for(const part of tile.blocks)for(const style of styles(part.tag,tile.tier))items.push({part,tile,style});
    }
    if(!items.length)return;
    items.sort((a,b)=>a.style.order-b.style.order);
    if(renderer)renderer.draw(view,items,height,datum);
    else if(ctx)flat(ctx,view,items);
  }
  function dispose(){
    controller.abort();
    for(const worker of workers.values())worker.terminate();
    for(const t of cache.values())if(t.buffer)gl?.deleteBuffer(t.buffer);
    cache.clear();renderer?.dispose();
  }
  return {draw,dispose};
}
