type XY=[x:number,y:number];
export type Dot=[x:number,y:number,time:number];
export type InkLine={d:string;dots:Dot[]};
export type Stroke={length:number;points:XY[];angle:number};
export type Difference='backward'|'order'|'tap'|'start'|'end'|'curve'|'close';
export type Reading={kind:Difference;other?:number};

export function trace(dots:Dot[],size=dots.length) {
  const [x,y]=dots[0];
  let d='M'+x+','+y;
  if(size<2)return d+'l.1 .1';
  for(let i=1;i<size;i++){
    const [a,b]=dots[i-1],[c,e]=dots[i];
    d+='Q'+a+','+b+' '+(a+c)/2+','+(b+e)/2;
  }
  const last=dots[size-1];
  return d+'L'+last[0]+','+last[1];
}

export function sample(d:string):Stroke {
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d',d);
  const length=path.getTotalLength();
  const points=Array.from({length:25},(_,i):XY=>{
    const p=path.getPointAtLength(length*i/24);
    return [p.x,p.y];
  });
  const [x,y]=points[0];
  const tip=path.getPointAtLength(Math.min(length*.62,14));
  const angle=Math.atan2(tip.y-y,tip.x-x)*180/Math.PI;
  return {length,points,angle};
}

const distance=(a:XY,b:XY)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function gap(a:Stroke,b:Stroke,backward=false){
  const n=a.points.length;
  let sum=0;
  for(let i=0;i<n;i++)sum+=distance(a.points[i],b.points[backward?n-i-1:i]);
  return sum/n;
}

// Compare at equal distances along the strokes: a deliberate pause must not count as a wrong turn.
export function compareStroke(actual:Stroke,copy:Stroke[],index:number):Reading {
  const ref=copy[index];
  const delta=gap(actual,ref);
  const start=distance(actual.points[0],ref.points[0]);
  const end=distance(actual.points.at(-1)!,ref.points.at(-1)!);
  if(actual.length<Math.min(4,ref.length*.4))return {kind:'tap'};
  if(delta<Math.min(5,ref.length*.23)&&start<10&&end<10)return {kind:'close'};
  const reversed=gap(actual,ref,true);
  if(reversed<10&&reversed+Math.min(3,ref.length*.24)<delta)return {kind:'backward'};
  if(delta>10){
    const other=copy.findIndex((line,i)=>i!==index&&gap(actual,line)<Math.min(7,delta*.46));
    if(other!==-1)return {kind:'order',other};
  }
  if(start>13)return {kind:'start'};
  if(end>13)return {kind:'end'};
  if(delta>9||actual.length<ref.length*.49||actual.length>ref.length*1.75)return {kind:'curve'};
  return {kind:'close'};
}

const directions=['右','右下','下','左下','左','左上','上','右上'];
export const direction=(stroke:Stroke)=>directions[(Math.round(stroke.angle/45)+8)%8];
