const { registerHooks } = require('node:module');
const { readFileSync, readdirSync } = require('node:fs');
const assert = require('node:assert/strict');
registerHooks({resolve(specifier,ctx,next){
  return next(specifier.startsWith('.') && !/\.(ts|json)$/.test(specifier) ? specifier+'.ts':specifier,ctx);
}});

const {trails,shelves}=require('../src/atlas/trails.ts');
const json=name=>JSON.parse(readFileSync('public/'+name+'.json','utf8'));
const unique=(values,context)=>assert.equal(new Set(values).size,values.length,context);
const fields=Object.assign({},...readdirSync('public/atlas/field').filter(name=>/^\d\d\.json$/.test(name)).map(name=>json('atlas/field/'+name.slice(0,2))));
unique(trails.map(t=>t.key),'trail keys');
unique(trails.map(t=>t.title),'trail titles');
for(const {key,stops,cover:[pid,id],shelf,book} of trails){
  assert(shelves.includes(shelf),key);
  assert(json('atlas/pictures/'+pid).some(p=>p[0]===id),key+' cover');
  assert(stops.length>=3,key);
  const entries=stops.map(([city,title,question,part])=>{
    assert(title&&question&&fields[city],key+': '+city);
    assert(part==='past'||fields[city][part],key+': '+part);
    return fields[city];
  });
  unique(entries.map(row=>row.id),key+' cities');
  for(let i=0;i<3;i++)unique(entries.map(row=>row.sentence[i]),key+' sentences '+i);
  if(book)assert(json('books/'+book).pages.length>0,key+' book');
}
console.log('OK',trails.length,'trails,',trails.flatMap(t=>t.stops).length,'stations,',Object.keys(fields).length,'features');

