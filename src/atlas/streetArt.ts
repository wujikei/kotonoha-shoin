import { clamp, metersAt, type Viewport } from './space';
import type { ThemeId } from '../types';
import { detailAt } from './streetGrid';

type Ink={
  roof:string; shrine:string; civic:string; water:string; park:string; forest:string; sand:string;
  avenue:string; main:string; lane:string; foot:string; rail:string; edge:string; shadow:string;
};
const prints:Record<ThemeId,Ink>={
  anime:{
    roof:'#fff5e8',shrine:'#e75a41',civic:'#789dd5',water:'#55b9de',park:'#a8d694',forest:'#4a9682',sand:'#ffda95',
    avenue:'#dc8166',main:'#ffe0a3',lane:'#fffefa',foot:'#507683',rail:'#37548c',edge:'#536e89',shadow:'#1f3f72',
  },
  washi:{
    roof:'#fdf4e2',shrine:'#ce5843',civic:'#77a2a6',water:'#74b4be',park:'#91b676',forest:'#658c65',sand:'#f6d696',
    avenue:'#cc8453',main:'#ffe6ac',lane:'#fffbe5',foot:'#6e765e',rail:'#5a6267',edge:'#8b8067',shadow:'#31333b',
  },
  ukiyo:{
    roof:'#ffe9bd',shrine:'#ca4934',civic:'#5280a0',water:'#286590',park:'#7ba66d',forest:'#447762',sand:'#f4d098',
    avenue:'#c65538',main:'#f4b862',lane:'#fff0ca',foot:'#424d4c',rail:'#1b405d',edge:'#725c4e',shadow:'#112d44',
  },
  glass:{
    roof:'#fffaf6',shrine:'#c04951',civic:'#72aebd',water:'#6bb5d1',park:'#8ac4a4',forest:'#55997c',sand:'#f9d99e',
    avenue:'#d28354',main:'#fee9b0',lane:'#fbfbf9',foot:'#617572',rail:'#516788',edge:'#838585',shadow:'#273957',
  },
  yozakura:{
    roof:'#455c80',shrine:'#c96c58',civic:'#66819e',water:'#0b233e',park:'#28504e',forest:'#203843',sand:'#af9179',
    avenue:'#e99b69',main:'#d3a379',lane:'#9a99a6',foot:'#84909e',rail:'#7397b4',edge:'#353d52',shadow:'#060d21',
  },
};
const widths=[0,14,10,8,5.5,7,5.6,4.4,2.8,1.65,1.1,18,6,2.4,2.35,1.9,1.3,1.3];
const floor=[0,1.85,1.4,1.1,.65,1.1,.95,1,.8,.55,.55,1.4,1,.65,1.1,.95,.8,.6];
export type Stroke={ink:string;alpha:number;order:number;mode:number;width:number};

export function paints(view:Viewport,theme:ThemeId) {
  const p=prints[theme];
  const px=view.scale/metersAt(view.y);
  const night=theme==='yozakura';
  const styles=new Map<number,Stroke[]>();
  return (tag:number,tier:number)=>{
    if(styles.has(tag))return styles.get(tag)!;
    const k=tag&63;
    const tunnel=tag>=128;
    const bridge=!tunnel&&tag>=64;
    const fade=clamp((view.scale/detailAt[tier]-1)*3,0,1);
    const layers:Stroke[]=[];
    const layer=(order:number,ink:string,alpha:number,width=0,mode=0)=>layers.push({order,ink,alpha:alpha*fade,width,mode});
    if(k>=31) {
      if(view.tilt>.02)layer(90,p.shadow,night?.52:.35,0,3);
      layer(91,k===32?p.shrine:k===33?p.civic:p.roof,1,0,2);
    } else if(k>=20) {
      if(k===20)layer(8,p.water,1);
      if(k===21||k===22)layer(4,p.park,k===22?.72:.94);
      if(k===23||k===25)layer(3,p.forest,k===23?.55:.87);
      if(k===24)layer(7,p.sand,.92);
    } else {
      const w=Math.max(floor[k],widths[k]*px);
      if(k>=11&&k<=13||k===17)layer(11,p.water,.91,w,1);
      else {
        const rail=k>=14;
        const level=(tunnel?20:bridge?60:40)+(rail?12:10-k);
        const core=rail?p.rail:k<4?p.avenue:k<=6?p.main:k<9?p.lane:p.foot;
        if(!tunnel&&k<=7&&view.scale>26)layer(level-12,p.edge,.65,w+Math.min(3.2,1.2+px),1);
        layer(level,core,tunnel?.4:rail||k<=6?.98:k<9?.91:.7,w,1);
        if(rail&&!tunnel)layer(level+1,night?p.civic:p.lane,.64,w*.28,1);
      }
    }
    styles.set(tag,layers);
    return layers;
  };
}
