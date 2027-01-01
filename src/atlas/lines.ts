import { inGroup } from './venues';
import { hosted } from '../lib/online';
import gridIndex from './venueCells.json';
import { getData, unpack, type City, type Era, type Layer, type Row, type Spot, type Topic } from './gazetteer';
import { contains, overlaps, palette, type Altitude, type Rect } from './labels';
import { lift, project, unproject, type Point, type Viewport } from './space';
import type { ThemeId } from '../types';

type Pack = [string,string|number,number[][],Point?][];
type Curve = {bounds:Rect;points:Float64Array};
export type Outline = {id:string;name:string;anchor?:Point;parts:Curve[];bounds:Rect};
export type Scene={layer:Layer;split?:boolean;roadLines?:Point[][];muted?:boolean;group?:string;street?:boolean;path?:(City|Spot)[];spread?:Map<string,number>;lessons?:Record<string,{title:string}>;wards?:Set<string>;era:Era;selected?:City;spot?:Spot};
type Bounds=Record<string,Rect>;
const districts:Record<string,number[][]>=gridIndex;
const square=(point:Spot)=>Math.floor(point.x/32)*2048+Math.floor(point.y/32);

function decode(raw:Pack):Outline[] {
  return raw.filter(a=>a[2].length).map(([id,label,rings,anchor])=>{
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
    const parts=rings.map(data=>{
      let x=0,y=0,left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      const points=new Float64Array(data.length);
      for(let i=0;i<data.length;i+=2) {
        x+=data[i]/64;y+=data[i+1]/64;
        left=Math.min(x,left); right=Math.max(x,right);
        top=Math.min(y,top); bottom=Math.max(y,bottom);
        points[i]=x; points[i+1]=y;
      }
      l=Math.min(l,left); r=Math.max(r,right); t=Math.min(t,top); b=Math.max(b,bottom);
      return {points,bounds:[left,top,right,bottom] as Rect};
    });
    return {id,name:String(label),anchor,parts,bounds:[l,t,r,b]};
  });
}

function bounds(view:Viewport):Rect {
  const ground=view.h+lift(view)*3800;
  const top=view.scale>14?-lift(view)*3800:0;
  const pts=[[0,top],[0,ground],[view.w,top],[view.w,ground]].map(([x,y])=>unproject(view,x,y));
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
}

function inside(outlines:Outline[],pt:Point) {
  for(const area of outlines) {
    if(!contains(area.bounds,pt)) continue;
    const [x,y]=pt;
    let contained=false;
    for(const ring of area.parts) {
      if(!contains(ring.bounds,pt)) continue;
      const v=ring.points;
      for(let i=0,j=v.length-2;i<v.length;j=i,i+=2) {
        if ((v[i+1]>y)!==(v[j+1]>y)&&x<(v[j]-v[i])*(y-v[i+1])/(v[j+1]-v[i+1])+v[i]) contained=!contained;
      }
    }
    if(contained) return area;
  }
}

function brush(ctx:CanvasRenderingContext2D,view:Viewport,box:Rect,altitude:Altitude) {
  const c=Math.cos(view.rotation)*view.scale,s=Math.sin(view.rotation)*view.scale,k=Math.cos(view.tilt);
  const up=lift(view),h=view.h/2,w=view.w/2;
  return (part:Outline,close=true,sharp=true)=>{
    for(const curve of part.parts) {
      if(!overlaps(curve.bounds,box,0)) continue;
      const p=curve.points;
      let endX=-Infinity,endY=-Infinity;
      for(let i=0;i<p.length;i+=2) {
        const x=p[i]-view.x,y=p[i+1]-view.y;
        const dx=w+c*x-s*y;
        const dy=h+(s*x+c*y)*k;
        if(i>0&&Math.abs(endX-dx)+Math.abs(endY-dy)<.71&&i<p.length-2) continue;
        endX=dx;endY=dy;
        const near=dx>-20&&dy>-20-up*3900&&dx<view.w+20&&dy<view.h+20+up*3900;
        const sy=dy-((sharp&&near&&up>0)?altitude(p[i],p[i+1])*up:0);
        if(i===0)ctx.moveTo(dx,sy);
        else ctx.lineTo(dx,sy);
      }
      if(close)ctx.closePath();
    }
  };
}

