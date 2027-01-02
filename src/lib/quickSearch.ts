import { sections } from '../data/navigation';
import { syllabus } from '../data/syllabus';
import { books, bookURL } from '../data/library';
import { DAKUON_ROWS, SEION_KANA, YOON_ROWS } from '../data/kanaData';
import { VOCAB_DECK } from '../data/vocabData';
import { MORPHOLOGY_SHOWCASES } from '../data/morphologyData';
import { CURATED_LITERATURE } from '../data/literatureCorpus';
import { CURATED_BOOKLIST } from '../data/curatedBooklistData';
import { READING_PASSAGES, SHADOWING_DIALOGUES } from '../data/immersionData';
import { stories } from '../data/stories';
import { KANJI_ATELIER } from '../data/kanjiData';
import { matchesBook, titleKana } from './bookSearch';
import { almanac, terms, tokyoDay } from './saijiki';
import { postLink, roadTerm, type Road } from '../atlas/postRoads';
import { link, searchCity, type Gazetteer } from '../atlas/gazetteer';
import { encounters, voiceLink, whole } from '../atlas/encounters';
import { trails, trailLink } from '../atlas/trails';
import { findLink, type Answers } from '../atlas/lookup';

export type Entry=[string,string,string,string,string?];
type Words=Record<string,{word:string; reading:string; meaning:string}>;

const entries:Entry[]=[];
const hints:Record<string,string>={
  tree:'种子 关系图 思维导图 树枝 关联 探索',
  path:'N1 N2 N3 N4 N5 近义 辨析 进阶 阅读 听读 语法 句型',
  scene:'口语 日常 生活 场景 情商 说话 潜台词 礼仪 短歌 俳句 物哀 台词 歌词',
};
for (const [section, name] of Object.entries(sections)) entries.push([name,'','导航','#'+section,hints[section]]);
entries.push(['我的手记','重读写过的回应、短歌和随笔','情境听说','#scene/notes','创作 日记 诗歌 笔记']);
syllabus.forEach(([name, example, text],i) => entries.push([name,example + '　' + text,'入门 ' + (i+1),'#learn/' + (i+1)]));
for (const s of [...stories,...READING_PASSAGES]) entries.push([s.titleJa,s.titleZh,'短文','#reading/stories/'+s.id]);
for (const s of CURATED_LITERATURE) entries.push([s.titleJa,s.titleZh + ' · ' + s.authorJa,'精读','#reading/guide/'+s.id]);
for (const s of CURATED_BOOKLIST) entries.push([s.titleJa,s.authorJa,'书单','#reading/sources/'+s.id]);
for (const k of SEION_KANA) entries.push([k.hiragana,k.katakana+' · '+k.romaji,'五十音','#kana/'+k.romaji]);
for (const v of VOCAB_DECK) entries.push([v.word, v.reading+' · '+v.meaningZh,'词卡','#fsrs/'+v.id]);
for (const k of KANJI_ATELIER) entries.push([k.char, k.meaningZh+' · '+k.onyomi.join('・')+' · '+k.kunyomi.join('・'),'汉字','#kanji/'+k.char]);
for (const m of MORPHOLOGY_SHOWCASES) entries.push([m.surface, m.translationZh + ' · ' + m.baseForm,'语法','#morphology/'+m.id]);
entries.push(['听书室','手袋を買いに · やまなし','全本伴读','#reading/listen','双语 听书 有声书 全本伴读 朗读']);
entries.push(['やまなし · 伴读','野梨 · 五月和十二月','听书','#reading/along/yamanashi','全本伴读 クラムボン 克拉姆邦 对读']);
entries.push(['手袋を買いに · 伴读','去买手套 · 小狐狸的雪夜','听书','#reading/along/tebukuro','全本伴读 小狐狸 对读']);
entries.push(['同一句话','32 个地方 · 64 句日语','风土志',voiceLink(),'听后拼句 拼句 听语气 口语 礼貌 敬语 邀约 询问 许可 拜托 丁寧語 普通体']);
entries.push(['风土日历','一日一景 · 365 处日语听辨','风土志','#atlas/day','日めくり カレンダー 日期 月份 闰日 听力 今日 每天 日历 每日一句']);
entries.push(['江户街道','街道与宿场 · 听驿站读音','风土志','#atlas/road','旧街道 宿場 江戸 五街道 驿站 版画 浮世绘']);
for (const t of trails) entries.push([t.title,t.theme+' · '+t.stops.length+' 站','主题行旅',trailLink(t),[t.shelf,t.lead,...t.stops.map(s=>s[1])].join(' ')]);
for (const s of SHADOWING_DIALOGUES) entries.push([s.titleJa, s.titleZh,'跟读','#shadowing/'+s.id]);

for(const [i,rows] of [DAKUON_ROWS,YOON_ROWS].entries())for(const row of rows)for(const k of row.items)
  entries.push([k.hira,k.kata+' · '+k.romaji,i?'拗音':row.row[0]==='ぱ'?'半浊音':'浊音','#kana/variants/'+k.hira]);

