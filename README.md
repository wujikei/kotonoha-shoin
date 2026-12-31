# 言の葉・書院

给中文使用者的日语学习书院。从第一行假名，到一部有地图、图版和注释的日文小说。

- **入门课**：40 课，从认字、口型、笔顺到听辨、跟读、问答与间隔复习。
- **藏书阁**：全本、导读、绘本与影印本。可在正文点词，横排或竖排阅读，书签留在本机。亦可自行导入 TXT 和 EPUB。
- **日本风土志**：从四十七都道府县落到市町村，沿山川、铁路、旧国和街道查风土、人物与作品。木曾路可在江户驿站、版画细部和今天的城镇之间切换。
- **四种装帧**：和纸、浮世绘、夜樱、硝子。换主题不换学习记录。

## 从仓库恢复

原始扫描、照片、音频和地形等二进制资源在本仓库的 [media-v1](https://github.com/wujikei/kotonoha-shoin/releases/tag/media-v1) 资源卷中。Git 保存源代码、编辑稿、文字、索引、来源和逐文件 SHA-256 清单。仅下载 GitHub 的 Source code.zip 不包含这些大文件。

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

已经登录就跳过第一行。首次恢复需要网络与约 35 GB 可用空间（含下载缓存和构建输出），中断后重跑 `npm run restore` 即可续传。它只替换清单中缺失或校验不符的原件。已改动的自制媒体请先另存。复核用 `npm run verify:media`。之后可直接运行 `npm start`，在 http://127.0.0.1:4173/ 使用；开发模式为 `npm run dev`。

用户进度保存在浏览器中，不进入仓库。更换设备前可在「设置 → 备份与迁移」导出记录，在新设备导入。私有电子书需另行导入同一文件。

## 编校与资料

- [设计取舍与备选方案](设计取舍.md)
- [图版与底本](图版与底本.md)
- [辞书、字形与笔顺](public/lexicon/NOTICE.txt) · [街道数据](public/atlas/streets/NOTICE.txt)
- 风土志地图左下角的资料说明列出各图层的来源。城镇、书和图版也保留对应的出处。语音使用 VOICEVOX Nemo。各数据集、字体和图像按各自原许可使用；本库不以统一的代码许可覆盖第三方资源。
