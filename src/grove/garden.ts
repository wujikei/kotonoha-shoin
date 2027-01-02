import { levels, type Branch, type Seed, type JLPTLevel } from '../types';
import { loadIndex, lookUp, normalize, wordBucket, type Character, type Definition } from '../lib/lookup';
import { leaves as originals } from './leaves';
import { idioms } from './idioms';
import { units } from './course';
import { sketchIndex } from './sketches';
import { strands, bridges } from './ties';
import { evidence } from './evidence';
import { hasLesson, studySeed } from './studySeed';
import { ideas, markSense, routes } from './relations';

const leaves=[...originals,...idioms];
export const leafByWord = new Map(leaves.map(row=>[row[0],row]));
export const points = units.flatMap(u=>u.points.map(point=>({unit:u,point})));
export const grammar = new Map(points.flatMap(({unit,point})=>[point[2],point[3]].map((example,i)=>
  [String('p:'+point[0]+':'+i),{unit, point, example}] as const)));
const seed = (key:string,word:string,reading:string,meaning:string,level?:JLPTLevel):Seed => ({key,word,reading,meaning,level});

const kana = [
  ['清音','あ い う え お','a i u e o'],['清音','か き く け こ','ka ki ku ke ko'],
  ['清音','さ し す せ そ','sa shi su se so'],['清音','た ち つ て と','ta chi tsu te to'],
  ['清音','な に ぬ ね の','na ni nu ne no'],['清音','は ひ ふ へ ほ','ha hi fu he ho'],
  ['清音','ま み む め も','ma mi mu me mo'],['清音','や ゆ よ','ya yu yo'],
  ['清音','ら り る れ ろ','ra ri ru re ro'],['清音','わ を','wa wo'],['拨音','ん','n'],
  ['浊音','が ぎ ぐ げ ご','ga gi gu ge go'],['浊音','ざ じ ず ぜ ぞ','za ji zu ze zo'],
  ['浊音','だ ぢ づ で ど','da ji zu de do'],['浊音','ば び ぶ べ ぼ','ba bi bu be bo'],
  ['半浊音','ぱ ぴ ぷ ぺ ぽ','pa pi pu pe po'],
  ...['k','sh','ch','n','h','m','r','g','j','b','p'].map((c,i)=>['拗音',
    Array.from('ゃゅょ',s=>'きしちにひみりぎじびぴ'[i]+s).join(' '),
    ['a','u','o'].map(v=>c+(['sh','ch','j'].includes(c)?'':'y')+v).join(' ')]),
];
export const syllables = kana.flatMap(([kind,parts,latin])=>parts.split(' ').map((word,i)=>{
  const kata=Array.from(word,c=>String.fromCharCode(c.charCodeAt(0)+96)).join('');
  return seed('k:'+word,word,kata,kind+' · '+latin.split(' ')[i]);
}));
const lexemes=leaves.map(([w,r,m,,,,level])=>seed('w:'+w,w,r,m,level));
export const words = new Map(lexemes.map(s=>[s.word,s]));
const forms=Array.from(grammar,([key,{example,point,unit}])=>seed(key,example[0],'',point[1],unit.level));
export const formsByKey = new Map(forms.map(s=>[s.key,s]));
const core=[...syllables,...lexemes,...forms];
const byKey=new Map(core.map(s=>[s.key,s]));
const aliases:Record<string,string>={
  物哀:'もののあはれ',物の哀れ:'もののあはれ',物のあはれ:'もののあはれ',もののあわれ:'もののあはれ',
  月が綺麗ですね:'月',月がきれいですね:'月',月色:'月',今晚月色真美:'月',今夜月色真好:'月',
  きれい:'綺麗',行间:'行間',谢谢:'ありがとう',抱歉:'すみません',空气:'空気',余韵:'余韻',
};
const unique=(s:Seed)=>s.key.startsWith('p:')||s.key.startsWith('k:')?s.key:s.word+'|'+normalize(s.reading);
export function glossary([id,w,r,m,l]:Definition) {
  const known=words.get(w);
  return known && normalize(known.reading)===normalize(r) ? known : seed('d:'+id,w,r,m,l||undefined);
}
function query(input:string) {
  const term=normalize(input).toLowerCase().replace(/[。？！?!]/g,'').replace(/^[〜~～]|[〜~～]$/g,'');
  return Object.hasOwn(aliases,term)?aliases[term]:term;
}