function drawLines(ctx:CanvasRenderingContext2D,view:Viewport,theme:ThemeId,box:Rect,altitude:Altitude,
   scene:Scene,prefs:Outline[],areas:Outline[],water:Outline[],tracks:Outline[],streams:Outline[]) {
  const c=palette[theme];
  const draw=brush(ctx,view,box,altitude);
  const past=scene.layer==='period';
  const country=view.scale<.83;
  const dark=theme==='yozakura';
  const {selected}=scene;
  const stroke=(color:string,width:number,opacity:number)=>{
    ctx.lineWidth=width;
    ctx.strokeStyle=color;
    ctx.globalAlpha=opacity;
    ctx.stroke();
  };
  ctx.save();
  ctx.lineJoin='round';
  ctx.lineCap='round';
  if (!country&&water.length) {
    for (const area of water) {
      if(!overlaps(area.bounds,box,0))continue;
      ctx.beginPath();
      draw(area);
      ctx.fillStyle=dark?'#17344c':theme==='ukiyo'?'#32718b':theme==='glass'?'#95d4e4':'#aecfca';
      ctx.globalAlpha=1;
      ctx.fill('evenodd');
      stroke(dark?'#a98e75':theme==='ukiyo'?'#ebd8ab':'#648a8a',.88,.8);
    }
  }
  if(!past&&view.scale<2.2){
    ctx.beginPath();
    for(const area of prefs) if(overlaps(box,area.bounds,0))draw(area,true,!country);
    stroke(c.island,country?.68:1.08,country?.32:.49);
  }
  let periodTarget:Outline|undefined;
  if(areas.length) {
    const focus:Outline[]=[];
    if(selected&&past) periodTarget=inside(areas,[selected.x,selected.y]);
    ctx.beginPath();
    for(const area of areas) {
      if(!overlaps(area.bounds,box,0))continue;
      if(past?area===periodTarget:selected&&(area.id===selected.id||scene.wards?.has(area.id))) {
        focus.push(area);
      }
      draw(area,true,!country);
    }
    if (past)stroke(c.halo,country?1.45:2.1,country?.3:.58);
    stroke(c.ink,past?.88:.75,past?(country?.44:.79):scene.layer==='places'?.43:.22);
    const clean=scene.layer==='places'||past;
    for (const area of focus) {
      ctx.beginPath();
      draw(area);
      ctx.fillStyle=c.red;
      ctx.globalAlpha=past?.17:clean?.115/Math.max(1,view.scale/18):.04;
      ctx.fill('evenodd');
      if (clean) {
        stroke(c.halo,focus.length>1?1.65:3,.75);
        stroke(c.red,focus.length>1?.95:1.45,focus.length>1?.74:.9);
      }
    }
  }
  if(streams.length) {
    const primary=scene.layer==='rivers';
    const level=view.scale;
    const thick=level<.8?1:Math.min(1.95,.82+level/29);
    const ink=dark?'#9dd0dd':theme==='ukiyo'?'#144a73':theme==='glass'?'#175d8c':'#1e6787';
    for(const branch of [1,2,3,4]){
      if(branch===4&&!scene.spot||branch===1&&level<2||branch===2&&level<.5)continue;
      ctx.beginPath();
      for(const line of streams){
        const kind=scene.spot?.id===line.id?4:+line.name;
        if(kind===branch&&overlaps(line.bounds,box,0))draw(line,false,level>1.1);
      }
      if(branch===4){
        stroke(c.halo,5.4,.95);
        stroke(c.red,3.1,1);
      } else {
        const width=thick*(branch===3?1.66:branch===2?1:.76);
        if(primary&&branch===3)stroke(c.halo,width+1.15,.7);
        stroke(ink,width,primary?(branch===3?.92:branch===2?.7:.48):.4);
      }
    }
  }
  if(tracks.length) {
    for(let i=2;i>=0;i--){
      if (i===2&&view.scale<1.24 || i===1&&view.scale<.4) continue;
      ctx.beginPath();
      for(const line of tracks) if (+line.name===i&&overlaps(line.bounds,box,0))draw(line,false,view.scale>1);
      const width=(i===0?2.1:i===1?1.4:1)*Math.min(1.6,.72+view.scale/11);
      stroke(c.halo,width+1.7,.9);
      stroke(i===0?c.red:i===1?c.ink:dark?'#a2dfde':'#245e60',width,.94);
    }
  }
  ctx.restore();
  return periodTarget;
}

