import { readFileSync, readdirSync } from 'node:fs';
import { episodes } from '../src/grove/theatre/episodes.ts';
import { sketches } from '../src/grove/sketches.ts';
import { leaves } from '../src/grove/leaves.ts';
import { units } from '../src/grove/course.ts';
import { passages } from '../src/grove/passages.ts';

const course = units.flatMap(unit => unit.points.flatMap(([id,,a,b,test]) => [
  [id+'-left',a[2]],[id+'-right',b[2]],[id+'-test',test[0]],
]));
const reading = passages.flatMap(p => p.lines.map(([line], i) => [p.id+'-'+i,line]));
function primers() {
  const recorded = new Set();
  for (const file of ['speech',...readdirSync('src/data/extraSpeech').map(name=>'extraSpeech/'+name.slice(0,-5))]) {
    const index = JSON.parse(readFileSync('src/data/'+file+'.json'));
    for (const kana of Object.keys(index)) recorded.add(kana);
  }
  const words = [
    ...units.flatMap(unit=>unit.points.flatMap(p=>p[4][4])),
    ...passages.flatMap(p=>p.vocab),
  ];
  const clips = [];
  for (const [word,label] of words) {
    if (recorded.has(label)) continue;
    recorded.add(label);
    const reading = label.replace(/(だけ|で)は$/,'$1わ');
    clips.push(['word-'+(clips.length+1),{word,reading,label}]);
  }
  return clips;
}
const sets = {
  primer: process.argv[2]==='primer' ? primers() : [],
  scene: episodes.flatMap(e=>[
    [e.id+'-cue',e.cue[0]],
    ...e.replies.flatMap(([[you],[other]],i)=>[[e.id+'-'+i+'-you',you],[e.id+'-'+i+'-other',other]]),
  ]),
  path: [...course,...reading],
  sketch: sketches.flatMap(s=>s.lines.map(([id,,example])=>[s.id+'-'+id,example])),
  leaves: leaves.flatMap(([word,reading,,,line],i)=>[
    ['leaf-'+i,line],['sound-'+i, {word,reading}],
  ]),
};

const id = process.argv[2];
if (!Object.hasOwn(sets,id)) throw Error('Choose a script: '+Object.keys(sets).join(', '));
const lines = sets[id];
if (new Set(lines.map(([name])=>name)).size!==lines.length) throw Error('Duplicate line id');
console.log(JSON.stringify(Object.fromEntries(lines)));