export function matchesSeed(s:Seed,input:string) {
  const q=query(input);
  return s.key===input || normalize(s.word)===q || normalize(s.reading)===q ||
    s.key.startsWith('k:') && s.meaning.endsWith(' · '+q);
}

export function coreMatches(input:string) {
  const q=query(input);
  if(!q) return [];
  if (byKey.has(input)) return [byKey.get(input)!];
  const scores=core.map(s=>{
    const w=normalize(s.word), r=normalize(s.reading);
    const score=w===q?0:r===q||s.key.startsWith('k:')&&s.meaning.endsWith(' · '+q)?1:
      w.startsWith(q)?2:r.startsWith(q)?3:w.includes(q)?4:s.meaning.includes(q)?5:9;
    return {s,score};
  });
  return scores.filter(x=>x.score<9).sort((a,b)=>a.score-b.score).map(x=>x.s);
}

interface Notes { related?:[string,[string,string,string][]] }
type Contrast=[string,[string,string,string,string,string][],string|null];
const tables = new Map<string,Promise<unknown>>();
function table<T>(key:string) {
  const cached=tables.get(key);
  if (cached) return cached as Promise<T>;
  const request=loadIndex<T>(key).catch(error=>{tables.delete(key); throw error;});
  if (tables.size>84) tables.delete(tables.keys().next().value!);
  tables.set(key,request);
  return request;
}
async function vocabulary() {
  return (await Promise.all(levels.map(l=>table<Definition[]>('deck-'+l)))).flat();
}
export function freeSeed(input:string) {
  const label=input.trim();
  return /[ぁ-ゖァ-ヶ一-龯々]/.test(label)
    ? seed('x:'+label,label,'','从字形、假名和句式中找线索')
    : undefined;
}
function dedup(rows:Seed[]) {
  const seen=new Set<string>();
  return rows.filter(row=>{const k=unique(row); if(seen.has(k))return false; seen.add(k);return true;});
}
export function chin(entry:Contrast[1][number]) {
  const [w,r,m]=entry;
  const known=words.get(w);
  return known && normalize(known.reading)===normalize(r) ? known : seed('c:'+w,w,r,m);
}
export function contrast(term:string) {
  return table<Record<string,Contrast>>('cn-'+wordBucket(term)%128).then(rows=>rows[term]);
}

export async function search(input:string,signal:AbortSignal,definition?:string) {
  const q=query(input);
  if (!q) return [];
  const local=coreMatches(input);
  if(definition?.startsWith('u:')){
    const {fromLesson}=await import('./studySlips');
    const item=fromLesson(input,definition);
    return item?[item]:[];
  }
  if(definition){
    const entries=await lookUp(input,false,signal);
    const selected=entries.find(([id])=>id===definition);
    return selected?[glossary(selected)]:[];
  }
  if(byKey.has(input))return local;
  const [entries,pairs,deck]=await Promise.allSettled([
    lookUp(q,false,signal),
    /\p{Script=Han}/u.test(q) ? table<Record<string,Contrast>>('cn-'+wordBucket(q)%128) : Promise.resolve({} as Record<string,Contrast>),
    vocabulary(),
  ]);
  if(signal.aborted)return [];
  const definitions=entries.status==='fulfilled'?entries.value.map(glossary):[];
  const related=pairs.status==='fulfilled' && Object.hasOwn(pairs.value,q)?pairs.value[q][1].map(chin):[];
  const exact=(s:Seed)=>matchesSeed(s,input);
  const pool=deck.status==='fulfilled'?deck.value:[];
  const matches=pool.filter(([,w,r])=>w.startsWith(q)||normalize(r).startsWith(q)).slice(0,12);
  const gloss=q.length>1?pool.filter(d=>d[3].includes(q)).slice(0,6):[];
  const list=dedup([...local.filter(exact),...definitions,...related,...local,...matches.map(glossary),...gloss.map(glossary)]);
  const inputSeed=freeSeed(input);
  if(inputSeed && !list.some(s=>normalize(s.word)===normalize(inputSeed.word))){
    const pos=list.some(exact)||definitions.length||related.length||gloss.length?1:0;
    list.splice(pos,0,inputSeed);
  }
  if(!list.length && entries.status==='rejected')throw entries.reason;
  return list.slice(0,20);
}