const {SEION_KANA,DAKUON_ROWS,YOON_ROWS}=require('../src/data/kanaData.ts');
const {writingHints}=require('../src/data/writingHints.ts');
const glyphs=SEION_KANA.flatMap(k=>[k.hiragana,k.katakana]);
assert.equal(glyphs.length,92);
assert.deepEqual(Object.keys(writingHints).sort(),glyphs.sort());
for(const k of SEION_KANA)assert(k.strokesHira.length&&k.strokesKata.length,k.hiragana);
const {lessonData}=require('../src/data/lessonData.ts');
const {wordPages}=require('../src/data/lessonWords.ts');
const {soundChoice}=require('../src/data/lessonChoice.ts');
const wordCues=require('../src/data/wordCues.json');
const {orderGuide}=require('../src/data/orderGuide.ts');
const orderCues=require('../src/data/orderCues.json');
const {earTraining}=require('../src/data/earTraining.ts');
const {segments}=require('../src/data/sentenceParts.ts');
const cues=require('../src/data/lessonsCues.json');
const plates=require('../src/data/lessonPlates.json');
const clips=require('../src/data/lessonClips.json');
const core=require('../src/data/speech.json');
const tableCues=require('../src/data/kanaCues.json');
const variantCues=require('../src/data/variantCues.json');
function checkKanaTrack(name, starts, cells) {
  assert.equal(starts.length,cells.length);
  const file=readFileSync('public/voices/'+core['五十音・'+name]+'.wav');
  for(const [n,{hira,kata}] of cells.entries()) {
    assert.equal(core[hira],core[kata],hira);
    const raw=readFileSync('public/voices/'+core[hira]+'.wav').subarray(44);
    const start=44+starts[n]*48;
    const stop=n+1<starts.length?44+starts[n+1]*48:file.length;
    assert(start+raw.length<=stop);
    assert(file.subarray(start,start+raw.length).equals(raw),hira);
    assert(!file.subarray(start+raw.length,stop).some(x=>x!==0),hira);
  }
}
checkKanaTrack('清音',tableCues,SEION_KANA.map(k=>({hira:k.hiragana,kata:k.katakana})));
checkKanaTrack('濁音',variantCues.濁音,DAKUON_ROWS.flatMap(r=>r.items));
checkKanaTrack('拗音',variantCues.拗音,YOON_ROWS.flatMap(r=>r.items));
assert.equal(core['お'],core['を']);
assert.equal(core['ぢ'],core['じ']);
assert.equal(core['づ'],core['ず']);
const labels=new Set(Object.keys(core));
const recordings=new Set(Object.values(core));
for (let n=0;n<32;n++){
  const index=require('../src/data/extraSpeech/'+n+'.json');
  for (const [line,stem] of Object.entries(index)){
    assert(!labels.has(line),'Duplicate recording: '+line);
    const bucket=Array.from(line).reduce((b,c)=>(b*31+c.codePointAt(0))&31,0);
    assert.equal(bucket,n,line);
    labels.add(line);
    recordings.add(stem);
  }
}
const {existsSync}=require('node:fs');
const audioFiles=new Set(readdirSync('public/voices'));
for(const stem of recordings)assert(audioFiles.has(stem+'.wav'),stem);
const {places,prefs}=json('atlas/gazetteer');
const towns=new Set(places.map(p=>p[0]));
{
  const panels=require('../src/data/jiguchi.json');
  const {riddles}=require('../src/data/riddles.ts');
  const letters=panels.flatMap(p=>p.letters);
  const book=json('books/jiguchi');
  assert.equal(book.pages.length,8);
  assert.equal(panels.length,20);
  assert.equal(riddles.length,panels.length);
  assert.equal(letters.length,121);
  assert.equal(new Set(letters.map(l=>l[0])).size,78);
  for (let n=1;n<=8;n++) assert(existsSync('public/facsimile/jiguchi/00'+n+'.jpg'));
  for (const [i,panel] of panels.entries()) {
    const [x,y,w,h]=panel.box;
    const {print,echo,word,walk}=riddles[i];
    assert.equal(panel.page,2+Math.floor((i+2)/4));
    assert(x>=0&&y>=0&&x+w<=6048&&y+h<=4032);
    for (const [c,u,v,a,b] of panel.letters) assert(u>=x&&v>=y&&u+a<=x+w&&v+b<=y+h,c);
    for (const [label] of [print,echo,word]) assert(labels.has(label),'Missing reading: '+label);
    assert(labels.has(word[1]) && labels.has(word[3]), 'Missing saved example: '+word[0]);
    if (walk) assert(towns.has(walk[0]),walk[1]);
  }
  console.log('OK 8 full facsimiles, 20 illustrated puns, 121 aligned characters');
}
assert.equal(prefs.length,47);
const {exchanges,topics}=require('../src/atlas/exchanges.ts');
const waveforms=require('../src/data/sampleWaves.json');
const {SHADOWING_DIALOGUES}=require('../src/data/immersionData.ts');
const voices=Object.assign({},core,...Array.from({length:32},(_,i)=>require('../src/data/extraSpeech/'+i+'.json')));
{
  const {spokenToken,textOf}=require('../src/data/lines.ts');
  const {READING_PASSAGES}=require('../src/data/immersionData.ts');
  const {CURATED_LITERATURE}=require('../src/data/literatureCorpus.ts');
  const {stories}=require('../src/data/stories.ts');
  const {VOCAB_DECK}=require('../src/data/vocabData.ts');
  const {JLPT_QUESTIONS}=require('../src/data/jlptData.ts');
  const {SURVIVAL_PHRASES}=require('../src/data/kanaData.ts');
  for (const p of SURVIVAL_PHRASES) assert(voices[p.japanese],p.japanese);
  const lines = [
    ...SHADOWING_DIALOGUES.flatMap(d=>d.lines.map(l=>l.tokens)),
    ...[...stories,...READING_PASSAGES,...CURATED_LITERATURE].flatMap(s=>s.paragraphs.map(p=>p.tokens)),
    ...VOCAB_DECK.map(v=>v.example.tokens),
    ...JLPT_QUESTIONS.filter(q=>q.passage).map(q=>q.passage),
  ];
  let count=0;
  for (const line of lines) {
    assert(voices[textOf(line)],'Missing sentence: '+textOf(line));
    for (const t of line) {
      if(t.pos==='punct')continue;
      assert(voices[spokenToken(t)],'Missing point reading: '+t.surface+' ('+spokenToken(t)+')');
      count++;
    }
  }
  console.log('OK',count,'selectable words and',lines.length,'sentences');
}
const {kanaPairs,pairName,pairVoice}=require('../src/data/kanaPairs.ts');
unique(kanaPairs.map(pairName),'kana contrasts');
const gapWords=[];
for(const pair of kanaPairs){
  const name=pairName(pair);
  assert(name.length>=2 && name.length<=3);
  unique([...name],name);
  for(const [char,cue,at,word,gloss,from=0,to=1] of pair.letters){
    const sign=SEION_KANA.find(k=>k.hiragana===char||k.katakana===char);
    const paths=sign.hiragana===char?sign.strokesHira:sign.strokesKata;
    assert(paths[at-1]&&cue&&gloss&&from>=0&&from<to&&to<=1,name);
    assert.equal(word.split(char).length,2,word);
    assert(voices[pairVoice(word)] && voices[sign.hiragana],word);
    gapWords.push(word);
  }
}
unique(gapWords,'listening prompts');
console.log('OK',kanaPairs.length,'paired writing lessons,',gapWords.length,'spoken gaps');
const {daybook,leap}=require('../src/atlas/daybook.ts');
const {months,dates}=require('../src/atlas/dateWords.ts');
assert.equal(months.length,12);
assert.equal(dates.length,31);
for(const word of [...months,...dates])assert(labels.has(word),word);
assert.deepEqual(daybook.map(m=>m.items.length),[31,28,31,30,31,30,31,31,30,31,30,31]);
const pages=daybook.flatMap(m=>m.items);
unique(daybook.map(m=>m.title),'monthly themes');
unique(pages.map(([id])=>id),'one town per day');
assert.deepEqual(pages.map(([id])=>id).sort(),Object.keys(fields).sort());
for(const [id,q,answer,other,hint] of [...pages,leap]){
  assert(fields[id]&&q&&answer&&other&&answer!==other&&hint,id+' listening prompt');
}
assert.notEqual(leap[1],pages.find(([id])=>id===leap[0])[1]);
console.log('OK 365 daily readings, leap day and 43 calendar pronunciations');
const repeatable=[
  ...lessonData.map(l=>l.reading),
  ...SHADOWING_DIALOGUES.flatMap(s=>s.lines.map(l=>l.plainText)),
  ...Object.values(exchanges).map(s=>s.reply[0]),
];
for(const text of repeatable){
  assert(waveforms[text],'Missing reference waveform: '+text);
  const [duration,...bars]=waveforms[text];
  const audio=readFileSync('public/voices/'+voices[text]+'.wav');
  assert.equal(duration,Math.round(1000*audio.readUInt32LE(40)/audio.readUInt32LE(28)),text);
  assert(bars.length===100&&Math.max(...bars)===255,text);
}
const calls=require('../src/data/calls.json');
const fronts=require('../src/atlas/fronts.json');
const photographed=new Set();
const localViews=new Set(Object.keys(fronts));
for (const [id,front] of Object.entries(fronts)) {
  assert(towns.has(id)&&front.credit&&front.license&&front.url&&front.page&&front.label,id);
  assert.equal(readFileSync('public/atlas/fronts/'+front.name).length,front.bytes);
}
for (let n=1;n<=47;n++) {
  const pid=String(n).padStart(2,'0');
  for (const id of Object.keys(json('atlas/plates/'+pid))) localViews.add(id);
  for (const row of json('atlas/pictures/'+pid)) photographed.add(row[4]);
}
for (const [id,name] of places) {
  if (name.endsWith('市') && places.some(([ward,title])=>
    ward.slice(0,2)===id.slice(0,2)&&title.startsWith(name+' ')&&photographed.has(ward))) photographed.add(id);
  assert(localViews.has(id)||photographed.has(id),'No local photograph for '+name);
}
console.log('OK',places.length,'illustrated localities');
const {encounters,stops:voiceStops,intents,whole}=require('../src/atlas/encounters.ts');
unique(voiceStops,'encounter cities');
assert.deepEqual([...voiceStops].sort(),Object.keys(encounters).sort());
for(let i=0;i<voiceStops.length;i+=4){
  assert.deepEqual(voiceStops.slice(i,i+4).map(id=>encounters[id].intent).sort(),[...intents].sort());
}
const spoken=[];
for(const id of voiceStops){
  const {lines,word,scene,goal,note,source}=encounters[id];
  assert(fields[id]&&scene&&goal&&note&&word[2]&&labels.has(word[1]),id);
  assert(fronts[id]||fields[id].photo,id+' needs an offline frontispiece');
  const [label,url]=typeof source==='number'?fields[id].sources[source]:source;
  assert(label&&url.startsWith('https://'),id);
  assert.equal(lines.length,2);
  for(const line of lines){
    const [role,text,yomi,zh]=line;
    const parts=text.split(' ');
    assert(parts.length>=3&&parts.every(Boolean)&&yomi.split(' ').length===parts.length,text);
    assert(role&&zh&&labels.has(whole(line))&&/^[ぁ-ゖー ]+$/u.test(yomi),text);
    unique(parts.map(p=>p.replace(/[、。？]$/,'')),text);
    spoken.push(whole(line));
  }
}
unique(spoken,'spoken alternatives');
console.log('OK',voiceStops.length,'local scenes and',spoken.length,'speech registers');
assert.equal(Object.keys(exchanges).length,prefs.length);
for(const [name,,,,id] of prefs){
  assert(fields[id],name+' needs a capital feature');
  const {topic,title,goal,reply,other,end,note}=exchanges[id];
  assert(topics.includes(topic)&&title&&goal&&note,id);
  const lines=[fields[id].sentence,reply,other,end];
  unique(lines.map(row=>row[0]),id+' exchange');
  for(const [jp,kana,zh] of lines)assert(labels.has(jp)&&kana&&zh,jp);
  assert.deepEqual(calls[id.slice(0,2)],[id,places.find(p=>p[0]===id)[1],lines[0][0]]);
  if(!fronts[id])assert(json('atlas/pictures/'+id.slice(0,2)).some(p=>p[0]===fields[id].photo),id);
}
for(const term of require('../src/data/saijiki.json')){
  for(const {photo} of term.leaves)assert(calls[photo.cid.slice(0,2)],photo.cid);
}
for(const [id,chapter] of Object.entries(fields)){
  assert(towns.has(id)&&chapter.id===id,id);
  assert(labels.has(chapter.sentence[0]),id+' sentence');
  for(const [,reading] of chapter.words)assert(labels.has(reading),id+' '+reading);
}
console.log('OK',prefs.length,'city conversations, field audio and glossary');
assert.equal(plates.length,lessonData.length);
assert.equal(wordPages.length,lessonData.length);
assert.equal(orderGuide.length,lessonData.length);
assert.equal(Object.keys(orderCues).length,lessonData.length-1);
assert.equal(earTraining.length,lessonData.length);
const kana=new Set();
for(const [index,{model,reading}] of lessonData.entries()){
  const n=index+1;
  const lesson=lessonData[index], page=wordPages[index], ear=earTraining[index];
  const studied=new Set();
  for (const [form,r,note] of page.contrast??[]) {
    assert(core[r] && note,'missing comparison '+n+': '+form+' / '+r);
    studied.add(form);
    studied.add(r);
  }
  const puzzle=lesson.pieces.join('');
  assert(page.lead && page.listening && page.words.length>=4, 'missing word study: '+n);
  unique(page.words.map(w=>w[0]), 'duplicate words in lesson '+n);
  if(puzzle!==model && puzzle!==reading && n!==11) assert(page.variation, 'unexplained puzzle '+n);
  if(page.variation) assert(core[page.variation[0]] && page.variation[1], 'variation '+n);
  for (const [tile] of lesson.tiles) {
    studied.add(tile);
    if(n<=10){
      kana.add(tile);
      assert(page.words.some(([word,r])=>word===tile||r.includes(tile)), 'no example for '+tile);
    }
  }
  const guide = orderGuide[index];
  assert.equal(guide.length, lesson.pieces.length, 'order pieces '+n);
  assert(guide.every(([part,hint])=>part && hint), 'order explanation '+n);
  unique(lesson.pieces,'duplicate piece '+n);
  if(n===11) {
    assert.deepEqual(lesson.pieces,guide.map(([r])=>r));
    for(const r of lesson.pieces) assert(studied.has(r) && core[r],'untaught syllable '+r);
  } else {
    const r = page.variation?.[0] ?? reading;
    assert.equal(guide.map(([part])=>part).join(''),r.replace(/[、。「」]/g,''),'order reading '+n);
    const starts = orderCues[r];
    assert.equal(starts?.length,guide.length,'order cues '+n);
    const ms=(readFileSync('public/voices/'+core[r]+'.wav').length-44)/48;
    assert(starts.every((t,i)=>Number.isInteger(t)&&t>=0&&t<ms&&(!i||t>starts[i-1])),'order clock '+n);
  }
  for(const [word,r,meaning,note] of page.words){
    assert(word && core[r] && meaning && note,'word '+n+': '+word+' / '+r);
    studied.add(word);
    studied.add(r);
    if (n<=15) {
      const units=r.match(/[ぁ-ゔー][ゃゅょぁぃぅぇぉ]?/g);
      assert.equal(units?.join(''),r);
      if (units.length>1) {
        const beats=wordCues[r];
        assert.equal(beats?.length,units.length,'word cues: '+r);
        const ms=(readFileSync('public/voices/'+core[r]+'.wav').length-44)/48;
        assert(beats.every((t,i)=>Number.isInteger(t)&&t>=0&&t<ms&&(!i||beats[i-1]<t)),r);
      }
    }
  }
  assert(core[ear[0]],'listening '+n);
  if(n<=10) for (const r of [reading,ear[1],...page.words.map(w=>w[1]),page.variation?.[0]||'']){
    for(const c of r.match(/[ぁ-ん]/g)||[]) assert(kana.has(c),'new sound '+c+' in '+r+' at lesson '+n);
  }
  const examples=[...studied,model,reading,ear[0],ear[1]];
  for (const [,answer,b,c,,hint] of lesson.quiz) {
    if (hint) {
      const voice=hint[1]??reading;
      assert(hint[0] && examples.includes(voice) && core[voice], 'unseen hint '+n+': '+voice);
    } else {
      for (const option of [answer,b,c]) {
        const entry=soundChoice(n,option);
        assert(entry?.note && core[entry.voice], 'missing feedback '+n+': '+option);
      }
    }
  }
  for(const question of [...lesson.quiz,ear.slice(2)]) {
    for (const part of question[0].match(/[ぁ-ゖァ-ヶー々一-鿿]+/g)??[]) {
      if (/[ぁ-ゖァ-ヶー々]/.test(part))
        assert(examples.some(s=>s.includes(part)), 'unseen prompt '+n+': '+part);
    }
    const options=question.slice(1,4);
    unique(options,'duplicate options '+n);
    for (const option of options) {
      const form=option.replace(/[。・]/g,'');
      if(/[ぁ-んァ-ン]/.test(form)) assert(studied.has(form),'unseen choice '+n+': '+option);
    }
  }
  const parts=segments(n,reading);
  const starts=cues[reading];
  assert(core[reading],reading);
  assert.equal(starts.length,parts.length,reading);
  assert(starts.every((t,i)=>t>=0&&(!i||starts[i-1]<t)),reading);
  if (n>15) {
    assert.equal(parts.map(p=>p.surface).join(''),model);
    assert.equal(clips[reading].length,parts.length);
    const master=readFileSync('public/voices/'+core[reading]+'.wav');
    for (const [i,stem] of clips[reading].entries()){
      const bytes=readFileSync('public/voices/'+stem+'.wav');
      const offset=starts[i]*48;
      const end=starts[i+1]===undefined?master.length-44:starts[i+1]*48;
      assert.equal(bytes.length-44,end-offset,reading);
      assert(bytes.subarray(44+144,-144).equals(master.subarray(44+offset+144,44+end-144)),reading);
    }
  }
  else for(const p of parts) if(p.reading!=='っ'&&p.reading!=='ー')assert(labels.has(p.reading),p.reading);
  const {picture,full,href}=plates[index];
  for(const path of [picture,full].filter(Boolean))assert(existsSync('public'+path),path);
  if(!href) continue;
  const [section,id,layer,spot]=href.split('/');
  if(section==='#reading'){
    assert(json('books/'+layer).pages[Number(spot)-1],href);
  }else if (id==='trail')assert(trails.some(t=>t.key===layer),href);
  else {
    assert(towns.has(id),href);
    if (layer) assert(json('atlas/'+layer+'/'+id.slice(0,2)).some(r=>r[0]===spot&&r[4]===id),href);
  }
}
console.log('OK',lessonData.length,'illustrated lessons,',labels.size,'spoken labels,',recordings.size,'recordings,',Object.values(clips).flat().length,'phrase cuts');


