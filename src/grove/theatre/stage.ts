export const acts = [
  ['初次开口','从借伞、点单和问路开始，听清谁在帮谁。'],
  ['朋友之间','对方没说完的那半句，要替她说出来吗？'],
  ['共事的分寸','在请求、承诺、拒绝之间，留一个可以执行的下一步。'],
  ['人生的岔路','比措辞更难的，是把选择留给谁。'],
  ['借景说心事','月亮、风和一只杯子。试着分开字面、联想和证据。'],
  ['把感受写下来','从一个镜头走进短歌、歌词和散文，再回到自己的生活。'],
] as const;

export type Turn = [line:string, meaning:string];
export type Reply = [you:Turn, other:Turn, effect:string];
export type Episode = {
  id:string; act:0|1|2|3|4|5; title:string; at:string; role:string; image:string;
  open:string; words:string; cue:Turn; guess:[grounded:string,leap:string,because:string];
  replies:[Reply,Reply,...Reply[]]; note:[title:string,body:string]; pen:string;
  seed:string; point:string; mirror?:string; echo?:string;
};

export const nextAct=(e:Episode,index:number)=>'#scene/'+e.id+'/after/'+(index+1);
export const nextKey=(e:Episode,index:number)=>'scene-after-'+e.id+'-'+(index+1);

const openings:Record<string,string>={absence:'threecups',glass:'mado',listen:'soda'};
const later:Record<string,string>={
  glass:'mado',listen:'soda',credit:'landing',film:'commonroom',umbrella:'commonroom',anime:'waterletter',sleeve:'sora',
};

export const openingStill=(e:Episode)=>openings[e.id]??e.image;
export function nextStill(e:Episode,index:number) {
  if (e.id==='ticket' && index===0) return 'shavings';
  if (e.id==='moon' && index===2) return 'streetlight';
  return later[e.id]??e.image;
}

export function noteCount(traces:Record<string,{draft?:string}>) {
  const keys=Object.keys(traces).filter(k=>traces[k].draft?.trim());
  return new Set(keys.map(k=>k.replace(/^scene-post-(.+)-revision$/,'scene-post-$1'))).size;
}

export function sceneCount(keys:string[]) {
  return new Set(keys.filter(k=>k.startsWith('scene-')).map(k=>k.replace(/^scene-after-(.+)-[1-3]$/,'scene-$1').replace(/^scene-post-(.+)-revision$/,'scene-post-$1'))).size;
}
