const { registerHooks } = require('node:module');
const {readFileSync, writeFileSync, mkdirSync} = require('node:fs');
const {createHash} = require('node:crypto');
registerHooks({resolve(specifier,ctx,next){
  return next(specifier.startsWith('.') && !specifier.endsWith('.ts') && !specifier.endsWith('.json') ? specifier+'.ts':specifier,ctx);
}});
const { SEION_KANA, SURVIVAL_PHRASES, DAKUON_ROWS, YOON_ROWS } = require('../src/data/kanaData.ts');
const { VOCAB_DECK, PITCH_MINIMAL_PAIRS } = require('../src/data/vocabData.ts');
const { SHADOWING_DIALOGUES, READING_PASSAGES } = require('../src/data/immersionData.ts');
const { gallery } = require('../src/data/gallery.ts');
const { stories } = require('../src/data/stories.ts');
const { earTraining } = require('../src/data/earTraining.ts');
const { segments } = require('../src/data/sentenceParts.ts');
const { lessonData } = require('../src/data/lessonData.ts');
const { wordPages } = require('../src/data/lessonWords.ts');
const { echoWords } = require('../src/data/echoes.ts');
const { KANJI_ATELIER } = require('../src/data/kanjiData.ts');
const { textOf } = require('../src/data/lines.ts');
const { JLPT_QUESTIONS, CONFUSABLE_GRAMMAR_MATRICES } = require('../src/data/jlptData.ts');
const { CURATED_LITERATURE } = require('../src/data/literatureCorpus.ts');
const { MORPHOLOGY_SHOWCASES, CONJUGATION_VERBS } = require('../src/data/morphologyData.ts');
const { conjugateWord, availableTargets } = require('../src/lib/conjugator.ts');
const fixes = require('./pronunciations.json');
const tracks = {};
let core = true;
const main = 10005;
const kata = s => s.replace(/[ぁ-ゖ]/g,c => String.fromCharCode(c.charCodeAt(0)+96));
const accents = (s,pattern) => {
  s = s.replaceAll("を","お");
  const morae = kata(s).match(/[ァ-ヴー][ィャュョァゥェォ]?/g);
  if (!morae || morae.join('') !== kata(s)) return '';
  const n = pattern || morae.length;
  return morae.slice(0,n).join('') + "'" + morae.slice(n).join('');
};
function add(label,text=label,expected='',voice=main,kana='',speed=.97) {
  if (!label || !text || tracks[label]) return;
  const swaps = [
    ['洞穴','ほらあな'],['母さん狐','かあさんぎつね'],
    ['御歩き','お歩き'],['御佇み','おたたずみ'],['蓮の','ハスの'],['溢れて居ります','溢れております'],['玉のよう','たまのよう'],
    ['金色の蕊','きんいろのずい'],['水の面','水のおもて'],['透き徹して','すきとおして'],
    ['三途の河','さんずの河'],['何であるか','なんであるか'],['牧人','まきびと'],
    ['山路を登り','やまみちを登り'],['智に働けば角が','ちに働けばかどが'],['画が出来る','えが出来る'],
    ['隴西の李徴','ろうさいのりちょう'],['江南尉','こうなんい'],['官を退いた後','官を退いたのち'],
    ['交を絶って','まじわりを絶って'],['非ざる','あらざる'],['――酒','、さけ'],
    ['跳りあがる','おどりあがる'],['百姓家','ひゃくしょうや'],['燈って','ともって'],
    ['飛びちがひ','飛びちがい'],['午後だけ開いて','午後だけあいて'],['学生の方','学生のかた'],
  ];
  if (text.length >= 8) for (const [form,correct] of swaps) text = text.replaceAll(form,correct);
  const key = Object.hasOwn(fixes,label) ? label : text;
  if (Object.hasOwn(fixes,key)) {
    const fix = fixes[key];
    if (fix.includes("'")) kana = fix;
    else { text = fix; kana = ''; }
  }
  const id=createHash('sha256').update(JSON.stringify(['nemo-0.18.0',text,voice,kana,speed])).digest('hex').slice(0,14);
  tracks[label]={id,text,voice,kana,speed,expected,core};
}
function addWord(word,read,pitch) {
  const marked = pitch && !word.startsWith('〜') ? accents(read,pitch.pattern) : '';
  const key = read.replace(/^[〜～]/,'');
  add(key,word.replace(/^[〜～]/,''),key,main,marked);
}
for (const [name] of Object.values(require('../src/data/bookKeys.json'))) add(name,name,name);
for (const {lines,id} of SHADOWING_DIALOGUES) {
  const voices = {
    'sh-hello':[10005,10001], 'sh-umbrella':[10006,10000], 'sh-rain':[10006,10001],
    'sh-shinkansen':[10005,10000], 'sh-cafe':[10000,10005], 'sh-keigo':[10005,10000],
    'sh-bread':[10004,10001], 'sh-museum':[10001,10005],
  }[id] ?? [10005,10001];
  for(const line of lines) {
    const plain = line.plainText;
    add(plain,plain.replace('林です','ハヤシです').replace('林さん','ハヤシさん').replace('…','、'),line.tokens.map(t=>t.reading).join(''),voices[line.speakerRole==='B'?1:0]);
  }
}
function syllable(hira,katakana) {
  const phoneme = {'を':'オ','づ':'ズ','ぢ':'ジ'}[hira]||katakana;
  add(hira,phoneme,phoneme,main,phoneme+"'",.73);
  add(katakana,phoneme,phoneme,main,phoneme+"'",.73);
}
for (const k of SEION_KANA) syllable(k.hiragana,k.katakana);
for (const row of [...DAKUON_ROWS,...YOON_ROWS]) for(const k of row.items) syllable(k.hira,k.kata);
for (const k of SEION_KANA) {
  const s=k.sampleWord;
  addWord(s.word,s.reading,k.romaji === 'wo'?null:s.pitch);
}
for(const a of gallery) {
  for(const [word,read] of a.words) {
    add(read,word,read);
    add(word,word,read);
  }
  for(const [s,,reading] of a.examples) add(s,s,reading);
}
for(const a of lessonData) {
  for(const [w,r] of a.tiles) add(w,w,/^[ぁ-ゔ]+$/.test(r)?r:'');
  add(a.reading,a.model,a.reading);
  add(a.model,a.model,a.reading);
}
for (const [line,reading] of earTraining) add(line,line,reading);
for(const a of SURVIVAL_PHRASES) add(a.japanese,a.japanese,a.tokens.map(t=>t.reading).join(''));
for(const v of VOCAB_DECK) {
  addWord(v.word,v.reading,v.pitch);
  add(textOf(v.example.tokens));
}
for (const k of KANJI_ATELIER) for(const v of k.compounds) addWord(v.word,v.reading,v.pitch);
for(const pair of PITCH_MINIMAL_PAIRS) for (const item of pair.items) add(item.example.replace(/\(.*?\)/g,''));
for (const story of [...stories,...READING_PASSAGES]) for (const p of story.paragraphs) {
  const line = textOf(p.tokens);
  add(line,line,p.tokens.map(t=>t.reading).join(''));
}
function line(tokens) {
  add(textOf(tokens),textOf(tokens),tokens.map(t=>t.reading).join(''));
}
for (const work of CURATED_LITERATURE) for(const p of work.paragraphs) line(p.tokens);
for (const q of JLPT_QUESTIONS) if (q.passage) line(q.passage);
for (const group of CONFUSABLE_GRAMMAR_MATRICES) for (const entry of group.items) line(entry.exampleTokens);
for(const [w,r] of [['屏風','びょうぶ'],['硯箱','すずりばこ'],['金継ぎ','きんつぎ'],['檸檬','れもん'],['足跡','あしあと'],['夕立','ゆうだち']]) add(r,w,r);
for(const [word,kana] of echoWords.flat()) add(kana,word,kana);
for(const [i,page] of wordPages.entries()) {
  for (const [word,reading] of page.words) add(reading,word,reading);
  if(page.variation) add(page.variation[0],lessonData[i].pieces.join(''),page.variation[0]);
}
const primary = Object.keys(tracks).length;
core = false;
for (const term of require('../src/data/saijiki.json')) {
  add(term.kana,term.name,term.kana);
  for (const {kana,example,reading} of term.leaves) {
    add(kana,kana,kana);
    add(example,example,reading);
  }
}
const {places,prefs}=require('../public/atlas/gazetteer.json');
for(const [,name,kana] of places) {
  const reading=kana.replaceAll(' ','');
  add(reading,name.replaceAll(' ',''),reading);
}
for(const [name,kana] of prefs) add(kana,name,kana);
for(const road of require('../public/atlas/postroads.json'))
  for(const [,name,kana]of road.posts)add(kana,name,kana);
