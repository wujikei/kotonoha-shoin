import { lessonData } from './lessonData';
import { wordPages } from './lessonWords';

export function tileVoice(number:number, word:string) {
  return word==='は' && number>=16 ? 'わ' : word;
}

export function soundChoice(number:number, option:string) {
  const form = option.replace(/[。・]/g, '');
  const page = wordPages[number-1];
  const word = page.words.find(([w,r]) => w===form || r===form);
  if (word) return {voice:word[1], note:word[2]};
  const comparison = page.contrast?.find(([w,r]) => w===form || r===form);
  if (comparison) return {voice:comparison[1], note:comparison[2]};
  const tile = lessonData[number-1].tiles.find(([t]) => t===form);
  if (tile) return {voice:tileVoice(number, form), note:tile[2]};
}
