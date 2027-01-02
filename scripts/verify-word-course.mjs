import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { units } from '../src/grove/course.ts';
import { passages } from '../src/grove/passages.ts';
import { plain } from '../src/grove/text.ts';
import { arrange, listenRound } from '../src/grove/wordCourse.ts';
import { sketchIndex } from '../src/grove/sketches.ts';

const data=file=>JSON.parse(readFileSync(file));
const voice=data('src/data/speech.json');
for(const part of readdirSync('src/data/extraSpeech'))Object.assign(voice,data('src/data/extraSpeech/'+part));
const all=new Set();
let groups=0,scenes=0,quotes=0;
for(const [level,count] of Object.entries(data('src/data/lexicon.json').levels)){
  const deck=data('public/lexicon/deck-'+level+'.json');
  assert.equal(deck.length,count);
  const lessons=arrange(level,deck);
  assert.equal(new Set(lessons.map(s=>s.id)).size,lessons.length);
  const included=new Set();
  for(const lesson of lessons){
    groups++;
    if(lesson.link){
      const p=passages.find(p=>p.id===lesson.link);
      assert(p && units.some(u=>u.level===level && u.points.at(-1)[0]===p.after),lesson.id);
      scenes++;
    }
    const entries=lesson.words;
    assert(entries.length>=5&&entries.length<=6);
    const round=listenRound(entries,entries);
    assert.deepEqual(new Set(round.map(t=>t.item)),new Set(entries));
    for(const {item,options} of round){
      assert(!all.has(item.id) && item.level===level);
      included.add(item.id);
      all.add(item.id);
      assert(voice[item.reading],item.word+': '+item.reading);
      assert.equal(options.length,3);
      assert(options.includes(item) && options.every(o=>entries.includes(o)));
      assert.equal(new Set(options.map(o=>o.word)).size,3);
      assert.equal(new Set(options.map(o=>o.reading)).size,3);
      if(lesson.link){
        assert(item.line);
        const [id,sense,line,meaning,target=item.word]=item.line;
        assert.equal(item.id,id);
        assert(sense&&meaning);
        assert(plain(line).includes(target),item.word+' / '+target+' in '+line);
        assert.equal(sketchIndex.get(id)?.sketch.id,lesson.id);
        quotes++;
      }
    }
  }
  assert.deepEqual(included,new Set(deck.map(row=>row[0])));
}
assert.equal(quotes,sketchIndex.size);
console.log('OK',all.size,'voiced entries,',groups,'sets,',scenes,'stories,',quotes,'sentence gaps');
