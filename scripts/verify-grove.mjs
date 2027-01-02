import assert from 'node:assert/strict';
import { tones } from '../src/grove/theatre/tones.ts';
import { sequence } from '../src/grove/courseIndex.ts';
import { letters } from '../src/grove/theatre/letters.ts';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { episodes } from '../src/grove/theatre/episodes.ts';
import { sequels } from '../src/grove/theatre/sequels.ts';
import { acts, nextStill, openingStill, noteCount, sceneCount } from '../src/grove/theatre/stage.ts';
import { sources } from '../src/grove/theatre/sources.ts';
import { facets, idioms, facetByWord } from '../src/grove/idioms.ts';
import { leaves } from '../src/grove/leaves.ts';
import { strands, bridges } from '../src/grove/ties.ts';
import { units } from '../src/grove/course.ts';
import { passages } from '../src/grove/passages.ts';
import { JLPT_QUESTIONS as questions } from '../src/data/jlptData.ts';
import { duets } from '../src/grove/duets.ts';
import { examLessons } from '../src/grove/examLessons.ts';
import { studyLinks } from '../src/grove/studyLinks.ts';
import { sketches } from '../src/grove/sketches.ts';
import { plain } from '../src/grove/text.ts';

const data = name => JSON.parse(readFileSync('src/data/'+name+'.json'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function unique(values, label) {
  const set = new Set();
  for (const v of values) {
    assert(v && v.trim()===v && !set.has(v), label+': '+v);
    set.add(v);
  }
  return set;
}

const lex = unique([...leaves,...idioms].map(r=>r[0]), 'headword');
unique(facets.map(f=>f.id),'facet');
for(const f of facets) {
  assert.equal(f.lines.length,6);
  assert(f.turn.every(Boolean));
  assert.equal(unique(f.clues,f.id).size,f.lines.length);
  assert.equal(facetByWord.get(f.root),f);
  for (const row of f.lines) assert.equal(facetByWord.get(row[0]),f);
}
const connections = new Set();
for (const [relation,group] of strands) {
  const terms = unique(group.split(' '), relation);
  assert(terms.size>=2, relation);
  for (const t of terms) connections.add(t);
}
assert.deepEqual(connections, lex);
const points = units.flatMap(u=>u.points);
const steps = unique(points.map(r=>r[0]), 'lesson');
assert.deepEqual(new Set(Object.keys(bridges)), steps);
assert.deepEqual([...new Set(units.map(u=>u.level))],['N5','N4','N3','N2','N1']);
const starters = new Set();
const lessonWords = new Set();
function checkPrimer(words, id) {
  assert(words.length > 0, id);
  unique(words.map(row=>row[0]), id);
  for (const [word,reading,meaning] of words) {
    assert(word && /^[ぁ-ゖー]+$/.test(reading) && meaning, id+': '+word);
    starters.add(reading);
    lessonWords.add(word);
  }
}
for (const [id,goal,a,b,probe] of points) {
  checkPrimer(probe[4],id);
  assert(goal && a[0]!==b[0] && a[2]!==b[2] && probe[1]!==probe[2] && probe[3] && probe[4], id);
  for (const word of bridges[id].split(' ')) assert(lex.has(word),id+': '+word);
}
unique(passages.map(p=>p.id),'reading');
assert.deepEqual(passages.map(p=>p.after),units.map(u=>u.points.at(-1)[0]));
for (const story of passages) {
  assert(story.vocab && story.lines.length && story.questions.length>=2, story.id);
  checkPrimer(story.vocab,story.id);
  for (const [word,,,quote,note] of story.vocab) {
    assert(note && quote && story.lines.some(([line])=>plain(line).includes(quote)), story.id+': '+word);
  }
  for (const [q,a,b,clue,why] of story.questions) {
    assert(q && a!==b && why && story.lines[clue]?.[1], story.id);
  }
}
const stages = unique(episodes.map(e=>e.id),'scene');
const screens = readFileSync('src/grove/theatre/Still.tsx','utf8');
const frames = new Map([...screens.matchAll(/(\w+):\['\/screens\/([^']+)'/g)].map(([,id,file])=>[id,file]));
for (const file of frames.values()) {
  const digest = sha(readFileSync('public/screens/'+file));
  assert(file.endsWith('-'+digest.slice(0,10)+'.png'),file);
}
assert.deepEqual(new Set(Object.keys(sequels)),stages);
assert.equal(sceneCount(['scene-after-moon-1','scene-moon','scene-after-moon-2','scene-after-glass-2','read-snow']),2);
assert(acts.every((_,i)=>episodes.some(e=>e.act===i)));
for (const e of episodes) {
  assert(acts[e.act] && frames.has(e.image) && lex.has(e.seed) && steps.has(e.point),e.id);
  if (e.mirror) assert(stages.has(e.mirror) && e.mirror!==e.id,e.id);
  if (e.echo) assert(sources[e.echo]?.every(([,href])=>href.startsWith('https://')),e.id);
  assert(e.guess[0]!==e.guess[1] && e.guess[2] && e.pen && e.note[1], e.id);
  for (const pair of e.words.split('　')) assert(/^[^｜]+｜[^｜]+$/.test(pair), pair);
  assert(e.replies.length>=2 && e.replies.length<=3,e.id);
  assert(frames.has(openingStill(e)),e.id);
  assert.equal(sequels[e.id].length,e.replies.length,e.id);
  for (const [i,[setting,words,cue,clue,left,right]] of sequels[e.id].entries()) {
    assert(frames.has(nextStill(e,i)) && setting && words && cue[1] && clue,e.id);
    for (const pair of words.split('　')) assert(/^[^｜]+｜[^｜]+$/.test(pair),pair);
    unique([cue,left[0],left[1],right[0],right[1]].map(([line])=>plain(line)),e.id);
    for (const [you,other,effect] of [left,right]) assert(you[1] && other[1] && effect,e.id);
  }
  unique(e.replies.map(([you])=>plain(you[0])), e.id);
  for (const [you,other,effect] of e.replies) assert(you[1] && other[1] && effect,e.id);
}
assert.deepEqual(episodes.find(e=>e.id==='moon').cue[0],episodes.find(e=>e.id==='scope').cue[0]);

const questionIds = unique(questions.map(q=>q.id),'exam');
assert.deepEqual(new Set(Object.keys(examLessons)),questionIds);
assert.deepEqual(new Set(Object.keys(studyLinks)),questionIds);
const onward = new Map(episodes.map(e=>['scene/'+e.id,e.image]));
for (const u of units) {
  const stem = 'path/'+u.level+'/';
  for (const [id] of u.points) onward.set(stem+id);
  onward.set(stem+passages.find(p=>p.after===u.points.at(-1)[0]).id);
}
for (const s of sketches) onward.set('path/'+s.level+'/words/'+s.id);
onward.set('reading/along/tebukuro');
for (const q of questions) {
  const introduction = examLessons[q.id];
  const [route,label,image] = studyLinks[q.id];
  assert(label && onward.has(route) && onward.get(route)===image,q.id+': '+route);
  assert(introduction.sample && introduction.tip && introduction.title && introduction.zh,q.id);
  checkPrimer(introduction.words,q.id);
  if (q.passage || q.id==='q-zgen-yakuwarigo') {
    assert(!introduction.solution,q.id);
    continue;
  }
  const stem = q.prompt.includes('：「') ? q.prompt.split('：「').at(-1).replace(/」$/,'') : q.prompt;
  const answer = q.starBefore
    ? q.starBefore+q.starCorrectOrder.map(id=>q.starFragments.find(w=>w.id===id).text).join('')+q.starAfter
    : stem.replace(/[【】]/g,'').replace(/（　）/,q.options[q.correctIndex]);
  assert.equal(plain(introduction.solution),answer,q.id);
}
console.log('OK',questions.length,'exam introductions, model answers and next steps');

const advanced = units.filter(u=>u.level==='N2' || u.level==='N1');
assert.deepEqual(duets.map(d=>[d.level,d.after]),advanced.map(u=>[
  u.level,passages.find(p=>p.after===u.points.at(-1)[0]).id,
]));
unique([...steps,...passages.map(p=>p.id),...duets.map(d=>d.id)],'lesson route');
for (const d of duets) {
  checkPrimer(d.words,d.id);
  assert(d.lead && d.title && d.sides.length===2 && d.ask && d.pen && d.model[1],d.id);
  for (const s of d.sides) {
    assert(s.by && s.prompt && s.lines[s.right] && s.lines.length<=10,d.id);
  }
  const clips = [...d.sides.flatMap(s=>s.lines),...d.options];
  assert(d.options.length===3 && clips.every(([jp,zh,why])=>jp && zh && why),d.id);
  unique(clips.map(([line])=>plain(line)),d.id);
}
console.log('OK',duets.length,'readings in parallel, evidence choices and writing prompts');

const front = {
  levels:Object.fromEntries(['N5','N4','N3','N2','N1'].map(l=>[l,
    sequence.filter(s=>s.level===l).map(s=>({key:s.key,name:s.name})),
  ])),
  plays:Object.fromEntries(episodes.map(e=>[e.id,e.title])),
  tones:Object.fromEntries(tones.map(t=>[t.id,t.title])),
  letters:Object.fromEntries(letters.map(l=>[l.id,l.title])),
  facets:Object.fromEntries(facets.map(f=>[f.id,f.title])),
};
if(process.argv.includes('--terms')) writeFileSync('src/data/coverIndex.json',JSON.stringify(front)+'\n');
assert.deepEqual(data('coverIndex'),front,'refresh with node scripts/verify-grove.mjs --terms');

const locator = [...lessonWords].sort();
if(process.argv.includes('--terms')) writeFileSync('src/data/studyTerms.json',JSON.stringify(locator)+'\n');
assert.deepEqual(data('studyTerms'),locator,'refresh with node scripts/verify-grove.mjs --terms');
console.log('OK',locator.length,'lesson headwords linked to the tree');
if(process.argv.includes('--terms')) process.exit(0);

unique(letters.map(l=>l.id),'letter');
assert(frames.has('maple'));
assert.equal(sceneCount(['scene-post-maple','scene-post-maple-revision']),1);
assert.equal(noteCount({'scene-post-maple':{draft:'a'},'scene-post-maple-revision':{draft:'b'},'read-note':{draft:'　'}}),1);
for (const l of letters) {
  assert(lex.has(l.seed) && stages.has(l.scene),l.id);
  assert(l.sources.length && l.sources.every(([s,to])=>s && new URL(to).protocol==='https:'),l.id);
  assert(l.hint && l.account && l.now && l.excerpt && l.gloss && l.reading && l.prompt && l.rewrite,l.id);
  for (const q of l.exchange??[]) assert(q.excerpt && q.now && q.gloss,l.id);
  unique(l.replies.map(([title])=>title),l.id);
  for (const [,words,echo,note] of l.replies) assert(words[1] && echo[1] && note,l.id);
}
console.log('OK',letters.length,'historical readings and modern responses');

const takes = data('inflection');
const files = new Set();
unique(tones.map(t=>t.id),'tone');
assert.deepEqual(new Set(Object.keys(takes)),new Set(tones.map(t=>t.id)));
for(const t of tones){
  const [a,b]=takes[t.id];
  assert(t.seed && t.prompt && t.line && t.title && t.places.length===2);
  assert(t.places.every(([at,open,next,why])=>at && open[1] && next[1] && why));
  assert(a.id!==b.id,t.id);
  const movement=Math.abs(a.tail-b.tail)>=3 && (Math.max(a.tail,b.tail)>=2 || Math.min(a.tail,b.tail)<=-2);
  assert(movement || Math.abs(a.ms-b.ms)>=150,t.id);
  for(const take of [a,b]){
    const file=take.id+'.flac';
    assert(!files.has(file),file);
    files.add(file);
    const wave=readFileSync('public/inflection/'+file);
    const header=wave.readBigUInt64BE(18);
    assert.equal(sha(wave).slice(0,20),take.id);
    assert.equal(header>>36n,(24000n<<8n)|15n);
    assert(Math.abs(take.ms-Number(header&0xfffffffffn)/24)<=.5,file);
    assert(take.pitch.filter(Boolean).length>=7 && take.pitch.every(hz=>!hz || hz>=135 && hz<=620),file);
    assert(Math.abs(take.ms-take.offset*2-10*(take.pitch.length-1))<=2,file);
  }
}
assert.deepEqual(files,new Set(readdirSync('public/inflection')));
console.log('OK',tones.length,'pairs of independently measured takes');

const tracks = new Map();
let framesTotal = 0;
for (const name of ['leaves','path','scene','primer','sketch','briefing','exam','prelude','duet','idiom','sequel','seminar','counterpoint','advance','post']) {
  const waves = ['scene','sequel','post'].includes(name) ? data(name+'Waves') : null;
  const measured = new Set();
  const script = JSON.parse(execFileSync(process.execPath,['scripts/studio-lines.mjs',name]));
  const spoken = data(name+'Speech');
  const labels = new Set();
  for (const [at,line] of Object.entries(script)) {
    const label = typeof line==='string' ? plain(line) : line.label ?? line.word;
    const kana = typeof line==='string' ? line.replace(/[一-龯々]+\[([ぁ-ゖー]+)]/g,'$1') : line.reading;
    assert(kana && !/[[\]一-龯々]/.test(kana), at+': '+kana);
    const id = spoken[label];
    assert(id && (!tracks.has(label) || tracks.get(label)===id),at+': '+label);
    labels.add(label);
    if (!tracks.has(label)) {
      const audio = readFileSync('public/oral/'+id+'.flac');
      assert.equal(sha(audio).slice(0,20),id);
      assert.equal(audio.subarray(0,4).toString(),'fLaC');
      const info = audio.readBigUInt64BE(18);
      assert.equal(info>>36n,(24000n<<8n)|15n);
      const length = Number(info&0xfffffffffn);
      assert(length>2000,label);
      framesTotal+=length;
      tracks.set(label,id);
    }
    if (name==='scene' || (name==='sequel' && /-(cue|you)$/.test(at)) || (name==='post' && at.endsWith('-word'))) {
      measured.add(label);
      const [ms,...bars] = waves[label];
      assert(bars.length===100 && Math.max(...bars)===255 && Math.min(...bars)>=0,label);
      const samples = Number(readFileSync('public/oral/'+id+'.flac').readBigUInt64BE(18)&0xfffffffffn);
      assert(Math.abs(ms-samples/24)<=.5, label);
    }
  }
  assert.deepEqual(labels,new Set(Object.keys(spoken)));
  if (waves) assert.deepEqual(measured,new Set(Object.keys(waves)));
  console.log('OK',name,labels.size,'recordings');
}
assert.deepEqual(new Set(readdirSync('public/oral')),new Set([...tracks.values()].map(id=>id+'.flac')));
console.log('OK',lex.size,'words,',steps.size,'comparisons,',passages.length,'readings,',episodes.length,'scenes');
console.log('OK',new Set(tracks.values()).size,'distinct FLACs,',Math.round(framesTotal/24000),'seconds');

const audioWords = {...data('speech'), ...data('primerSpeech'), ...data('briefingSpeech'), ...data('preludeSpeech'), ...data('advanceSpeech')};
for (const file of readdirSync('src/data/extraSpeech')) Object.assign(audioWords, data('extraSpeech/'+file.slice(0,-5)));
for (const term of starters) assert(audioWords[term], term);
console.log('OK',starters.size,'distinct introductory readings');

const readings = data('recitals');
const inPrint = {};
for(const [id,book] of Object.entries(readings)){
  const {pages} = JSON.parse(readFileSync('public/books/'+id+'.json'));
  inPrint[id] = book.pages.map(({phrases},p)=>phrases.map(([,line,start],i)=>{
    const end = phrases[i+1]?.[1]===line ? phrases[i+1][2] : undefined;
    return pages[p].lines[line].slice(start,end).trim();
  }));
}
for(const id of ['tebukuro','yamanashi']){
  const lines = readFileSync('content/'+id+'.txt','utf8').split(/\r?\n/)
    .filter(s=>s && !/^[#+?]/.test(s))
    .map(s=>s.slice(2).split(' | ')[0].replace(/([一-龯々]+)\[([^\]]+)]/g,'￹$1￺$2￻'));
  inPrint[id] = {'-1':lines};
}
const kana = s => s.normalize('NFKC').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
const samples = new Set();
const shards = readdirSync('public/lexicon');
for (const file of shards.filter(f=>f.startsWith('cn-'))) {
  for (const [term,[,choices]] of Object.entries(JSON.parse(readFileSync('public/lexicon/'+file)))) {
    for(const [word,reading] of choices)samples.add([term,word,kana(reading)].join('|'));
  }
}
const parts = data('weave');
const links = new Map();
const volumes = new Set();
const needed = new Set();
let occurrences=0,examples=0,pairs=0;
for(const [i,hash] of parts.entries()){
  const raw=readFileSync('public/weave/'+i+'.json');
  assert.equal(sha(raw).slice(0,12),hash);
  for(const [w,row] of Object.entries(JSON.parse(raw))){
    assert.equal(w.codePointAt(0)%parts.length,i,w);
    links.set(w,row);
    for(const [term,r] of row.c??[]){
      assert(samples.has([term,w,r].join('|')),term+' '+w);
      examples++;
    }
    for(const [r,id,page,cue,line,form,peers] of row.b??[]){
      assert.equal(line,inPrint[id][page][cue],id+' '+page+'/'+cue);
      const sentence=line.replace(/￹([^￺]+)￺[^￻]+￻/g,'$1');
      assert(form && sentence.includes(form) && !/[￹￺￻[\]]/.test(sentence),line);
      assert(peers.length<=2);
      needed.add([w,r].join('|'));
      for (const peer of peers) needed.add(JSON.stringify(peer));
      volumes.add(id);
      occurrences++;
    }
  }
}
assert.deepEqual(volumes,new Set(Object.keys(inPrint)));
for(const [word,row] of links){
  for(const [id,r,other,vi,vt] of row.p??[]){
    needed.add(JSON.stringify(other));
    assert(links.get(other[1])?.p.some(([oid,or,reverse,a,b])=>
      oid===other[0] && or===kana(other[2]) && reverse[0]===id && reverse[1]===word && kana(reverse[2])===r &&
      vi===a && vt===b),word+' '+vi+' '+vt);
    pairs++;
  }
}
for (const file of shards.filter(f=>f.startsWith('words-'))) {
  for(const entries of Object.values(JSON.parse(readFileSync('public/lexicon/'+file)))) {
    for(const def of entries) {
      needed.delete([def[1],kana(def[2])].join('|'));
      needed.delete(JSON.stringify(def));
    }
  }
}
assert.deepEqual(needed,new Set());
console.log('OK',links.size,'headwords,',pairs/2,'reciprocal pairs,',examples,'usages,',occurrences,'links into',volumes.size,'books');
