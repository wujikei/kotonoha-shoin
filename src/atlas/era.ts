export const almanac=[
  ['明治','めいじ',1868,'',''],
  ['大正','たいしょう',1912,'7月30日','7月29日'],
  ['昭和','しょうわ',1926,'12月25日','12月24日'],
  ['平成','へいせい',1989,'1月8日','1月7日'],
  ['令和','れいわ',2019,'5月1日','4月30日'],
] as const;

export const earliest=1873;
export const editionYear=2026;
export function entries(year:number){
  return almanac.flatMap(([name,kana,start,from],i)=>{
    const next=almanac[i+1];
    if(year<Math.max(start,earliest)||year>(next?.[2]??editionYear))return [];
    const until=next?.[2]===year?next[4]:'';
    const count=year-start+1;
    const label=name+(count===1?'元':count)+'年';
    const range=until?'1月1日 — '+until:year===start?from+' — 12月31日':'';
    return [{name,kana,index:i,count,label,range}];
  });
}

export function eraSounds(){
  const digits=['','いち','に','さん','よ','ご','ろく','なな','はち','きゅう'];
  const tens=['','じゅう','にじゅう','さんじゅう','よんじゅう','ごじゅう','ろくじゅう'];
  const readings:Record<string,string>={};
  for(let year=earliest;year<=editionYear;year++) for(const {label,kana,count} of entries(year)){
    readings[label]=kana+(count===1?'がん':tens[Math.floor(count/10)]+digits[count%10])+'ねん';
  }
  return readings;
}
