import type { NavSection, ThemeId } from '../types';

export const studios = [
  { id: 'kana', title: '五十音', ja: 'かな', text: '听音、看笔顺、动手写', print: 154158 },
  { id: 'fsrs', title: '单词复习', ja: '語彙', text: '复习生词，比较高低音', print: 154134 },
  { id: 'shadowing', title: '听力跟读', ja: '会話', text: '逐句听对话，录音对照', print: 154138 },
  { id: 'morphology', title: '语法与变形', ja: '活用', text: '拆开句子，练习动词变化', print: 154142 },
  { id: 'kanji', title: '汉字研习', ja: '漢字', text: '看字形，区分音读和训读', print: 154180 },
  { id: 'jlpt', title: '考级练习', ja: '試験', text: '从例句学考点，回看错题', print: 154129 },
] as const;

const choices = [...studios, { id:'reading', title:'分级短文', ja:'読み物', text:'读一篇日常小故事', print:152477 }] as const;
const key = (id: string) => 'ritual-' + (id === 'morphology' ? 'conjugation' : id);
const plates: Record<Exclude<ThemeId,'washi'>,(number|string)[]> = {
  anime: ['haru','kissaten','ame','ao','aki','yuu','otogi'],
  ukiyo: [111654,152477,103244,97307,111658,118800,103266],
  yozakura: [152491,103360,103356,121618,152490,156858,147411],
  glass: [106968,97307,103266,111643,152477,103244,152497],
};
export const scenePath = (name:number|string) => typeof name==='number' ? '/prints/'+name+'.jpg' : '/themes/'+name+'.png';
export function plate(theme:ThemeId, id:string) {
  const index = choices.findIndex(s=>s.id===id);
  return scenePath(theme==='washi' ? choices[index].print : plates[theme][index]);
}
export const defaultOrder = choices.map(studio => key(studio.id));
export function practiceOrder(order: string[]) {
  const ids = [...new Set([...order, ...defaultOrder])].filter(id => defaultOrder.includes(id));
  return ids.map(id => {
    const studio = choices.find(s => key(s.id) === id)!;
    return { ...studio, key:id, path:studio.id === 'reading' ? 'reading/stories' : studio.id };
  });
}

export const sections: Record<NavSection, string> = {
  tree: '无限词树', path: '进阶研习', scene: '情境听说',
  home: '首页', learn: '入门课', practice: '练习室', reading: '藏书阁', atlas: '风土志', season: '七十二候', vault: '学习记录',
  kana: '五十音', fsrs: '单词复习', shadowing: '听力跟读', morphology: '语法与变形',
  kanji: '汉字研习', jlpt: '考级练习',
};

export function getRoute() {
  const [head, ...parts] = window.location.hash.slice(1).split('/');
  const rest = parts.map(part => {
    try { return decodeURIComponent(part); } catch { return part; }
  });
  const section = Object.hasOwn(sections, head) ? head as NavSection : 'home';
  return { section, rest, path: [section, ...rest].join('/') };
}

export function go(path: string) {
  window.location.hash = path;
}
