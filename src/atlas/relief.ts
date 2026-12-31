import { installed } from '../lib/pocket';
import type { BaseMap } from './cover';
import type { ThemeId } from '../types';
import { clamp, lift, project, type Viewport } from './space';

import { program } from './gl';
import { detailAt } from './streetGrid';
import { streets } from './streets';

interface Tile {
  x: number; y: number; level: number; id:string; span:number;
  data?: Uint8ClampedArray;
  cover?: Uint8Array;
  texture?:WebGLTexture;
  bitmap?: HTMLCanvasElement;
  active?:boolean;
  failed?:boolean;
}
function edgeAt(level:number){return level===12?1026:514;}
function spanAt(level:number){return (edgeAt(level)-2)*2**(8-level);}
const vertex = `#version 300 es
precision highp float;
uniform vec4 camera;
uniform vec4 screen;
uniform vec4 tile;
uniform sampler2D relief;
out vec2 uv;
void main() {
  int count=int(tile.w);
  vec2 grid=vec2(gl_VertexID%count,gl_VertexID/count)/float(count-1);
  float edge=float(textureSize(relief,0).x);
  uv=(grid*(edge-2.)+1.)/edge;
  vec2 offset=tile.xy+grid*tile.z;
  vec2 pos=vec2(dot(offset,vec2(camera.x,-camera.y)),dot(offset,camera.yx));
  float altitude=textureLod(relief,uv,0.).a;
  float z=(altitude*altitude*4096.-screen.w)*screen.z;
  gl_Position=vec4(2.*pos.x*camera.z/screen.x,-2.*(pos.y*camera.w-z)/screen.y,-pos.y/16384.,1.);
}`;
const fragment = `#version 300 es
precision highp float;
uniform sampler2D relief;
uniform vec4 street;
in vec2 uv;
out vec4 color;
void main() {
  color=vec4(mix(texture(relief,uv).rgb,street.rgb,street.a),1.);
}`;

function renderer(gl: WebGL2RenderingContext) {
  const p=program(gl,vertex,fragment);
  const camera=gl.getUniformLocation(p,'camera');
  const tile=gl.getUniformLocation(p,'tile');
  const screen=gl.getUniformLocation(p,'screen');
  const street=gl.getUniformLocation(p,'street');
  const grids=new Map<number,WebGLBuffer>();
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  function grid(n:number) {
    if (!grids.has(n)) {
      const idx=new Uint32Array(n*n*6);
      for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
        const a=y*(n+1)+x, b=a+n+1;
        idx.set([a,a+1,b,b,a+1,b+1],(y*n+x)*6);
      }
      const buffer=gl.createBuffer()!;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);
      grids.set(n,buffer);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,grids.get(n)!);
  }
  function draw(view:Viewport,shown:Tile[],datum:number,night:boolean,amount:number) {
    gl.useProgram(p);
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(camera,Math.cos(view.rotation),Math.sin(view.rotation),view.scale,view.scale*Math.cos(view.tilt));
    gl.uniform4f(screen,view.w,view.h,lift(view),datum);
    if(night)gl.uniform4f(street,.048,.092,.18,amount*.79);
    else gl.uniform4f(street,.87,.83,.75,amount*.36);
    let level=0, n=0;
    for(const t of shown) {
      if(!t.texture) {
        t.texture=gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D,t.texture);
        const edge=edgeAt(t.level);
        const data=t.data!;
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,edge,edge,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(data.buffer));
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
      } else gl.bindTexture(gl.TEXTURE_2D,t.texture);
      if (t.level!==level) {
        gl.clear(gl.DEPTH_BUFFER_BIT);
        level=t.level;
        const density=t.span*view.scale;
        n=view.tilt===0 ? 1 : density<320 ? 64 : density<700 ? 128 : 256;
        grid(n);
      }
      gl.uniform4f(tile,t.x-view.x,t.y-view.y,t.span,n+1);
      gl.drawElements(gl.TRIANGLES,6*n*n,gl.UNSIGNED_INT,0);
    }
  }
  function dispose() {
    gl.deleteProgram(p);
    for (const buffer of grids.values()) gl.deleteBuffer(buffer);
  }
  return {draw,dispose};
}

function flat(ctx: CanvasRenderingContext2D, view:Viewport, tiles:Tile[]) {
  ctx.resetTransform();
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.scale(view.ratio,view.ratio);
  ctx.translate(view.w/2,view.h/2);
  ctx.scale(view.scale,view.scale*Math.cos(view.tilt));
  ctx.rotate(view.rotation);
  ctx.translate(-view.x,-view.y);
  for (const tile of tiles) {
    const edge=edgeAt(tile.level);
    if (!tile.bitmap) {
      const bitmap=document.createElement('canvas');
      bitmap.width=bitmap.height=edge;
      const rgba=tile.data!.slice();
      for(let j=3;j<rgba.length;j+=4) rgba[j]=255;
      bitmap.getContext('2d')!.putImageData(new ImageData(rgba,edge,edge),0,0);
      tile.bitmap=bitmap;
    }
    ctx.drawImage(tile.bitmap,1,1,edge-2,edge-2,tile.x,tile.y,tile.span+.1/view.scale,tile.span+.1/view.scale);
  }
}