function riverAt(screen:Point,pt:Point,view:Viewport,altitude:Altitude,streams:Outline[],pad:number) {
  let best=pad**2,found='';
  const cos=Math.cos(view.tilt),depth=lift(view);
  const span=(pad+depth*460)/cos/view.scale;
  const [x,y]=screen;
  for(const line of streams){
    if(!contains(line.bounds,pt,span))continue;
    if(+line.name===1&&view.scale<2||+line.name===2&&view.scale<.5)continue;
    for(const {bounds,points:p} of line.parts){
      if(!contains(bounds,pt,span))continue;
      for(let i=2;i<p.length;i+=2) {
        const px=p[i-2],py=p[i-1],qx=p[i],qy=p[i+1];
        if(Math.min(px,qx)>pt[0]+span||Math.max(px,qx)<pt[0]-span||
           Math.min(py,qy)>pt[1]+span||Math.max(py,qy)<pt[1]-span)continue;
        const [ax,ay]=project(view,px,py,view.scale>1.1?altitude(px,py):0);
        const [bx,by]=project(view,qx,qy,view.scale>1.1?altitude(qx,qy):0);
        const dx=bx-ax,dy=by-ay;
        const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));
        const d=(ax+t*dx-x)**2+(ay+t*dy-y)**2;
        if(d<best){best=d;found=line.id;}
      }
    }
  }
  return found;
}

