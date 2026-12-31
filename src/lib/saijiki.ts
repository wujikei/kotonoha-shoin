import { useEffect, useState } from 'react';
import terms from '../data/saijiki.json';
import calendar from '../data/solar.json';

export type SeasonPage=typeof terms[number]['leaves'][number];
export const WAFUU_MONTHS: [string, string][] = [
  ['睦月', 'むつき'],
  ['如月', 'きさらぎ'],
  ['弥生', 'やよい'],
  ['卯月', 'うづき'],
  ['皐月', 'さつき'],
  ['水無月', 'みなづき'],
  ['文月', 'ふみづき'],
  ['葉月', 'はづき'],
  ['長月', 'ながつき'],
  ['神無月', 'かんなづき'],
  ['霜月', 'しもつき'],
  ['師走', 'しわす'],
];


const oneDay=86400000;
const firstYear=calendar.year;
const end=calendar.days.length-2;
const dayToDate=(n:number)=>new Date(n*oneDay);
export const parts=['初候','次候','末候'];
export const seasons=['春','夏','秋','冬'];
export {terms};

export function tokyoDay(now=new Date()) {
  return Math.floor((now.valueOf()+9*3600000)/oneDay);
}

export function useTokyoDay() {
  const [today,set]=useState(()=>tokyoDay());
  useEffect(()=>{
    const refresh=()=>set(tokyoDay());
    const timer=window.setTimeout(refresh,(today+1)*oneDay-9*3600000-Date.now()+100);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',refresh);};
  },[today]);
  return today;
}

export function solarPosition(today:number) {
  const next=calendar.days.findIndex(d=>d>today);
  return next<0?end:Math.max(0,next-1);
}

export function seasonLink(position:number) {
  if(!Number.isInteger(position)||position<0||position>end)return;
  return '#season/'+(Math.floor(position/72)+firstYear)+'/'+(position%72+1);
}

export function almanac(today:number,route:string[]=[]) {
  const current=solarPosition(today);
  const id=Number(route[1]);
  const target=(Number(route[0])-firstYear)*72+id-1;
  const position=id>=1&&id<=72&&seasonLink(target)?target:current;
  const index=position%72;
  const year=firstYear+Math.floor(position/72);
  const term=terms[Math.floor(index/3)];
  const leaf=term.leaves[index%3];
  const start=dayToDate(calendar.days[position]);
  const last=dayToDate(calendar.days[position+1]-1);
  return {position,year,index,term,leaf,start,last,current,part:parts[index%3],season:seasons[Math.floor(index/18)]};
}

export function getTodaySaijiki(now=new Date()) {
  const today=tokyoDay(now);
  const {term,leaf}=almanac(today);
  const dt=dayToDate(today);
  const m=dt.getUTCMonth()+1;
  const [wafuuMonth,wafuuReading]=WAFUU_MONTHS[m-1];
  const hour=now.getHours();
  const greetingJa=hour<6?'夜明け前の一頁。':hour<11?'おはようございます。':hour<17?'こんにちは。':'こんばんは。';
  return {greetingJa,wafuuMonth,wafuuReading,sekki:term.name,kou:leaf.name,kouReading:leaf.kana,
    kouMeaningZh:leaf.gloss,colorNameJa:term.color,colorHex:term.hue,
    dateLabelJa:wafuuMonth+'（'+m+'月'+dt.getUTCDate()+'日）'};
}