const {bindStory,roles,pairing,pageStarts:stories,pageTracks}=require('../src/data/lantern.ts');
const {parallels}=require('../src/data/parallels.ts');
const narrated={};
for (const [id,pageStarts] of Object.entries(stories)){
  const narration=require('../src/data/'+(id==='tebukuro'?'lantern':id)+'Audio.json');
  const story=bindStory(readFileSync('content/'+id+'.txt','utf8'),narration);
  const chapters=story.scenes;
  const units=narrated[id]=chapters.flatMap(c=>c.parts);
  const original=json('books/'+id).pages;
  assert.equal(pageStarts[0],0,id);
  for (const {title,sides,clue,note} of parallels[id]){
    assert(title&&clue&&note&&sides.length===2,id);
    for(const [s,n,word] of sides){
      assert(word&&chapters[s-1].parts[n-1].text.includes(word),id+' '+title+' '+word);
    }
  }
  assert.equal(original.length,pageStarts.length);
  for (const [i,{lines}] of original.entries()){
    const paragraphs=lines.map(line=>line.replace(/￹([^￺]+)￺[^￻]+￻/gu,'$1'));
    const text=paragraphs.join('');
    assert.equal(units.slice(pageStarts[i],pageStarts[i+1]).map(p=>p.text).join(''),text,'原页 '+(i+1));
    const takes=pageTracks(story,id,i,paragraphs);
    const expected=story.cues.slice(pageStarts[i],pageStarts[i+1]);
    assert.deepEqual(takes.flatMap(t=>t.starts),expected.map(c=>c.start));
    assert.deepEqual(takes.flatMap(t=>t.starts.map(()=>t.voice)),expected.map(c=>narration[c.scene].voice));
    assert.equal(takes[0].interval[0],expected[0].start);
    assert.equal(takes.at(-1).interval[1],expected.at(-1).end);
    assert(takes.every(t=>t.lines.every(n=>n>=0 && n<lines.length) && t.interval[0]<t.interval[1]));
  }
  assert.equal(chapters.length,narration.length);
  unique(chapters.map(c=>c.title),'scene titles');
  unique(chapters.map(c=>c.picture),'illustrations');
  for(const [n,{title,picture,parts,words,quiz}] of chapters.entries()){
    const {full,preview,href}=pairing(picture);
    assert(href.startsWith('https:')&&existsSync('public'+full)&&existsSync('public'+preview),title);
    assert(quiz.length===4&&quiz.every(Boolean)&&quiz[1]!==quiz[2],title);
    for(const [word,kana,meaning,note] of words){
      assert(word&&meaning&&note&&parts.some(p=>p.text.includes(word)),word);
      assert(labels.has(id==='tebukuro'?kana:word),word);
    }
    const {voice,length,starts}=narration[n];
    const audio=readFileSync('public/voices/'+voice+'.wav');
    assert.equal(length,Math.round(1000*audio.readUInt32LE(40)/audio.readUInt32LE(28)),title);
    assert.equal(starts.length,parts.length);
    assert(starts[0]===0&&starts.every((t,i)=>t<(starts[i+1]??length)),title);
    for(const part of parts){
      assert(roles[part.role]&&part.translation&&part.text.length,title);
      assert(!/[一-鿿々[\]]/u.test(part.kana),part.kana);
    }
  }
  console.log('OK',units.length,id,'synchronized lines match all',original.length,'pages,',chapters.length,'prints and audio tracks');
}

