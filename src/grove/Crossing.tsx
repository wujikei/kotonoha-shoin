import { Headphones } from 'lucide-react';
import { episodes } from './theatre/episodes';

export default function Crossing({word,point}:{word?:string;point?:string}){
  const matches=episodes.filter(e=>e.seed===word || e.point===point);
  if (!matches.length)return null;
  return <nav className="grove-crossing" aria-label="在对话里试试">
    {matches.map(e=><a className="grove-link" href={'#scene/'+e.id} key={e.id}>
      <Headphones/>去接话 · {e.title}
    </a>)}
  </nav>;
}
