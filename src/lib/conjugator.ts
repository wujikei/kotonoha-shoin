export type VerbGroup = 'godan' | 'ichidan' | 'suru' | 'kuru' | 'adj-i' | 'adj-na';

export type ConjugationTarget =
  | 'masu'
  | 'te'
  | 'ta'
  | 'nai'
  | 'potential'
  | 'volitional'
  | 'passive'
  | 'causative'
  | 'causative-passive'
  | 'ba'
  | 'imperative'
  | 'prohibitive';

export interface ConjugationVerb {
  id: string;
  dict: string;
  reading: string;
  meaningZh: string;
  group: VerbGroup;
  jlpt: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
}

export interface ConjugationResult {
  surface: string;
  reading: string;
  ruleExplanationZh: string;
  steps: { label: string; value: string }[];
}

const GODAN_ROWS: Record<string, { a: string; i: string; u: string; e: string; o: string; te: string; ta: string; teRule: string }> = {
  う: { a: 'わ', i: 'い', u: 'う', e: 'え', o: 'お', te: 'って', ta: 'った', teRule: '促音便（う・つ・る → って）' },
  く: { a: 'か', i: 'き', u: 'く', e: 'け', o: 'こ', te: 'いて', ta: 'いた', teRule: 'イ音便（く → いて；「行く」のみ促音便）' },
  ぐ: { a: 'が', i: 'ぎ', u: 'ぐ', e: 'げ', o: 'ご', te: 'いで', ta: 'いだ', teRule: 'イ音便＋濁音化（ぐ → いで）' },
  す: { a: 'さ', i: 'し', u: 'す', e: 'せ', o: 'そ', te: 'して', ta: 'した', teRule: '音便なし（す → して）' },
  つ: { a: 'た', i: 'ち', u: 'つ', e: 'て', o: 'と', te: 'って', ta: 'った', teRule: '促音便（う・つ・る → って）' },
  ぬ: { a: 'な', i: 'に', u: 'ぬ', e: 'ね', o: 'の', te: 'んで', ta: 'んだ', teRule: '撥音便（ぬ・ぶ・む → んで）' },
  ぶ: { a: 'ば', i: 'び', u: 'ぶ', e: 'べ', o: 'ぼ', te: 'んで', ta: 'んだ', teRule: '撥音便（ぬ・ぶ・む → んで）' },
  む: { a: 'ま', i: 'み', u: 'む', e: 'め', o: 'も', te: 'んで', ta: 'んだ', teRule: '撥音便（ぬ・ぶ・む → んで）' },
  る: { a: 'ら', i: 'り', u: 'る', e: 'れ', o: 'ろ', te: 'って', ta: 'った', teRule: '促音便（う・つ・る → って）' },
};

export const CONJUGATION_LABELS: Record<ConjugationTarget, { ja: string; zh: string; badge: string }> = {
  masu: { ja: 'ます形（丁寧）', zh: '礼貌体（ます形）', badge: 'N5' },
  te: { ja: 'て形（接続）', zh: 'て形（接续/请求）', badge: 'N5' },
  ta: { ja: 'た形（過去）', zh: 'た形（简体过去）', badge: 'N5' },
  nai: { ja: 'ない形（否定）', zh: 'ない形（简体否定）', badge: 'N5' },
  potential: { ja: '可能形', zh: '可能态（能够…）', badge: 'N4' },
  volitional: { ja: '意向形', zh: '意志形（一起/打算…）', badge: 'N4' },
  passive: { ja: '受身形', zh: '被动态（被…）', badge: 'N4' },
  causative: { ja: '使役形', zh: '使役态（让/使…）', badge: 'N4' },
  'causative-passive': { ja: '使役受身形', zh: '使役被动态（被迫…）', badge: 'N3' },
  ba: { ja: '仮定ば形', zh: '假定条件（如果…）', badge: 'N4' },
  imperative: { ja: '命令形', zh: '命令形（强硬命令）', badge: 'N4' },
  prohibitive: { ja: '禁止形', zh: '禁止形（不准…）', badge: 'N4' },
};

export const targets = Object.keys(CONJUGATION_LABELS) as ConjugationTarget[];
const simple: ConjugationTarget[] = ['masu','te','ta','nai','ba'];

export function availableTargets(verb: ConjugationVerb) {
  if (verb.group.startsWith('adj') || ['ある','いる','分かる'].includes(verb.dict)) return simple;
  return targets;
}