for(const m of MORPHOLOGY_SHOWCASES) {
  add(m.reading,m.surface,m.reading);
  add(m.baseReading,m.baseForm,m.baseReading);
}
for (const v of CONJUGATION_VERBS) {
  add(v.reading,v.dict,v.reading);
  for (const target of availableTargets(v)) {
    const f = conjugateWord(v,target);
    add(f.reading,f.surface,f.reading);
  }
}
if (process.argv.includes('--graded')) {
  for (const level of ['N5','N4','N3','N2','N1']) {
    const list = require('../public/lexicon/deck-'+level+'.json');
    for (const [,word,reading] of list) add(reading,word,reading);
  }
}
for (const story of [...stories,...READING_PASSAGES,...CURATED_LITERATURE]) {
  for(const p of story.paragraphs) for(const t of p.tokens) {
    if (/^[ぁ-ゖァ-ヴー]+$/.test(t.reading)) add(t.reading,t.surface,t.reading);
  }
}
const { months, winds, measures, questions, travelLines } = require('../src/atlas/phrases.ts');
for (const [name,kana] of [...months,...winds,...measures]) add(kana,name,kana);
for (const [name,kana] of require('../src/atlas/cover.ts').landTerms) add(kana,name,kana);
for (const [text,kana] of Object.entries(require('../src/atlas/era.ts').eraSounds())) add(text,text,kana);
for (const [,text,kana] of require('../src/atlas/letters.ts').letters) add(text,text,kana);
const calendarWords = require('../src/atlas/dateWords.ts');
calendarWords.months.forEach((reading,i)=>add(reading,(i+1)+'月',reading));
calendarWords.dates.forEach((reading,i)=>add(reading,(i+1)+'日',reading));
for (const [text,kana] of questions) add(text,text,kana);
function phrase({sentence,words}) {
  add(sentence[0],sentence[0],sentence[1]);
  for (const [name,kana] of words) add(kana,name,kana);
}
for (const [,text,kana] of require('../src/atlas/streetScenes.ts').requests) add(text,text,kana);
for (const scene of travelLines) phrase(scene);
const exchanges=Object.values(require('../src/atlas/exchanges.ts').exchanges);
for (const {reply,other,end} of exchanges) {
  for(const [text,kana] of [reply,other]) add(text,text,kana,10001);
  add(end[0],end[0],end[1]);
}
for (const id of ['R001','R002']) for (const print of Object.values(require('../public/atlas/print-'+id+'.json'))) phrase(print);
for (const [label,kana] of Object.values(require('../src/data/venueTypes.json'))) add(kana,label,kana);
for (const [name,,kana] of Object.values(require('../public/atlas/period/kuni/index.json').names)) if(kana) add(kana,name,kana);
for(let n=1;n<=47;n++){
  const id=String(n).padStart(2,'0');
  for(const entry of Object.values(require('../public/atlas/field/'+id+'.json'))) phrase(entry);
  const {crafts} = require('../public/atlas/almanac/'+id+'.json');
  for (const [,name,kana] of crafts) add(kana,name,kana);
  for (const layer of ['nature','stations']) {
    const records=require('../public/atlas/'+layer+'/'+id+'.json');
    for(const [,name,,,,,kana] of records) if(kana) add(kana,name,kana);
  }
}
const {readChapters}=require('../src/data/lantern.ts');
const cast={叙:10005,小:10004,母:10007,店:10001,妇:10006,孩:10003};
const readings=[
  ['昨夜','ゆうべ'],['雪の粉が','雪のこが'],['粉雪','こなゆき'],['十米','10メートル'],
  ['何だろう','なんだろう'],['お手々','おてて'],['牡丹色','ぼたんいろ'],['霜焼','しもやけ'],
  ['何してんの','なにしてんの'],['表に','おもてに'],['中から人間','なかから人間'],['解ると','わかると'],
  ['白銅貨','はくどうか'],['十にも','とおにも'],['みんな戸','みんな、と'],['表の看板','おもての看板'],
  ['その他','そのほか'],['画かれ','かかれ'],['戸を叩','戸をたた'],['仰有った','おっしゃった'],
  ['けれど子狐','けれど、こぎつね'],['お母さん狐','おかあさんぎつね'],
];
const chapters=readChapters(readFileSync('content/tebukuro.txt','utf8'));
for(const [part,chapter] of chapters.entries()){
  for(const [word,kana] of chapter.words)add(kana,word,kana);
  for(const [n,{role,text,kana}] of chapter.parts.entries()){
    const key='手袋'+(part+1)+'-'+(n+1);
    let speech=text.replace(/[「」]/g,'');
    for (const [word,reading] of readings) speech=speech.replaceAll(word,reading);
    add(key,speech,kana,cast[role],'',role==='小'?1:.94);
    tracks[key].part=part;
  }
}
// The same kana may already refer to a different word or place (e.g. 蟹 and 可児).
for (const {print,echo,word} of require('../src/data/riddles.ts').riddles) {
  for (const [text,kana] of [print,echo,word]) add(text,text,kana);
}
const streamCast={叙:10005,兄:10003,弟:10004,父:10001,双:10004};
const streamChapters=readChapters(readFileSync('content/yamanashi.txt','utf8'));
for(const [part,chapter] of streamChapters.entries()){
  for(const [word,kana] of chapter.words)add(word,word,kana);
  for(const [n,{role,text,kana}] of chapter.parts.entries()){
    const key='やまなし'+(part+1)+'-'+(n+1);
    const speech=text.replace(/[＊『』]/g,'').replaceAll('上流','かみ').replaceAll('黄金','きん')
      .replaceAll('二疋','二匹').replaceAll('一疋','一匹').replaceAll('三疋','三匹').replaceAll('云い','いい')
      .replace('鋼の','はがねの').replace('そこら中','そこらじゅう').replace('又かみの方','また、かみのほう')
      .replace('環の','輪の').replace('鉄砲弾','てっぽうだま').replace('魚かい','さかなかい').replace('いいいい、','いい、いい、')
      .replace('柔かな円石','やわらかなまるいし').replace('透とおり','すきとおり').replace('自分等の','自分らの').replace('燃したり','もしたり')
      .replace('五六粒','ごろくつぶ').replace('子供らもぽ','子供らも、ぽ').replace('それならなぜ','それなら、なぜ')
      .replace('私の幻燈','わたくしの幻灯').replace('してるんだよとってる','してるんだよ、とってる');
    add(key,speech,kana.replaceAll('うえへ','うええ'),streamCast[role],'',role==='弟' ? 1 : .96);
    tracks[key].part=part;
    tracks[key].story='yamanashi';
  }
}
const {encounters,whole}=require('../src/atlas/encounters.ts');
for(const {word:[word,reading],lines} of Object.values(encounters)){
  add(reading,word,reading);
  for(const line of lines)add(whole(line),whole(line),line[2].replaceAll(' ',''));
}
mkdirSync('.work/vox',{recursive:true});
for(const {reading} of lessonData) tracks[reading].recording=true;
for(const scene of SHADOWING_DIALOGUES) for(const line of scene.lines) tracks[line.plainText].recording=true;
for(const {reply} of exchanges) tracks[reply[0]].recording=true;
writeFileSync('.work/vox/'+(process.argv.includes('--plan') ? 'plan' : 'jobs')+'.json',JSON.stringify(tracks,null,2));
const spoken = parts => parts.map(t => t.reading);
const cues = {
  lessons: lessonData.map((row,i)=>[row.reading,spoken(segments(i+1,row.reading))]),
  scenes: SHADOWING_DIALOGUES.flatMap(scene=>scene.lines.map(line=>[line.plainText,spoken(line.tokens)])),
  reading: [...stories,...READING_PASSAGES,...CURATED_LITERATURE].flatMap(item=>item.paragraphs.map(p=>[textOf(p.tokens),spoken(p.tokens)])),
};
writeFileSync('.work/vox/cues.json',JSON.stringify(cues,null,2));
console.log('Core labels:',primary, 'all labels:',Object.keys(tracks).length, 'unique:',new Set(Object.values(tracks).map(v=>v.id)).size);
