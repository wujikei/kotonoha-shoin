import { readFileSync, readdirSync } from 'node:fs';
import { tones } from '../src/grove/theatre/tones.ts';
import { letters } from '../src/grove/theatre/letters.ts';
import { sequels } from '../src/grove/theatre/sequels.ts';
import { episodes } from '../src/grove/theatre/episodes.ts';
import { duets } from '../src/grove/duets.ts';
import { examLessons } from '../src/grove/examLessons.ts';
import { sketches } from '../src/grove/sketches.ts';
import { facets, idioms } from '../src/grove/idioms.ts';
import { leaves } from '../src/grove/leaves.ts';
import { units } from '../src/grove/course.ts';
import { passages } from '../src/grove/passages.ts';
import { essaysN2 } from '../src/grove/essaysN2.ts';
import { essaysN1 } from '../src/grove/essaysN1.ts';
import { pairsN2 } from '../src/grove/pairsN2.ts';
import { pairsN1 } from '../src/grove/pairsN1.ts';
import { studyN2 } from '../src/grove/studyN2.ts';
import { studyN1 } from '../src/grove/studyN1.ts';

const seminar = [...studyN2,...studyN1];
const essays = [...essaysN2,...essaysN1];
const pairs = [...pairsN2,...pairsN1];
const original = units.filter(u=>!seminar.includes(u));
const stories = passages.filter(p=>!essays.includes(p));
const parallels = duets.filter(d=>!pairs.includes(d));

const courses = group => group.flatMap(unit => unit.points.flatMap(([id,,a,b,test]) => [
  [id+'-left',a[2]],[id+'-right',b[2]],[id+'-test',test[0]],
]));
const reading = group => group.flatMap(p => p.lines.map(([line], i) => [p.id+'-'+i,line]));
const comparisons = group => group.flatMap(e=>[
  ...e.sides.flatMap((side,n)=>side.lines.map(([jp],i)=>[e.id+'-'+n+'-'+i,jp])),
  ...e.options.map(([jp],i)=>[e.id+'-option-'+i,jp]),
  [e.id+'-model',e.model[0]],
]);
const vocabulary = (group,texts) => [
  ...group.flatMap(unit=>unit.points.flatMap(p=>p[4][4])), ...texts.flatMap(p=>p.vocab),
];

function primers(section) {
  const recorded = new Set();
  for (const file of ['speech',...readdirSync('src/data/extraSpeech').map(name=>'extraSpeech/'+name.slice(0,-5))]) {
    const index = JSON.parse(readFileSync('src/data/'+file+'.json'));
    for (const kana of Object.keys(index)) recorded.add(kana);
  }
  const lessons = {
    primer: vocabulary(original,stories),
    briefing: Object.values(examLessons).flatMap(item=>item.words),
    prelude: parallels.flatMap(item=>item.words),
    advance: [...vocabulary(seminar,essays), ...pairs.flatMap(item=>item.words)],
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
  intonation: tones.map(t=>[t.id,t.line]),
  tone: tones.flatMap(t=>t.places.flatMap(([,a,b],i)=>[
    [t.id+'-'+i+'-start',a[0]],[t.id+'-'+i+'-end',b[0]],
  ])),
  echoes: [
    ...letters.map(l=>[l.id+'-excerpt',l.now]),
    ...letters.flatMap(l=>l.exchange?.map((q,i)=>[l.id+'-verse-'+i,q.now])??[]),
  ],
  post: letters.flatMap(l=>[
    [l.id+'-call',l.incoming[0]],
    ...l.replies.flatMap(([, [word],[echo]],i)=>[[l.id+'-'+i+'-word',word],[l.id+'-'+i+'-echo',echo]]),
  ]),
  sequel: episodes.flatMap(e=>sequels[e.id].flatMap(([,,cue,,left,right],i)=>[
    [e.id+'-'+i+'-cue',cue[0]],
    ...[left,right].flatMap(([[you],[other]],k)=>[[e.id+'-'+i+'-'+k+'-you',you],[e.id+'-'+i+'-'+k+'-other',other]]),
  ])),
  idiom: [...entries(idioms),...facets.map(f=>[f.id+'-reply',f.turn[1]])],
  briefing: process.argv[2]==='briefing' ? primers('briefing') : [],
  prelude: process.argv[2]==='prelude' ? primers('prelude') : [],
  duet: comparisons(parallels),
  counterpoint: [...reading(essays),...comparisons(pairs)],
  advance: process.argv[2]==='advance' ? primers('advance') : [],
  exam: Object.entries(examLessons).flatMap(([id,item])=>[
    [id+'-sample',item.sample],
    ...(item.solution ? [[id+'-answer',item.solution]] : []),
  ]),
  primer: process.argv[2]==='primer' ? primers('primer') : [],
  scene: episodes.flatMap(e=>[
    [e.id+'-cue',e.cue[0]],
    ...e.replies.flatMap(([[you],[other]],i)=>[[e.id+'-'+i+'-you',you],[e.id+'-'+i+'-other',other]]),
  ]),
  path: [...courses(original),...reading(stories)],
  seminar: courses(seminar),
  sketch: sketches.flatMap(s=>s.lines.map(([id,,example])=>[s.id+'-'+id,example])),
  leaves: entries(leaves),
};

const id = process.argv[2];
if (!Object.hasOwn(sets,id)) throw Error('Choose a script: '+Object.keys(sets).join(', '));
const lines = sets[id];
if (new Set(lines.map(([name])=>name)).size!==lines.length) throw Error('Duplicate line id');
console.log(JSON.stringify(Object.fromEntries(lines)));
