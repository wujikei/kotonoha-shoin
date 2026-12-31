/**
 * Complete Curated Booklist & Legal Free Reading Channels Library
 * Synthesized directly from the user's two booklists:
 *   1. 日本文学典藏书单（原文版）与免费阅读・下载渠道
 *   2. Z世代潮流文化读本 ＆ 日语初学者语料书单
 */

export interface BooklistEntry {
  id: string;
  titleJa: string;
  authorJa: string;
  eraOrGenre: string;
  category: 'classical' | 'modern-lit' | 'style-masterpiece' | 'zgen-novel' | 'manga' | 'beginner';
  difficulty: '[初]' | '[初-中]' | '[中]' | '[中-高]' | '[高]';
  editions?: [title:string, url:string][];
  noteZh: string;
  starred?: boolean;
  inAppWorkId?: string;
}

export interface OfficialChannel {
  id: string;
  name: string;
  url: string;
  category: '青空与古典' | '官方入门语料' | '漫画与网文' | '学术语料库';
  descZh: string;
  recommended?: boolean;
}

export const CURATED_BOOKLIST: BooklistEntry[] = [
  // Beginner & Aozora Entry
  {
    id: 'bk-tebukuro', titleJa: '手袋を買いに / ごんぎつね', authorJa: '新美南吉', eraOrGenre: '初阶童话',
    category: 'beginner', difficulty: '[初]',
    noteZh: '两篇都写狐狸。先听小狐狸学着向人买东西，再看阿权怎样不说话就送出了礼物。', starred: true, inAppWorkId: 'aozora-tebukuro',
  },
  {
    id: 'bk-kumonoito', titleJa: '蜘蛛の糸 / 杜子春 / 蜜柑', authorJa: '芥川龍之介', eraOrGenre: '近代短篇',
    category: 'beginner', difficulty: '[初-中]',
    noteZh: '《蜘蛛の糸》里的佛祖和犍陀多，为什么一个总跟着敬语，一个却没有？比较叙述者怎样称呼他们。', starred: true, inAppWorkId: 'aozora-kumonoito',
  },
  {
    id: 'bk-ginga', titleJa: '銀河鉄道の夜 / 注文の多い料理店', authorJa: '宮沢賢治', eraOrGenre: '幻想文学',
    category: 'beginner', difficulty: '[初-中]',
    noteZh: '把窗、车票、站名记在同一页。《銀河鉄道の夜》每到一站，先读对话，再读窗外的长句。', starred: true, inAppWorkId: 'aozora-gingatetsudou',
  },
  {
    id: 'bk-merosu', titleJa: '走れメロス / 人間失格', authorJa: '太宰治', eraOrGenre: '近代名作',
    category: 'modern-lit', difficulty: '[中]',
    noteZh: '《走れメロス》的动词很密。读到行动突然慢下来的地方，找出是哪一句让他停住了。', starred: true, inAppWorkId: 'aozora-merosu',
  },
  {
    id: 'bk-yotsuba', titleJa: 'よつばと！ / ちいかわ', authorJa: 'あずまきよひこ / ナガノ', eraOrGenre: '入门日常漫画',
    category: 'beginner', difficulty: '[初]',
    editions: [
      ['よつばと！ · KADOKAWA', 'https://store.kadokawa.co.jp/shop/series/seriesM763'],
      ['ちいかわ · 講談社', 'https://morning.kodansha.co.jp/c/chiikawa.html'],
    ],
    noteZh: '先遮住对白，看动作猜一句，再核对气泡。遇到孩子说的不规则口语，和大人接下来的复述对照。', starred: true,
  },
  // Literary Style Masterpieces
  {
    id: 'bk-kusamakura', titleJa: '草枕 / こころ / 吾輩は猫である', authorJa: '夏目漱石', eraOrGenre: '明治文学',
    category: 'modern-lit', difficulty: '[中-高]',
    noteZh: '《草枕》的叙述者在谈论艺术，《こころ》里的「私」在回忆一位先生。试读两篇开头，听语气如何变化。', starred: true, inAppWorkId: 'aozora-kusamakura',
  },
  {
    id: 'bk-sangetsuki', titleJa: '山月記・李陵・名人伝', authorJa: '中島敦', eraOrGenre: '文体极致',
    category: 'style-masterpiece', difficulty: '[高]',
    noteZh: '中文读者容易从字面猜懂大意。第二遍只看句尾，分清事实、推测与人物的自问。', starred: true, inAppWorkId: 'aozora-sangetsuki',
  },
  {
    id: 'bk-lemon', titleJa: '檸檬・桜の樹の下には', authorJa: '梶井基次郎', eraOrGenre: '五感散文',
    category: 'style-masterpiece', difficulty: '[高]',
    noteZh: '从《檸檬》挑一组触感词，试着用它们描写另一种水果，再看哪些搭配还自然。', starred: true, inAppWorkId: 'aozora-lemon',
  },
  {
    id: 'bk-inyei', titleJa: '陰翳礼讃・細雪・文章読本', authorJa: '谷崎潤一郎', eraOrGenre: '日本美学论著',
    category: 'style-masterpiece', difficulty: '[高]',
    noteZh: '把《陰翳礼讃》的明暗描写和《細雪》的人物描写放在一起读。《文章読本》可翻看初版年代的原排版。', starred: true, inAppWorkId: 'aozora-inyei',
  },
  {
    id: 'bk-sakura', titleJa: '桜の森の満開の下', authorJa: '坂口安吾', eraOrGenre: '无赖派奇谭',
    category: 'style-masterpiece', difficulty: '[高]',
    noteZh: '追踪「森」从远景变成身边之物的过程。想一想，害怕的究竟是谁。', inAppWorkId: 'aozora-sakuranomori',
  },
  // Classical Canon
  {
    id: 'bk-makura', titleJa: '枕草子', authorJa: '清少納言', eraOrGenre: '平安随笔',
    category: 'classical', difficulty: '[高]',
    noteZh: '按春、夏、秋、冬各选一句。精读有现代日语对照，先把历史假名和今天的读音连起来。', starred: true, inAppWorkId: 'classical-makura',
  },
  {
    id: 'bk-hojouki', titleJa: '方丈記 / 徒然草 / 平家物語', authorJa: '鴨長明・兼好法師・作者未詳', eraOrGenre: '镰仓古典',
    category: 'classical', difficulty: '[高]',
    noteZh: '《方丈記》可以先读现代日语译文，再回到开头的古典原文。《徒然草》收录的是佐藤春夫译本。', inAppWorkId: 'classical-hojouki',
  },
  {
    id: 'bk-genji', titleJa: '源氏物語（＋漫画《あさきゆめみし》对照）', authorJa: '紫式部 / 大和和紀', eraOrGenre: '平安物语',
    category: 'classical', difficulty: '[高]',
    editions: [
      ['あさきゆめみし · 漫画试读', 'https://comic-days.com/episode/3269632237274797000'],
    ],
    noteZh: '书架收录与谢野晶子的日语译本。人物称谓多，先用漫画认出关系，再回到「桐壺」读叙述。', starred: true,
  },
  // Z-Gen Light Novels, Literary & Manga
  {
    id: 'bk-oshi', titleJa: '推し、燃ゆ', authorJa: '宇佐見りん', eraOrGenre: '芥川奖 · Z世代文艺',
    category: 'zgen-novel', difficulty: '[中]',
    editions: [
      ['推し、燃ゆ · 河出書房新社', 'https://www.kawade.co.jp/np/isbn/9784309029160/'],
    ],
    noteZh: '读之前先分清「推す」「推し」「推し活」。站内语感专题另写了例句，不是小说原文。', starred: true, inAppWorkId: 'zgen-oshikatsu-jisho',
  },
  {
    id: 'bk-fune', titleJa: '舟を編む / コンビニ人間', authorJa: '三浦しをん / 村田沙耶香', eraOrGenre: '当代人气文艺',
    category: 'zgen-novel', difficulty: '[中]',
    editions: [
      ['舟を編む · 光文社', 'https://books.kobunsha.com/book/b10127143.html'],
      ['コンビニ人間 · 文藝春秋', 'https://books.bunshun.jp/ud/book/num/9784167911300'],
    ],
    noteZh: '读《舟を編む》时试着自己下定义，再读《コンビニ人間》，听店里的固定话术怎样进入日常生活。', starred: true,
  },
  {
    id: 'bk-honzuki', titleJa: '本好きの下剋上 / 薬屋のひとりごと', authorJa: '香月美夜 / 日向夏', eraOrGenre: '轻小说 Web版',
    category: 'zgen-novel', difficulty: '[中]',
    editions: [
      ['本好きの下剋上 · 作者连载', 'https://ncode.syosetu.com/n4830bu/'],
      ['薬屋のひとりごと · 作者连载', 'https://ncode.syosetu.com/n9636x/'],
    ],
    noteZh: '作者公开的网络连载与单行本可能不同。初读时先记人物称呼和职业，暂时放过不影响情节的专有名词。', starred: true,
  },
  {
    id: 'bk-thanatos', titleJa: 'タナトスの誘惑（YOASOBI「夜に駆ける」原作）', authorJa: '星野舞夜', eraOrGenre: 'Z世代超短篇',
    category: 'zgen-novel', difficulty: '[初]',
    editions: [
      ['タナトスの誘惑 · 原作', 'https://monogatary.com/story/33826'],
    ],
    noteZh: '篇幅很短。读到结尾再回看开头，看看对话里没有说出的主语和你猜的是不是同一个人。',
  },
  {
    id: 'bk-frieren', titleJa: '葬送のフリーレン / SPY×FAMILY', authorJa: '山田鐘人・アベツカサ / 遠藤達哉', eraOrGenre: '现象级漫画',
    category: 'manga', difficulty: '[初-中]',
    editions: [
      ['葬送のフリーレン · 小学館试读', 'https://e-comi.shogakukan.co.jp/books/098501800000d0000000'],
      ['SPY×FAMILY · 少年ジャンプ＋', 'https://shonenjumpplus.com/episode/10834108156648240735'],
    ],
    noteZh: '留意芙莉莲谈时间的方式，再听《SPY×FAMILY》一家人各自说话时的句尾。链接指向出版社试读或连载。', starred: true,
  },
  {
    id: 'bk-monogatari', titleJa: '〈物語〉シリーズ / 俺ガイル', authorJa: '西尾維新 / 渡航', eraOrGenre: '高阶轻小说',
    category: 'zgen-novel', difficulty: '[高]',
    editions: [
      ['化物語（上） · 講談社', 'https://www.kodansha.co.jp/book/products/0000208722'],
      ['俺ガイル · 小学館试读', 'https://e-comi.shogakukan.co.jp/books/094512620000d0000000'],
    ],
    noteZh: '把吐槽里省去的主语补回来，试着用普通敬体改写一遍，再看原来的笑点还在不在。',
  },
];

