import { useState } from 'react';
import { Ear, Volume2 } from 'lucide-react';
import { speakJapanese } from '../lib/audio';
import { requests } from './streetScenes';
import { venueTypes } from './venues';
import type { Spot } from './gazetteer';

export function StreetTalk({spot}:{spot:Spot}) {
  const [word,reading,meaning]=venueTypes[spot.detail];
  const [,sentence,kana,right,other,note]=requests.find(([where])=>where.split(' ').includes(spot.detail))!;
  const [show,reveal]=useState(false);
  const [chosen,choose]=useState('');
  const options=Number(spot.id.at(-1))%2?[right,other]:[other,right];
  return <section className="street-talk">
    <div className="street-word">
      <button lang="ja" onClick={()=>speakJapanese(reading)}>{word}<small>{reading}</small><Volume2/></button>
      <span>{meaning}</span>
    </div>
    <div className="talk-cue">
      <button onClick={()=>speakJapanese(sentence)}><Ear/>听一句现场用语</button>
      <button aria-expanded={show||!!chosen} disabled={!!chosen} onClick={()=>reveal(!show)}>{show||chosen?'日文原句':'看原句'}</button>
    </div>
    {(show||chosen)&&<p lang="ja" className="talk-text">{sentence}<small>{kana}</small></p>}
    <div className="talk-picks">
      {options.map(x=><button key={x} onClick={()=>choose(x)} aria-pressed={chosen===x}
        data-answer={chosen===x?x===right?'right':'wrong':undefined}>{x}</button>)}
    </div>
    <div role="status">{chosen&&<p className="talk-reply">{chosen===right?'对。':'再听一次。'}{note}</p>}</div>
  </section>;
}