function fold(label:string){
  return label.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
}

export function quickSearch(text:string,words:Words,db?:Gazetteer,stories?:Answers,roads?:Road[]) {
  if(!text)return entries.slice(0,Object.keys(sections).length);
  const q=fold(text);
  const tokens=q.split(/\s+/);
  const rows:[number,Entry][]=[];
  function add(entry:Entry,score?:number) {
    const [name,note,kind,,aliases]=entry;
    const head=fold(name);
    const tags=fold(note+' '+kind+' '+(aliases??''));
    if(score===undefined&&!tokens.every(t=>head.includes(t)||tags.includes(t)))return;
    const exact=head===q||tags.split(/[ ·・\n]+/).includes(q);
    const rank=head===q||exact&&['全本','五十音','地名','生词本','七十二候','拗音','浊音','半浊音'].includes(kind)?0:
      exact?1:score??(head.startsWith(q)?2:head.includes(q)?3:4);
    rows.push([rank,entry]);
  }
  entries.forEach(row=>add(row));
  for(const [id,w] of Object.entries(words))add([w.word,w.reading+' · '+w.meaning,'生词本','#fsrs/'+encodeURIComponent(id)]);
  if(/^\p{Script=Han}$/u.test(q)&&!KANJI_ATELIER.some(k=>k.char===q))add([q,'音训读与笔顺','汉字','#kanji/'+q]);
  if(!/^[・. '’　ー-]+$/.test(q))for(const b of books){
    if(!matchesBook(b,q))continue;
    const title=titleKana(b.id);
    const score=fold(b.author).includes(q)||title?.includes(q)?1:fold(b.title+b.zh).includes(q)?2:3;
    add([b.title,b.zh+' · '+b.author,'全本',bookURL(b),title],score);
  }
  const {year}=almanac(tokyoDay());
  for(const [i,term] of terms.entries())for(const [j,leaf] of term.leaves.entries()){
    const {photo}=leaf;
    add([leaf.name,term.name+' · '+leaf.gloss+' · '+photo.city,'七十二候','#season/'+year+'/'+(i*3+j+1),
      [leaf.kana,term.kana,leaf.example,photo.yomi,photo.region].join(' ')]);
  }
  if(db){
    const places=searchCity(db,q);
    for(const [i,c] of places.slice(0,5).entries()){
      const pref=db.prefs[c.pref];
      const label=pref.capital===c.id?pref.name.replace(/[府県都]$/,''):'';
      const exact=[label,c.name,c.label,c.kana,c.zh,c.latin,c.name.replace(/[市町村区]$/,''),c.kana.replace(/(し|ちょう|まち|むら|そん)$/,'')].map(fold).includes(q);
      add([c.name,pref.name+' · '+c.kana,'地名',link(c.id)],exact?0:i===0?1:6);
    }
    for(const [,,cid,title] of stories?.items??[]){
      const c=db.byId.get(cid);
      if(c)add([title,c.name+' · '+c.kana,'特写',link(cid)],title.includes(q)?2:5);
    }
  }
  if(roads&&q.length>=2){
    const key=roadTerm(q);
    const base=key.replace(/宿場?$/,'');
    let count=0;
    for(const road of roads){
      const title=road.id==='R001'?'東海道五十三次 東海道五拾三次':road.id==='R002'?'木曽街道六十九次 木曽海道 岐阻街道':'';
      if([road.name,road.alt,title].some(s=>s&&roadTerm(s).includes(key)))
        add([road.name,road.origin+' — '+road.dest,'江户街道',postLink(road.id)],1);
      if(count===3||!base)continue;
      for(const [i,[,name,kana,old]] of road.posts.entries()){
        if(roadTerm(name)===base||roadTerm(kana)===base){
          add([name,road.name+' · '+kana+' · '+old,'宿场',postLink(road.id,i+1)],1);
          if(++count===3)break;
        }
      }
    }
  }
  if(db)for(const [id,item] of Object.entries(encounters)){
    const city=db.byId.get(id)!;
    const aliases=[city.zh,city.kana,item.scene,...item.word,...item.lines.flatMap(l=>[whole(l),l[2].replaceAll(' ',''),l[3]])];
    add([item.title,city.name+' · '+item.intent,'同一句话',voiceLink(undefined,id),aliases.join(' ')]);
  }
  rows.sort(([a],[b])=>a-b);
  const unique=new Map<string,Entry>();
  for(const [,entry] of rows)if(!unique.has(entry[3]))unique.set(entry[3],entry);
  return [...unique.values()].slice(0,22);
}

export function atlasEntries(query:string,field?:Answers):Entry[]{
  const items:Entry[]=[['在人物、作品与年表中找「'+query+'」','按城市看分布','风土志',findLink('archive',query)]];
  if(field?.total)items.push(['地方特写 · '+field.total+' 篇','在地图上找「'+query+'」','风土志',findLink('field',query)]);
  return items;
}