export function conjugateWord(verb: ConjugationVerb, target: ConjugationTarget): ConjugationResult {
  const { dict, reading, group } = verb;

  // Irregular する
  if (group === 'suru') {
    const prefixD = dict.slice(0, -2);
    const prefixR = reading.slice(0, -2);
    const map: Record<ConjugationTarget, [string, string]> = {
      masu: ['します', 'サ変不规则：する → します'],
      te: ['して', 'サ変不规则：する → して'],
      ta: ['した', 'サ変不规则：する → した'],
      nai: ['しない', 'サ変不规则：する → しない'],
      potential: ['できる', 'サ変不规则：する → できる'],
      volitional: ['しよう', 'サ変不规则：する → しよう'],
      passive: ['される', 'サ変不规则：する → される'],
      causative: ['させる', 'サ変不规则：する → させる'],
      'causative-passive': ['させられる', 'サ変不规则：する → させられる'],
      ba: ['すれば', 'サ変不规则：する → すれば'],
      imperative: ['しろ', 'サ変不规则：する → しろ（书面语せよ）'],
      prohibitive: ['するな', '辞書形 + な → するな'],
    };
    const [end, rule] = map[target];
    return {
      surface: prefixD + end,
      reading: prefixR + end,
      ruleExplanationZh: rule,
      steps: [
        { label: '原型（サ変）', value: dict },
        { label: '語幹', value: prefixD || '（無）' },
        { label: CONJUGATION_LABELS[target].ja, value: prefixD + end },
      ],
    };
  }

  // Irregular 来る
  if (group === 'kuru') {
    const prefixD = dict.slice(0, -2);
    const prefixR = reading.slice(0, -2);
    const map: Record<ConjugationTarget, [string, string, string]> = {
      masu: ['来ます', 'きます', 'カ変不规则：来る(くる) → 来ます(きます)'],
      te: ['来て', 'きて', 'カ変不规则：来る → 来て(きて)'],
      ta: ['来た', 'きた', 'カ変不规则：来る → 来た(きた)'],
      nai: ['来ない', 'こない', 'カ変不规则：来る → 来ない(こない)'],
      potential: ['来られる', 'こられる', 'カ変不规则：来る → 来られる(こられる)'],
      volitional: ['来よう', 'こよう', 'カ変不规则：来る → 来よう(こよう)'],
      passive: ['来られる', 'こられる', 'カ変不规则：来る → 来られる(こられる)'],
      causative: ['来させる', 'こさせる', 'カ変不规则：来る → 来させる(こさせる)'],
      'causative-passive': ['来させられる', 'こさせられる', 'カ変不规则：来る → 来させられる(こさせられる)'],
      ba: ['来れば', 'くれば', 'カ変不规则：来る → 来れば(くれば)'],
      imperative: ['来い', 'こい', 'カ変不规则：来る → 来い(こい)'],
      prohibitive: ['来るな', 'くるな', '辞書形 + な → 来るな(くるな)'],
    };
    const [dEnd, rEnd, rule] = map[target];
    return {
      surface: prefixD + dEnd,
      reading: prefixR + rEnd,
      ruleExplanationZh: rule,
      steps: [
        { label: '原型（カ変）', value: `${dict} (${reading})` },
        { label: CONJUGATION_LABELS[target].ja, value: `${prefixD + dEnd} (${prefixR + rEnd})` },
      ],
    };
  }

  // い-Adjective
  if (group === 'adj-i') {
    const isIi = reading === 'いい';
    const stemD = isIi ? 'よ' : dict.slice(0, -1);
    const stemR = isIi ? 'よ' : reading.slice(0, -1);
    const map: Partial<Record<ConjugationTarget, [string, string]>> = {
      masu: ['いです', 'い形容词礼貌体：辞書形 + です'],
      te: ['くて', 'い形容词て形：去い + くて（いい → よくて）'],
      ta: ['かった', 'い形容词过去：去い + かった（いい → よかった）'],
      nai: ['くない', 'い形容词否定：去い + くない（いい → よくない）'],
      ba: ['ければ', 'い形容词假定：去い + ければ（いい → よければ）'],
    };
    const valid = map[target];
    if (!valid) throw new RangeError('形容词没有这种直接活用。');
    const [end, rule] = valid;
    const surface = target === 'masu' ? dict + 'です' : stemD + end;
    const readOut = target === 'masu' ? reading + 'です' : stemR + end;
    return {
      surface,
      reading: readOut,
      ruleExplanationZh: rule,
      steps: [
        { label: 'い形容詞', value: dict },
        { label: '語幹', value: stemD },
        { label: CONJUGATION_LABELS[target].ja, value: surface },
      ],
    };
  }

  // な-Adjective
  if (group === 'adj-na') {
    const map: Partial<Record<ConjugationTarget, [string, string]>> = {
      masu: ['です', 'な形容词礼貌体：词干 + です'],
      te: ['で', 'な形容词て形：词干 + で'],
      ta: ['だった', 'な形容词过去：词干 + だった'],
      nai: ['ではない', 'な形容词否定：词干 + ではない（口语じゃない）'],
      ba: ['であれば', 'な形容词假定：词干 + であれば / なら'],
    };
    const valid = map[target];
    if (!valid) throw new RangeError('形容词没有这种直接活用。');
    const [end, rule] = valid;
    return {
      surface: dict + end,
      reading: reading + end,
      ruleExplanationZh: rule,
      steps: [
        { label: 'な形容詞語幹', value: dict },
        { label: CONJUGATION_LABELS[target].ja, value: dict + end },
      ],
    };
  }

  // 一段 (Ichidan)
  if (group === 'ichidan') {
    const stemD = dict.slice(0, -1);
    const stemR = reading.slice(0, -1);
    const map: Record<ConjugationTarget, [string, string]> = {
      masu: ['ます', '一段动词：去掉词尾「る」+ ます'],
      te: ['て', '一段动词：去掉词尾「る」+ て'],
      ta: ['た', '一段动词：去掉词尾「る」+ た'],
      nai: ['ない', '一段动词：去掉词尾「る」+ ない'],
      potential: ['られる', '一段动词可能形：去掉「る」+ られる（口语常见ら抜き言葉「れる」）'],
      volitional: ['よう', '一段动词意志形：去掉「る」+ よう'],
      passive: ['られる', '一段动词受身形：去掉「る」+ られる'],
      causative: ['させる', '一段动词使役形：去掉「る」+ させる'],
      'causative-passive': ['させられる', '一段动词使役受身：去掉「る」+ させられる'],
      ba: ['れば', '一段动词ば形：去掉「る」+ れば'],
      imperative: ['ろ', '一段动词命令形：去掉「る」+ ろ'],
      prohibitive: ['るな', '禁止形：辞書形 + な'],
    };
    const [end, rule] = map[target];
    return {
      surface: stemD + end,
      reading: stemR + end,
      ruleExplanationZh: rule,
      steps: [
        { label: '一段原型', value: dict },
        { label: '去「る」語幹', value: stemD },
        { label: CONJUGATION_LABELS[target].ja, value: stemD + end },
      ],
    };
  }

  // 五段 (Godan)
  const lastChar = reading.slice(-1);
  const row = GODAN_ROWS[lastChar] || GODAN_ROWS['る'];
  const stemD = dict.slice(0, -1);
  const stemR = reading.slice(0, -1);
  const isIku = dict === '行く' || reading === 'いく';
  const isAru = dict === 'ある' || reading === 'ある';

  switch (target) {
    case 'masu':
      return {
        surface: stemD + row.i + 'ます',
        reading: stemR + row.i + 'ます',
        ruleExplanationZh: `五段动词ます形：词尾「${lastChar}」变为い段「${row.i}」+ ます`,
        steps: [
          { label: '五段原型', value: dict },
          { label: 'い段連用形', value: stemD + row.i },
          { label: 'ます形', value: stemD + row.i + 'ます' },
        ],
      };
    case 'te':
      return {
        surface: stemD + (isIku ? 'って' : row.te),
        reading: stemR + (isIku ? 'って' : row.te),
        ruleExplanationZh: isIku ? '特例：「行く」不发生イ音便，而发生促音便 → 行って' : `五段て形：${row.teRule}`,
        steps: [
          { label: '五段原型', value: dict },
          { label: '音便変化', value: isIku ? 'く → って（例外）' : `${lastChar} → ${row.te}` },
          { label: 'て形', value: stemD + (isIku ? 'って' : row.te) },
        ],
      };
    case 'ta':
      return {
        surface: stemD + (isIku ? 'った' : row.ta),
        reading: stemR + (isIku ? 'った' : row.ta),
        ruleExplanationZh: isIku ? '特例：「行く」促音便 → 行った' : `五段た形：与て形同音便规则（${lastChar} → ${row.ta}）`,
        steps: [
          { label: '五段原型', value: dict },
          { label: 'た形', value: stemD + (isIku ? 'った' : row.ta) },
        ],
      };
    case 'nai':
      return {
        surface: isAru ? 'ない' : stemD + row.a + 'ない',
        reading: isAru ? 'ない' : stemR + row.a + 'ない',
        ruleExplanationZh: isAru
          ? '特例：「ある」的否定形直接为「ない」'
          : `五段ない形：词尾「${lastChar}」变为あ段「${row.a}」+ ない${lastChar === 'う' ? '（注意う→わ，不是あ！）' : ''}`,
        steps: [
          { label: '五段原型', value: dict },
          { label: 'あ段未然形', value: isAru ? '（特例）' : stemD + row.a },
          { label: 'ない形', value: isAru ? 'ない' : stemD + row.a + 'ない' },
        ],
      };
    case 'potential':
      return {
        surface: stemD + row.e + 'る',
        reading: stemR + row.e + 'る',
        ruleExplanationZh: `五段可能形：词尾「${lastChar}」变为え段「${row.e}」+ る（变后按一段动词活用）`,
        steps: [
          { label: '五段原型', value: dict },
          { label: 'え段', value: stemD + row.e },
          { label: '可能形', value: stemD + row.e + 'る' },
        ],
      };
    case 'volitional':
      return {
        surface: stemD + row.o + 'う',
        reading: stemR + row.o + 'う',
        ruleExplanationZh: `五段意志形：词尾「${lastChar}」变为お段「${row.o}」+ う`,
        steps: [
          { label: '五段原型', value: dict },
          { label: 'お段', value: stemD + row.o },
          { label: '意向形', value: stemD + row.o + 'う' },
        ],
      };
    case 'passive':
      return {
        surface: stemD + row.a + 'れる',
        reading: stemR + row.a + 'れる',
        ruleExplanationZh: `五段受身形：词尾「${lastChar}」变为あ段「${row.a}」+ れる`,
        steps: [
          { label: '五段原型', value: dict },
          { label: 'あ段未然形', value: stemD + row.a },
          { label: '受身形', value: stemD + row.a + 'れる' },
        ],
      };
    case 'causative':
      return {
        surface: stemD + row.a + 'せる',
        reading: stemR + row.a + 'せる',
        ruleExplanationZh: `五段使役形：词尾「${lastChar}」变为あ段「${row.a}」+ せる`,
        steps: [
          { label: '五段原型', value: dict },
          { label: 'あ段未然形', value: stemD + row.a },
          { label: '使役形', value: stemD + row.a + 'せる' },
        ],
      };
    case 'causative-passive': {
      const canShorten = lastChar !== 'す';
      const suffix = canShorten ? 'される' : 'せられる';
      return {
        surface: stemD + row.a + suffix,
        reading: stemR + row.a + suffix,
        ruleExplanationZh: canShorten
          ? `五段使役受身（缩约常用形）：あ段「${row.a}」+ される（完整形：${stemD + row.a}せられる）`
          : `「す」结尾五段不可缩约：あ段「さ」+ せられる（避免「さされる」拗口）`,
        steps: [
          { label: '五段原型', value: dict },
          { label: '使役形', value: stemD + row.a + 'せる' },
          { label: '使役受身形', value: stemD + row.a + suffix },
        ],
      };
    }
    case 'ba':
      return {
        surface: stemD + row.e + 'ば',
        reading: stemR + row.e + 'ば',
        ruleExplanationZh: `五段ば假定形：词尾「${lastChar}」变为え段「${row.e}」+ ば`,
        steps: [
          { label: '五段原型', value: dict },
          { label: 'え段仮定形', value: stemD + row.e },
          { label: 'ば形', value: stemD + row.e + 'ば' },
        ],
      };
    case 'imperative':
      return {
        surface: stemD + row.e,
        reading: stemR + row.e,
        ruleExplanationZh: `五段命令形：词尾「${lastChar}」直接变为え段「${row.e}」`,
        steps: [
          { label: '五段原型', value: dict },
          { label: 'え段命令形', value: stemD + row.e },
        ],
      };
    case 'prohibitive':
      return {
        surface: dict + 'な',
        reading: reading + 'な',
        ruleExplanationZh: '所有动词禁止形皆为：辞書形 + な',
        steps: [
          { label: '辞書形', value: dict },
          { label: '禁止形', value: dict + 'な' },
        ],
      };
  }
}