export function terrain(canvas:HTMLCanvasElement,overlay:CanvasRenderingContext2D,theme:ThemeId,mode:BaseMap,refresh:()=>void,onFailure:()=>void) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true});
  let relief=gl&&!gl.isContextLost()?renderer(gl):null;
  const worker = new Worker(new URL('./paint.worker.ts',import.meta.url),{type:'module'});
  const tiles: Tile[]=[];
  const index=new Map<string,Tile>();
  const ready=new Set<Tile>();
  const abort=new AbortController();
  let level=6;
  let pending=0;
  let datum=0;
  let city: ReturnType<typeof streets>|undefined;

  // A backgrounded phone may lose its GPU context. Keep the map usable on the label canvas.
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    relief=null;
    for(const tile of ready)tile.texture=undefined;
    city?.dispose();
    city=undefined;
    refresh();
  },{signal:abort.signal});
  canvas.addEventListener('webglcontextrestored',()=>{
    relief=renderer(gl!);
    for(const tile of ready)tile.bitmap=undefined;
    city?.dispose();
    city=undefined;
    refresh();
  },{signal:abort.signal});

  function surface(x:number,y:number) {
    for(let z=level;z>=6;z-=2) {
      const span=spanAt(z);
      const t=index.get(z+'/'+Math.floor(x/span)+'-'+Math.floor(y/span));
      if(t?.texture)return t;
    }
  }
  const disposeTile=(t:Tile)=>{
    if (t.texture) gl?.deleteTexture(t.texture);
    t.texture=undefined;t.bitmap=undefined;t.data=undefined;t.cover=undefined;
    ready.delete(t);
  };
  worker.onmessage=({data}:{data:{id:string;pixels?:Uint8ClampedArray;cover?:Uint8Array}})=>{
    pending--;
    const t=index.get(data.id)!;
    t.active=false;
    if (!data.pixels) { t.failed=true; onFailure(); }
    else { t.data=data.pixels;t.cover=data.cover; ready.add(t); }
    refresh();
  };
  worker.onerror=onFailure;
  fetch('/atlas/terrain.json',{signal:abort.signal}).then(r=>r.json()).then((list:Record<number,number[][]>)=>{
    if (abort.signal.aborted) return;
    if (!installed('ground')) delete list[12];
    for (const z of [6,8,10,12]) for (const [x,y] of list[z]??[]) {
      const span=spanAt(z);
      const id=z+'/'+x+'-'+y;
      const tile={x:x*span,y:y*span,span,id,level:z};
      tiles.push(tile); index.set(id,tile);
    }
    refresh();
  }).catch(()=>{if (!abort.signal.aborted) onFailure();});

  function draw(view:Viewport,roads:boolean) {
    const shown:Tile[]=[];
    const waiting:Tile[]=[];
    const density=view.scale*Math.min(2,view.ratio);
    const local=Math.max(6.8,view.w/170,view.h/(185*Math.cos(view.tilt)));
    level=density<.43?6:density<1.65?8:view.scale<local||!installed('ground')?10:12;
    for(const t of tiles) {
      if (t.level>level || t.failed) continue;
      const [x,y]=project(view,t.x+t.span/2,t.y+t.span/2);
      const margin=t.span*view.scale*.72+30;
      if(x< -margin || x>view.w+margin || y< -margin || y>view.h+margin+4000*lift(view)) continue;
      if(t.data) {
        shown.push(t);
        ready.delete(t);ready.add(t);
      } else if (!t.active) waiting.push(t);
    }
    const distance=(t:Tile)=>Math.abs(view.x-t.x-t.span/2)+Math.abs(view.y-t.y-t.span/2);
    waiting.sort((a,b)=>a.level-b.level||distance(a)-distance(b));
    for(const t of waiting.slice(0,Math.max(0,6-pending))) {
      t.active=true;
      pending++;
      worker.postMessage({id:t.id,theme,mode});
    }
    const bytes=(t:Tile)=>t.data!.byteLength+(t.cover?.byteLength??0);
    let used=0;
    for(const t of ready)used+=bytes(t);
    for(const t of ready) {
      if(used<62*1024*1024||ready.size<=shown.length+3)break;
      used-=bytes(t);
      disposeTile(t);
    }
    datum=relief&&view.scale>14?elevation(view.x,view.y)*(1-14/view.scale):0;
    const wash=roads?Math.min(1,Math.max(0,(view.scale-65)/115)):0;
    if (relief) relief.draw(view,shown,datum,theme==='yozakura',wash);
    else flat(overlay,view,shown);
    const enabled=roads&&view.scale>=detailAt[0];
    if(enabled)city??=streets(relief?gl:null,overlay,theme,refresh,onFailure);
    city?.draw(enabled?view:undefined,surface,datum);
    return shown.length>0;
  }

  function lookup(x:number,y:number,cover:boolean) {
    for(let z=level;z>=6;z-=2) {
      const side=spanAt(z),edge=edgeAt(z);
      const t=index.get(z+'/'+Math.floor(x/side)+'-'+Math.floor(y/side));
      if(!t?.data) continue;
      const u=clamp((x-t.x)/side*(edge-2)+.5,0,edge-1.01);
      const v=clamp((y-t.y)/side*(edge-2)+.5,0,edge-1.01);
      if(cover)return (t.cover?.[Math.round(v)*edge+Math.round(u)]??0)>>5;
      const du=u%1,dv=v%1;
      const i=(Math.floor(v)*edge+Math.floor(u))*4+3;
      const j=i+edge*4;
      const a=t.data[i]*(1-du)+t.data[i+4]*du;
      const b=t.data[j]*(1-du)+t.data[j+4]*du;
      return 4096*((a*(1-dv)+b*dv)/255)**2;
    }
    return 0;
  }
  function dispose() {
    abort.abort(); worker.terminate();
    ready.forEach(disposeTile);
    city?.dispose();
    relief?.dispose();
  }
  const elevation=(x:number,y:number)=>lookup(x,y,false);
  const landClass=(x:number,y:number)=>lookup(x,y,true);
  const altitude=(x:number,y:number)=>relief?elevation(x,y)-datum:0;
  return {draw,altitude,elevation,landClass,dispose};
}
