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

const {lessonData}=require('../src/data/lessonData.ts');
const {segments}=require('../src/data/sentenceParts.ts');
const cues=require('../src/data/lessonsCues.json');
const plates=require('../src/data/lessonPlates.json');
const clips=require('../src/data/lessonClips.json');
const core=require('../src/data/speech.json');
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
assert.equal(prefs.length,47);
for(const [name,,,,id] of prefs) assert(fields[id],name+' needs a capital feature');
for(const [id,chapter] of Object.entries(fields)){
  assert(towns.has(id)&&chapter.id===id,id);
  assert(labels.has(chapter.sentence[0]),id+' sentence');
  for(const [,reading] of chapter.words)assert(labels.has(reading),id+' '+reading);
}
console.log('OK',prefs.length,'capitals, field audio and glossary');
assert.equal(plates.length,lessonData.length);
for(const [index,{model,reading}] of lessonData.entries()){
  const n=index+1;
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
