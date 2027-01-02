import { Playhouse } from './Playhouse';
import { sequels } from './sequels';
import { nextStill, type Episode } from './stage';
import waves from '../../data/sequelWaves.json';

export default function SecondAct({e,index}:{e:Episode;index:number}) {
  const episode=sequels[e.id][index];
  return <Playhouse e={e} journal={false} after={{index,episode,art:nextStill(e,index),waves}}/>;
}
