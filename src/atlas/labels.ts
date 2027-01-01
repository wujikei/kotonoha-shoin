import { venueTypes } from './venues';
import type { Outline, Scene } from './lines';
import type { ThemeId } from '../types';
import type { City, Gazetteer, Spot } from './gazetteer';
import { metersAt, project, xy, type Point, type Viewport } from './space';

export type Rect=[number,number,number,number];
export type Hit = {box:Rect;point:Point;target:City|Spot;cluster?:City[]};
export type Altitude = (x:number,y:number)=>number;
type Color = {ink:string;halo:string;pin:string;red:string;redInk:string;sea:string;island:string};
export const palette:Record<ThemeId,Color>={
  washi:{ink:'#132e2d',halo:'#f8f3dd',pin:'#275752',red:'#9e301a',redInk:'#fff6dd',sea:'#264f59',island:'#284e43'},
  ukiyo:{ink:'#132d4c',halo:'#fff1d4',pin:'#1c3c58',red:'#9e2e14',redInk:'#fffae7',sea:'#c3e4eb',island:'#0c293f'},
  glass:{ink:'#183448',halo:'#f7ffff',pin:'#155477',red:'#144c7e',redInk:'#fff',sea:'#15476a',island:'#104768'},
  yozakura:{ink:'#ffe9c7',halo:'#131e2b',pin:'#ffe4bb',red:'#f4ae9f',redInk:'#231b1c',sea:'#91b4c9',island:'#f8dfa9'},
  anime:{ink:'#102d54',halo:'#fffef9',pin:'#15365c',red:'#bb382d',redInk:'#fffefa',sea:'#174476',island:'#f3c987'},
};
const seas: [string,number,number,number,number][]=[
  ['日本海',135.34,39.55,0,1.7],['太平洋',141.1,32.7,0,1.6],
  ['東シナ海',125.8,29,.28,2],['オホーツク海',144.65,45.5,.3,2],
  ['瀬戸内海',133.5,34.18,.9,8],['相模湾',139.39,35.09,2,13],
  ['駿河湾',138.56,34.76,1.6,12],['陸奥湾',141,41.02,1.4,12],
  ['有明海',130.27,32.93,2.8,12],['若狭湾',135.6,35.79,1.6,9],
  ['大阪湾',135.19,34.52,2,14],['伊勢湾',136.73,34.77,2,14],
  ['東京湾',139.87,35.43,2.7,16],['琵琶湖',136.1,35.27,4,20],
  ['津軽海峡',140.4,41.43,1.5,10],['宗谷海峡',142.15,45.71,1.5,10],
  ['土佐湾',133.67,33.12,.9,6],['富山湾',137.22,36.93,1.2,10],
];
const islandNames: [string,number,number][]=[
  ['北海道',143.18,43.67],['本州',138.8,36.62],['四国',133.45,33.7],
  ['九州',130.96,32.76],['沖縄本島',128,26.45],['佐渡島',138.38,38.03],['淡路島',134.81,34.39],
];

function nameRank(spot:Spot) {
  return spot.rank+(spot.topic==='venues'&&!/[一-龥ぁ-ヿ]/.test(spot.name)?4:0);
}

function venueInk(type:string,theme:ThemeId,color:Color) {
  const night=theme==='yozakura';
  switch(venueTypes[type]?.[3]) {
    case '山海与公园': return night?'#9adebb':'#206448';
    case '美术与现场': return night?'#ffba84':'#a54218';
    case '遗迹与信仰': return color.red;
    case '手艺与味道': return night?'#ffd48c':'#96580d';
    default:return night?'#a8d9f5':'#255275';
  }
}

export function visible([x,y]:Point,v:Viewport,margin=3) {
  return x> -margin && y> -margin && x<v.w+margin && y<v.h+margin;
}
export function contains([l,t,r,b]:Rect,[x,y]:Point,margin=0) {
  return x>=l-margin&&x<=r+margin&&y>=t-margin&&y<=b+margin;
}
export function overlaps([l,t,r,b]:Rect,[x,y,w,h]:Rect,gap:number) {
  return !(l>w+gap||r<x-gap||t>h+gap||b<y-gap);
}
export function closest(hits:Hit[],pt:Point,pad:number) {
  const direct=hits.find(h=>contains(h.box,pt,2));
  if(direct) return direct;
  let result:Hit|undefined,dist=pad;
  for(const h of hits) {
    const d=Math.hypot(pt[0]-h.point[0],pt[1]-h.point[1]);
    if(d<dist){dist=d;result=h;}
  }
  return result;
}

