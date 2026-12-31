export const pageStarts = [0,23,47,70,93,120];
export const roles = {叙:'旁白',小:'小狐狸',母:'狐狸妈妈',店:'店主',妇:'窗内的妈妈',孩:'孩子'};

export type Part = {
  role:keyof typeof roles;
  line:string;
  translation:string;
  text:string;
  kana:string;
};
export type Chapter = {
  title:string;
  picture:number;
  art:string;
  focus:number;
  caption:string;
  words:[string,string,string,string][];
  quiz:[string,string,string,string];
  parts:Part[];
};

export const ruby=/([一-鿿々]+)\[([^\]]+)\]/g;
export function readChapters(source:string):Chapter[]{
  return source.trim().split(/\r?\n\r?\n/).map(section=>{
    const [head,...lines]=section.split(/\r?\n/);
    const [title,id,art,focus,caption]=head.slice(3).split(' | ');
    const words:Chapter['words']=[];
    while(lines[0].startsWith('+ '))words.push(lines.shift()!.slice(2).split(' | ') as Chapter['words'][number]);
    const quiz=lines.shift()!.slice(2).split(' | ') as Chapter['quiz'];
    const parts=lines.map(s=>{
      const [line,translation]=s.slice(2).split(' | ');
      return {role:s[0] as Part['role'],line,translation,text:line.replace(ruby,'$1'),kana:line.replace(ruby,'$2')};
    });
    return {title,picture:Number(id),art,focus:Number(focus),caption,words,quiz,parts};
  });
}


const prints:Record<number,[string,string,boolean?]>={
  154138:['神坂雪佳','1988.23.1.17',true],
  111658:['溪斎英泉','1930.192',true],
  152483:['鈴木春信','1985.306'],
  55553:['歌川広重','Met',true],
  293239:['小原古邨','2016.546',true],
  679288:['河鍋暁斎','1991.125.d'],
  120222:['歌川広重','1940.983'],
  152495:['歌川広重','1985.317',true],
  159750:['小原祥邨','1997.121',true],
  154131:['神坂雪佳','1988.23.1.10'],
  154191:['神坂雪佳','1988.23.3.9'],
  154185:['神坂雪佳','1988.23.3.3'],
  120228:['歌川広重','1940.989',true],
  111652:['歌川広重','1930.187',true],
};

export function pairing(id:number){
  const [artist,accession,large]=prints[id];
  const path='/prints/'+id;
  return {
    artist, preview:path+'.jpg', full:path+(large?'-print':'')+'.jpg',
    credit:accession==='Met'?'大都会艺术博物馆':'克利夫兰艺术博物馆',
    href:accession==='Met'?'https://www.metmuseum.org/art/collection/search/'+id:'https://www.clevelandart.org/art/'+accession,
  };
}
