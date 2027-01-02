import { readFileSync, readdirSync } from 'node:fs';
import { sequels } from '../src/grove/theatre/sequels.ts';
import { episodes } from '../src/grove/theatre/episodes.ts';
import { duets } from '../src/grove/duets.ts';
import { examLessons } from '../src/grove/examLessons.ts';
import { sketches } from '../src/grove/sketches.ts';
import { facets, idioms } from '../src/grove/idioms.ts';
import { leaves } from '../src/grove/leaves.ts';
import { units } from '../src/grove/course.ts';
import { passages } from '../src/grove/passages.ts';

const course = units.flatMap(unit => unit.points.flatMap(([id,,a,b,test]) => [
  [id+'-left',a[2]],[id+'-right',b[2]],[id+'-test',test[0]],
]));
const reading = passages.flatMap(p => p.lines.map(([line], i) => [p.id+'-'+i,line]));
function primers(section) {
  const recorded = new Set();
  for (const file of ['speech',...readdirSync('src/data/extraSpeech').map(name=>'extraSpeech/'+name.slice(0,-5))]) {
    const index = JSON.parse(readFileSync('src/data/'+file+'.json'));
    for (const kana of Object.keys(index)) recorded.add(kana);
  }
  const lessons = {
    primer: [...units.flatMap(unit=>unit.points.flatMap(p=>p[4][4])), ...passages.flatMap(p=>p.vocab)],
    briefing: Object.values(examLessons).flatMap(item=>item.words),
    prelude: duets.flatMap(item=>item.words),
  };
  for (const [name,rows] of Object.entries(lessons)) {
    if (name===section) break;
    for (const [,kana] of rows) recorded.add(kana);
  }
  const words = lessons[section];
  const clips = [];
  for (const [word,label] of words) {
    if (recorded.has(label)) continue;
    recorded.add(label);
    const reading = label.replace(/(だけ|で)は(?=ない$|$)/,'$1わ');
    clips.push(['word-'+(clips.length+1),{word,reading,label}]);
  }
  return clips;
}
function entries(items) {
  return items.flatMap(([word,reading,,,line],i)=>[
    ['leaf-'+i,line],['sound-'+i, {word,reading}],
  ]);
}
const sets = {
  sequel: episodes.flatMap(e=>sequels[e.id].flatMap(([,,cue,,left,right],i)=>[
    [e.id+'-'+i+'-cue',cue[0]],
    ...[left,right].flatMap(([[you],[other]],k)=>[[e.id+'-'+i+'-'+k+'-you',you],[e.id+'-'+i+'-'+k+'-other',other]]),
  ])),
  idiom: [...entries(idioms),...facets.map(f=>[f.id+'-reply',f.turn[1]])],
  briefing: process.argv[2]==='briefing' ? primers('briefing') : [],
  prelude: process.argv[2]==='prelude' ? primers('prelude') : [],
  duet: duets.flatMap(e=>[
    ...e.sides.flatMap((side,n)=>side.lines.map(([jp],i)=>[e.id+'-'+n+'-'+i,jp])),
    ...e.options.map(([jp],i)=>[e.id+'-option-'+i,jp]),
    [e.id+'-model',e.model[0]],
  ]),
  exam: Object.entries(examLessons).flatMap(([id,item])=>[
    [id+'-sample',item.sample],
    ...(item.solution ? [[id+'-answer',item.solution]] : []),
  ]),
  primer: process.argv[2]==='primer' ? primers('primer') : [],
  scene: episodes.flatMap(e=>[
    [e.id+'-cue',e.cue[0]],
    ...e.replies.flatMap(([[you],[other]],i)=>[[e.id+'-'+i+'-you',you],[e.id+'-'+i+'-other',other]]),
  ]),
  path: [...course,...reading],
  sketch: sketches.flatMap(s=>s.lines.map(([id,,example])=>[s.id+'-'+id,example])),
  leaves: entries(leaves),
};

const id = process.argv[2];
if (!Object.hasOwn(sets,id)) throw Error('Choose a script: '+Object.keys(sets).join(', '));
const lines = sets[id];
if (new Set(lines.map(([name])=>name)).size!==lines.length) throw Error('Duplicate line id');
console.log(JSON.stringify(Object.fromEntries(lines)));
