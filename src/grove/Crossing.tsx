import { AudioLines, Headphones, MailOpen } from 'lucide-react';
import { tones } from './theatre/tones';
import { letters, letterURL } from './theatre/letters';
import { episodes } from './theatre/episodes';

export default function Crossing({word,point}:{word?:string;point?:string}){
  const matches=episodes.filter(e=>e.seed===word || e.point===point);
  const mail=letters.filter(l=>l.seed===word);
  const tone=tones.find(t=>t.seed===word);
  if (!matches.length&&!mail.length&&!tone)return null;
  return <nav className="grove-crossing" aria-label="在对话里试试">
    {matches.map(e=><a className="grove-link" href={'#scene/'+e.id} key={e.id}>
      <Headphones/>去接话 · {e.title}
    </a>)}
    {tone&&<a className="grove-link" href={'#scene/tone/'+tone.id}><AudioLines/>听语气 · {tone.title}</a>}
    {mail.map(l=><a className="grove-link" href={letterURL(l)} key={l.id}>
      <MailOpen/>回信室 · {l.title}
    </a>)}
  </nav>;
}