// Live Romaji -> Hiragana converter for seamless quiz typing without IME switching!
const ROMAJI_TABLE: [string, string][] = [
  ['kya', 'きゃ'], ['kyu', 'きゅ'], ['kyo', 'きょ'],
  ['sha', 'しゃ'], ['shu', 'しゅ'], ['sho', 'しょ'], ['sya', 'しゃ'], ['syu', 'しゅ'], ['syo', 'しょ'],
  ['cya', 'ちゃ'], ['cyu', 'ちゅ'], ['cyo', 'ちょ'], ['cha', 'ちゃ'], ['chu', 'ちゅ'], ['cho', 'ちょ'], ['tya', 'ちゃ'], ['tyu', 'ちゅ'], ['tyo', 'ちょ'],
  ['nya', 'にゃ'], ['nyu', 'にゅ'], ['nyo', 'にょ'],
  ['hya', 'ひゃ'], ['hyu', 'ひゅ'], ['hyo', 'ひょ'],
  ['mya', 'みゃ'], ['myu', 'みゅ'], ['myo', 'みょ'],
  ['rya', 'りゃ'], ['ryu', 'りゅ'], ['ryo', 'りょ'],
  ['gya', 'ぎゃ'], ['gyu', 'ぎゅ'], ['gyo', 'ぎょ'],
  ['zya', 'じゃ'], ['zyu', 'じゅ'], ['zyo', 'じょ'], ['ja', 'じゃ'], ['ju', 'じゅ'], ['jo', 'じょ'], ['jya', 'じゃ'], ['jyu', 'じゅ'], ['jyo', 'じょ'],
  ['bya', 'びゃ'], ['byu', 'びゅ'], ['byo', 'びょ'],
  ['pya', 'ぴゃ'], ['pyu', 'ぴゅ'], ['pyo', 'ぴょ'],
  ['shi', 'し'], ['chi', 'ち'], ['tsu', 'つ'], ['fu', 'ふ'],
  ['ka', 'か'], ['ki', 'き'], ['ku', 'く'], ['ke', 'け'], ['ko', 'こ'],
  ['sa', 'さ'], ['si', 'し'], ['su', 'す'], ['se', 'せ'], ['so', 'そ'],
  ['ta', 'た'], ['ti', 'ち'], ['tu', 'つ'], ['te', 'て'], ['to', 'と'],
  ['na', 'な'], ['ni', 'に'], ['nu', 'ぬ'], ['ne', 'ね'], ['no', 'の'],
  ['ha', 'は'], ['hi', 'ひ'], ['hu', 'ふ'], ['he', 'へ'], ['ho', 'ほ'],
  ['ma', 'ま'], ['mi', 'み'], ['mu', 'む'], ['me', 'め'], ['mo', 'も'],
  ['ya', 'や'], ['yu', 'ゆ'], ['yo', 'よ'],
  ['ra', 'ら'], ['ri', 'り'], ['ru', 'る'], ['re', 'れ'], ['ro', 'ろ'],
  ['wa', 'わ'], ['wo', 'を'],
  ['ga', 'が'], ['gi', 'ぎ'], ['gu', 'ぐ'], ['ge', 'げ'], ['go', 'ご'],
  ['za', 'ざ'], ['zi', 'じ'], ['ji', 'じ'], ['zu', 'ず'], ['ze', 'ぜ'], ['zo', 'ぞ'],
  ['da', 'だ'], ['di', 'ぢ'], ['du', 'づ'], ['de', 'で'], ['do', 'ど'],
  ['ba', 'ば'], ['bi', 'び'], ['bu', 'ぶ'], ['be', 'べ'], ['bo', 'ぼ'],
  ['pa', 'ぱ'], ['pi', 'ぴ'], ['pu', 'ぷ'], ['pe', 'ぺ'], ['po', 'ぽ'],
  ['nn', 'ん'], ["n'", 'ん'],
  ['a', 'あ'], ['i', 'い'], ['u', 'う'], ['e', 'え'], ['o', 'お'],
];

export function romajiToHiragana(input: string): string {
  const s = input.normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g,c => String.fromCharCode(c.charCodeAt(0) - 96))
    .replace(/tch/g,'cch')
    .replace(/nn(?=[aeiouy])/g,"n'n");
  let i = 0;
  let out = '';
  while (i < s.length) {
    // Double consonant -> っ (except n)
    if (
      i + 1 < s.length &&
      s[i] === s[i + 1] &&
      /[bcdfghjklmpqrstvwxyz]/.test(s[i]) &&
      s[i] !== 'n'
    ) {
      out += 'っ';
      i += 1;
      continue;
    }

    let matched = false;
    for (const [rom, hira] of ROMAJI_TABLE) {
      if (s.startsWith(rom, i)) {
        out += hira;
        i += rom.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    // Standalone 'n' before consonant (not y/vowel) or at end
    if (s[i] === 'n') {
      const next = s[i + 1];
      if (!next || !/[aeiouy]/.test(next)) {
        out += 'ん';
        i += 1;
        continue;
      }
    }

    out += s[i];
    i += 1;
  }
  return out;
}
