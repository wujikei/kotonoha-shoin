import type { Branch } from '../types';

export type XY = {x:number;y:number};
export type Camera = XY & {scale:number};
export type Position = XY & {i:number; direction:number; depth:number; width:number; height:number; children:number[]};

export function layout(nodes:Branch[],vertical:boolean) {
  const list:Position[]=[];
  const span=nodes.map(()=>1);
  const visible:boolean[]=[];
  for(const [i,node] of nodes.entries()){
    const parent=list[node.parent];
    visible[i]=!i || visible[node.parent] && !nodes[node.parent].closed;
    const direction=!i?0:parent.direction || (parent.children.length%2?-1:1);
    if(i)parent.children.push(i);
    const width=vertical?144:180;
    const size=i?width:vertical?134:182;
    list.push({i,x:0,y:0,direction,depth:i?parent.depth+1:0,width:size,height:i?(vertical?91:98):size,children:[]});
  }
  for(let i=nodes.length-1;i>0;i--){
    if(visible[i] && !nodes[i].closed && list[i].children.length)span[i]=list[i].children.reduce((n,c)=>n+span[c],0);
  }
  for(const p of list)if(visible[p.i]){
    if(nodes[p.i].offset) {
      const [dx,dy]=nodes[p.i].offset!;
      p.x+=dx;p.y+=dy;
    }
    if(nodes[p.i].closed || !p.children.length)continue;
    const gap=vertical?158:130;
    for(const side of p.direction?[p.direction]:[1,-1]){
      const branch=p.children.filter(i=>list[i].direction===side);
      let line=-branch.reduce((n,i)=>n+span[i],0)*gap/2;
      for(const i of branch){
        const shift=line+span[i]*gap/2;
        const length=side*(vertical?(p.i?148:162):p.i?264:282);
        list[i].x=p.x+(vertical?shift:length);
        list[i].y=p.y+(vertical?length:shift);
        line+=span[i]*gap;
      }
    }
  }
  return {list,visible:list.filter(p=>visible[p.i])};
}

export function fit(points:Position[],width:number,height:number,max=1,min=.08):Camera {
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const p of points) {
    left=Math.min(left,p.x-p.width/2);right=Math.max(right,p.x+p.width/2);
    top=Math.min(top,p.y-p.height/2);bottom=Math.max(bottom,p.y+p.height/2);
  }
  const scale=Math.max(min,Math.min(max,(width-26)/(right-left),(height-32)/(bottom-top)));
  return {x:-(right+left)*.5*scale,y:-(bottom+top)*.5*scale,scale};
}

export function zoom(camera:Camera,target:number,pivot:XY={x:0,y:0}) {
  const scale=Math.max(.045,Math.min(2.2,target));
  const factor=scale/camera.scale;
  return {scale,x:pivot.x+(camera.x-pivot.x)*factor,y:pivot.y+(camera.y-pivot.y)*factor};
}

export function arc(parent:Position,child:Position,vertical:boolean){
  const edge=(p:Position,side:number)=>vertical
    ? {x:p.x,y:p.y+side*p.height/2}
    : {x:p.x+side*p.width/2,y:p.y};
  const a=edge(parent,parent.direction);
  const b=edge(child,-child.direction);
  const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
  const c=vertical?[a.x,y,b.x,y]:[x,a.y,x,b.y];
  return 'M'+a.x+' '+a.y+' C'+c.join(' ')+' '+b.x+' '+b.y;
}
