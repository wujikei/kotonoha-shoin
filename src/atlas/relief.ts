import { installed } from '../lib/pocket';
import { hosted } from '../lib/online';
import { arrival } from './arrival';
import PaintWorker from './paint.worker?worker&inline';
import type { BaseMap } from './cover';
import type { ThemeId } from '../types';
import { clamp, lift, project, unproject, type Camera, type Point, type Viewport } from './space';

import { program } from './gl';
import { detailAt } from './streetGrid';
import { streets } from './streets';

interface Tile {
  x: number; y: number; level: number; id:string; span:number;
  data?: Uint8ClampedArray;
  cover?: Uint8Array;
  texture?:WebGLTexture;
  bitmap?: HTMLCanvasElement;
  failed?:boolean;
}
function edgeAt(level:number){return level===12?1026:514;}
function spanAt(level:number){return (edgeAt(level)-2)*2**(8-level);}
const vertex = `#version 300 es
precision highp float;
uniform vec4 camera;
uniform vec4 screen;
uniform vec4 tile;
uniform ivec3 crop;
uniform sampler2D relief;
out vec2 uv;
void main() {
  ivec2 location=crop.xy+ivec2(gl_VertexID%crop.z,gl_VertexID/crop.z);
  vec2 grid=vec2(location)/(tile.w-1.);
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
  const crop=gl.getUniformLocation(p,'crop');
  const screen=gl.getUniformLocation(p,'screen');
  const street=gl.getUniformLocation(p,'street');
  const grids=new Map<number,WebGLBuffer>();
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  function grid(w:number,h:number) {
    const id=w*512+h;
    if (!grids.has(id)) {
      const idx=new Uint32Array(w*h*6);
      for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
        const a=y*(w+1)+x, b=a+w+1;
        const i=(y*w+x)*6;
        idx[i]=a;idx[i+1]=idx[i+4]=a+1;
        idx[i+2]=idx[i+3]=b;idx[i+5]=b+1;
      }
      const buffer=gl.createBuffer()!;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);
      grids.set(id,buffer);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,grids.get(id)!);
  }
  let previous='';
  function draw(view:Viewport,shown:Tile[],datum:number,night:boolean,amount:number,streets:boolean) {
    // Clip in the ground plane, allowing for the entire range of elevation in the vertex shader.
    const top=-1-datum*lift(view);
    const bottom=view.h+1+(4096-datum)*lift(view);
    const corners=[unproject(view,-1,top),unproject(view,-1,bottom),unproject(view,view.w+1,top),unproject(view,view.w+1,bottom)];
    const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
    const left=Math.min(...xs),right=Math.max(...xs),north=Math.min(...ys),south=Math.max(...ys);
    const visible=shown.filter(t=>t.x<right&&t.y<south&&t.x+t.span>left&&t.y+t.span>north);
    const signature=streets?'':[view.x,view.y,view.w,view.h,view.ratio,view.scale,view.rotation,view.tilt,datum,amount,...visible.map(t=>t.id)].join();
    if(signature&&signature===previous)return;
    previous=signature;

    gl.useProgram(p);
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(camera,Math.cos(view.rotation),Math.sin(view.rotation),view.scale,view.scale*Math.cos(view.tilt));
    gl.uniform4f(screen,view.w,view.h,lift(view),datum);
    if(night)gl.uniform4f(street,.048,.092,.18,amount*.79);
    else gl.uniform4f(street,.87,.83,.75,amount*.36);
    let level=0;
    for(const t of visible) {
      const density=t.span*view.scale;
      const n=view.tilt===0 ? 1 : density<320 ? 64 : density<700 ? 128 : 256;
      const step=n/t.span;
      const x=Math.max(0,Math.floor((left-t.x)*step)),y=Math.max(0,Math.floor((north-t.y)*step));
      const w=2**Math.ceil(Math.log2(Math.min(n,Math.ceil((right-t.x)*step))-x));
      const h=2**Math.ceil(Math.log2(Math.min(n,Math.ceil((south-t.y)*step))-y));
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
      }
      grid(w,h);
      gl.uniform3i(crop,Math.min(x,n-w),Math.min(y,n-h),w+1);
      gl.uniform4f(tile,t.x-view.x,t.y-view.y,t.span,n+1);
      gl.drawElements(gl.TRIANGLES,6*w*h,gl.UNSIGNED_INT,0);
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

export function terrain(canvas:HTMLCanvasElement,labels:HTMLCanvasElement,theme:ThemeId,mode:BaseMap,refresh:()=>void,onFailure:()=>void) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true});
  // Dense boundary strokes can block the compositor for seconds on software GL. Keep the full mesh on WebGL.
  const info=gl?.getExtension('WEBGL_debug_renderer_info');
  const software=gl&&info&&/swiftshader|llvmpipe|software rasterizer|microsoft basic render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  const inkOptions:CanvasRenderingContext2DSettings|undefined=software?{willReadFrequently:true}:undefined;
  const overlay=labels.getContext('2d',inkOptions)!;
  let relief=gl&&!gl.isContextLost()?renderer(gl):null;
  const worker = new PaintWorker();
  const tiles: Tile[]=[];
  const index=new Map<string,Tile>();
  const ready=new Set<Tile>();
  const abort=new AbortController();
  let level=6;
  const pending=new Set<Tile>();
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
  worker.onmessage=({data}:{data:{id:string;pixels?:Uint8ClampedArray;cover?:Uint8Array;cancelled?:boolean}})=>{
    const t=index.get(data.id)!;
    pending.delete(t);
    if (data.cancelled) return refresh();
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

  function draw(view:Viewport,roads:boolean,destination?:Camera,focus?:{x:number;y:number},zoomAnchor?:Point,hint?:Point,moving=false) {
    const shown:Tile[]=[];
    const waiting:Tile[]=[];
    const density=view.scale*Math.min(2,view.ratio);
    const local=Math.max(6.8,view.w/170,view.h/(185*Math.cos(view.tilt)));
    level=density<.43?6:density<1.65?8:view.scale<local||!installed('ground')?10:12;
    const radius=.5*view.scale*(Math.abs(Math.cos(view.rotation))+Math.abs(Math.sin(view.rotation)));
    const rise=4096*lift(view);
    const vertical=Math.cos(view.tilt);
    const top=view.scale>14 ? -rise : 0;
    const frame=[[-30,top-30],[view.w+30,top-30],[-30,view.h+rise+30],[view.w+30,view.h+rise+30]]
      .map(([x,y])=>unproject(view,x,y));
    const xs=frame.map(p=>p[0]),ys=frame.map(p=>p[1]);
    const west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...ys),south=Math.max(...ys);
    for(const t of tiles) {
      if (t.level>level || t.failed) continue;
      // Test both pairs of separating axes; a distant coarse tile can be hundreds of kilometres wide.
      if (t.x>east||t.x+t.span<west||t.y>south||t.y+t.span<north) continue;
      const [x,y]=project(view,t.x+t.span/2,t.y+t.span/2);
      const half=t.span*radius;
      if (x< -half-30 || x>view.w+half+30 || y<top-half*vertical-30 || y>view.h+rise+half*vertical+30) continue;
      if(t.data) {
        shown.push(t);
        ready.delete(t);ready.add(t);
      } else if (!pending.has(t)) waiting.push(t);
    }
    let fine=0,medium=0;
    for(const t of pending) {
      if(t.level<10)continue;
      if(t.level===12)fine++;
      else medium++;
      const margin=t.span*.1;
      if (hosted && (level<t.level || t.x>east+margin || t.x+t.span<west-margin || t.y>south+margin || t.y+t.span<north-margin)) {
        worker.postMessage({abort:t.id});
      }
    }
    const distance=(t:Tile)=>Math.abs(view.x-t.x-t.span/2)+Math.abs(view.y-t.y-t.span/2);
    const target=destination??view;
    const [aimX,aimY]=zoomAnchor??[target.x,target.y];
    waiting.sort((a,b)=>a.level-b.level||distance(a)-distance(b));
    for(const t of waiting) {
      if (pending.size>=6) break;
      // Finish the exact patch under the pointer first. Neighbours may leave the viewport on the next wheel event.
      if (moving && t.level>=10 && (aimX<t.x || aimX>=t.x+t.span || aimY<t.y || aimY>=t.y+t.span)) continue;
      // Leave bandwidth for buildings instead of starting six multi-megabyte elevation requests.
      if (t.level===10 && hosted && medium++>=(roads?1:3)) continue;
      if (t.level===12 && hosted && fine++>=2) break;
      pending.add(t);
      const first=t.level===6 ? arrival('land','/atlas/terrain/'+t.id+'.dat') : undefined;
      const lights=t.level===6&&mode==='lights' ? arrival('land','/atlas/lights/'+t.id+'.dat') : undefined;
      const ports=[first,lights].flatMap(p=>p?[p.port]:[]);
      worker.postMessage({id:t.id,theme,mode,port:first?.port,lights:lights?.port},ports);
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
    const enabled=roads&&view.scale>=detailAt[0];
    if (relief) relief.draw(view,shown,datum,theme==='yozakura',wash,enabled);
    else flat(overlay,view,shown);
    const centered=!!focus&&Math.abs(target.x-focus.x)<.02&&Math.abs(target.y-focus.y)<.02;
    if(roads&&(centered||Math.max(view.scale,target.scale)>=detailAt[0]))city??=streets(relief?gl:null,overlay,theme,refresh,onFailure);
    const approach=zoomAnchor?{...target,x:zoomAnchor[0],y:zoomAnchor[1]}:target;
    city?.draw(enabled?view:undefined,surface,datum,roads?approach:undefined,roads&&centered,hint);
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
  return {draw,altitude,elevation,landClass,overlay,inkOptions,dispose};
}
