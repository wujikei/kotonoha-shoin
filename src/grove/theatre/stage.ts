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