export const OFFICIAL_CHANNELS: OfficialChannel[] = [
  { id: 'ch-aozora', name: '青空文庫 (Aozora Bunko)', url: 'https://www.aozora.gr.jp/', category: '青空与古典', descZh: '按作家与作品名查找日文底本、注音和录入说明。', recommended: true },
  { id: 'ch-nhk', name: 'NHK NEWS WEB EASY', url: 'https://www3.nhk.or.jp/news/easy/', category: '官方入门语料', descZh: '用简明日语读日本新闻。先读标题，再从正文中找出时间、地点和人物。', recommended: true },
  { id: 'ch-irodori', name: 'いろどり 生活の日本語 (日本国际交流基金)', url: 'https://www.irodori.jpf.go.jp/', category: '官方入门语料', descZh: '从自我介绍、工作到出行，按情境选择教材和配套音频。', recommended: true },
  { id: 'ch-tadoku', name: 'NPO多言語多読 免费分级读物', url: 'https://tadoku.org/japanese/free-books/', category: '官方入门语料', descZh: '按难度选配图小故事，试着不查词典读完第一页。', recommended: true },
  { id: 'ch-jump', name: '少年ジャンプ＋ (集英社官方)', url: 'https://shonenjumpplus.com/', category: '漫画与网文', descZh: '在漫画对白里对照口语省略与句尾，开放章节随连载调整。' },
  { id: 'ch-syosetu', name: '小説家になろう', url: 'https://syosetu.com/', category: '漫画与网文', descZh: '在作者连载页按章节阅读小说网络版，可按题材查找其他作品。' },
  { id: 'ch-chj', name: '日本語歴史コーパス CHJ (国立国語研究所)', url: 'https://clrd.ninjal.ac.jp/chj/', category: '学术语料库', descZh: '上代至近代带学术词性标注的权威古典语料库（源氏/枕草子/方丈记）。', recommended: true },
  { id: 'ch-ninjal', name: 'NINJAL-LWP for BCCWJ 搭配检索', url: 'https://nlb.ninjal.ac.jp/', category: '学术语料库', descZh: '查询现代日语动词与名词的实际搭配，对照前后语境。', recommended: true },
];

export const FIVE_STAGE_ROADMAP = [
  { stage: '第一阶段 [初]', items: 'NHK NEWS WEB EASY ＋ いろどり ＋ 多读分级 ＋ よつばと！/ ちいかわ ＋ 新美南吉《手袋を買いに》' },
  { stage: '第二阶段 [初-中]', items: '葬送のフリーレン / SPY×FAMILY ＋ かがみの孤城 ＋ 芥川龍之介《蜘蛛の糸》・宮沢賢治《銀河鉄道の夜》' },
  { stage: '第三阶段 [中]', items: '氷菓 / 本好きの下剋上 ＋ 推し、燃ゆ / コンビニ人間 ＋ 舟を編む ＋ 太宰治《走れメロス》' },
  { stage: '第四阶段 [中-高]', items: 'ビブリア古書堂 / 文学少女（桥梁） → 夏目漱石《草枕》・中島敦《山月記》・梶井基次郎《檸檬》・谷崎潤一郎《陰翳礼讃》' },
  { stage: '第五阶段 [高]', items: '〈物語〉シリーズ（语言游戏极致） ＋ あさきゆめみし → 枕草子・方丈記・源氏物語 古典原文' },
];