export type Shoot = { seed:Seed; via:string; weight:number };
const links = new Map<string,Shoot[]>();
function tie(a:Seed,b:Seed,via:string,weight=9) {
  if(a.key===b.key)return;
  if(!links.has(a.key))links.set(a.key,[]);
  links.get(a.key)!.push({seed:b,via,weight});
}
for(const [via,line] of strands) {
  const group=line.split(' ').map(w=>words.get(w)!);
  for(const a of group)for(const b of group)tie(a,b,via);
}
for(const {unit,point:[id,,,,probe]} of points) {
  const left=formsByKey.get('p:'+id+':0')!, right=formsByKey.get('p:'+id+':1')!;
  for(const form of [left,right]) {
    tie(form,form===left?right:left,'容易混淆',36);
    for(const row of probe[4]) {
      const term=studySeed(id,unit.level,row);
      tie(form,term,'同课词',5);
      tie(term,form,'本课句型',13);
    }
    for(const word of bridges[id].split(' ')) {
      const leaf=words.get(word)!;
      tie(form,leaf,'放进语境',10);
      tie(leaf,form,unit.level+' 句型',4);
    }
    for(const [other] of unit.points)if(other!==id)for(const i of [0,1])
      tie(form,formsByKey.get('p:'+other+':'+i)!,'同课表达',3);
  }
}
for (const sound of syllables) {
  const yomi=sound.word;
  for(const word of lexemes) {
    if (word.reading===yomi)tie(sound,word,'同音找字',24);
    else if(mora(word.reading)[0]===yomi)tie(sound,word,'开头的音',6);
  }
  const row=kana.find(([,members])=>members.split(' ').includes(yomi))!;
  for(const other of syllables)if(row[1].split(' ').includes(other.word))tie(sound,other,'同一行',2);
  for(const f of forms)if(f.word===yomi)tie(sound,f,'用作助词',16);
}
function mora(reading:string):string[] {
  return normalize(reading).match(/[ぁ-ゖ][ゃゅょぁぃぅぇぉ]?/g)??[];
}
function rootOf(s:Seed){
  return s.key.startsWith('k:')?s.word:normalize(s.reading || s.word);
}
export function localShoots(from:Seed) {
  const candidates=[...links.get(from.key)??[]];
  if(from.key.startsWith('u:')){
    const known=words.get(from.word);
    if(known && normalize(known.reading)===normalize(from.reading)){
      candidates.push(...links.get(known.key)??[]);
    }
  }
  if(from.key.startsWith('k:') || from.key.startsWith('p:'))return candidates;
  const yomi=rootOf(from);
  const sounds=mora(yomi);
  if(from.key.startsWith('x:')){
    for (const s of lexemes) {
      if(from.word.includes(s.word))candidates.push({seed:s,via:'里面的字词',weight:13});
    }
    for (const s of forms) {
      const form=normalize(s.word).replace(/[〜～…]/g,'');
      if(form.length>=2 && yomi.includes(form))candidates.push({seed:s,via:'出现的句型',weight:18});
    }
    for (const letter of new Set(sounds)){
      const sound=byKey.get('k:'+letter);
      if(sound)candidates.push({seed:sound,via:'里面的假名',weight:2});
    }
    return candidates;
  }
  for(const letter of new Set([sounds[0],sounds.at(-1)])){
    const sound=byKey.get('k:'+letter);
    if(sound)candidates.push({seed:sound,via:sounds.length===1?'拆成音':letter===sounds[0]?'起音':'末音',weight:1.4});
  }
  return candidates;
}

async function exactTerms(word:string) {
  const term=normalize(word);
  if(!term)return [];
  const data=await table<Record<string,Definition[]>>('words-'+wordBucket(term));
  return Object.hasOwn(data,term)?data[term]:[];
}

