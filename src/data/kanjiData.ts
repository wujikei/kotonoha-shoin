import type { KanjiEntry } from '../types';

export const KANJI_ATELIER: KanjiEntry[] = [
  {
    char: '明', jlpt: 'N4', strokes: 8, meaningZh: '明亮；次日；明白', meaningEn: 'bright, clear, next',
    onyomi: ['メイ', 'ミョウ'], kunyomi: ['あか.るい', 'あ.ける', 'あ.かり'],
    radicals: [
      { symbol: '日', name: 'ひへん', meaning: '太阳' },
      { symbol: '月', name: 'つき', meaning: '明月' },
    ],
    mnemonic: '太阳「日」与明月「月」并照天际，自然无比「明亮」；新的一天破晓便是「明日」。',
    etymology: '会意字：古文字作「朙」（窗棂透进月光），后演变为日月同辉之象。',
    compounds: [
      { word: '明日', reading: 'あした', meaningZh: '明天（熟字训）', readingType: '熟字訓', pitch: { pattern: 3, type: 'odaka', morae: ['あ', 'し', 'た'] } },
      { word: '説明', reading: 'せつめい', meaningZh: '说明', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['せ', 'つ', 'め', 'い'] } },
      { word: '明るい', reading: 'あかるい', meaningZh: '明亮的/开朗的', readingType: '訓読み', pitch: { pattern: 0, type: 'heiban', morae: ['あ', 'か', 'る', 'い'] } },
      { word: '明治', reading: 'めいじ', meaningZh: '明治时代', readingType: '音読み', pitch: { pattern: 1, type: 'atamadaka', morae: ['め', 'い', 'じ'] } },
    ],
  },
  {
    char: '語', jlpt: 'N5', strokes: 14, meaningZh: '语言；讲述；故事', meaningEn: 'language, word, tell',
    onyomi: ['ゴ'], kunyomi: ['かた.る', 'かた.らう'],
    radicals: [
      { symbol: '言', name: 'ごんべん', meaning: '言语' },
      { symbol: '五', name: 'ご', meaning: '五（表声）' },
      { symbol: '口', name: 'くち', meaning: '口' },
    ],
    mnemonic: '「言」字旁代表话语，「五」张「口」围坐交谈——既是交流的「语言」，也是娓娓道来的「語る」。',
    etymology: '形声字：从言、吾声（吾在古音中与ゴ同源）。',
    compounds: [
      { word: '日本語', reading: 'にほんご', meaningZh: '日语', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['に', 'ほ', 'ん', 'ご'] } },
      { word: '物語', reading: 'ものがたり', meaningZh: '物语/故事', readingType: '訓読み', pitch: { pattern: 3, type: 'nakadaka', morae: ['も', 'の', 'が', 'た', 'り'] } },
      { word: '敬語', reading: 'けいご', meaningZh: '敬语', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['け', 'い', 'ご'] } },
      { word: '語る', reading: 'かたる', meaningZh: '诉说/讲述', readingType: '訓読み', pitch: { pattern: 0, type: 'heiban', morae: ['か', 'た', 'る'] } },
    ],
  },
  {
    char: '旅', jlpt: 'N4', strokes: 10, meaningZh: '旅行；旅途', meaningEn: 'journey, travel',
    onyomi: ['リョ'], kunyomi: ['たび'],
    radicals: [
      { symbol: '方', name: 'かたへん', meaning: '旗帜方向' },
      { symbol: '𠂉', name: 'ひとやね', meaning: '人' },
    ],
    mnemonic: '举起方向「方」旗，众人结伴而行，便是踏上未知之地的「旅(たび)」。',
    etymology: '甲骨文象旗帜下众人行进之形，原指军旅，后引申为远行羁旅。',
    compounds: [
      { word: '旅行', reading: 'りょこう', meaningZh: '旅行', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['りょ', 'こ', 'う'] } },
      { word: '旅館', reading: 'りょかん', meaningZh: '日式传统旅馆', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['りょ', 'か', 'ん'] } },
      { word: '旅立つ', reading: 'たびだつ', meaningZh: '启程出发', readingType: '訓読み', pitch: { pattern: 3, type: 'nakadaka', morae: ['た', 'び', 'だ', 'つ'] } },
    ],
  },
  {
    char: '静', jlpt: 'N3', strokes: 14, meaningZh: '安静；静谧；平息', meaningEn: 'quiet, serene, calm',
    onyomi: ['セイ', 'ジョウ'], kunyomi: ['しず.か', 'しず.まる'],
    radicals: [
      { symbol: '青', name: 'あお', meaning: '澄澈青色' },
      { symbol: '争', name: 'あらそう', meaning: '争执平息' },
    ],
    mnemonic: '如「青」空般澄澈，令一切「争」执尘埃落定——即「静(しずか)」。',
    etymology: '形声兼会意：青表清澈纯净，争表平息纷扰。',
    compounds: [
      { word: '静か', reading: 'しずか', meaningZh: '安静的', readingType: '訓読み', pitch: { pattern: 1, type: 'atamadaka', morae: ['し', 'ず', 'か'] } },
      { word: '冷静', reading: 'れいせい', meaningZh: '冷静', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['れ', 'い', 'せ', 'い'] } },
      { word: '静謐', reading: 'せいひつ', meaningZh: '静谧庄严(N1)', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['せ', 'い', 'ひ', 'つ'] } },
    ],
  },
  {
    char: '風', jlpt: 'N4', strokes: 9, meaningZh: '风；风格；风度', meaningEn: 'wind, style, manner',
    onyomi: ['フウ', 'フ'], kunyomi: ['かぜ', 'かざ'],
    radicals: [
      { symbol: '几', name: 'かぜがまえ', meaning: '风帆轮廓' },
      { symbol: '虫', name: 'むし', meaning: '飞虫' },
    ],
    mnemonic: '风帆「几」张开，连微小的「虫」也被气流托起。在日语文化中，「風」更是风格与韵味的灵魂字眼。',
    etymology: '古人认为八风起而虫生，故从凡声、虫意；亦象凤鸟振翅生风。',
    compounds: [
      { word: '風景', reading: 'ふうけい', meaningZh: '风景', readingType: '音読み', pitch: { pattern: 1, type: 'atamadaka', morae: ['ふ', 'う', 'け', 'い'] } },
      { word: '風鈴', reading: 'ふうりん', meaningZh: '风铃', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['ふ', 'う', 'り', 'ん'] } },
      { word: '和風', reading: 'わふう', meaningZh: '日式风格', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['わ', 'ふ', 'う'] } },
      { word: '風邪', reading: 'かぜ', meaningZh: '感冒（熟字训）', readingType: '熟字訓', pitch: { pattern: 0, type: 'heiban', morae: ['か', 'ぜ'] } },
    ],
  },
  {
    char: '想', jlpt: 'N3', strokes: 13, meaningZh: '想象；思念；构想', meaningEn: 'concept, think, imagine',
    onyomi: ['ソウ', 'ソ'], kunyomi: ['おも.う'],
    radicals: [
      { symbol: '木', name: 'き', meaning: '树木' },
      { symbol: '目', name: 'め', meaning: '眼睛' },
      { symbol: '心', name: 'こころ', meaning: '内心' },
    ],
    mnemonic: '「目」光凝视远方的「木」（相），再将画面映照在「心」底——这就是「想(ソウ)」的诞生。',
    etymology: '形声兼会意：从心、相声，在心中浮现具体形象。',
    compounds: [
      { word: '想像', reading: 'そうぞう', meaningZh: '想象', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['そ', 'う', 'ぞ', 'う'] } },
      { word: '感想', reading: 'かんそう', meaningZh: '感想', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['か', 'ん', 'そ', 'う'] } },
      { word: '理想', reading: 'りそう', meaningZh: '理想', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['り', 'そ', 'う'] } },
      { word: '愛想', reading: 'あいそ', meaningZh: '和蔼/亲切(特例读ソ)', readingType: '音読み', pitch: { pattern: 3, type: 'odaka', morae: ['あ', 'い', 'そ'] } },
    ],
  },
  {
    char: '識', jlpt: 'N3', strokes: 19, meaningZh: '认识；见识；辨别', meaningEn: 'discriminating, know, knowledge',
    onyomi: ['シキ'], kunyomi: ['し.る'],
    radicals: [
      { symbol: '言', name: 'ごんべん', meaning: '言语' },
      { symbol: '音', name: 'おと', meaning: '声音' },
      { symbol: '戈', name: 'ほこ', meaning: '戈/标记' },
    ],
    mnemonic: '以「言」辨析「音」色，再用「戈」刻下标记——反复记录便沉淀为「知識・意識」。',
    etymology: '形声字：从言、戠声；原指辨识旗帜与记号。',
    compounds: [
      { word: '知識', reading: 'ちしき', meaningZh: '知识', readingType: '音読み', pitch: { pattern: 1, type: 'atamadaka', morae: ['ち', 'し', 'き'] } },
      { word: '意識', reading: 'いしき', meaningZh: '意识', readingType: '音読み', pitch: { pattern: 1, type: 'atamadaka', morae: ['い', 'し', 'き'] } },
      { word: '常識', reading: 'じょうしき', meaningZh: '常识', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['じょ', 'う', 'し', 'き'] } },
    ],
  },
  {
    char: '響', jlpt: 'N1', strokes: 20, meaningZh: '回响；震撼心灵；影响', meaningEn: 'echo, resonate, ring',
    onyomi: ['キョウ'], kunyomi: ['ひび.く'],
    radicals: [
      { symbol: '郷', name: 'さと', meaning: '故乡' },
      { symbol: '音', name: 'おと', meaning: '声音' },
    ],
    mnemonic: '从遥远故「郷」飘来的「音」声，在山谷与心房久久回荡——「響く（ひびく）」。',
    etymology: '形声字：从音、郷声，指声音遇壁反弹产生的共鸣。',
    compounds: [
      { word: '影響', reading: 'えいきょう', meaningZh: '影响', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['え', 'い', 'きょ', 'う'] } },
      { word: '交響曲', reading: 'こうきょうきょく', meaningZh: '交响曲', readingType: '音読み', pitch: { pattern: 3, type: 'nakadaka', morae: ['こ', 'う', 'きょ', 'う', 'きょ', 'く'] } },
      { word: '響く', reading: 'ひびく', meaningZh: '回响/触动心灵', readingType: '訓読み', pitch: { pattern: 2, type: 'nakadaka', morae: ['ひ', 'び', 'く'] } },
    ],
  },
  {
    char: '聴', jlpt: 'N1', strokes: 17, meaningZh: '倾听；仔细聆听', meaningEn: 'listen attentively',
    onyomi: ['チョウ'], kunyomi: ['き.く', 'ゆる.す'],
    radicals: [
      { symbol: '耳', name: 'みみへん', meaning: '耳朵' },
      { symbol: '十', name: 'じゅう', meaning: '十分' },
      { symbol: '心', name: 'こころ', meaning: '用心' },
    ],
    mnemonic: '「聞く」可以是一般的听或询问；刻意强调专注地听音乐或演说时，也会写作「聴く」。',
    etymology: '会意兼形声：以耳直达于心，聚精会神地聆听。',
    compounds: [
      { word: '聴解', reading: 'ちょうかい', meaningZh: '听力理解(JLPT)', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['ちょ', 'う', 'か', 'い'] } },
      { word: '傾聴', reading: 'けいちょう', meaningZh: '倾听', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['け', 'い', 'ちょ', 'う'] } },
      { word: '聴く', reading: 'きく', meaningZh: '细听/赏乐', readingType: '訓読み', pitch: { pattern: 0, type: 'heiban', morae: ['き', 'く'] } },
    ],
  },
  {
    char: '縁', jlpt: 'N1', strokes: 15, meaningZh: '缘分；边缘；缘侧走廊', meaningEn: 'affinity, destiny, veranda edge',
    onyomi: ['エン'], kunyomi: ['ふち', 'ゆかり'],
    radicals: [
      { symbol: '糸', name: 'いとへん', meaning: '丝线' },
      { symbol: '彖', name: 'ぶたがしら', meaning: '刻纹/牵引' },
    ],
    mnemonic: '一根看不见的红「糸（丝线）」把人与人、器物与时光悄然缝合——这就是「ご縁（ごえん）」。',
    etymology: '形声字：本义为衣饰滚边（ふち），引申为因缘际会（エン）。',
    compounds: [
      { word: 'ご縁', reading: 'ごえん', meaningZh: '缘分(美化语)', readingType: '音読み', pitch: { pattern: 2, type: 'nakadaka', morae: ['ご', 'え', 'ん'] } },
      { word: '縁側', reading: 'えんがわ', meaningZh: '日式木造外廊', readingType: '重箱/湯桶', pitch: { pattern: 0, type: 'heiban', morae: ['え', 'ん', 'が', 'わ'] } },
      { word: '額縁', reading: 'がくぶち', meaningZh: '画框', readingType: '重箱/湯桶', pitch: { pattern: 0, type: 'heiban', morae: ['が', 'く', 'ぶ', 'ち'] } },
    ],
  },
  {
    char: '醸', jlpt: 'N1', strokes: 20, meaningZh: '酿造；酝酿氛围', meaningEn: 'brew, ferment, cultivate atmosphere',
    onyomi: ['ジョウ'], kunyomi: ['かも.す'],
    radicals: [
      { symbol: '酉', name: 'ひよみのとり', meaning: '酒坛' },
      { symbol: '襄', name: 'じょう', meaning: '丰盛发酵' },
    ],
    mnemonic: '陶土酒坛「酉」中米曲随岁月静静发酵——既能「醸造」清酒，也能「醸し出す」艺术空间的绝佳气息。',
    etymology: '形声字：从酉（酒器）、襄声。',
    compounds: [
      { word: '醸造', reading: 'じょうぞう', meaningZh: '酿造', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['じょ', 'う', 'ぞ', 'う'] } },
      { word: '醸し出す', reading: 'かもしだす', meaningZh: '散发出/酝酿出', readingType: '訓読み', pitch: { pattern: 4, type: 'nakadaka', morae: ['か', 'も', 'し', 'だ', 'す'] } },
      { word: '吟醸', reading: 'ぎんじょう', meaningZh: '吟酿清酒', readingType: '音読み', pitch: { pattern: 0, type: 'heiban', morae: ['ぎ', 'ん', 'じょ', 'う'] } },
    ],
  },
  {
    char: '儚', jlpt: 'N1', strokes: 15, meaningZh: '虚幻；转瞬即逝', meaningEn: 'ephemeral, fleeting, dreamlike',
    onyomi: ['ボウ'], kunyomi: ['はかな.い'],
    radicals: [
      { symbol: '亻', name: 'にんべん', meaning: '人' },
      { symbol: '夢', name: 'ゆめ', meaning: '梦境' },
    ],
    mnemonic: '醒来就消失的梦，像「儚い夢」里那种转瞬即逝的感觉。',
    etymology: '字形可以拆成「亻」与「夢」。读作「はかない」时，多说美好的东西短暂易逝。',
    compounds: [
      { word: '儚い', reading: 'はかない', meaningZh: '脆弱短暂的', readingType: '訓読み', pitch: { pattern: 3, type: 'nakadaka', morae: ['は', 'か', 'な', 'い'] } },
      { word: '儚さ', reading: 'はかなさ', meaningZh: '无常之美', readingType: '訓読み', pitch: { pattern: 3, type: 'nakadaka', morae: ['は', 'か', 'な', 'さ'] } },
    ],
  },
];
