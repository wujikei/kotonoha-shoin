import leaves from '../data/leavesSpeech.json';
import path from '../data/pathSpeech.json';
import scene from '../data/sceneSpeech.json';

const clips:Record<string,string> = {...leaves,...path,...scene};

export function groveRecording(text:string) {
  return Object.hasOwn(clips,text) ? '/oral/'+clips[text]+'.flac' : undefined;
}
