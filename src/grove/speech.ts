import post from '../data/postSpeech.json';
import leaves from '../data/leavesSpeech.json';
import path from '../data/pathSpeech.json';
import scene from '../data/sceneSpeech.json';
import sequel from '../data/sequelSpeech.json';
import sketch from '../data/sketchSpeech.json';
import exam from '../data/examSpeech.json';
import duet from '../data/duetSpeech.json';
import seminar from '../data/seminarSpeech.json';
import counterpoint from '../data/counterpointSpeech.json';
import idiom from '../data/idiomSpeech.json';

const clips:Record<string,string> = {...leaves,...path,...scene,...sketch,...exam,...duet,...idiom,...sequel,...seminar,...counterpoint,...post};

export function groveRecording(text:string) {
  return Object.hasOwn(clips,text) ? '/oral/'+clips[text]+'.flac' : undefined;
}
