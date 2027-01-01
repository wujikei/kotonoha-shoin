export const pageStarts = {
  tebukuro:[0,23,47,70,93,120],
  yamanashi:[0,1,32,62,65,93],
};
export type StoryId = keyof typeof pageStarts;
export function isNarrated(id:string):id is StoryId {
  return Object.hasOwn(pageStarts,id);
}
export function listeningBook(lastBook:string){
  const id=lastBook.startsWith('audio:')?lastBook.slice(6):'';
  return isNarrated(id)?id:undefined;
}
export function alongURL(id:StoryId){
  return '#reading/along/'+id;
}
export const roles = {叙:'旁白',小:'小狐狸',母:'狐狸妈妈',店:'店主',妇:'窗内的妈妈',孩:'孩子',兄:'哥哥',弟:'弟弟',父:'蟹爸爸',双:'小蟹'};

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

export function bindStory(source:string,tracks:{voice:string;starts:number[];length:number}[]){
  const scenes=readChapters(source);
  const cues=tracks.flatMap(({starts,length},scene)=>starts.map((start,line)=>({
    start, end:starts[line+1]??length, scene, line,
  })));
  const first=scenes.map((_,n)=>cues.findIndex(c=>c.scene===n));
  return {scenes,tracks,cues,first};
}
export type Story = ReturnType<typeof bindStory>;

type PageTrack = {voice:string;interval:[number,number];starts:number[];lines:number[]};
export function pageTracks(story:Story,id:StoryId,page:number,paragraphs:string[]) {
  const starts=pageStarts[id];
  const groups:PageTrack[]=[];
  let line=0, offset=0;
  // Pages cut across scene recordings. The paragraphs of the print edition also span multiple cues.
  for (const cue of story.cues.slice(starts[page],starts[page+1])) {
    while (line<paragraphs.length-1 && offset>=paragraphs[line].length) {
      offset-=paragraphs[line++].length;
    }
    const voice=story.tracks[cue.scene].voice;
    let group=groups.at(-1);
    if (!group || group.voice!==voice) {
      group={voice,interval:[cue.start,cue.end],starts:[],lines:[]};
      groups.push(group);
    }
    group.interval[1]=cue.end;
    group.starts.push(cue.start);
    group.lines.push(line);
    offset+=story.scenes[cue.scene].parts[cue.line].text.length;
  }
  return groups;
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
  54345:['八島岳亭','Met'],
  103243:['二代葛飾戴斗','1921.317',true],
  154144:['神坂雪佳','1988.23.1.4',true],
  154147:['神坂雪佳','1988.23.1.7',true],
  101257:['歌川広重','1920.164'],
  154190:['神坂雪佳','1988.23.3.8'],
  154182:['神坂雪佳','1988.23.3.19',true],
  161326:['中村芳中','1999.90',true],
  106964:['歌川広重','1924.967.b'],
  154140:['神坂雪佳','1988.23.1.19'],
  154158:['神坂雪佳','1988.23.2.16',true],
  154170:['神坂雪佳','1988.23.2.9',true],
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
