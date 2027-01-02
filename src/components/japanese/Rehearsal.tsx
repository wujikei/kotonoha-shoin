import { useEffect, useState } from 'react';
import { VoiceNotebook, type Phase } from './VoiceNotebook';
import { Dialog } from '../ui/Dialog';
import { speakJapanese, stopJapaneseSpeech } from '../../lib/audio';

export function Rehearsal({line,prompt,answer,wave,close}:{line:[string,string,string];wave?:number[];prompt:string;answer:string;close:()=>void}) {
  const [phase,change]=useState<Phase>('idle');
  const [progress,move]=useState(0);
  useEffect(()=>stopJapaneseSpeech,[]);
  return <Dialog title="跟读我的回答" className="talk-recorder" close={close}>
    <div>
      <p lang="ja">{line[0]}</p>
      <p lang="ja">{line[1]}</p>
      <p>{line[2]}</p>
      <VoiceNotebook before={prompt} after={answer} line={{id:line[0],plainText:line[0],wave}} progress={progress} rate={1}
        play={()=>speakJapanese(line[0],{onProgress:move,onStart:()=>move(0),onEnd:()=>move(1)})}
        stop={stopJapaneseSpeech} phase={phase} setPhase={change}/>
    </div>
  </Dialog>;
}