export async function wayfinder(from:Seed){
  if(from.key.startsWith('d:') && /^\d+$/.test(from.key.slice(2)))return routes(from.key.slice(2),from.sense);
  if(from.key.startsWith('x:'))return;
  const yomi=rootOf(from);
  const matches=(await exactTerms(from.word)).filter(d=>normalize(d[2])===yomi);
  if(matches.length===1)return routes(matches[0][0],from.sense);
}

export async function related(from:Seed,signal:AbortSignal) {
  const candidates = new Map<string,Shoot>();
  const add=(node:Seed,via:string,weight:number)=>{
    const key=unique(node);
    if (!via || !node.word || key===unique(from))return;
    if ((candidates.get(key)?.weight??0)<weight)candidates.set(key,{seed:node,via,weight});
  };
  for(const item of localShoots(from))add(item.seed,item.via,item.weight);
  const written=from.word;
  const yomi=rootOf(from);
  const sounds=mora(yomi);
  const last=sounds.at(-1);
  const isKana=from.key.startsWith('k:'), isGrammar=from.key.startsWith('p:');
  const ids=Array.from(new Set(written.match(/\p{Script=Han}/gu)??[])).slice(0,4);
  if(!isGrammar){
    const dictionary=async()=>{
      const rows=await exactTerms(written);
      for (const d of rows) {
        if (d[1]===written && normalize(d[2])!==yomi)add(glossary(d),'同形异读',7);
      }
      const match=rows.find(d=>d[1]===written && normalize(d[2])===yomi);
      if (!match?.[5] || signal.aborted)return;
      const notes=(await table<Record<string,Notes>>('notes-'+Number(match[0])%256))[match[0]];
      if(!notes)return;
      for(const [w,r,n] of notes.related?.[1]??[])if(w!==written)add(chin([w,r,n,'','']),'近义辨析',12);
    };
    const neighbors=async()=>{
      const group=await wayfinder(from);
      if(!group || signal.aborted)return;
      for(const {address,via,weight} of await ideas(group)){
        if(!signal.aborted)add(markSense(glossary(address.word),address),via,weight);
      }
    };
    const contexts=async()=>{
      if(from.key.startsWith('x:'))return;
      const {pairs,quotes,terms}=await evidence(from);
      if(signal.aborted)return;
      for(const [,,word] of pairs)add(glossary(word),'自他对照',26);
      for(const [,,,,,,peers] of quotes)for(const row of peers)add(glossary(row),'书中同句',7);
      if(!terms.length)return;
      const term=terms[Math.floor(Math.random()*terms.length)];
      const group=await contrast(term);
      if(!signal.aborted)for(const example of group?.[1]??[])add(chin(example),'辨析 · '+term,14);
    };
    const characters=ids.map(async ch=>{
      const group=await table<Record<string,Character>>('chars-'+ch.codePointAt(0)!%128);
      for(const d of group[ch]?.[5]??[])add(glossary(d),'同字 · '+ch,d[4]?2.3:.9);
    });
    const school=async()=>{
      if(!hasLesson(written))return;
      const {studySlips,otherWords}=await import('./studySlips');
      if(signal.aborted)return;
      const cards=studySlips(from);
      const card=from.key.startsWith('u:')?cards[0]:cards[Math.floor(Math.random()*cards.length)];
      if(!card)return;
      const others=otherWords(card);
      for(const term of others)add(term,'同课 · '+card.source.name,36/others.length);
    };
    const all=await Promise.allSettled([vocabulary(),...characters,...(isKana?[]:[dictionary(),contexts(),neighbors(),school()])]);
    if(signal.aborted)return [];
    if(all[0].status==='fulfilled'){
      const matches:Record<string,Seed[]>={};
      const totals:Record<string,number>={};
      const keep=(via:string,d:Definition)=>{
        const group=matches[via]??=[];
        totals[via]=(totals[via]??0)+1;
        if(group.length<48)group.push(glossary(d));
        else {
          const i=Math.floor(Math.random()*totals[via]);
          if(i<group.length)group[i]=glossary(d);
        }
      };
      const entry=from.key.startsWith('d:')?from.key.slice(2):
        from.key.startsWith('w:')?all[0].value.find(d=>d[1]===written&&normalize(d[2])===yomi)?.[0]:undefined;
      const sketch=entry?sketchIndex.get(entry)?.sketch:undefined;
      if(sketch){
        const peers=new Set(sketch.lines.map(line=>line[0]));
        for(const d of all[0].value)if(peers.has(d[0]))add(glossary(d),'同一小景',6);
      }
      for(const d of all[0].value){
        const [,w,r]=d,reading=normalize(r);
        if(w===written && reading===yomi)continue;
        if(reading===yomi){add(glossary(d),'同音段',8);continue;}
        if(isKana){
          if (reading.startsWith(yomi) && mora(reading)[0]===yomi)keep('开头的音',d);
          else if(reading.includes(yomi) && mora(reading).includes(yomi))keep('词里的音',d);
        }else{
          if(written.length>=2 && w.includes(written))add(glossary(d),'含这个词',5);
          if(from.key.startsWith('x:') && w.length>1 && written.includes(w))add(glossary(d),'里面的字词',13);
          const same=ids.find(c=>w.includes(c));
          if(same)keep('同字 · '+same,d);
          if (yomi.length>=2 && reading.startsWith(yomi) && !/^[ゃゅょぁぃぅぇぉ]/.test(reading.slice(yomi.length)))keep('起音相同',d);
          else if (last && reading.startsWith(last) && mora(reading)[0]===last)keep('接末音 · '+last,d);
        }
      }
      for(const [via,list] of Object.entries(matches)){
        const priority=via==='开头的音'?18:via==='词里的音'?9:via.startsWith('同字')?7:via==='起音相同'?3:1.7;
        for(const row of list)add(row,via,priority/Math.max(list.length/4,1));
      }
    }
    if(!candidates.size && all[0].status==='rejected')throw all[0].reason;
  }
  return [...candidates.values()];
}