function dot(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,color:string,halo:string,line=1.5) {
  ctx.beginPath();
  ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fillStyle=color;
  ctx.fill();
  ctx.strokeStyle=halo;
  ctx.lineWidth=line;
  ctx.stroke();
}

function pin(ctx:CanvasRenderingContext2D,color:Color,[x,y]:Point,name:string,low:boolean) {
  ctx.save();
  ctx.font='600 16px "Noto Serif JP","Yu Mincho",serif';
  const width=Math.ceil(ctx.measureText(name).width/2)+12;
  const offset=low?27:-27;
  ctx.fillStyle=color.red;
  ctx.beginPath();
  ctx.roundRect(x-width,y+offset-16,2*width,32,3);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x-8,y+offset*.48);
  ctx.lineTo(x+8,y+offset*.48);
  ctx.lineTo(x,y);
  ctx.fill();
  ctx.fillStyle=color.redInk;
  ctx.textAlign='center';
  ctx.fillText(name,x,y+offset);
  dot(ctx,x,y,4.2,color.red,color.halo,2);
  ctx.restore();
  return [x-width,y+offset-16,x+width,y+offset+16] as Rect;
}

export function paintLabels(ctx:CanvasRenderingContext2D,view:Viewport,theme:ThemeId,heights:Altitude,
    data:Gazetteer,scene:Scene,hover:string,boxes:Rect[],spots:Spot[],history:Outline[],periodTarget?:Outline) {
  const {w,h,scale}=view, small=Math.min(w,h)<480;
  const color=palette[theme];
  const occupied=boxes.slice();
  const free=(box:Rect,gap:number)=>box[0]>4&&box[2]<w-4&&box[1]>2&&box[3]<h-3&&!occupied.some(b=>overlaps(b,box,gap));
  const hits:Hit[]=[];
  const later:Hit[]=[];
  ctx.save();
  ctx.lineJoin='round';
  ctx.textBaseline='middle';
  ctx.textAlign='center';
  ctx.globalAlpha=.71;
  for(const [label,lng,lat,min,max] of seas) {
    if(scale<min||scale>max) continue;
    const [x,y]=project(view,...xy(lng,lat));
    if(!visible([x,y],view)) continue;
    const size=min<1?(small?14:20):14;
    const width=size*(label.length-.48);
    const box:Rect=[x-width,y-size/2,x+width,y+size/2];
    if (!free(box,8)) continue;
    ctx.font='400 '+size+'px "Noto Serif JP","Yu Mincho",serif';
    ctx.fillStyle=color.sea;
    [...label].forEach((char,i)=>ctx.fillText(char,x+size*1.78*(i-(label.length-1)/2),y));
  }
  ctx.globalAlpha=1;
  const {layer,spot,selected,path,spread}=scene;
  if(scene.roadLines?.length){
    ctx.save();
    ctx.lineCap='round';
    ctx.beginPath();
    for(const line of scene.roadLines) {
      for(let i=0;i<line.length;i++){
        const [x,y]=line[i];
        const [a,b]=project(view,x,y,heights(x,y));
        if(i===0)ctx.moveTo(a,b);
        else ctx.lineTo(a,b);
      }
    }
    ctx.lineWidth=5.2;ctx.strokeStyle=color.halo;ctx.stroke();
    ctx.lineWidth=2.6;ctx.strokeStyle=color.red;ctx.stroke();
    ctx.restore();
  }
  if((spread||scene.roadLines||scene.lessons)&&path){
    const density=Math.min(1,Math.max(.23,scale*.72));
    const items=scene.lessons&&selected?[selected,...path.filter(c=>c!==selected)]:path;
    for(const city of items){
      const point=project(view,city.x,city.y,heights(city.x,city.y));
      if(!visible(point,view))continue;
      const [x,y]=point;
      if(scene.lessons&&!('topic' in city)){
        const nearby=hits.find(h=>Math.hypot(x-h.point[0],y-h.point[1])<(small?27:23));
        if(nearby&&!('topic' in nearby.target)){
          const [a,b]=nearby.point;
          nearby.box=[a-11,b-11,a+11,b+11];
          nearby.cluster??=[nearby.target];
          nearby.cluster.push(city);
          continue;
        }
      }
      const radius=city===selected||city.id===hover?9:
        scene.roadLines?Math.min(6,2.6+scale*.48):path.length<48?4+Math.min(8,Math.log2(spread?.get(city.id)??1)*1.7):
        2+density*1.7+Math.min(8,Math.log2(spread?.get(city.id)??1)*(.5+density));
      const box:Rect=[x-radius,y-radius,x+radius,y+radius];
      hits.push({point,target:city,box});
    }
    const priority=(hit:Hit)=>hit.target===selected?2:hit.target.id===hover?1:0;
    hits.sort((a,b)=>priority(b)-priority(a));
    const r0=small?13:15;
    ctx.font='600 '+r0+'px "Noto Serif JP",serif';
    const captions:[string,Rect,boolean][]=[];
    for(let i=hits.length-1;i>=0;i--){
      const {point:[x,y],box,target,cluster}=hits[i];
      const r=box[2]-x;
      dot(ctx,x,y,r,target===selected||target.id===hover?color.pin:color.red,color.halo,1.4);
      if(cluster){
        ctx.save();
        ctx.font='600 13px sans-serif';
        ctx.fillStyle=color.redInk;
        ctx.fillText(String(cluster.length),x,y+.7);
        ctx.restore();
      }
    }
    if(scene.lessons)occupied.push(...hits.map(h=>h.box));
    for(const hit of hits){
      const {target,point:[x,y],box}=hit;
      if('topic'in target)continue;
      const name=hit.cluster&&!priority(hit)?target.label+'ほか':target.label;
      const radius=box[2]-x;
      if(!priority(hit)&&!scene.lessons&&!free(box,1))continue;
      const length=ctx.measureText(name).width*.5+3;
      const gap=scene.lessons?7:3;
      const dx=length+radius+gap,dy=r0*.6+radius+gap+1;
      const candidates:Point[]=[[x,y-dy],[x,y+dy],[x+dx,y],[x-dx,y]];
      const anchor=candidates.map(([a,b]):Rect=>[a-length,b-r0*.6,a+length,b+r0*.6]).find(rect=>free(rect,6));
      if(!scene.lessons)occupied.push(box);
      if(!anchor)continue;
      occupied.push(anchor);
      captions.push([name,anchor,!!priority(hit)]);
      hit.box=[Math.min(box[0],anchor[0]),Math.min(box[1],anchor[1]),Math.max(box[2],anchor[2]),Math.max(box[3],anchor[3])];
    }
    for(const [name,[l,t,r,b],active] of captions){
      ctx.lineWidth=4;ctx.strokeStyle=color.halo;ctx.strokeText(name,(l+r)/2,(t+b)/2);
      ctx.fillStyle=active?color.pin:color.ink;ctx.fillText(name,(l+r)/2,(t+b)/2);
    }
    ctx.restore();
    return hits;
  }
  if(path?.length){
    const route=path.map(p=>project(view,p.x,p.y,heights(p.x,p.y)));
    const comparing=layer==='stations';
    if(!comparing) {
      ctx.save();
      ctx.beginPath();
      route.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
      ctx.lineWidth=5.6;ctx.strokeStyle=color.halo;ctx.globalAlpha=.83;ctx.stroke();
      ctx.globalAlpha=1;ctx.lineWidth=2.9;ctx.strokeStyle=color.red;
      ctx.setLineDash([7,4]);ctx.stroke();
      ctx.restore();
    }
    const stops=path.map((city,i)=>({city,i,point:route[i]})).filter(v=>visible(v.point,view));
    if(selected)stops.sort((a,b)=>Number(b.city===selected)-Number(a.city===selected));
    for(const {city,i,point} of stops) {
      const [a,b]=point;
      const candidates:Point[]=[point,[a,b-34],[a,b+34],[a+34,b],[a-34,b],[a+32,b+32],[a-32,b-32]];
      const center=candidates.find(([x,y])=>free([x-13,y-13,x+13,y+13],1));
      if(!center)continue;
      const [x,y]=center;
      if(center!==point) {
        ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(x,y);
        ctx.lineWidth=2;ctx.strokeStyle=color.red;ctx.stroke();
      }
      const hit:Rect=[x-13,y-13,x+13,y+13];
      hits.push({box:hit,point:center,target:city});
      occupied.push(hit);
      const active=city===selected||hover===city.id;
      dot(ctx,x,y,active?14:12,active?color.red:color.halo,active?color.halo:color.red,2);
      ctx.font='bold 14px sans-serif';ctx.fillStyle=active?color.redInk:color.red;
      ctx.fillText(String(i+1),x,y+.6);
    }
    for(const hit of hits){
      const city=hit.target;
      const [x,y]=hit.point;
      let title:string;
      if ('cid'in city) {
        const local=data.byId.get(city.cid)!;
        const shared=path.some(s=>s!==city&&'cid'in s&&s.cid===city.cid);
        const operator=city.detail.split('・')[0].replace(/(.*)旅客鉄道$/,'JR$1');
        title=shared?operator:(local.pref==='13'&&local.name.endsWith('区')?'東京 ':'')+local.name;
      } else title=city.label;
      const size=small?14:17;
      const length=title.length*size/2+5;
      const dx=length+17;
      const points:Point[]=[[x+dx,y],[x-dx,y],[x,y-31],[x,y+31]];
      const box=points.map(([a,b]):Rect=>[a-length,b-11,a+length,b+11]).find(rect=>free(rect,3));
      if(!box)continue;
      const a=(box[0]+box[2])/2,b=(box[1]+box[3])/2;
      ctx.font='bold '+size+'px "Noto Serif JP",serif';
      ctx.lineWidth=4.9;ctx.strokeStyle=color.halo;ctx.strokeText(title,a,b);
      ctx.fillStyle=comparing||city===selected||hover===city.id?color.red:color.ink;ctx.fillText(title,a,b);
      occupied.push(box);
      hit.box=[Math.min(hit.box[0],box[0]),Math.min(hit.box[1],box[1]),Math.max(hit.box[2],box[2]),Math.max(hit.box[3],box[3])];
    }
  }
  const hasTopic=layer!=='places'&&layer!=='period'||!!scene.street;
  if (history.length) {
    if(selected&&periodTarget) {
      const point=project(view,selected.x,selected.y,heights(selected.x,selected.y));
      if (visible(point,view)){
        if(scene.split){
          dot(ctx,point[0],point[1],5,color.pin,color.halo,1.5);
          occupied.push([point[0]-6,point[1]-6,point[0]+6,point[1]+6]);
        }else occupied.push(pin(ctx,color,point,periodTarget.name,point[1]<56));
      }
    }
    for (const area of history) {
      if(area===periodTarget)continue;
      const [l,t,r,b]=area.bounds;
      if ((r-l)*scale<26||(b-t)*scale<18)continue;
      const [ax,ay]=area.anchor??[(l+r)/2,(t+b)/2];
      const [sx,sy]=project(view,ax,ay,heights(ax,ay));
      if(!visible([sx,sy],view))continue;
      const w=area.name.length*6.6;
      const label:Rect=[sx-w,sy-8,sx+w,sy+8];
      if(!free(label,7)||!area.name||!visible([label[0],sy],view)||!visible([label[2],sy],view))continue;
      ctx.font='600 13px "Noto Serif JP",serif';
      ctx.strokeStyle=color.halo;
      ctx.lineWidth=3;
      ctx.strokeText(area.name,sx,sy);
      ctx.fillStyle=color.ink;
      ctx.fillText(area.name,sx,sy);
      occupied.push(label);
    }
  }
  if(hasTopic&&!path){
    const candidates=spots.filter(v=>visible(project(view,v.x,v.y),view,60)).sort((a,b)=>nameRank(a)-nameRank(b));
    const written=new Set<string>();
    if(spot)candidates.unshift(spot);
    for(const feature of candidates) {
      const active=feature.id===spot?.id;
      const glow=feature.id===hover;
      if(active&&hits.length)continue;
      const point=project(view,feature.x,feature.y,heights(feature.x,feature.y));
      const [x,y]=point;
      if(!visible(point,view))continue;
      const venue=feature.topic==='venues';
      let title=feature.name.split(venue?/[（(;；]/:'（')[0].trim()||feature.name;
      const max=venue?/[一-龥ぁ-ヿ]/.test(title)?13:21:10;
      if(title.length>max)title=Array.from(title).slice(0,max-1).join('')+'…';
      if(active) {
        const box=pin(ctx,color,point,title,y<57);
        occupied.push([box[0],Math.min(box[1],y-6),box[2],Math.max(box[3],y+7)]);
        hits.push({target:feature,point,box});
        continue;
      }
      const area:Rect=[x-6,y-6,x+6,y+6];
      if(!free(area,4))continue;
      if(venue&&written.has(title))continue;
      const neighborhood=venue&&['block','district'].includes(feature.detail);
      const strong=feature.rank<8||!venue&&scale>6;
      const size=neighborhood?15:strong?14:venue?13:12;
      ctx.font=neighborhood?'700 15px "Noto Serif JP",serif':(venue?'500 ':'600 ')+size+'px "Noto Sans JP",sans-serif';
      const dx=venue?Math.ceil(ctx.measureText(title).width*.5)+2:title.length*size*.5;
      const gap=venue?(small?16:23):layer==='rivers'?(small?15:23):9;
      const anchors:Point[]=[[x,y-17],[x,y+17],[x+dx+10,y],[x-dx-10,y]];
      const label=anchors.map(([a,b]):Rect=>[a-dx,b-size*.6,a+dx,b+size*.6]).find(b=>free(b,gap));
      if (!label&&(venue||scale<.75||layer==='rivers'&&scale<9))continue;
      if(venue)written.add(title);
      const r=glow?6.7:venue?neighborhood?2.6:strong?4.3:3.2:layer==='rivers'?2.6:strong?5:4;
      const tint=glow?color.red:venue?neighborhood?color.pin:venueInk(feature.detail,theme,color):layer==='rivers'||layer==='nature'&&feature.id.startsWith('l')?theme==='yozakura'?'#98d2e1':'#235e89':layer==='stations'&&strong?color.red:color.pin;
      if(layer==='nature'&&feature.id.startsWith('m')) {
        ctx.beginPath();ctx.moveTo(x,y-r-2);ctx.lineTo(x+r+1,y+r);ctx.lineTo(x-r-1,y+r);ctx.closePath();
        ctx.lineWidth=2.5;ctx.strokeStyle=color.halo;ctx.stroke();
        ctx.fillStyle=tint;ctx.fill();
      } else if(venue&&['museum','gallery','cinema','stage','castle','library'].includes(feature.detail)) {
        ctx.save();
        ctx.translate(x,y);ctx.rotate(Math.PI/4);
        ctx.fillStyle=color.halo;ctx.fillRect(-r-1.3,-r-1.3,2*r+2.6,2*r+2.6);
        ctx.fillStyle=tint;ctx.fillRect(-r,-r,2*r,2*r);
        ctx.restore();
      } else if(layer==='stations'||layer==='sites'||layer==='old') {
        ctx.fillStyle=color.halo;
        ctx.fillRect(x-r-1,y-r-1,2*r+2,2*r+2);
        ctx.fillStyle=tint;
        ctx.fillRect(x-r,y-r,2*r,2*r);
        if(layer==='stations') {ctx.fillStyle=color.halo;ctx.fillRect(x-r/2,y-r/2,r,r);}
      } else {
        dot(ctx,x,y,r,tint,color.halo);
        if(layer==='pictures')dot(ctx,x,y,r*.45,color.halo,color.halo,0);
      }
      if(label){
        const sx=(label[0]+label[2])/2,sy=(label[1]+label[3])/2;
        ctx.strokeStyle=color.halo;
        ctx.lineWidth=venue?3.2:3.5;
        ctx.strokeText(title,sx,sy);
        ctx.fillStyle=glow?color.red:color.ink;
        ctx.fillText(title,sx,sy);
      }
      const box:Rect=label?[Math.min(label[0],x-r),Math.min(label[1],y-r),Math.max(label[2],x+r),Math.max(label[3],y+r)]:area;
      occupied.push(box);
      hits.push({target:feature,point,box});
    }
  }
  const cities=history.length||scene.muted||scene.split?[]:selected?[selected,...data.cities.filter(v=>v!==selected)]:data.cities;
  for(const city of cities) {
    if(path&&(path.includes(city)||city.rank>=34&&scale<2.8))continue;
    if(hasTopic&&(city.rank>34||spot||city!==selected&&scale>2)) continue;
    const active=city===selected, glow=city.id===hover;
    const rank=city.rank;
    const focus=active&&!spot;
    if(!focus&&(rank>=90&&scale<8||rank>=70&&scale<2.5||rank>=60&&scale<.75)) continue;
    const base=project(view,city.x,city.y);
    if(!visible(base,view,160)) continue;
    const point=project(view,city.x,city.y,heights(city.x,city.y));
    if(!visible(point,view,5)) continue;
    const [x,y]=point;
    let name=city.id==='13104'&&scale<3?'東京':city.label;
    if (scale>4||city.name.endsWith('村')) name=city.name.split(' ').at(-1)!;
    if(focus&&!hasTopic) {
      const box=pin(ctx,color,point,name,y<57);
      occupied.push([box[0],Math.min(box[1],y-6),box[2],Math.max(box[3],y+7)]);
      hits.push({target:city,point,box});
      continue;
    }
    const major=rank<12||rank<=34&&scale>.67;
    const size=major?(small?14:17):rank<60||scale>5?(small?12:14):12;
    const r=major?3.5:rank<=34?2.8:2.1;
    if (occupied.some(b=>contains(b,point,r+1))) continue;
    const width=name.length*size/2+1,hh=size*.59;
    const dx=width+r+5,dy=hh+r+4;
    const anchors:Point[]=x<w*.55?[[x-dx,y],[x+dx,y],[x,y-dy],[x,y+dy]]:[[x+dx,y],[x-dx,y],[x,y-dy],[x,y+dy]];
    const gap=small?7:scale<.6?14:9;
    const box=anchors.map(([a,b]):Rect=>[a-width,b-hh,a+width,b+hh]).find(b=>free(b,gap));
    const area:Rect=[x-4,y-4,x+4,y+4];
    if (!box) {
      if(scale>.6&&free(area,3)) later.push({target:city,point,box:area});
      continue;
    }
    occupied.push([Math.min(box[0],x-r),Math.min(box[1],y-r),Math.max(box[2],x+r),Math.max(box[3],y+r)]);
    hits.push({target:city,point,box:occupied.at(-1)!});
    dot(ctx,x,y,glow?r+2:r,major||glow?color.red:color.pin,color.halo);
    const a=(box[0]+box[2])/2,b=(box[1]+box[3])/2;
    ctx.font=(major?'700 ':'600 ')+size+'px "Noto Serif JP","Yu Mincho",serif';
    ctx.lineWidth=major?3.6:3;
    ctx.strokeStyle=color.halo;
    ctx.strokeText(name,a,b);
    ctx.fillStyle=glow?color.red:color.ink;
    ctx.fillText(name,a,b);
  }
  for(const hit of later) {
    if(free(hit.box,3)) {
      dot(ctx,...hit.point,hit.target.id===hover?4:2,hit.target.id===hover?color.red:color.pin,color.halo,1);
      occupied.push(hit.box);
      hits.push(hit);
    }
  }
  if(scale>.56&&scale<3) {
    ctx.globalAlpha=.75;
    ctx.font='600 14px "Noto Serif JP",serif';
    for(const [name,lng,lat] of islandNames) {
      const [x,y]=project(view,...xy(lng,lat));
      const box:Rect=[x-10*name.length,y-10,x+10*name.length,y+10];
      if(!free(box,10)) continue;
      ctx.fillStyle=color.island;
      ctx.strokeStyle=color.halo;
      ctx.lineWidth=3;
      ctx.strokeText(name,x,y);
      ctx.fillText(name,x,y);
    }
  }
  ctx.restore();
  return hits;
}

export function scaleBar(view:Viewport) {
  const m=metersAt(view.y)/view.scale;
  const max=(view.w<510?76:105)*m;
  const unit=10**Math.floor(Math.log10(max));
  const meters=(max>=unit*5?5:max>=unit*2?2:1)*unit;
  return {label:meters>=1000?meters/1000+' km':meters+' m',width:meters/m};
}