const {echoes,echoWords}=require('../src/data/echoes.ts');
assert.equal(echoes.length,lessonData.length);
assert.equal(echoWords.length,echoes.length);
for(const words of echoWords){
  assert(words.length);
  for(const [word,kana,gloss] of words)assert(word&&core[kana]&&gloss,word+' / '+kana);
}
for(const [origin,key,prompt,answer,other,note] of echoes){
  assert(prompt&&answer&&other&&key&&note&&answer!==other,prompt);
  if(typeof origin==='number'){
    assert(narrated.tebukuro[origin-1].text.includes(key),prompt);
  }else{
    const [pref,part]=origin.split(':');
    const [id]=calls[pref];
    const [text]=part==='reply'?exchanges[id].reply:fields[id].sentence;
    assert(text.includes(key)&&labels.has(text),prompt);
    if(!fronts[id])assert(json('atlas/pictures/'+pref).some(p=>p[0]===fields[id].photo),prompt);
  }
}
console.log('OK',echoes.length,'course echoes in story and conversation');

const {createHash}=require('node:crypto');
const recitals = require('../src/data/recitals.json');
const sha = data=>createHash('sha256').update(data).digest('hex');
let narrationLength=0, pagesRead=0;
for (const [id,recording] of Object.entries(recitals)) {
  const pages=json('books/'+id).pages;
  assert.equal(sha(pages.flatMap(p=>p.lines).join('\n')),recording.edition,'changed text: '+id);
  assert.equal(recording.pages.length,pages.length,id);
  for (const [n,track] of recording.pages.entries()) {
    const lines=pages[n].lines.flatMap((line,i)=>line==='＊'?[]:[i]);
    assert.deepEqual(track.lines,lines,id+' page '+(n+1));
    assert.equal(track.starts.length,lines.length);
    assert.equal(track.starts[0],0);
    assert(track.starts.every((ms,i)=>ms<track.length && (!i || ms>track.starts[i-1])));
    const firstPhrases=track.phrases.filter(([, ,offset])=>offset===0);
    assert.deepEqual(firstPhrases.map(([ms])=>ms),track.starts);
    assert.deepEqual(firstPhrases.map(([,line])=>line),lines);
    for (const [i, [ms,line,offset]] of track.phrases.entries()) {
      const text=pages[n].lines[line];
      const prev=track.phrases[i-1];
      assert(ms>=0 && ms<track.length && (!prev || prev[0]<ms));
      assert(!prev || (prev[1]===line ? prev[2]<offset : prev[1]<line && offset===0));
      assert(Number.isInteger(offset) && offset>=0 && offset<text.length);
      const before=text.slice(0,offset);
      assert(!/[\ud800-\udbff]$/.test(before));
      assert(before.lastIndexOf('￹')<=before.lastIndexOf('￻'),'cut through ruby in '+id);
    }
    const audio=readFileSync('public/recitals/'+recording.volume+'/'+track.voice+'.flac');
    assert.equal(sha(audio).slice(0,20),track.voice);
    assert.equal(audio.subarray(0,4).toString(),'fLaC');
    // STREAMINFO stores the rate, channel count minus one, bit depth minus one and sample count.
    const format=audio.readBigUInt64BE(18);
    assert.equal(audio[42],3,'seek table: '+track.voice);
    const indexBytes=audio.readUIntBE(43,3);
    assert(indexBytes>=18 && indexBytes%18===0 && indexBytes+46<audio.length);
    assert.equal(audio.readBigUInt64BE(46),0n);
    assert.equal(audio.readBigUInt64BE(54),0n);
    assert.equal(format>>36n,(24000n<<8n)|15n);
    assert.equal(Number(format&0xfffffffffn),track.length*24);
    narrationLength+=track.length;
    pagesRead++;
  }
}
console.log('OK', Object.keys(recitals).length,'complete readings,',pagesRead,'pages,',Math.round(narrationLength/60000),'minutes');
