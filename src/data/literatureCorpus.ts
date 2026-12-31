import type { JLPTLevel, MorphemeToken } from '../types';

export interface LiteraryAnnotation {
  term: string;
  reading?: string;
  kind: '語彙' | '文法' | '修辞・美学' | '古典語' | 'Z世代語感';
  note: string;
}

export interface LiteraryParagraph {
  speaker?: string;
  registerNote?: string;
  tokens: MorphemeToken[];
  translationZh: string;
  modernJa?: string; // For classical Japanese originals
  annotations: LiteraryAnnotation[];
}

export interface CuratedWork {
  id: string;
  collection: 'aozora-beginner' | 'aozora-masterpiece' | 'classical' | 'zgen-modern';
  collectionLabelJa: string;
  collectionLabelZh: string;
  titleJa: string;
  titleZh: string;
  authorJa: string;
  authorYears: string;
  jlpt: JLPTLevel;
  difficultyTag: '[初]' | '[初-中]' | '[中]' | '[中-高]' | '[高]';
  sourceNote: string;
  sourceUrl?: string;
  image: string;
  artworkCredit: string;
  supportsVertical: boolean;
  readMinutes: number;
  curatorIntroZh: string;
  paragraphs: LiteraryParagraph[];
}

export const CURATED_LITERATURE: CuratedWork[] = [
  // 1. 新美南吉『手袋を買いに』 — Verbatim Aozora Bunko ([初])
  {
    id: 'aozora-tebukuro',
    collection: 'aozora-beginner',
    collectionLabelJa: '青空文庫・初級童話',
    collectionLabelZh: '初学者经典 · 青空文库原典',
    titleJa: '手袋を買いに',
    titleZh: '去买手套',
    authorJa: '新美南吉',
    authorYears: '1913–1943',
    jlpt: 'N4',
    difficultyTag: '[初]',
    sourceNote: '青空文庫 底本原文（公有领域）',
    sourceUrl: 'https://www.aozora.gr.jp/cards/000121/card637.html',
    image: '/images/lit-tebukuro.jpg',
    artworkCredit: '雪夜松林木版画 · 致敬川濑巴水新版画美学',
    supportsVertical: true,
    readMinutes: 4,
    curatorIntroZh:
      '日本国民级童话，也是书单最推荐的初学者第一篇原版文学。句子纯净清澈，富含「キラキラ」「どっさり」「ふわーっと」等鲜活拟态词，非常适合培养日语画面感。',
    paragraphs: [
      {
        translationZh: '寒冷的冬天从北方吹来，也来到了狐狸母子栖息的森林。一天早晨，小狐狸刚想钻出洞穴，却“啊！”地叫了一声，捂着眼睛滚回到狐狸妈妈身边。',
        tokens: [
          { surface: '寒い', reading: 'さむい', base: '寒い', pos: 'adj-i', meaning: '寒冷的', jlpt: 'N5', pitch: { pattern: 2, type: 'nakadaka', morae: ['さ', 'む', 'い'] } },
          { surface: '冬', reading: 'ふゆ', base: '冬', pos: 'noun', meaning: '冬天', jlpt: 'N5', pitch: { pattern: 2, type: 'odaka', morae: ['ふ', 'ゆ'] } },
          { surface: 'が', reading: 'が', base: 'が', pos: 'particle', meaning: '主格' },
          { surface: '北方', reading: 'ほっぽう', base: '北方', pos: 'noun', meaning: '北方', jlpt: 'N2' },
          { surface: 'から、', reading: 'から、', base: 'から', pos: 'particle', meaning: '从' },
          { surface: '狐', reading: 'きつね', base: '狐', pos: 'noun', meaning: '狐狸', pitch: { pattern: 0, type: 'heiban', morae: ['き', 'つ', 'ね'] } },
          { surface: 'の', reading: 'の', base: 'の', pos: 'particle', meaning: '的' },
          { surface: '親子', reading: 'おやこ', base: '親子', pos: 'noun', meaning: '母子/亲子', jlpt: 'N3' },
          { surface: 'の', reading: 'の', base: 'の', pos: 'particle', meaning: '主语连体助词(同が)' },
          { surface: '棲んでいる', reading: 'すんでいる', base: '棲む', pos: 'verb', meaning: '栖息着', jlpt: 'N2', conjugationChain: [{ part: '棲ん', role: '撥音便', detail: '棲む→棲んで' }, { part: 'でいる', role: '状態継続', detail: '一直居住着' }] },
          { surface: '森', reading: 'もり', base: '森', pos: 'noun', meaning: '森林', jlpt: 'N4', pitch: { pattern: 0, type: 'heiban', morae: ['も', 'り'] } },
          { surface: 'へも', reading: 'へも', base: 'へも', pos: 'particle', meaning: '也向着…' },
          { surface: 'やって来ました', reading: 'やってきました', base: 'やって来る', pos: 'verb', meaning: '到来了', jlpt: 'N4' },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: '或朝', reading: 'あるあさ', base: 'ある朝', pos: 'noun', meaning: '一天早晨', jlpt: 'N4' },
          { surface: '洞穴', reading: 'ほらあな', base: '洞穴', pos: 'noun', meaning: '洞穴' },
          { surface: 'から', reading: 'から', base: 'から', pos: 'particle', meaning: '从' },
          { surface: '子供の狐', reading: 'こどものきつね', base: '子狐', pos: 'noun', meaning: '小狐狸' },
          { surface: 'が', reading: 'が', base: 'が', pos: 'particle', meaning: '主格' },
          { surface: '出ようとしましたが', reading: 'でようとしましたが', base: '出る', pos: 'verb', meaning: '正要出去的时候', jlpt: 'N4', conjugationChain: [{ part: '出よう', role: '一段意向形', detail: '出る→出よう' }, { part: 'としました', role: '〜とする', detail: '正要做某事' }, { part: 'が', role: '逆接', detail: '然而' }] },
          { surface: '、', reading: '、', base: '、', pos: 'punct', meaning: '' },
          { surface: '「あっ」と', reading: '「あっ」と', base: 'と', pos: 'particle', meaning: '引用' },
          { surface: '叫んで', reading: 'さけんで', base: '叫ぶ', pos: 'verb', meaning: '喊叫着', jlpt: 'N3' },
          { surface: '眼', reading: 'め', base: '眼', pos: 'noun', meaning: '眼睛', jlpt: 'N5' },
          { surface: 'を抑えながら', reading: 'をおさえながら', base: '抑える', pos: 'verb', meaning: '一边捂着', jlpt: 'N3' },
          { surface: '母さん狐', reading: 'かあさんぎつね', base: '母さん狐', pos: 'noun', meaning: '狐狸妈妈' },
          { surface: 'のところへ', reading: 'のところへ', base: 'ところ', pos: 'noun', meaning: '身边' },
          { surface: 'ころげて来ました', reading: 'ころげてきました', base: '転げる', pos: 'verb', meaning: '滚着跑了回来' },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
        ],
        annotations: [
          { term: '棲む', reading: 'すむ', kind: '語彙', note: '人居住写「住む」，动物栖息写作「棲む」，同音异字尽显日语用字细腻。' },
          { term: '出ようとする', reading: 'でようとする', kind: '文法', note: 'N4 核心句型「意志形＋とする」表示“正打算做某事的刹那”，常接「が」引出突发状况。' },
        ],
      },
      {
        translationZh: '狐狸妈妈走出洞口一看，才恍然大悟。原来昨晚下了一场厚厚的白雪。阳光在雪面上闪烁照耀，白雪折射出耀眼的光芒。从未见过雪的小狐狸，因为光线太刺眼，还以为眼睛里扎进了什么东西呢。',
        tokens: [
          { surface: '母さん狐', reading: 'かあさんぎつね', base: '母さん狐', pos: 'noun', meaning: '狐狸妈妈' },
          { surface: 'は', reading: 'は', base: 'は', pos: 'particle', meaning: '主题' },
          { surface: '洞穴の入口', reading: 'ほらあなのいりぐち', base: '入口', pos: 'noun', meaning: '洞口' },
          { surface: 'から外へ出て', reading: 'からそとへでて', base: '出る', pos: 'verb', meaning: '走到外面' },
          { surface: '始めて', reading: 'はじめて', base: '初めて', pos: 'adverb', meaning: '这才/第一次', jlpt: 'N4' },
          { surface: 'わけが解りました', reading: 'わけがわかりました', base: '訳が分かる', pos: 'verb', meaning: '明白了缘由', jlpt: 'N3' },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: '昨夜のうちに', reading: 'さくやのうちに', base: 'うちに', pos: 'expr', meaning: '趁着昨夜的工夫', jlpt: 'N3' },
          { surface: '、', reading: '、', base: '、', pos: 'punct', meaning: '' },
          { surface: '真白な', reading: 'まっしろな', base: '真っ白', pos: 'adj-na', meaning: '雪白的', jlpt: 'N4' },
          { surface: '雪', reading: 'ゆき', base: '雪', pos: 'noun', meaning: '雪', jlpt: 'N5', pitch: { pattern: 2, type: 'odaka', morae: ['ゆ', 'き'] } },
          { surface: 'が', reading: 'が', base: 'が', pos: 'particle', meaning: '主格' },
          { surface: 'どっさり', reading: 'どっさり', base: 'どっさり', pos: 'adverb', meaning: '厚厚地/满满地(拟态词)', jlpt: 'N2', pitch: { pattern: 3, type: 'nakadaka', morae: ['ど', 'っ', 'さ', 'り'] } },
          { surface: '降ったのです', reading: 'ふったのです', base: '降る', pos: 'verb', meaning: '下了(解释说明のだ)' },
          { surface: '。その雪の上から', reading: '。そのゆきのうえから', base: '上', pos: 'noun', meaning: '在那雪面上' },
          { surface: 'お陽さま', reading: 'おひさま', base: 'お日様', pos: 'noun', meaning: '太阳公公' },
          { surface: 'が', reading: 'が', base: 'が', pos: 'particle', meaning: '主格' },
          { surface: 'キラキラと', reading: 'きらきらと', base: 'キラキラ', pos: 'adverb', meaning: '亮晶晶地闪烁' },
          { surface: '照していたので', reading: 'てらしていたので', base: '照らす', pos: 'verb', meaning: '因为照耀着' },
          { surface: '、雪は', reading: '、ゆきは', base: '雪', pos: 'noun', meaning: '雪' },
          { surface: '眩しいほど', reading: 'まぶしいほど', base: '眩しい', pos: 'adj-i', meaning: '耀眼到…程度', jlpt: 'N2', pitch: { pattern: 3, type: 'nakadaka', morae: ['ま', 'ぶ', 'し', 'い'] } },
          { surface: '反射していた', reading: 'はんしゃしていた', base: '反射する', pos: 'verb', meaning: '反射着光芒', jlpt: 'N2' },
          { surface: 'のです。', reading: 'のです。', base: 'のです', pos: 'aux', meaning: '解释语气' },
        ],
        annotations: [
          { term: 'どっさり', reading: 'どっさり', kind: '語彙', note: '极具分量的副词，形容雪积得厚厚实实或礼物堆得满满当当。' },
          { term: '〜のです / のでした', kind: '文法', note: '新美南吉高频使用的“温柔说书人语气”，将客观事实转化为亲切的解释娓娓道来。' },
          { term: '眩しいほど', reading: 'まぶしいほど', kind: '文法', note: '「ほど」表示程度之深，“耀眼到令人睁不开眼的程度”。' },
        ],
      },
    ],
  },

  // 2. 芥川龍之介『蜘蛛の糸』 — Verbatim Aozora Bunko ([初-中])
  {
    id: 'aozora-kumonoito',
    collection: 'aozora-beginner',
    collectionLabelJa: '青空文庫・名作短篇',
    collectionLabelZh: '初-中级经典 · 芥川龙之介',
    titleJa: '蜘蛛の糸',
    titleZh: '蜘蛛之丝',
    authorJa: '芥川龍之介',
    authorYears: '1892–1927',
    jlpt: 'N3',
    difficultyTag: '[初-中]',
    sourceNote: '青空文庫 底本原文（公有领域）',
    sourceUrl: 'https://www.aozora.gr.jp/cards/000879/card92.html',
    image: '/images/lit-kumonoito.jpg',
    artworkCredit: '平安时代镀金木雕莲花座 · 克利夫兰艺术博物馆 CC0 馆藏',
    supportsVertical: true,
    readMinutes: 4,
    curatorIntroZh:
      '全篇采用极度优雅的「ございます」郑重语叙述，将极乐净土的清晨莲池与地狱之底并置。读这一段，能最直观体悟日本敬语（尊敬语＋郑重语）的庄严音乐性。',
    paragraphs: [
      {
        translationZh: '那是一天发生的事。释迦牟尼佛独自一人，在极乐世界的莲花池畔悠然踱步。池中绽放的莲花个个如玉石般洁白，中央金色的花蕊里，源源不断地溢出难以言喻的芬芳。极乐世界大概正值清晨吧。',
        tokens: [
          { surface: 'ある日の事', reading: 'あるひのこと', base: 'ある日', pos: 'noun', meaning: '某一天发生的事' },
          { surface: 'でございます', reading: 'でございます', base: 'である', pos: 'aux', meaning: '是(极郑重语)', jlpt: 'N2' },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: '御釈迦様', reading: 'おしゃかさま', base: '釈迦', pos: 'noun', meaning: '释迦牟尼佛' },
          { surface: 'は', reading: 'は', base: 'は', pos: 'particle', meaning: '主题' },
          { surface: '極楽', reading: 'ごくらく', base: '極楽', pos: 'noun', meaning: '极乐净土', pitch: { pattern: 0, type: 'heiban', morae: ['ご', 'く', 'ら', 'く'] } },
          { surface: 'の', reading: 'の', base: 'の', pos: 'particle', meaning: '的' },
          { surface: '蓮池', reading: 'はすいけ', base: '蓮池', pos: 'noun', meaning: '莲花池' },
          { surface: 'のふちを、', reading: 'のふちを、', base: '縁', pos: 'noun', meaning: '沿池畔边缘' },
          { surface: '独りで', reading: 'ひとりで', base: '独り', pos: 'adverb', meaning: '独自一人' },
          { surface: 'ぶらぶら', reading: 'ぶらぶら', base: 'ぶらぶら', pos: 'adverb', meaning: '悠闲信步', jlpt: 'N2' },
          { surface: '御歩きになっていらっしゃいました', reading: 'おあるきになっていらっしゃいました', base: '歩く', pos: 'verb', meaning: '正在悠然散步(最高尊敬语)', jlpt: 'N3', conjugationChain: [{ part: '御歩きになって', role: 'お＋連用形＋になる', detail: '一级尊敬语' }, { part: 'いらっしゃいました', role: 'いる尊敬形', detail: '敬语进行态过去' }] },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: '池の中に咲いている', reading: 'いけのなかにさいている', base: '咲く', pos: 'verb', meaning: '池中盛开着的' },
          { surface: '蓮の花', reading: 'はすのはな', base: '蓮', pos: 'noun', meaning: '莲花' },
          { surface: 'は、みんな', reading: 'は、みんな', base: 'みんな', pos: 'adverb', meaning: '全都' },
          { surface: '玉のように', reading: 'たまのように', base: '玉', pos: 'noun', meaning: '宛如美玉般' },
          { surface: 'まっ白で', reading: 'まっしろで', base: '真っ白', pos: 'adj-na', meaning: '洁白无瑕' },
          { surface: '、そのまん中にある', reading: '、そのまんなかにある', base: '真ん中', pos: 'noun', meaning: '位于中央的' },
          { surface: '金色の蕊', reading: 'きんいろのずい', base: '蕊', pos: 'noun', meaning: '金色的花蕊' },
          { surface: 'からは、', reading: 'からは、', base: 'から', pos: 'particle', meaning: '从中' },
          { surface: '何とも云えない', reading: 'なんともいえない', base: '何とも言う', pos: 'expr', meaning: '难以言喻的', jlpt: 'N2' },
          { surface: '好い匂い', reading: 'よいにおい', base: '匂い', pos: 'noun', meaning: '沁人芬芳' },
          { surface: 'が、', reading: 'が、', base: 'が', pos: 'particle', meaning: '主格' },
          { surface: '絶間なく', reading: 'たえまなく', base: '絶え間ない', pos: 'adverb', meaning: '络绎不绝地', jlpt: 'N1' },
          { surface: 'あたりへ', reading: 'あたりへ', base: '辺り', pos: 'noun', meaning: '向四周' },
          { surface: '溢れて居ります', reading: 'あふれております', base: '溢れる', pos: 'verb', meaning: '满溢而出(郑重)', jlpt: 'N2' },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: '極楽は丁度朝なのでございましょう。', reading: 'ごくらくはちょうどあさなのでございましょう。', base: '丁度', pos: 'expr', meaning: '极乐世界大概正值清晨吧。' },
        ],
        annotations: [
          { term: '御歩きになっていらっしゃいました', kind: '文法', note: '尊他句型叠加：「お＋连用形＋になる」+「いらっしゃる（いる的尊他语）」，专门用于佛陀，体现芥川精准的语域控制。' },
          { term: '絶間なく', reading: 'たえまなく', kind: '語彙', note: '意为“毫无间断地”，是 N1 阅读与文学散文高频雅词。' },
          { term: '白・金・朝', kind: '修辞・美学', note: '开篇仅用“白玉莲花、金色花蕊、清晨芬芳”三色与嗅觉，便筑起纤尘不染的净土视觉。' },
        ],
      },
      {
        translationZh: '不久，释迦牟尼佛在池畔驻足，透过遮蔽水面的莲叶缝隙，不经意地俯瞰下方。这极乐莲池的正下方，恰好对着地狱之底；透过水晶般澄澈的池水，三途川与针山的景象，竟宛如望进西洋镜一般清晰可见。',
        tokens: [
          { surface: 'やがて', reading: 'やがて', base: 'やがて', pos: 'adverb', meaning: '不久/随后', jlpt: 'N3' },
          { surface: '御釈迦様は', reading: 'おしゃかさまは', base: '釈迦', pos: 'noun', meaning: '释迦牟尼佛' },
          { surface: 'その池のふちに', reading: 'そのいけのふちに', base: '縁', pos: 'noun', meaning: '在池畔' },
          { surface: '御佇みになって', reading: 'おたたずみになって', base: '佇む', pos: 'verb', meaning: '驻足伫立(尊他)', jlpt: 'N1', pitch: { pattern: 3, type: 'nakadaka', morae: ['た', 'た', 'ず', 'む'] } },
          { surface: '、水の面を', reading: '、みずのおもてを', base: '面', pos: 'noun', meaning: '水面' },
          { surface: '蔽っている', reading: 'おおっている', base: '蔽う', pos: 'verb', meaning: '覆盖着的', jlpt: 'N1' },
          { surface: '蓮の葉の間から、', reading: 'はすのはのあいだから、', base: '間', pos: 'noun', meaning: '从莲叶缝隙间' },
          { surface: 'ふと下の容子を', reading: 'ふとしたのようすを', base: '様子', pos: 'noun', meaning: '忽然将下方的情形' },
          { surface: '御覧になりました', reading: 'ごらんになりました', base: '見る', pos: 'verb', meaning: '俯览(見る的尊他语)', jlpt: 'N4' },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: '水晶のような水を', reading: 'すいしょうのようなみずを', base: '水晶', pos: 'noun', meaning: '透过水晶般的水' },
          { surface: '透き徹して', reading: 'すきとおして', base: '透き通る', pos: 'verb', meaning: '澄澈穿透', jlpt: 'N2' },
          { surface: '、三途の河や', reading: '、さんずのかわや', base: '三途の川', pos: 'noun', meaning: '三途川与' },
          { surface: '針の山の景色が、', reading: 'はりのやまのけしきが、', base: '景色', pos: 'noun', meaning: '针山的景象' },
          { surface: '丁度覗き眼鏡を見るように、', reading: 'ちょうどのぞきめがねをみるように、', base: '覗き眼鏡', pos: 'noun', meaning: '宛如看西洋镜般' },
          { surface: 'はっきりと見えるのでございます。', reading: 'はっきりとみえるのでございます。', base: '見える', pos: 'verb', meaning: '清晰地映入眼帘。' },
        ],
        annotations: [
          { term: '佇む', reading: 'たたずむ', kind: '語彙', note: '比「立つ」更具画面感与静谧诗意，表示“静静停步驻足”。' },
          { term: '覗き眼鏡', reading: 'のぞきめがね', kind: '修辞・美学', note: '江户至大正时期风靡的光学窥视箱——芥川用极具现代感的光学意象消解了宗教画面的距离感。' },
        ],
      },
    ],
  },

  // 3. 宮沢賢治『銀河鉄道の夜』 — Verbatim Aozora Bunko ([初-中])
  {
    id: 'aozora-gingatetsudou',
    collection: 'aozora-beginner',
    collectionLabelJa: '青空文庫・幻想文学',
    collectionLabelZh: '透明幻想 · 宫泽贤治',
    titleJa: '銀河鉄道の夜',
    titleZh: '银河铁道之夜（第一章 午后の授業）',
    authorJa: '宮沢賢治',
    authorYears: '1896–1933',
    jlpt: 'N3',
    difficultyTag: '[初-中]',
    sourceNote: '青空文庫 底本原文（公有领域）',
    sourceUrl: 'https://www.aozora.gr.jp/cards/000081/card456.html',
    image: '/images/lit-gingatetsudou.jpg',
    artworkCredit: '星河铁道蓝调夜行图 · 定制版画美学插画',
    supportsVertical: true,
    readMinutes: 3,
    curatorIntroZh:
      '宫泽贤治最著名的开篇：老师指着黑板上的银河挂图发问，引出全书透明而略带孤寂的宇宙诗意。口语与叙述交错，是极佳的 N3–N2 衔接读本。',
    paragraphs: [
      {
        speaker: '先生 (午后の授業)',
        translationZh: '“那么同学们，大家知道吗？这条一直被称为河流、或是牛奶流淌痕迹的朦胧白带，究竟是什么呢？”',
        tokens: [
          { surface: '「ではみなさんは、', reading: '「ではみなさんは、', base: '皆さん', pos: 'noun', meaning: '那么各位同学' },
          { surface: 'そういうふうに', reading: 'そういうふうに', base: 'そういうふうに', pos: 'adverb', meaning: '像那样地', jlpt: 'N3' },
          { surface: '川だと云われたり、', reading: 'かわだといわれたり、', base: '言う', pos: 'verb', meaning: '时而被称作河流', conjugationChain: [{ part: '云われ', role: '五段受身形', detail: '言う→云われる' }, { part: 'たり', role: '列举助詞', detail: '〜たり〜たり' }] },
          { surface: '乳の流れたあとだと', reading: 'ちちのながれたあとだと', base: '乳', pos: 'noun', meaning: '牛奶流淌的痕迹(Milky Way)' },
          { surface: '云われたりしていた', reading: 'いわれたりしていた', base: '言う', pos: 'verb', meaning: '或被那样称呼着的' },
          { surface: 'この', reading: 'この', base: 'この', pos: 'expr', meaning: '这条' },
          { surface: 'ぼんやりと', reading: 'ぼんやりと', base: 'ぼんやり', pos: 'adverb', meaning: '朦胧模糊地', jlpt: 'N3', pitch: { pattern: 3, type: 'nakadaka', morae: ['ぼ', 'ん', 'や', 'り'] } },
          { surface: '白いもの', reading: 'しろいもの', base: '白い', pos: 'adj-i', meaning: '白色的东西' },
          { surface: 'がいったい', reading: 'がいったい', base: '一体', pos: 'adverb', meaning: '究竟', jlpt: 'N3' },
          { surface: '何であるか', reading: 'なんであるか', base: '何', pos: 'noun', meaning: '是什么' },
          { surface: 'ご承知ですか。」', reading: 'ごしょうちですか。」', base: '承知する', pos: 'verb', meaning: '你们知道吗(礼貌)', jlpt: 'N2' },
        ],
        annotations: [
          { term: '乳の流れたあと', kind: '修辞・美学', note: '直译英文 Milky Way（希腊神话女神赫拉的乳汁），贤治将天文学词源诗意地揉入课堂对话。' },
          { term: '〜たり〜たりしていた', kind: '文法', note: '被动形＋「たり」并列，表“自古以来既被称为A，又被称为B”。' },
        ],
      },
      {
        translationZh: '乔邦尼记得曾经在某本杂志上读到过，那全都是星星。可是近来他在教室里总是困倦不堪，既没空读书也没书可读，总觉得一切都雾蒙蒙地弄不明白。',
        tokens: [
          { surface: 'たしかに', reading: 'たしかに', base: '確かに', pos: 'adverb', meaning: '确实', jlpt: 'N3' },
          { surface: 'あれがみんな星だと、', reading: 'あれがみんなほしだと、', base: '星', pos: 'noun', meaning: '那些全都是星星' },
          { surface: 'いつか雑誌で読んだのでしたが、', reading: 'いつかざっしでよんだのでしたが、', base: '読む', pos: 'verb', meaning: '曾几何时在杂志上读过，可是' },
          { surface: 'このごろは', reading: 'このごろは', base: 'この頃', pos: 'noun', meaning: '近来', jlpt: 'N4' },
          { surface: 'ジョバンニは', reading: 'じょばんには', base: 'ジョバンニ', pos: 'noun', meaning: '乔邦尼(主角)' },
          { surface: 'まるで毎日教室でもねむく、', reading: 'まるでまいにちきょうしつでもねむく、', base: '眠い', pos: 'adj-i', meaning: '几乎每天在教室里都困倦' },
          { surface: '本を読むひまも', reading: 'ほんをよむひまも', base: '暇', pos: 'noun', meaning: '连看书的空闲也', jlpt: 'N5' },
          { surface: '読む本もないので、', reading: 'よむほんもないので、', base: 'ない', pos: 'adj-i', meaning: '要读的书也没有，所以' },
          { surface: 'なんだかどんなことも', reading: 'なんだかどんなことも', base: '何だか', pos: 'adverb', meaning: '总觉得无论什么事', jlpt: 'N3' },
          { surface: 'よくわからないという気持ちがするのでした。', reading: 'よくわからないというきもちがするのでした。', base: '気持ちがする', pos: 'verb', meaning: '心里总生出弄不明白的感觉。' },
        ],
        annotations: [
          { term: 'ひまも〜本もない', kind: '文法', note: '「AもBもない」双重否定对称结构，轻描淡写间道出少年打工维生的辛酸。' },
        ],
      },
    ],
  },

  // 4. 太宰治『走れメロス』 — Verbatim Aozora Bunko ([中])
  {
    id: 'aozora-merosu',
    collection: 'aozora-beginner',
    collectionLabelJa: '青空文庫・青春名篇',
    collectionLabelZh: '中级名篇 · 太宰治',
    titleJa: '走れメロス',
    titleZh: '奔跑吧，梅洛斯',
    authorJa: '太宰治',
    authorYears: '1909–1948',
    jlpt: 'N2',
    difficultyTag: '[中]',
    sourceNote: '青空文庫 底本原文（公有领域）',
    sourceUrl: 'https://www.aozora.gr.jp/cards/000035/card1567.html',
    image: '/images/artifact-woodblock.jpg',
    artworkCredit: '歌川広重《東海道五十三次 庄野白雨》 · 克利夫兰艺术博物馆 CC0 馆藏',
    supportsVertical: true,
    readMinutes: 3,
    curatorIntroZh:
      '日本初中语文教科书的传世名篇。开篇仅九字「メロスは激怒した。」便如鼓点敲响，整段短句疾走、节奏铿锵，极适合大声朗读体悟日语的断句力量。',
    paragraphs: [
      {
        translationZh: '梅洛斯震怒了。他下定决心，必须铲除那个狡诈残暴的国王。梅洛斯不懂政治，他只是村里的一个牧羊人，吹着笛子、与羊群为伴度日。然而面对邪恶，他却比常人敏感一倍。',
        tokens: [
          { surface: 'メロスは', reading: 'めろすは', base: 'メロス', pos: 'noun', meaning: '梅洛斯' },
          { surface: '激怒した', reading: 'げきどした', base: '激怒する', pos: 'verb', meaning: '震怒/大怒', jlpt: 'N1', pitch: { pattern: 1, type: 'atamadaka', morae: ['げ', 'き', 'ど'] } },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: '必ず、', reading: 'かならず、', base: '必ず', pos: 'adverb', meaning: '务必/一定', jlpt: 'N4' },
          { surface: 'かの', reading: 'かの', base: 'かの', pos: 'expr', meaning: '那个(文语指示词)', jlpt: 'N1' },
          { surface: '邪智暴虐', reading: 'じゃちぼうぎゃく', base: '邪智暴虐', pos: 'noun', meaning: '狡诈残暴(四字熟语)', jlpt: 'N1' },
          { surface: 'の王を', reading: 'のおうを', base: '王', pos: 'noun', meaning: '国王' },
          { surface: '除かなければならぬ', reading: 'のぞかなければならぬ', base: '除く', pos: 'verb', meaning: '必须铲除(文语ぬ)', jlpt: 'N2', conjugationChain: [{ part: '除か', role: '五段未然形', detail: 'く→か' }, { part: 'なければならぬ', role: '義務(古風)', detail: 'なければならない的刚劲书面形' }] },
          { surface: 'と', reading: 'と', base: 'と', pos: 'particle', meaning: '引用' },
          { surface: '決意した', reading: 'けついした', base: '決意する', pos: 'verb', meaning: '下定决心', jlpt: 'N2' },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: 'メロスには', reading: 'めろすには', base: 'メロス', pos: 'noun', meaning: '对于梅洛斯而言' },
          { surface: '政治がわからぬ', reading: 'せいじがわからぬ', base: '分かる', pos: 'verb', meaning: '不懂政治(文语否定ぬ)' },
          { surface: '。メロスは、村の', reading: '。めろすは、むらの', base: '村', pos: 'noun', meaning: '村里的' },
          { surface: '牧人', reading: 'まきびと', base: '牧人', pos: 'noun', meaning: '牧羊人' },
          { surface: 'である。笛を吹き、羊と遊んで暮して来た。けれども', reading: 'である。ふえをふき、ひつじとあそんでくらしてきた。けれども', base: '暮らす', pos: 'verb', meaning: '吹笛牧羊度日。然而' },
          { surface: '邪悪に対しては、', reading: 'じゃあくにたいしては、', base: 'に対して', pos: 'expr', meaning: '对于邪恶而言', jlpt: 'N3' },
          { surface: '人一倍に', reading: 'ひといちばいに', base: '人一倍', pos: 'adverb', meaning: '比常人加倍地', jlpt: 'N1', pitch: { pattern: 4, type: 'nakadaka', morae: ['ひ', 'と', 'い', 'ち', 'ば', 'い'] } },
          { surface: '敏感であった。', reading: 'びんかんであった。', base: '敏感', pos: 'adj-na', meaning: '极为敏感。', jlpt: 'N2' },
        ],
        annotations: [
          { term: '〜ぬ（ならぬ・わからぬ）', kind: '古典語', note: '文语否定助动词「ぬ」相当于现代「ない」，赋予主角一股古希腊悲剧般的果决与阳刚节奏。' },
          { term: '人一倍', reading: 'ひといちばい', kind: '語彙', note: 'JLPT N1 高频惯用词，意为“比普通人多出一倍（格外…）”。注意不要误解成“和人一样”。' },
        ],
      },
    ],
  },

  // 5. 夏目漱石『草枕』 — Verbatim Aozora Bunko ([中-高])
  {
    id: 'aozora-kusamakura',
    collection: 'aozora-masterpiece',
    collectionLabelJa: '文体の極致・近代名著',
    collectionLabelZh: '文体典范 · 夏目漱石',
    titleJa: '草枕（冒頭）',
    titleZh: '草枕（美学开篇）',
    authorJa: '夏目漱石',
    authorYears: '1867–1916',
    jlpt: 'N1',
    difficultyTag: '[中-高]',
    sourceNote: '青空文庫 底本原文（公有领域）',
    sourceUrl: 'https://www.aozora.gr.jp/cards/000148/card776.html',
    image: '/images/lit-kusamakura.jpg',
    artworkCredit: '谷文晁《瀟湘八景 山市晴嵐》 · 克利夫兰艺术博物馆 CC0 馆藏',
    supportsVertical: true,
    readMinutes: 4,
    curatorIntroZh:
      '日本近代文学史上传诵度最高的美学宣言开篇。漱石用「智・情・意」三组极简排比，引出“正因人世难居，方有诗与画的诞生”——恰与我们这座书院的初心遥相呼应。',
    paragraphs: [
      {
        translationZh: '一边攀登着山路，我一边这样思索。全凭理智行事，就会棱角分明；顺着感情撑篙，又会被激流冲走；若一味固执己见，便会寸步难行。总之，这人世间着实难以安居。',
        tokens: [
          { surface: '山路', reading: 'やまみち', base: '山路', pos: 'noun', meaning: '山路', pitch: { pattern: 2, type: 'nakadaka', morae: ['や', 'ま', 'み', 'ち'] } },
          { surface: 'を登りながら、こう考えた。', reading: 'をのぼりながら、こうかんがえた。', base: '登る', pos: 'verb', meaning: '一边攀登着一边这样想。' },
          { surface: '智', reading: 'ち', base: '智', pos: 'noun', meaning: '理智' },
          { surface: 'に働けば', reading: 'にはたらけば', base: '働く', pos: 'verb', meaning: '若凭理智行事(ば仮定)', conjugationChain: [{ part: '働け', role: '五段仮定形', detail: 'く→け' }, { part: 'ば', role: '条件', detail: '如果…就会…' }] },
          { surface: '角が立つ', reading: 'かどがたつ', base: '角が立つ', pos: 'expr', meaning: '棱角毕露/伤和气', jlpt: 'N1' },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: '情', reading: 'じょう', base: '情', pos: 'noun', meaning: '情感' },
          { surface: 'に棹させば', reading: 'にさおさせば', base: '棹さす', pos: 'verb', meaning: '若顺情感撑篙' },
          { surface: '流される', reading: 'ながされる', base: '流す', pos: 'verb', meaning: '便被冲走(被动)', jlpt: 'N3' },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: '意地を通せば', reading: 'いじをとおせば', base: '意地を通す', pos: 'expr', meaning: '若固守执念', jlpt: 'N1' },
          { surface: '窮屈だ', reading: 'きゅうくつだ', base: '窮屈', pos: 'adj-na', meaning: '拘束局促', jlpt: 'N2', pitch: { pattern: 1, type: 'atamadaka', morae: ['きゅ', 'う', 'く', 'つ'] } },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: 'とかくに', reading: 'とかくに', base: 'とかく', pos: 'adverb', meaning: '总之/无论如何', jlpt: 'N1' },
          { surface: '人の世は', reading: 'ひとのよは', base: '人の世', pos: 'noun', meaning: '人世间' },
          { surface: '住みにくい', reading: 'すみにくい', base: '住む', pos: 'adj-i', meaning: '难以居住(〜にくい)', jlpt: 'N4', conjugationChain: [{ part: '住み', role: '五段連用', detail: '住む→住み' }, { part: 'にくい', role: '困難接尾語', detail: '难以…' }] },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
        ],
        annotations: [
          { term: '角が立つ', reading: 'かどがたつ', kind: '語彙', note: '日语经典身体/空间惯用语，指言行过于尖锐直白而引起摩擦。' },
          { term: '智・情・意の対句', kind: '修辞・美学', note: '三句全用「〜ば」条件句对称铺陈，音节如俳句般凝练，是日本近代散文声律的巅峰。' },
        ],
      },
      {
        translationZh: '这份难居之感愈演愈烈，人便想搬去安适之所。而当悟到无论迁往何处皆难安居之时，诗便诞生了，画便成就了。',
        tokens: [
          { surface: '住みにくさが', reading: 'すみにくさが', base: '住みにくい', pos: 'noun', meaning: '难居之感(さ名词化)' },
          { surface: '高じると', reading: 'こうじると', base: '高じる', pos: 'verb', meaning: '愈演愈烈', jlpt: 'N1' },
          { surface: '、安い所へ', reading: '、やすいところへ', base: '安い', pos: 'adj-i', meaning: '往安逸的地方(非便宜)' },
          { surface: '引き越したくなる', reading: 'ひきこしたくなる', base: '引き越す', pos: 'verb', meaning: '变得想要搬家', conjugationChain: [{ part: '引き越し', role: '連用形', detail: '搬迁' }, { part: 'たく', role: '願望連用', detail: 'たい→たく' }, { part: 'なる', role: '変化', detail: '变得想要' }] },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: 'どこへ越しても', reading: 'どこへこしても', base: '越す', pos: 'verb', meaning: '无论搬到哪里' },
          { surface: '住みにくいと', reading: 'すみにくいと', base: '住みにくい', pos: 'adj-i', meaning: '都难以安居' },
          { surface: '悟った時', reading: 'さとったとき', base: '悟る', pos: 'verb', meaning: '彻悟之时', jlpt: 'N1', pitch: { pattern: 0, type: 'heiban', morae: ['さ', 'と', 'る'] } },
          { surface: '、', reading: '、', base: '、', pos: 'punct', meaning: '' },
          { surface: '詩が生れて、', reading: 'しがうまれて、', base: '生まれる', pos: 'verb', meaning: '诗便诞生，' },
          { surface: '画が出来る。', reading: 'えができる。', base: '出来る', pos: 'verb', meaning: '画便成就。' },
        ],
        annotations: [
          { term: '安い所', reading: 'やすいところ', kind: '語彙', note: '此处「安い」不是“便宜”，而是古义「安らか（安稳舒适）」！切勿按现代价格义误读。' },
          { term: 'さ（住みにくさ）', kind: '文法', note: 'い形容词去「い」加「さ」抽象名词化，用于表达程度或概念。' },
        ],
      },
    ],
  },

  // 6. 中島敦『山月記』★ — Verbatim Aozora Bunko ([高])
  {
    id: 'aozora-sangetsuki',
    collection: 'aozora-masterpiece',
    collectionLabelJa: '文体の極致・漢文訓読調',
    collectionLabelZh: '书单星标 ★ 中岛敦',
    titleJa: '山月記',
    titleZh: '山月记（开篇与自白名段）',
    authorJa: '中島敦',
    authorYears: '1909–1942',
    jlpt: 'N1',
    difficultyTag: '[高]',
    sourceNote: '青空文庫 底本原文（公有领域）',
    sourceUrl: 'https://www.aozora.gr.jp/cards/000119/card624.html',
    image: '/images/lit-sangetsuki.jpg',
    artworkCredit: '狩野派水墨月下猛虎屏风 · 定制馆藏艺术画',
    supportsVertical: true,
    readMinutes: 5,
    curatorIntroZh:
      '书单二星标力荐的“文体极致”之冠！中岛敦化用唐传奇《人虎传》，以金石铿锵的汉文训读体写尽天才的「臆病な自尊心」与「尊大な羞恥心」。请务必开启朗读，体会其无与伦比的声韵张力。',
    paragraphs: [
      {
        translationZh: '陇西的李征博学多才，天宝末年便年纪轻轻金榜题名，随后补任江南尉。然其性情孤傲耿介，自恃甚高，不屑屈就卑微下吏。不久便辞官归隐故里虢略，断绝人际往来，一心沉潜于诗作。',
        tokens: [
          { surface: '隴西の李徴は', reading: 'ろうさいのりちょうは', base: '李徴', pos: 'noun', meaning: '陇西的李征' },
          { surface: '博学才穎', reading: 'はくがくさいえい', base: '博学才穎', pos: 'noun', meaning: '博学才华出众' },
          { surface: '、天宝の末年、若くして名を', reading: '、てんぽうのまつねん、わかくしてなを', base: '若い', pos: 'adj-i', meaning: '天宝末年年纪轻轻便将名字' },
          { surface: '虎榜に連ね、', reading: 'こぼうにつらね、', base: '虎榜', pos: 'noun', meaning: '登载于进士榜(虎榜)' },
          { surface: 'ついで江南尉に補せられたが、', reading: 'ついでこうなんいにほせられたが、', base: '補する', pos: 'verb', meaning: '继而补任江南尉，然而' },
          { surface: '性、狷介、', reading: 'せい、けんかい、', base: '狷介', pos: 'noun', meaning: '生性孤高耿介' },
          { surface: '自ら恃むところ', reading: 'みずからたのむところ', base: '恃む', pos: 'verb', meaning: '自我倚仗/自恃之处' },
          { surface: '頗る厚く、', reading: 'すこぶるあつく、', base: '頗る', pos: 'adverb', meaning: '极其深厚', jlpt: 'N1' },
          { surface: '賤吏に甘んずるを', reading: 'せんりにあまんずるを', base: '甘んずる', pos: 'verb', meaning: '屈就于卑微下吏', jlpt: 'N1' },
          { surface: '潔しとしなかった', reading: 'いさぎよしとしなかった', base: '潔しとする', pos: 'expr', meaning: '不屑/引以为耻', jlpt: 'N1' },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: 'いくばくもなく', reading: 'いくばくもなく', base: '幾ばくもなく', pos: 'adverb', meaning: '没过多久' },
          { surface: '官を退いた後は、', reading: 'かんをしりぞいたのちは、', base: '退く', pos: 'verb', meaning: '辞去官职之后' },
          { surface: '人と交を絶って、', reading: 'ひととまじわりをたって、', base: '絶つ', pos: 'verb', meaning: '断绝世俗交往', jlpt: 'N1' },
          { surface: 'ひたすら', reading: 'ひたすら', base: 'ひたすら', pos: 'adverb', meaning: '一心一意地', jlpt: 'N1', pitch: { pattern: 0, type: 'heiban', morae: ['ひ', 'た', 'す', 'ら'] } },
          { surface: '詩作に耽った。', reading: 'しさくにふけった。', base: '耽る', pos: 'verb', meaning: '沉溺醉心于作诗。', jlpt: 'N1' },
        ],
        annotations: [
          { term: '潔しとしない', reading: 'いさぎよしとしない', kind: '語彙', note: 'N1 书面高雅表达，源自文语形容词「潔し」，意为“不甘心/不屑于做某事”。' },
          { term: 'ひたすら〜に耽る', reading: 'ふける', kind: '語彙', note: '「耽る（ふける）」表示全身心沉浸其中（如 読書に耽る、物思いに耽る）。' },
        ],
      },
      {
        translationZh: '既因恐惧自己并非美玉，而不敢刻苦雕琢；又因半信自己或许真是美玉，而无法碌碌与瓦砾为伍。——这全都是我那“怯懦的自尊心”与“傲慢的羞耻心”作祟。',
        tokens: [
          { surface: '己の', reading: 'おのれの', base: '己', pos: 'noun', meaning: '自己的' },
          { surface: '珠に非ざることを', reading: 'たまにあらざることを', base: '非ず', pos: 'expr', meaning: '并非美玉这件事(文语)' },
          { surface: '惧れるが故に、', reading: 'おそれるがゆえに、', base: '故に', pos: 'conj', meaning: '正因为畏惧', jlpt: 'N1' },
          { surface: '敢て', reading: 'あえて', base: '敢えて', pos: 'adverb', meaning: '敢于/特意', jlpt: 'N1', pitch: { pattern: 1, type: 'atamadaka', morae: ['あ', 'え', 'て'] } },
          { surface: '刻苦して磨こうともせず、', reading: 'こっくしてみがこうともせず、', base: '磨く', pos: 'verb', meaning: '连刻苦打磨都不肯', conjugationChain: [{ part: '磨こう', role: '意向形', detail: '磨く→磨こう' }, { part: 'ともせず', role: '〜ともしない', detail: 'N1语法：连…的意愿都没有' }] },
          { surface: '又、己の珠なるべきを', reading: 'また、おのれのたまなるべきを', base: '珠', pos: 'noun', meaning: '又因自己理应是美玉' },
          { surface: '半ば信ずるが故に、', reading: 'なかばしんずるがゆえに、', base: '信ずる', pos: 'verb', meaning: '半信半疑地相信着，故而' },
          { surface: '碌々として', reading: 'ろくろくとして', base: '碌々', pos: 'adverb', meaning: '庸庸碌碌地' },
          { surface: '瓦に伍することも出来なかった。', reading: 'かわらにごすることもできなかった。', base: '伍する', pos: 'verb', meaning: '也无法与瓦砾并肩为伍。' },
          { surface: '共に、我が', reading: 'ともに、わが', base: '我が', pos: 'expr', meaning: '两者皆源于我那' },
          { surface: '臆病な自尊心', reading: 'おくびょうなじそんしん', base: '自尊心', pos: 'noun', meaning: '怯懦的自尊心', jlpt: 'N1' },
          { surface: 'と、', reading: 'と、', base: 'と', pos: 'particle', meaning: '与' },
          { surface: '尊大な羞恥心', reading: 'そんだいなしゅうちしん', base: '羞恥心', pos: 'noun', meaning: '傲慢的羞耻心', jlpt: 'N1' },
          { surface: 'との所為である。', reading: 'とのせいである。', base: '所為', pos: 'noun', meaning: '的缘故。' },
        ],
        annotations: [
          { term: '臆病な自尊心と尊大な羞恥心', kind: '修辞・美学', note: '日本文学最著名的矛盾修辞（Oxymoron）：胆怯的偏偏是自尊，傲慢的偏偏是羞耻，直刺现代创作者灵魂。' },
          { term: '〜ようともしない', kind: '文法', note: 'N1 核心文法：动词意志形 + ともしない，表达“丝毫没有尝试去…的意愿”。' },
        ],
      },
    ],
  },

  // 7. 梶井基次郎『檸檬』★ — Verbatim Aozora Bunko ([高])
  {
    id: 'aozora-lemon',
    collection: 'aozora-masterpiece',
    collectionLabelJa: '文体の極致・五感散文',
    collectionLabelZh: '书单星标 ★ 梶井基次郎',
    titleJa: '檸檬',
    titleZh: '柠檬（京都丸善书店名段）',
    authorJa: '梶井基次郎',
    authorYears: '1901–1932',
    jlpt: 'N1',
    difficultyTag: '[高]',
    sourceNote: '青空文庫 底本原文（公有领域）',
    sourceUrl: 'https://www.aozora.gr.jp/cards/000074/card424.html',
    image: '/images/lit-lemon.jpg',
    artworkCredit: '京都丸善旧书与柠檬静物摄影 · 定制美术馆静物版',
    supportsVertical: true,
    readMinutes: 4,
    curatorIntroZh:
      '日本现代短篇散文的感官美学圣经。梶井基次郎只靠一颗柠檬的冰凉、色彩、清香与重量，把京都沉重的忧郁引爆为轻盈的艺术解放——书单建议每天抄写一段感受其用词精准度。',
    paragraphs: [
      {
        translationZh: '一团莫名其妙的不祥块垒，始终沉沉压在我的心头。说是焦躁呢，还是厌恶呢——就像醉酒之后必有宿醉一般，天天喝酒便会迎来相当于宿醉的时期。如今，那段时期降临了。',
        tokens: [
          { surface: 'えたいの知れない', reading: 'えたいのしれない', base: '得体の知れない', pos: 'expr', meaning: '莫名其妙/来历不明的', jlpt: 'N1' },
          { surface: '不吉な塊', reading: 'ふきつなかたまり', base: '不吉', pos: 'noun', meaning: '不祥的块垒', jlpt: 'N1', pitch: { pattern: 0, type: 'heiban', morae: ['ふ', 'き', 'つ'] } },
          { surface: 'が私の心を', reading: 'がわたしのこころを', base: '心', pos: 'noun', meaning: '将我的内心' },
          { surface: '始終', reading: 'しじゅう', base: '始終', pos: 'adverb', meaning: '始终/总是', jlpt: 'N1', pitch: { pattern: 0, type: 'heiban', morae: ['し', 'じゅ', 'う'] } },
          { surface: '圧えつけていた', reading: 'おさえつけていた', base: '押さえつける', pos: 'verb', meaning: '沉沉压迫着', jlpt: 'N2' },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: '焦躁と言おうか、', reading: 'しょうそうといおうか、', base: '焦躁', pos: 'noun', meaning: '该说是焦躁呢，', jlpt: 'N1' },
          { surface: '嫌悪と言おうか', reading: 'けんおといおうか', base: '嫌悪', pos: 'noun', meaning: '还是该说是厌恶呢', jlpt: 'N1' },
          { surface: '――酒を飲んだあとに', reading: '――さけをのんだあとに', base: '酒', pos: 'noun', meaning: '饮酒之后' },
          { surface: '宿酔があるように、', reading: 'ふつかよいがあるように、', base: '宿酔', pos: 'noun', meaning: '正如必有宿醉一般，' },
          { surface: '酒を毎日飲んでいると宿酔に', reading: 'さけをまいにちのんでいるとふつかよいに', base: '毎日', pos: 'noun', meaning: '每天喝酒的话便会有相当于宿醉的' },
          { surface: '相当した時期が', reading: 'そうとうしたじきが', base: '相当する', pos: 'verb', meaning: '与之相当的时期', jlpt: 'N2' },
          { surface: 'やって来る。それが来たのだ。', reading: 'やってくる。それがきたのだ。', base: '来る', pos: 'verb', meaning: '悄然到来。它此刻正来了。' },
        ],
        annotations: [
          { term: '得体の知れない', reading: 'えたいのしれない', kind: '語彙', note: 'N1 必会高频惯用修饰语，形容“说不清道不明、令人心生不安的”。' },
          { term: '宿酔', reading: 'ふつかよい', kind: '語彙', note: '现代常写作「二日酔い」，梶井刻意用汉词「宿酔」配训读注音，制造浓郁的文学肌理。' },
        ],
      },
      {
        translationZh: '那颗柠檬的冰凉触感无与伦比。从握着它的掌心渗入体内的清凉感格外惬意。我轻轻克制住雀跃的心跳，战战兢兢地把柠檬安放在彩色画册垒成的城墙之巅——真是再完美不过了。',
        tokens: [
          { surface: 'その檸檬の冷たさは', reading: 'そのれもんのつめたさは', base: '冷たい', pos: 'noun', meaning: '那柠檬的冰凉' },
          { surface: 'たとえようもなく', reading: 'たとえようもなく', base: '例えようもない', pos: 'expr', meaning: '无与伦比/难以形容地', jlpt: 'N1' },
          { surface: 'よかった。', reading: 'よかった。', base: 'いい', pos: 'adj-i', meaning: '好极了。' },
          { surface: '握っている掌から', reading: 'にぎっているてのひらから', base: '掌', pos: 'noun', meaning: '从紧握的掌心', jlpt: 'N1' },
          { surface: '身内に浸み透ってゆくような', reading: 'みうちにしみとおってゆくような', base: '染み通る', pos: 'verb', meaning: '宛如沁入全身般的' },
          { surface: 'その冷たさは', reading: 'そのつめたさは', base: '冷たさ', pos: 'noun', meaning: '那份清凉' },
          { surface: '快いものだった。', reading: 'こころよいものだった。', base: '快い', pos: 'adj-i', meaning: '令人无比惬意。', jlpt: 'N1', pitch: { pattern: 4, type: 'nakadaka', morae: ['こ', 'こ', 'ろ', 'よ', 'い'] } },
          { surface: '軽く跳りあがる心を制しながら、', reading: 'かるくおどりあがるこころをせいしながら、', base: '制する', pos: 'verb', meaning: '一边克制微微雀跃的心，' },
          { surface: 'その城壁の頂きに', reading: 'そのじょうへきのいただきに', base: '頂', pos: 'noun', meaning: '在画册城壁的顶端' },
          { surface: '恐る恐る檸檬を据えつけた。', reading: 'おそるおそるれもんをすえつけた。', base: '据え付ける', pos: 'verb', meaning: '小心翼翼地安放上了柠檬。' },
          { surface: 'そしてそれは上出来だった。', reading: 'そしてそれはじょうできだった。', base: '上出来', pos: 'noun', meaning: '而那简直完美极了。', jlpt: 'N1' },
        ],
        annotations: [
          { term: 'たとえようもなく', kind: '文法', note: '「動詞ます形＋ようがない / ようもない」是 N2/N1 核心句型，表“根本无从…/无法形容”。' },
          { term: '快い', reading: 'こころよい', kind: '語彙', note: '注意读音是「こころよい」而非「かいよい」，表身心舒畅愉悦。' },
        ],
      },
    ],
  },

  // 8. 谷崎潤一郎『陰翳礼讃』 — Verbatim Aozora Bunko ([高])
  {
    id: 'aozora-inyei',
    collection: 'aozora-masterpiece',
    collectionLabelJa: '美学論著・日本建築',
    collectionLabelZh: '美学圣经 · 谷崎润一郎',
    titleJa: '陰翳礼讃',
    titleZh: '阴翳礼赞（日本美学与暗影之光）',
    authorJa: '谷崎潤一郎',
    authorYears: '1886–1965',
    jlpt: 'N1',
    difficultyTag: '[高]',
    sourceNote: '青空文庫 底本原文（公有领域）',
    sourceUrl: 'https://www.aozora.gr.jp/cards/001383/card56642.html',
    image: '/images/lit-inyei.jpg',
    artworkCredit: '室町时代松椿竹纹莳绘砚箱 · 克利夫兰艺术博物馆 CC0 馆藏',
    supportsVertical: true,
    readMinutes: 4,
    curatorIntroZh:
      '世界顶级建筑师与设计师必读的东方美学经典。谷崎润一郎细腻剖析和室、障子、乳白灯罩与黑漆金粉在昏暗光影中的幽微美感——也是我们「和紙」与「夜桜」两大主题的美学精神源泉。',
    paragraphs: [
      {
        translationZh: '傍晚从火车车窗眺望乡野风景时，透过茅草农舍的和纸拉门阴影，看见一盏如今早已过时的浅乳白玻璃灯罩孤零零亮起——甚至令人觉得极富风雅韵味。',
        tokens: [
          { surface: '夕方、', reading: 'ゆうがた、', base: '夕方', pos: 'noun', meaning: '傍晚' },
          { surface: '汽車の窓などから', reading: 'きしゃのまどなどから', base: '汽車', pos: 'noun', meaning: '从火车的车窗等处' },
          { surface: '田舎の景色を眺めている時、', reading: 'いなかのけしきをながめているとき、', base: '眺める', pos: 'verb', meaning: '眺望乡间风景之时，', jlpt: 'N3' },
          { surface: '茅葺きの百姓家の', reading: 'かやぶきのひゃくしょうやの', base: '茅葺き', pos: 'noun', meaning: '茅草屋顶农舍的' },
          { surface: '障子の蔭に、', reading: 'しょうじのかげに、', base: '障子', pos: 'noun', meaning: '在和纸拉门的阴影后，' },
          { surface: '今では時代おくれのした', reading: 'いまではじだいおくれのした', base: '時代遅れ', pos: 'noun', meaning: '如今已显得过时的', jlpt: 'N2' },
          { surface: 'あの浅いシェードを附けた', reading: 'あのあさいしぇーどをつけた', base: '浅い', pos: 'adj-i', meaning: '装着浅口乳白灯罩的' },
          { surface: '電球が', reading: 'でんきゅうが', base: '電球', pos: 'noun', meaning: '电灯泡' },
          { surface: 'ぽつんと', reading: 'ぽつんと', base: 'ぽつんと', pos: 'adverb', meaning: '孤零零一点(拟态词)', jlpt: 'N1' },
          { surface: '燈っているのを見ると、', reading: 'ともっているのをみると、', base: '灯る', pos: 'verb', meaning: '看见静静亮着的光景，', jlpt: 'N1' },
          { surface: '風流にさえ思えるのである。', reading: 'ふうりゅうにさえおもえるのである。', base: '風流', pos: 'adj-na', meaning: '甚至觉得极富风雅韵味。', jlpt: 'N1' },
        ],
        annotations: [
          { term: 'ぽつんと灯る', reading: 'ぽつんとともる', kind: '語彙', note: '「ぽつんと」精准勾勒出辽阔暮色中孤立而温润的一点微光，是日式“余白美学”的绝佳副词。' },
          { term: '〜にさえ思える', kind: '文法', note: '「さえ（甚至连…都）」+ 自发可能态「思える（自然而然让人觉得）」，流露随笔特有的含蓄克制。' },
        ],
      },
    ],
  },

  // 9. 坂口安吾『桜の森の満開の下』 — Verbatim Aozora Bunko ([高])
  {
    id: 'aozora-sakuranomori',
    collection: 'aozora-masterpiece',
    collectionLabelJa: '妖美散文・無頼派',
    collectionLabelZh: '夜樱奇谭 · 坂口安吾',
    titleJa: '桜の森の満開の下',
    titleZh: '盛开的樱花林下',
    authorJa: '坂口安吾',
    authorYears: '1906–1955',
    jlpt: 'N1',
    difficultyTag: '[高]',
    sourceNote: '青空文庫 底本原文（公有领域）',
    sourceUrl: 'https://www.aozora.gr.jp/cards/001095/card42618.html',
    image: '/images/lit-sakuranomori.jpg',
    artworkCredit: '歌川豊国《樱风图》 · 克利夫兰艺术博物馆 CC0 馆藏',
    supportsVertical: true,
    readMinutes: 4,
    curatorIntroZh:
      '颠覆一切甜腻赏花印象的奇崛名篇。安吾用口语「です・ます」讲出令人背脊发凉的绝美真相——“当樱花盛开之林抽去人声，剩下的唯有令人发狂的空虚与幽美”。',
    paragraphs: [
      {
        translationZh: '一到樱花盛开，人们便拎着酒、吃着团子在花下漫步，欢呼着绝景、春光烂漫而喧闹欣喜——其实那都是谎言。若将人影从盛开的樱花林下悉数抽离，留下的只是令人毛骨悚然的景致。',
        tokens: [
          { surface: '桜の花が咲くと', reading: 'さくらのはながさくと', base: '咲く', pos: 'verb', meaning: '一到樱花绽放' },
          { surface: '人々は酒をぶらさげたり', reading: 'ひとびとはさけをぶらさげたり', base: 'ぶら下げる', pos: 'verb', meaning: '人们拎着酒瓶啦' },
          { surface: '団子をたべて', reading: 'だんごをたべて', base: '団子', pos: 'noun', meaning: '吃着团子' },
          { surface: '絶景だの春ランマンだのと', reading: 'ぜっけいだのはるらんまんだのと', base: 'だの', pos: 'particle', meaning: '说着什么绝景啊春光烂漫啊', jlpt: 'N1' },
          { surface: '浮かれて陽気になりますが、', reading: 'うかれてようきになりますが、', base: '浮かれる', pos: 'verb', meaning: '兴高采烈忘乎所以，然而', jlpt: 'N1' },
          { surface: 'これは嘘です。', reading: 'これはうそです。', base: '嘘', pos: 'noun', meaning: '这其实是谎言。' },
          { surface: '桜の花の下から', reading: 'さくらのはなのしたから', base: '桜', pos: 'noun', meaning: '从樱花树下' },
          { surface: '人間を取り去ると', reading: 'にんげんをとりさると', base: '取り去る', pos: 'verb', meaning: '一旦将人影尽数抽离', jlpt: 'N1' },
          { surface: '怖ろしい景色になります', reading: 'おそろしいけしきになります', base: '恐ろしい', pos: 'adj-i', meaning: '便会化作令人胆寒的景象', jlpt: 'N3' },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
        ],
        annotations: [
          { term: '〜だの〜だの', kind: '文法', note: 'N1/N2 列举助词，带有轻蔑、不以为然的戏谑口吻。' },
          { term: '浮かれる', reading: 'うかれる', kind: '語彙', note: '形容因节日或美酒而轻飘飘、忘乎所以的状态。' },
        ],
      },
    ],
  },

  // 10. 清少納言『枕草子』第一段 — Classical Public Domain ([古典])
  {
    id: 'classical-makura',
    collection: 'classical',
    collectionLabelJa: '古典原典・平安随筆',
    collectionLabelZh: '古典美学之巅 · 枕草子',
    titleJa: '枕草子（第一段「春はあけぼの」）',
    titleZh: '枕草子 · 春曙四季名篇',
    authorJa: '清少納言',
    authorYears: '平安中期（约公元1000年）',
    jlpt: 'N1',
    difficultyTag: '[高]',
    sourceNote: '古典原文（公有领域 · 附现代日语对照与古语批注）',
    sourceUrl: 'https://clrd.ninjal.ac.jp/chj/',
    image: '/images/lit-makura.jpg',
    artworkCredit: '酒井抱一《桐菊流水图屏风》 · 克利夫兰艺术博物馆 CC0 馆藏',
    supportsVertical: true,
    readMinutes: 4,
    curatorIntroZh:
      '千年以来塑造日本人四季审美的第一段文字。四节体言止与感官白描，短至数十字却气象万千。开启旁注与现代日语对译，即刻轻松跨越千年古文门槛。',
    paragraphs: [
      {
        modernJa: '春は夜明けがいい。だんだん白んでゆく山の輪郭が少し明るくなって、紫がかった雲が細くたなびいている様子が美しい。',
        translationZh: '春天最美在破晓。渐渐泛白的山际微露曙光，泛紫的云彩细细地横曳天边。',
        tokens: [
          { surface: '春は', reading: 'はるは', base: '春', pos: 'noun', meaning: '春天最美的是' },
          { surface: 'あけぼの', reading: 'あけぼの', base: '曙', pos: 'noun', meaning: '破晓/黎明(体言止)', pitch: { pattern: 0, type: 'heiban', morae: ['あ', 'け', 'ぼ', 'の'] } },
          { surface: '。', reading: '。', base: '。', pos: 'punct', meaning: '' },
          { surface: 'やうやう', reading: 'ようよう', base: '漸う', pos: 'adverb', meaning: '渐渐地(历史假名遣)' },
          { surface: '白くなりゆく', reading: 'しろくなりゆく', base: 'なりゆく', pos: 'verb', meaning: '渐渐泛白' },
          { surface: '山ぎは', reading: 'やまぎわ', base: '山際', pos: 'noun', meaning: '山峦与天空交界处' },
          { surface: 'すこしあかりて、', reading: 'すこしあかりて、', base: '明かる', pos: 'verb', meaning: '微微发亮，' },
          { surface: '紫だちたる', reading: 'むらさきだちたる', base: '紫立つ', pos: 'verb', meaning: '染上淡紫色的' },
          { surface: '雲の細くたなびきたる。', reading: 'くものほそくたなびきたる。', base: 'たなびく', pos: 'verb', meaning: '云彩细细横曳天际。' },
        ],
        annotations: [
          { term: 'やうやう → ようよう', kind: '古典語', note: '历史假名遣：平安写作「やうやう」，朗读时读作现代长音「ようよう（渐渐）」。' },
          { term: '山ぎは（山際）', kind: '古典語', note: '不是山脚，而是“山峰轮廓紧贴着天空的那一线天际”！' },
          { term: 'たなびきたる（連体形止め）', kind: '修辞・美学', note: '句尾不写「をかし（真美）」，而是用连体形「たる」戛然而止，留下无穷余韵。' },
        ],
      },
      {
        modernJa: '夏は夜がいい。月の出ている頃は言うまでもなく、闇夜もまた、蛍が多く飛び交っているのが美しい。',
        translationZh: '夏天最美在夜晚。有明月的时候自不必说，便是漆黑无月之夜，无数萤火虫翩然飞舞，亦动人至极。',
        tokens: [
          { surface: '夏は夜。', reading: 'なつはよる。', base: '夜', pos: 'noun', meaning: '夏天最美在夜晚。' },
          { surface: '月のころは', reading: 'つきのころは', base: '月', pos: 'noun', meaning: '有月的时节' },
          { surface: 'さらなり', reading: 'さらなり', base: '更なり', pos: 'expr', meaning: '自不必说/理所当然' },
          { surface: '、', reading: '、', base: '、', pos: 'punct', meaning: '' },
          { surface: '闇もなほ、', reading: 'やみもなお、', base: '闇', pos: 'noun', meaning: '纵使无月暗夜亦然，' },
          { surface: '蛍の多く飛びちがひたる。', reading: 'ほたるのおおくとびちがいたる。', base: '飛び違う', pos: 'verb', meaning: '萤火虫纷纷交错飞舞的景致。' },
        ],
        annotations: [
          { term: 'さらなり（更なり）', kind: '古典語', note: '古文极高频词，意为「言うまでもない（不言而喻）」。' },
        ],
      },
    ],
  },

  // 11. 鴨長明『方丈記』冒頭 — Classical Public Domain ([古典])
  {
    id: 'classical-hojouki',
    collection: 'classical',
    collectionLabelJa: '古典原典・鎌倉随筆',
    collectionLabelZh: '无常美学 · 方丈记',
    titleJa: '方丈記（冒頭「ゆく河の流れ」）',
    titleZh: '方丈记 · 逝水与泡沫',
    authorJa: '鴨長明',
    authorYears: '1155–1216',
    jlpt: 'N1',
    difficultyTag: '[高]',
    sourceNote: '古典原文（公有领域 · 和汉混交文典范）',
    sourceUrl: 'https://www.aozora.gr.jp/',
    image: '/images/reading-game.jpg',
    artworkCredit: '暮色古神社水镜 · 定制意境画',
    supportsVertical: true,
    readMinutes: 3,
    curatorIntroZh:
      '日本三大随笔之一。以奔流不止的河水与生灭无常的水沫比喻人世与居所，对仗工整、读来如钟磬回响，是领略日本「無常観」的最佳起点。',
    paragraphs: [
      {
        modernJa: '流れてゆく川の流れは絶えることなく、しかもそこにある水は元の水ではない。淀みに浮かぶ泡は、消えてはまた生まれ、長く留まっているためしがない。',
        translationZh: '逝去的河水川流不息，却早已不是原来的水。浮在回水潭上的泡沫，时消时聚，从未长久停留。世间的人与居所，亦复如是。',
        tokens: [
          { surface: 'ゆく河の', reading: 'ゆくかわの', base: '行く', pos: 'verb', meaning: '流逝的河水的' },
          { surface: '流れは絶えずして、', reading: 'ながれはたえずして、', base: '絶える', pos: 'verb', meaning: '水流永不断绝，' },
          { surface: 'しかも', reading: 'しかも', base: 'しかも', pos: 'conj', meaning: '而且', jlpt: 'N3' },
          { surface: 'もとの水にあらず。', reading: 'もとのみずにあらず。', base: '非ず', pos: 'expr', meaning: '已非原本之水。' },
          { surface: 'よどみに浮かぶ', reading: 'よどみにうかぶ', base: '淀み', pos: 'noun', meaning: '浮在回水潭中的' },
          { surface: 'うたかたは、', reading: 'うたかたは、', base: '泡沫', pos: 'noun', meaning: '水沫/泡沫', pitch: { pattern: 0, type: 'heiban', morae: ['う', 'た', 'か', 'た'] } },
          { surface: 'かつ消えかつ結びて、', reading: 'かつきえかつむすびて、', base: 'かつ', pos: 'adverb', meaning: '一面消散一面凝聚，' },
          { surface: '久しくとどまりたる', reading: 'ひさしくとどまりたる', base: '留まる', pos: 'verb', meaning: '长久停留的' },
          { surface: 'ためしなし。', reading: 'ためしなし。', base: '例', pos: 'noun', meaning: '从未有过先例。' },
          { surface: '世の中にある人と栖と、', reading: 'よのなかにあるひととすみかと、', base: '栖', pos: 'noun', meaning: '这世上的人与居所，' },
          { surface: 'またかくのごとし。', reading: 'またかくのごとし。', base: '斯くの如し', pos: 'expr', meaning: '也正是如此。' },
        ],
        annotations: [
          { term: 'うたかた（泡沫）', reading: 'うたかた', kind: '古典語', note: '现代日本歌词（如 YOASOBI、米津玄师）中仍高频出现的古典雅词，喻指转瞬即逝的梦与泡沫。' },
          { term: 'かつ〜かつ〜', kind: '古典語', note: '表两个相反动作同时并进：“一边消散，一边又重新生成”。' },
        ],
      },
    ],
  },

  // 12. Z世代潮流文化读本 — Original Study Essay on Contemporary Japanese Z-Gen Culture ([初-中])
  {
    id: 'zgen-oshikatsu-jisho',
    collection: 'zgen-modern',
    collectionLabelJa: 'Z世代カルチャー・現代語感',
    collectionLabelZh: 'Z世代潮流语料 · 当代口语与词典匠心',
    titleJa: '「推し」と「エモい」の向こう側——Z世代の言葉と、辞書を編む心',
    titleZh: '在「推し」与「エモい」的彼岸——Z世代语感与编纂词典之心',
    authorJa: '書院編集部 現代語コーパス',
    authorYears: '2026 現代日本語',
    jlpt: 'N3',
    difficultyTag: '[初-中]',
    sourceNote: '呼应《推し、燃ゆ》《舟を編む》《葬送のフリーレン》等书单议题原创精编',
    image: '/images/zgen-bookstore.jpg',
    artworkCredit: '东京下北泽独立书店与黑胶角 · 定制杂志摄影',
    supportsVertical: false,
    readMinutes: 4,
    curatorIntroZh:
      '结合书单里的 Z 世代潮流现象与学习贴士：带你一次掌握当代日本年轻人最常用的「推し」「尊い」「エモい」「言語化」以及漫画中的「役割語」陷阱，既接地气又不失语学深度。',
    paragraphs: [
      {
        registerNote: '现代杂志轻文艺文体 · 高频 Z 世代词汇实景运用',
        translationZh: '最近在东京独立书店的文库专架前，经常听见年轻人脱口而出“这句台词太戳心（エモい）了”“我的本命（推し）实在太神圣（尊い）了”。看似随性的网络流行语背后，其实藏着难以用旧词精准传达的细腻情绪。',
        tokens: [
          { surface: '最近、東京の', reading: 'さいきん、とうきょうの', base: '最近', pos: 'noun', meaning: '最近在东京的' },
          { surface: '独立系書店', reading: 'どくりつけいしょてん', base: '独立系書店', pos: 'noun', meaning: '独立书店' },
          { surface: 'で、若い読者が', reading: 'で、わかいどくしゃが', base: '読者', pos: 'noun', meaning: '年轻读者们' },
          { surface: '「このセリフ、', reading: '「このせりふ、', base: '台詞', pos: 'noun', meaning: '这句台词' },
          { surface: 'エモい', reading: 'えもい', base: 'エモい', pos: 'adj-i', meaning: '充满怀旧感触/令人动容(Z世代)', pitch: { pattern: 2, type: 'nakadaka', morae: ['え', 'も', 'い'] } },
          { surface: 'ね」「', reading: 'ね」「', base: 'ね', pos: 'particle', meaning: '呢' },
          { surface: '推し', reading: 'おし', base: '推し', pos: 'noun', meaning: '本命/倾心推崇的人或作品', pitch: { pattern: 0, type: 'heiban', morae: ['お', 'し'] } },
          { surface: 'が', reading: 'が', base: 'が', pos: 'particle', meaning: '主格' },
          { surface: '尊すぎる', reading: 'とうとすぎる', base: '尊い', pos: 'adj-i', meaning: '美好到令人敬畏(〜すぎる)', conjugationChain: [{ part: '尊', role: 'い形語幹', detail: '尊い(とうとい)' }, { part: 'すぎる', role: '過度接尾', detail: '过于…' }] },
          { surface: '」と語り合うのをよく耳にする。', reading: '」とかたりあうのをよくみみにする。', base: '耳にする', pos: 'verb', meaning: '常听见这样畅谈。' },
        ],
        annotations: [
          { term: '推し（おし）', kind: 'Z世代語感', note: '源自「推す（推荐）」，现已是宇佐见凛芥川奖名作《推し、燃ゆ》的核心词，从偶像延伸到动漫角色、作家甚至某家咖啡店！' },
          { term: 'エモい', kind: 'Z世代語感', note: '源自 English "emotional"，按い形容词活用（エモかった / エモすぎる），专指“夹杂怀旧、些许忧伤与悸动的美感”，与古典「あはれ」异曲同工！' },
          { term: '尊い（とうとい）', kind: 'Z世代語感', note: '本义是庄严高贵，Z世代用来赞叹喜欢到让人只想双手合十膜拜的极致美好。' },
        ],
      },
      {
        registerNote: '学习者避坑指南 · 辨析「役割語（角色语言）」',
        translationZh: '在漫画与轻小说里，常见大小姐腔「〜ですわ」或武士腔「拙者・〜でござる」等“角色语言（役割語）”。读懂它们能让你十倍享受作品，但日常开口时，仍要懂得切回自然的标准口语，把微妙感受慢慢“语言化（言語化）”。',
        tokens: [
          { surface: '漫画やライトノベルには、', reading: 'まんがやらいとのべるには、', base: '漫画', pos: 'noun', meaning: '在漫画与轻小说中，' },
          { surface: '「〜ですわ」のような', reading: '「〜ですわ」のような', base: 'ような', pos: 'expr', meaning: '像「〜ですわ」那样的' },
          { surface: '役割語', reading: 'やくわりご', base: '役割語', pos: 'noun', meaning: '角色语言(金水敏提出)', pitch: { pattern: 4, type: 'nakadaka', morae: ['や', 'く', 'わ', 'り', 'ご'] } },
          { surface: 'があふれている。', reading: 'があふれている。', base: '溢れる', pos: 'verb', meaning: '随处可见。' },
          { surface: '作品を楽しむときは大いに味わい、', reading: 'さくひんをたのしむときはおおいにあじわい、', base: '味わう', pos: 'verb', meaning: '欣赏作品时尽情品味，', jlpt: 'N3' },
          { surface: '日常会話では自然な言葉で自分の気持ちを', reading: 'にちじょうかいわではしぜんなことばでじぶんのきもちを', base: '気持ち', pos: 'noun', meaning: '而在日常会话中用自然的语言将自己的感受' },
          { surface: '言語化', reading: 'げんごか', base: '言語化', pos: 'noun', meaning: '语言化/精准表达(当代高频)', jlpt: 'N1', pitch: { pattern: 0, type: 'heiban', morae: ['げ', 'ん', 'ご', 'か'] } },
          { surface: 'できるようになれば、', reading: 'できるようになれば、', base: 'なる', pos: 'verb', meaning: '一旦变得能够做到的话，' },
          { surface: '日本語の世界は一気に広がる。', reading: 'にほんごのせかいはいっきにひろがる。', base: '広がる', pos: 'verb', meaning: '日语的世界便会瞬间豁然开朗。' },
        ],
        annotations: [
          { term: '役割語（やくわりご）', kind: 'Z世代語感', note: '大阪大学金水敏教授提出的著名语言学概念：一听「〜じゃ」「〜だわ」「〜アル」就能瞬间识别角色身份的虚构语体，欣赏即可切勿误用于真实职场。' },
          { term: '言語化（げんごか）', kind: '語彙', note: '近年日本书店畅销书和职场极高频词：“把模糊的直觉转化为清晰文字的能力”。' },
        ],
      },
    ],
  },
];
