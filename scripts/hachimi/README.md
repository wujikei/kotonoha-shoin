# 日语示范录音 · 制作室

**学习或恢复网站不需要装模型**。克隆主仓库后，按[恢复说明](../../README.md#从仓库恢复)取回发行时的原件。只还原录音可执行 `npm run restore -- voice`，需要的分卷按 `media-lock.json` 中已经发布的键追加，例如 `npm run restore -- voice dict-n tales-first`。识别依据是 `media-lock.json` 里的 SHA-256，不是文件日期；网页和手机只播放成品。下面是修改课程、增加词条或重新配音的流程，不是播放器的依赖。

## 参考与工作目录

- 音色：B 站「Gemini哈基米在运营喵」发布的 [HachiMic](https://github.com/Hajimi0721owo/HachiMic/tree/a94a86daede3f6c75086a75ed7f744fb7e78aa3a)，[素材使用说明](../../public/reading-voice/HachiMic-voice.md)。以预设的干声和逐字稿建立说话人条件。日语开头两句由同一预设合成，见 [opener](opener)。不需要下载视频。
- 录音：本地 [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) Base，日语模式。主课、伴读及部分复录用 1.7B，词典初录用 0.6B。HachiMic 的 CUDA predictor 配合本目录的批量解码，另可用作者的 [Windows 加速包](https://github.com/Hajimi0721owo/qwen3-tts-turbo)做单条试听。不是运行中向另一个进程逐条请求语音。
- 校读：[日语假名与音素双路识别](https://github.com/nyosegawa/hiragana-asr/tree/f78b27c)、[校读权重](https://huggingface.co/sakasegawa/japanese-wav2vec2-large-hiragana-ctc/tree/d30d246cd24a225821d03d183de7bb2e769e18df)。假名分支检查内容，音素分支对齐时间；短词上这两项都会出错。分数只用来筛选复听名单，不是学习者的分数。
- 实测环境：Windows、Python 3.12、CUDA、8 GB 显存。独立环境中用 torch / torchaudio 2.10.0+cu128、qwen-tts 0.1.1、transformers 4.57.3、accelerate 1.12.0、numpy 2.2.6、scipy 1.15.3、soundfile 0.14.0、safetensors 0.8.0。前端使用 Node 24。用 HachiMic 的环境时也需安装它的 Python 依赖。
- 在仓库外或 `.work` 里建工作目录，以下例子用 `.work/studio`。将 `scripts/hachimi` 的 Python、JSON 和 `opener/` 复制到该目录；所有生成命令在这个目录执行。保持发行原件与试录分开。缓存、签名材料、个人录音都不提交。

所需输入相对该目录摆放：

| 路径 | 来源 |
| --- | --- |
| `HachiMic/` | 上述提交，含 `studio/cuda_predictor.py`、`presets/基米-miao.wav` 和同名 TXT |
| `Qwen3-TTS-12Hz-1.7B-Base/`、`Qwen3-TTS-12Hz-0.6B-Base/` | [1.7B](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base)、[0.6B](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-Base) 完整文件，包含 speech_tokenizer |
| `hira-tool/nyosegawa-hiragana-asr-f78b27c/` | 上述识别项目，目录下应能看到 `src/asr/model.py` |
| `kana.pt` | 上述模型仓 `best-medium-ep5-inference.pt`，SHA-256 `1c8d97f2c01560da21df4095cea800f0b6f12dd1269c8e2233e6db659b502e14` |
| `asr-config.json` | [reazon-research/japanese-wav2vec2-large 的 config.json](https://huggingface.co/reazon-research/japanese-wav2vec2-large/blob/main/config.json)，SHA-256 `d629fa61c03867a32667073d781b6ef1cd3fb08afe667affdfa8fc92ed330792` |

## 课程、地图、场景与全书

从**仓库根目录**执行 `node scripts/list-voices.cjs --graded`，汇总每个真实播放入口，生成 `.work/vox/plan.json` 和 `cues.json`。检查 `readings.json` 指定的实际发音；例如助词的 は 不能一律当作假名单独朗读。可在 `scripts/pronunciations.json` 改写给模型的字面提示，不改页面上的日文。回到**工作目录**执行：

```sh
python planning.py --work ../vox
python speak.py short-hira.json first --offline --size 1.7B --batch 7 --decode 4 --capacity 202 --ref opener/20 --speaker HachiMic/presets/基米-miao --temp 0.78
python speak.py phrase-hira.json first --offline --size 1.7B --batch 6 --decode 3 --capacity 285 --ref opener/20 --speaker HachiMic/presets/基米-miao --temp 0.78
python speak.py scene-hira.json first --offline --size 1.7B --batch 4 --decode 2 --capacity 430 --ref opener/20 --speaker HachiMic/presets/基米-miao --temp 0.78
python speak.py story-hira.json first --offline --size 1.7B --batch 2 --decode 1 --capacity 660 --ref opener/20 --speaker HachiMic/presets/基米-miao --temp 0.78
python listen.py first
python judge.py first
python samevoice.py first
python choose.py --takes first --retake again --threshold 0.55 --mode alt
```

`planning.py` 以标点分段并写 `joins.json`。每次可用 `--limit 8` 小批试录。生成在一个批次完成后写入，已有文件会跳过，重录要用新的输出目录。可在输出目录放 `pause` 文件，让进程完成当前批次后退出。实际排期按字数和可用显存调整。不同批次、硬件和推理包的重新采样不保证与已发行的声音字节一致。

1. 把上述四条合成命令的输入依次换成 `again-short.json`、`again-phrase.json`、`again-scene.json`、`again-story.json`，输出换成 `second`、日语引导换成 `opener/19`。对 `second` 做同一轮校读，再运行 `python choose.py --takes first second`。可在后续各轮切换 `kata`、`quotes`、`guide`、`emphasis`，每次把已有候选一起交给选择器。每个试听目录都要有相应的 `ears` 文件。
2. 难读人名可用 `python direction.py` 生成 `directions.json`，合成到新目录后运行 `python direction.py --group 目录名`。单独一拍难以读准时，用 `python anchors.py あ い` 生成 `pairs.json`，录成新目录后用 `python anchors.py --split 目录名` 从上下文取出候选。核对长短、清浊、促音和音节起止。需要逐拍试听时，在工作目录用 `approved-kana.json`、`approved.json` 明确指定 `{"段落编号":"试听目录/段落编号.wav"}`；两份都可以省略，分别覆盖假名与普通片段。表内的「を」「ぢ」「づ」与其同音格用同一母带。
3. 最后运行 `python master.py --work ../vox`。没有缺项才会输出 `jobs.json` 和三套时间码。回到**仓库根目录**，运行 `python scripts/sync-voices.py`、`node scripts/verify-data.cjs` 和 `node scripts/media.mjs pack voice`。前者会把上一版移到 `.work/vox/retired`。独立试听页可用 `python scripts/hachimi/card.py 试听.html` 导出。

## 词典分卷

在工作目录运行 `python lexicon.py --root ../.. --output reference`。除了普通词条，还有汉字、熟语、日中辨析和例句；先去掉与主录音重复的读音。索引保留原词形，实际读法见 `particles.json` 和 `examples.json`。同形词不要只靠语音识别猜读法。

可用 PowerShell 7 执行 `./bind-shelves.ps1 -Groups n -Python ./env/Scripts/python.exe` 依次录制、校听并复录。`-Groups` 接受按所需顺序串联的卷号。若想暂停，在工作目录创建 `shelf.stop`，当前命令结束后退出；移走这个标记再用原参数继续。若变更了录制参数或日文台本，请用新目录，不能把旧录音当作新结果。

分步制作时，以「な行」的第一轮为例：

```sh
python speak.py reference/words-n-short.json shelfn --offline --size 0.6B --batch 40 --decode 5 --capacity 176 --ref opener/20 --speaker HachiMic/presets/基米-miao --temp 0.76
python speak.py reference/words-n-phrase.json shelfn --offline --size 0.6B --batch 26 --decode 4 --capacity 224 --ref opener/20 --speaker HachiMic/presets/基米-miao --temp 0.76
python speak.py reference/words-n-long.json shelfn --offline --size 0.6B --batch 16 --decode 2 --capacity 316 --ref opener/20 --speaker HachiMic/presets/基米-miao --temp 0.76
python listen.py --dictionary reference/items.json --speaker --batch 20 shelfn
python proof.py n shelfn --speaker --out encore-n --threshold 0.57 --variant kata
```

后续把 `words-n` 换成下表“输入”，将 `shelfn` 换成新目录并再次合成和校读，空分组可跳过。不要同时运行多轮 GPU 推理。最后一行的命令每次都更新 `reference/best-n.json`，分数越低越好。

| 输入 → 目录 | 修改 | 选片命令 |
| --- | --- | --- |
| encore-n → utan | 引导 19，温度 0.77 | `python proof.py n shelfn utan --speaker --out mirror-n --threshold 0.88 --variant context` |
| mirror-n → akin | 引导 20，温度 0.83 | `python proof.py n shelfn utan akin --speaker --out final-n --threshold 1.55 --variant head` |
| final-n → main | 1.7B、引导 20，温度 0.74，三个长度的 batch/decode/capacity 用 8/4/202、6/3/272、5/2/364 | `python proof.py n shelfn utan akin main --speaker` |

`--speaker` 在双路识别之外核对四段音色参考和有声部分的音高分布。它把可疑词重新放入候选队列，不给成品升降调，也不保证读音一定正确。优先复听 `best-卷号.json` 最后一栏非零、或第三栏明显偏高的条目；同音异义词、短促的拟声词、连读和助词尤其需要人工核对。

封装前用下面的顺序复核词首、词尾的孤立杂音。要保留原始录音、识别记录，使用未混入旧录音的 `quietn` 与 `ears/quietn`。若另作一版，使用新的录音目录和对应的识别缓存，不能把旧识别结果用于新声音。

```sh
python edges.py n
python listen.py --cpu --dictionary reference/items.json --batch 14 quietn
python edges.py n --compare
python edges.py n --apply
```

`--compare` 对照前后两路假名识别及目标对齐，`--apply` 只写入通过的候选。复听 `reference/edge-review-n.json` 和 `reference/isolated-n.json` 中明显断开的录音，尤其注意词尾轻读、促音、拟声词。若中间停顿破坏韵律，换用整词补录，不把中间两段拼起来。补录最终选择须和 `reference/best-n.json` 同步。

以あ行为例，可以再跑一轮整词补读。原来的多轮录音都保留；比较时排除空白、明显断音和退步的候选。人工复听后，把少数需要改选的「词条 ID → 已复核的录音目录名」写入本机的 `reference/approved-a.json`，再执行最后一行。不要用下一轮自动选择覆盖手工结果。

```sh
python whole.py a
python speak.py reference/whole-a.json itoa --ref opener/20 --speaker HachiMic/presets/基米-miao --size 0.6B --offline --batch 23 --decode 4 --temp 0.70 --seed 47 --capacity 325
python listen.py --dictionary reference/items.json --speaker --batch 17 itoa
python whole.py a --apply
python whole.py a --approve reference/approved-a
```

复听、补录后 `python bindery.py --root ../.. --bind n`。封卷按实际音频长度划分，不切开一个词，每个音频片段从完整 FLAC 文件头开始。封装后解码回 24 kHz、16 位单声道 PCM，对比所有采样值。制作其余各卷时分别用 a、k、s、t、h、m、r、x 代替 n；x 是例句。全部到齐后运行 `python bindery.py --root ../.. --index a k s t n h m r x`，逐条检查是否能落到一条已有录音。回到仓库根目录运行 `node scripts/media.mjs pack dict-a dict-k dict-s dict-t dict-n dict-h dict-m dict-r dict-x`，上传清单对应的新卷到 [media-v1](https://github.com/wujikei/kotonoha-shoin/releases/tag/media-v1)，并单独核对服务器上的大小和 SHA-256。媒体与清单应先于依赖它们的网页发布。

原卷已经上线时，可在 `--bind n` 后加 `--retakes reference/diff-n.json`（补录 ID 的 JSON 数组）。此时仅追加替换片段，旧版页面仍能按旧地址播放；必须保留原版 `reference/index-n.json` 和已发布的数据块。按上面的 `--index` 重建所有已完成卷的索引。

中文辨析例句另有一道核听。制作目录中 `python diction.py willow --plan xrnmakt` 从分卷挑出可能把「働く」「話す」的「は」当助词读、或原音与读稿出入大的片段。把 `reference/willow-head.json`、`reference/willow-clear.json` 分别交给 `speak.py` 录到 `willowhead`、`willowclear`，仍用基米参考音色。对两个目录跑 `listen.py --dictionary reference/items.json --speaker` 后用 `python diction.py willow --compare` 生成 `reference/willow-report.json`。这一步只提出候选，不覆盖已有版本。听完再按 `whole.py --approve` 的约定收录，不能把都读作「は」的音节机械地换成「わ」。

## 正文全本朗读

`recite.py` 在制作用环境里另用 `pyopenjtalk-plus==0.4.1.post11`。原文及注音以读者正在看的版本为准。讲解与朗读分开，例：底本把《ごん狐》末尾「前」标作「まい」，不把它自动改成日常会话的「まえ」。两处难读的停顿另录过较轻的版本；`opener/night` 和 `opener/village` 是同一音色第一遍录出的日文参考。原书选本、整理者和出处见各书的「版本与出处」。

制作目录准备好上面的模型后，以《ごん狐》为例：

```sh
python recite.py --root ../.. gon
python narrate.py fox gon
```

先对齐汉字、假名、底本注音，按换气划句。初录两遍，分别用带汉字的台本和标好助词的假名台本；候选不稳的句子再用大模型复录。读 `scripts/fox-review.json`，按表中地址复听，尤其检查人名、数字、语气词和转折。需要另选时，把键到录音目录名写在 `scripts/approved-gon.json`。同一轮可以在命令末尾增加其他书的编号；如果换引导录音或改提示词，换一个新的批次名，防止复用旧识别缓存。

```sh
# ffprobe 在 PATH 中；生成每页的 FLAC 定位表并逐样本比对解码结果。
python recital.py --root ../.. --volume first --takes fox-takes gon
```

制版前会核对台本。按全书页序写入原声，整页编码后解码逐样本比对，不改日文、原注或分段。发音表用毫秒记时间、UTF-16 偏移记正文，保留段首和句内两个尺度。换底本或换录音要重做时间表。回到仓库根目录，用 `node scripts/verify-data.cjs` 检查原文指纹、页数、段序与声道时钟；启动站点后运行 `python scripts/verify-recitals.py` 检查暂停、变速、重听、段落和翻页。先 `node scripts/media.mjs pack tales-first`，核对并发布成品，再发引用它的页面。手机基础版收录 first 卷，其他卷按需下载。

`folk` 卷是 `suzume hanasaki kachi rousoku agni hananoki lamp`。录制时用 `python narrate.py folk suzume hanasaki kachi rousoku agni hananoki lamp --polish` 追加两次疑难句试读。可用 `edges.py folk --story` 筛出带有孤立边音的候选；对 quietfolk 用 `listen.py --dictionary scripts/folk.json --batch 12 --cpu quietfolk` 重新听写，再用 `edges.py folk --story --apply`。只用通过复核的短片替换原选段。人工选段优先。制版选择 `--volume folk --takes folk-takes` 并附同一组书号。

可在站点上逐页检查：`python scripts/verify-recital-pages.py hanasaki hananoki agni`。用 `KOTO_URL` 指定含录音的站点，`--vertical` 改用竖排，`--limit 2` 每本检查两页。逐句跳至真实音频时钟，核对撇开注音的原字、可视区域、页码对应的唯一进度条与连续翻页。末句后至少有 330 毫秒静音，播放器依此避开浏览器在 FLAC 末帧的定位错误。

## 词树、进阶听读与情境接话

台本从界面使用的同一份带注音文本生成。在制作目录执行 `python studio.py scene --root ../..`，第二幕用 `sequel`（每条分支包含新开场、两组回应和回话）。语法、例词、短篇分别使用 `path`、`leaves`、`sketch`，惯用语用 `idiom`，双文对读用 `duet`，考前示范用 `exam`。`primer`、`briefing`、`prelude` 补先修词，跨课复用相同的读音。进阶增订分三个台本：`seminar` 是 N2、N1 的辨析与随堂练习，`counterpoint` 是整篇听读和双文对读，`advance` 是这批新课的先修词。可以先依次生成台本，再用 `python narrate.py cedar seminar counterpoint advance --polish` 批录、选版。遇到同字异读（如「あの短い間」）请按原稿的注音核听，不能用识别器的一轮分数代替。查生成的助词提示，再用与正文相同的引导音、识别与选版流程。词头和例句、提问和回答分别录制。指向同一行的两种情境故意使用同一次表演。确认后运行 `python studio.py scene --root ../.. --take 批次名`，选版表为 `scripts/批次名-takes.json`，个别人工选择在 `scripts/approved-scene.json`。发布成品存放在 `public/oral`，音量图从最终 FLAC 取样。

每次新增全书后，在工程根运行 `python scripts/weave.py`（制作时使用 SudachiPy 0.7.0 和 sudachidict_core 20261015）。脚本把原页、分句号和可以连线的词头写进 `public/weave`；配合 `src/data/weave.json` 同步提交。普通构建不依赖分词器、模型或私人录音。

## 入门词表的音拍

完成课程录音后，执行 `python wordbeats.py --root ../.. --cpu` 生成前十五课词表的 `wordCues.json` 和拼排练习的 `orderCues.json`。它对齐的是最终交付给读者的整词或整句 WAV。第 11 课的「は・ば・ぱ」直接按顺序播放三个独立的清晰单音，不拿例句的时间轴来代替。相邻元音、鼻音和长音的人工边界按录音文件 ID 保存，换录音后须重新复听。单拍词不切分。

## 试听检查

- `python scripts/verify-dictionary-media.py --decode`：不需要模型，逐片解码并核对 FLAC 内的原始 PCM 摘要、偏移、时长、索引版本。全卷装齐后加 `--complete` 检查词典每种读音的去向。
- `node scripts/verify-data.cjs`：核对同音字、104 格与三张整表的 PCM、课程及选项、每个可点击的切词、全书段落及时间边界。
- 启动站点后，安装 Python Playwright 和 Chromium，运行 `python scripts/verify-kana-audio.py`、`python scripts/verify-review-audio.py`。前者对比整表并检查打断、切换字形和失败重试，在线版比较解码后的 PCM 时还使用 ffmpeg。后者从学习记录打开摘词，检查是否真的播放对应的句子。
- 读者自行导入的文字不会进入制作清单。手动制作单页录音的工具另见 `public/reading-voice/`、`src/lib/readingVoice.ts` 和[发布仓库](https://github.com/wujikei/wujikei.github.io)。普通点读不载入这个推理引擎。
