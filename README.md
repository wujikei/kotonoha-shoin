# 言の葉・書院

给中文使用者的日语学习书院。从第一行假名，到一部有地图、图版和注释的日文小说。

- **入门课**：40 课，从认字、口型、笔顺到听辨、跟读、问答与间隔复习。课文配有可放大的图版：点假名听单拍，点词组重听原句中的这一段。
- **藏书阁**：156 部馆藏，含全本、绘本与影印本。另有分级导读。可在正文点词，横排或竖排阅读，书签留在本机。亦可自行导入 TXT 和 EPUB。
- **全本伴读**：从首页或「藏书阁 → 手袋を買いに → 全本伴读」进入。新美南吉的整篇童话分成 14 幕、127 段。点日文查词，点行侧三角从这里听，开启单句循环、注音或中译。伴读位置和原书页码分别记忆。每幕的出处、选图说明可点击配画查看。
- **日本风土志**：从四十七都道府县落到市町村，沿山川、铁路、旧国和街道查风土、人物与作品。在东海道和木曾街道的 125 幅版画、江户驿站和今天的 1,912 个市区町村之间切换。中文地方特写覆盖全部 47 个都道府县的行政中心；跟随主题路线，听句子、认地名、回到小说的原页。手机可拖动分隔条调整地图与正文，双击平分。进城市的「沿革 → 今昔对照」可在同一地形上拖动分界线，对照旧国、1920、1950、1980 或 2000 年的区划与 2026 年。区划图无须联网，历史航拍照片单独在线打开。
- **一城一答**：从风土志、城市日语页或首页节气进入 47 段双声对话。按情境接话、听区别，也可以在「录下回答」中试试把自己的声音放回对话。听力跟读同样支持。录音只在当前场景中保留，不上传。
- **四种装帧**：和纸、浮世绘、夜樱、硝子。换主题不换学习记录。

## 手机上用

[Android 随身本 · 安装、迁移与构建](android/README.md)。一份签名 APK 可离线学完入门课、查词、读书、看地图。每个市区町村自带中心街区；各地大图、更细的山体和中心以外的街巷可按需装入原件 ZIP。开发用媒体包和手机馆藏 ZIP 不是同一种格式。

## 从仓库恢复

原始扫描、照片、音频和地形等二进制资源在本仓库的 [media-v1](https://github.com/wujikei/kotonoha-shoin/releases/tag/media-v1) 资源卷中。Git 保存源代码、编辑稿、文字、索引、来源和逐文件 SHA-256 清单。恢复最新版请从 `main` 克隆；`media-v1` 是原件库，不是最新版源码。GitHub 的 Source code.zip 不包含这些大文件。

用 Node.js 24、npm、GitHub CLI 和有权读取本仓库的 GitHub 账号，在终端依次运行：

```sh
gh auth login
gh repo clone wujikei/kotonoha-shoin
cd kotonoha-shoin
npm ci
npm run restore
npm run build
npm start
```

已经登录就跳过第一行。首次恢复需要网络与约 35 GB 可用空间（含下载缓存和构建输出），最多同时取两卷。中断后重跑 `npm run restore`，已校验的文件和完整卷会复用，不完整的卷会重下。它只替换清单中缺失或校验不符的原件。已改动的自制媒体请先另存。复核用 `npm run verify:media`。之后可直接运行 `npm start`，在 http://127.0.0.1:4173/ 使用；开发模式为 `npm run dev`。

用户进度保存在浏览器中，不进入仓库。更换设备前可在「设置 → 备份与迁移」导出记录，在新设备导入。私有电子书需另行导入同一文件。

## 验证

- `npm run verify:media` 对照逐文件长度与 SHA-256；`npm run build` 包含 TypeScript 类型检查。
- `node scripts/verify-data.cjs` 检查路线、城市、书籍和图版引用，并逐段比对发音切片与原句，逐页核对《手袋を買いに》伴读和原文；`node scripts/verify-server.mjs` 检查中文路径、分段取书、缓存与边界。
- 保持 `npm start` 运行。安装 Python Playwright 和 Chromium 后，分别运行 `python scripts/verify-lessons.py`、`verify-catalog.py`、`verify-lantern.py`、`verify-imports.py`、`verify-calendar.py`、`verify-search.py`、`verify-trails.py`、`verify-talk.py`、`verify-atlas.py` 和 `verify-roads.py`（都在 scripts 目录）。测试使用新的浏览器上下文，不读取个人学习进度。通过 `KOTO_ENGINE` 指定 firefox 或 webkit，可用 `KOTO_URL` 指向其他本地端口。

## 编校与资料

- [设计取舍与备选方案](设计取舍.md)
- [图版与底本](图版与底本.md) · [风土志底本](风土志底本.md)
- [辞书、字形与笔顺](public/lexicon/NOTICE.txt) · [街道数据](public/atlas/streets/NOTICE.txt)
- 风土志地图左下角的资料说明列出各图层的来源。城镇、书和图版也保留对应的出处。语音使用 VOICEVOX Nemo。各数据集、字体和图像按各自原许可使用；本库不以统一的代码许可覆盖第三方资源。