export function possible(pool:Shoot[],nodes:Branch[],parent:number) {
  const taken=new Set(nodes.filter(n=>n.parent===parent).map(unique));
  for(let i=parent;i>=0;i=nodes[i].parent)taken.add(unique(nodes[i]));
  return pool.filter(p=>!taken.has(unique(p.seed)));
}

export function draw(pool:Shoot[],nodes:Branch[],parent:number,previous:Branch[]=[],count=4) {
  const used=new Set(nodes.map(unique));
  const seen=new Set(previous.filter(n=>n.parent===0).map(unique));
  const seenLabels=new Set(nodes.filter(n=>n.parent===parent).map(n=>n.via));
  const options=new Map<string,Shoot>();
  for(const p of possible(pool,nodes,parent)){
    const key=unique(p.seed);
    if(!options.has(key) || options.get(key)!.weight<p.weight)options.set(key,p);
  }
  const tickets=Array.from(options.values(),({seed,via,weight})=>{
    const penalty=(used.has(unique(seed))?15:1)*(seen.has(unique(seed))?5:1)*(seenLabels.has(via)?2:1);
    const curated=byKey.has(seed.key) && !seed.key.startsWith('k:');
    return {seed,via,rank:-Math.log(1-Math.random())*penalty/(weight*(curated?2:1))};
  }).sort((a,b)=>a.rank-b.rank);
  const picked:typeof tickets=[];
  const anchor=tickets.find(t=>t.via==='容易混淆'||t.via==='自他对照')??tickets.find(t=>t.seed.key.startsWith('w:'));
  const companion=nodes[parent].key.startsWith('u:')&&tickets.find(t=>t.via.startsWith('同课 · '));
  if(companion&&!seenLabels.has(companion.via))picked.push(companion);
  if(anchor&&anchor!==companion&&picked.length<count)picked.push(anchor);
  for(const item of tickets)if(picked.length<count && !picked.some(n=>n.via===item.via)){
    picked.push(item);
    if(picked.length===count)break;
  }
  for(const item of tickets)if(picked.length<count && !picked.includes(item))picked.push(item);
  if(picked.length && picked.every(item=>seen.has(unique(item.seed)))){
    const fresh=tickets.find(item=>!seen.has(unique(item.seed)));
    if(fresh)picked[picked.length-1]=fresh;
  }
  return picked.map(({seed,via})=>({...seed,parent,via}));
}