export function collection(invalidate:()=>void,fail:()=>void) {
  const pending=new Set<string>();
  const whole=new Set<string>();
  const cache=new Map<string,unknown>();
  const abort=new AbortController();
  let modern:Outline[]=[],past:Outline[]=[],pref:Outline[]=[];
  let waterways:Outline[]=[];
  let points=new Map<string,Spot>();
  let latest:Viewport;
  let elevation:Altitude;
  function read<R,T>(path:string,transform:(value:R)=>T,priority:RequestPriority='auto'):T|undefined {
    if(cache.has(path)) {
      const record=cache.get(path) as T;
      cache.delete(path);cache.set(path,record);
      return record;
    }
    if(!pending.has(path)) {
      pending.add(path);
      getData<R>(path,abort.signal,priority).then(data=>{
        if(abort.signal.aborted)return;
        cache.set(path,transform(data));
        pending.delete(path);
        if(cache.size>54)cache.delete(cache.keys().next().value!);
        invalidate();
      }).catch(()=>{
        if(abort.signal.aborted)return;
        if(path.startsWith('venue-cells/')) {
          whole.add(path.split('/')[1].slice(0,2));
          invalidate();
        } else fail();
      });
    }
  }
  const shapes=(path:string)=>read(path,decode,path.startsWith('period/2026/')?'low':'auto')??[];
  function areas(year:Era,box:Rect,v:Viewport,priority?:string) {
    const limits=read('period/'+year+'/bounds',(d:Bounds)=>d);
    if(!limits)return [];
    const dx=(b:Rect)=>Math.max(0,b[0]-v.x,v.x-b[2]),dy=(b:Rect)=>Math.max(0,b[1]-v.y,v.y-b[3]);
    const dist=(b:Rect)=>dx(b)**2+dy(b)**2;
    const nearby=Object.entries(limits).filter(([,b])=>overlaps(b,box,0))
      .sort(([p,a],[q,b])=>p===priority?-1:q===priority?1:dist(a)-dist(b));
    return nearby.map(([code])=>code);
  }
  function marks(topic:Topic,path:string) {
    return read(path,(rows:Row[])=>rows.map(row=>unpack(topic,row)))??[];
  }
  function render(ctx:CanvasRenderingContext2D,view:Viewport,theme:ThemeId,scene:Scene,altitude:Altitude,today?:CanvasRenderingContext2D,moving=false) {
    const box=bounds(view),k=view.scale,layer=scene.layer;
    latest=view;elevation=altitude;
    const ids=k>=.82?areas(2026,box,view,scene.selected?.pref):[];
    pref=k<2.2?shapes('boundaries'):[];
    modern=k>=1.48?ids.slice(0,9).flatMap(pid=>shapes('period/2026/'+pid)):[];
    past=[];
    if(layer==='period') {
      if(scene.era==='kuni'){
        if(k>=3.3)past=areas('kuni',box,view).slice(0,12).flatMap(id=>shapes('period/kuni/'+id));
        if(!past.length)past=shapes('period/kuni/map');
      } else if(k>=1.48) {
        past=scene.era===2026?modern:areas(scene.era,box,view,scene.selected?.pref)
          .slice(0,12).flatMap(pid=>shapes('period/'+scene.era+'/'+pid));
      }
    }
    const lakes=k>=.83?shapes('lakes'):[];
    const rail=layer==='stations'?shapes('rail'):[];
    let streams:Outline[]=[];
    if(layer==='rivers'&&k>=2.85){
      const regions=new Set(ids.slice(0,9));
      if(scene.spot)regions.add(scene.spot.id.slice(1,3));
      streams=[...regions].flatMap(p=>shapes('streams/'+p));
    }
    if(!streams.length&&(layer==='rivers'||layer==='nature'&&k>=1.2))streams=shapes('overview/streams');
    const periodTarget=drawLines(ctx,view,theme,box,altitude,scene,pref,layer==='period'?past:modern,lakes,rail,streams);
    let spots:Spot[]=[];
    if(!scene.muted&&(layer==='venues'||scene.street)) {
      const keep=(p:Spot)=>p.x>=box[0]&&p.x<=box[2]&&p.y>=box[1]&&p.y<=box[3]&&inGroup(p.detail,scene.group);
      if(k<3.2) spots=marks('venues','overview/venues').filter(keep);
      else for(const pid of ids.slice(0,6)){
        const cells=hosted && scene.street && !whole.has(pid) && !cache.has('venues/'+pid) && districts[pid];
        if(cells){
          const active:[number,Spot][]=[];
          for(const [i,rect] of cells.entries()){
            if(!overlaps(rect as Rect,box,0))continue;
            const file='venue-cells/'+pid+'-'+i;
            if(moving&&!cache.has(file))continue;
            const batch=read<[number,Row][],[number,Spot][]>(file,
              rows=>rows.map(([n,row])=>[n,unpack('venues',row)]),'low');
            if(batch)for(const pair of batch)if(keep(pair[1]))active.push(pair);
          }
          // Preserve collision tie-breaks from the original prefecture ledger across cell boundaries.
          active.sort(([i,a],[j,b])=>square(a)-square(b)||i-j);
          for(const [,point] of active)spots.push(point);
          continue;
        }
        if(moving&&scene.street&&!cache.has('venues/'+pid))continue;
        const group=read<Row[],Map<number,Spot[]>>('venues/'+pid,rows=>{
          const grid=new Map<number,Spot[]>();
          for(const row of rows){
            const point=unpack('venues',row);
            const id=square(point);
            if(!grid.has(id))grid.set(id,[]);
            grid.get(id)!.push(point);
          }
          return grid;
        },scene.street?'low':'auto');
        if(!group)continue;
        for(let x=Math.floor(box[0]/32);x<=box[2]/32;x++)
          for(let y=Math.floor(box[1]/32);y<=box[3]/32;y++){
            const batch=group.get(x*2048+y);
            if(batch)spots.push(...batch.filter(keep));
          }
      }
    } else if(!scene.muted&&layer!=='places'&&layer!=='period') {
      if(k<2||layer==='rivers'&&k<2.85) spots=marks(layer,'overview/'+layer);
      else spots=ids.slice(0,9).flatMap(pid=>marks(layer,layer+'/'+pid));
    }
    waterways=layer==='rivers'?streams:[];
    if(waterways.length)points=new Map(spots.map(s=>[s.id,s]));
    const modernTarget=today&&drawLines(today,view,theme,box,altitude,scene,pref,modern,lakes,rail,streams);
    return {spots,periodTarget,history:layer==='period'?past:[],modern,modernTarget};
  }
  function pick(screen:Point,pad=5) {
    let pt=unproject(latest,...screen);
    for(let n=0;n<3;n++)pt=unproject(latest,screen[0],screen[1]+elevation(...pt)*lift(latest));
    const current=inside(modern,pt);
    const key=waterways.length?riverAt(screen,pt,latest,elevation,waterways,pad):'';
    let river=key?points.get(key):undefined;
    if(river&&current&&current.id.slice(0,2)===river.cid.slice(0,2))river={...river,cid:current.id};
    return {point:pt,current,river,historical:inside(past,pt),province:inside(pref,pt)};
  }
  return {render,pick,dispose(){abort.abort();cache.clear();}};
}
