import { episodes } from '../src/grove/theatre/episodes.ts';
import { leaves } from '../src/grove/leaves.ts';
import { units } from '../src/grove/course.ts';
import { passages } from '../src/grove/passages.ts';

const course = units.flatMap(unit => unit.points.flatMap(([id,,a,b,test]) => [
  [id+'-left',a[2]],[id+'-right',b[2]],[id+'-test',test[0]],
]));
const reading = passages.flatMap(p => p.lines.map(([line], i) => [p.id+'-'+i,line]));
const sets = {
  scene: episodes.flatMap(e=>[
    [e.id+'-cue',e.cue[0]],
    ...e.replies.flatMap(([[you],[other]],i)=>[[e.id+'-'+i+'-you',you],[e.id+'-'+i+'-other',other]]),
  ]),
  path: [...course,...reading],
  leaves: leaves.flatMap(([word,reading,,,line],i)=>[
    ['leaf-'+i,line],['sound-'+i, {word,reading}],
  ]),
};

const id = process.argv[2];
if (!Object.hasOwn(sets,id)) throw Error('Choose a script: '+Object.keys(sets).join(', '));
const lines = sets[id];
if (new Set(lines.map(([name])=>name)).size!==lines.length) throw Error('Duplicate line id');
console.log(JSON.stringify(Object.fromEntries(lines)));
