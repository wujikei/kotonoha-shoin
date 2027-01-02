# 言の葉書院 · 随身本

Android 8.0 及以上，使用较新的 Android System WebView（编译目标 Chrome 110）。应用从 APK 或选装卷读取资源，不依赖局域网或运行中的电脑。前端、辞典、记录格式与网页版共用，进度各自存放。外链资料、航照和未装入的摄影原件需要联网。《手袋を買いに》和《やまなし》的全本伴读有内置的分句音轨，不需要联网、另装语音引擎或馆藏卷。课程、五十音和地图用哈基米 AI 预录音轨。扩展词典的预录音按音行分卷，已上架的可联网点听，或先下载对应卷离线点听。其他长文可主动在设备上制作单页录音（首次下载约 1.07 GB，需 WebView 支持 WebAssembly 及缓存），也可明确选择设备日语。

## 安装与迁移

1. 下载构建好的 `Kotonoha.apk`，在手机的「文件 → 下载」中打开安装。有旧版时直接覆盖，不必卸载。首装建议有 5 GB 可用空间。
2. 在「入门」每章末尾试「课外一句」。在「风土 → 风土日历」点日期听读法，点「听原句」或「看原文」做当天的听辨题。365 页和日期发音不需要联网。在「藏书阁 → 绘本 → ぢぐち」点字认江户草书，听谐音。在「藏书阁 → 听书室」中听两本完整童话。点日文可查词，点「对读」可并排听两处原声。原书页码和伴读句子分别保留。
3. 进入「风土 → 一城一答」，选一座城，点听对方的开场白，再选出符合情境的回答。正确后可「录下回答 → 把我放进对话」。47 段对话和各自的头图均可离线使用。「风土 → 同一句话」可按邀约、询问、许可或拜托挑场景。两种说法可以对听、慢放、听完拼句。32 处的照片、64 句和词语发音都随主包装入。录自己的读法时才申请麦克风；跳过不影响学习。录音只在跟读窗口内保留，不进入备份。
4. 若要从电脑接续进度，在网页右上角「显示与声音 → 学习目标与记录备份 → 导出记录」。把 JSON 文件传到手机，在「显示与声音 → 离线馆藏与记录备份 → 导入备份」核对本机、备份和结果三列。默认「合并进度」，保留本机偏好；要原样恢复时选「整份替换」。不会自动传到另一台设备。个人导入书籍在「阅读 → 本地藏书」重新选择同一份 TXT / EPUB。
5. 各市区町村地名点附近（东西、南北各约 420 米以内）的街巷和已收录的楼宇随包内置，原始数据未覆盖的地方不补画。主包还内置 251 篇风土特写的原片。只为补齐 365 篇特写，选一份 `field.zip` 即可。想走到外围街区或查看各地摄影，可继续下载对应的地域卷和街巷卷。
6. 在「显示与声音 → 离线馆藏与记录备份」展开「词典语音」「书房」或「地图与图版」。点「下载」直接取原件。童话原声和词典语音也可以按组补齐：自动跳过已装入的卷、优先续传，逐卷核对并装入。未能装入、存储不足或点「暂停全部」就停下，已装好的卷仍能用。切换页签不会取消，完全退出后再点补齐。单卷也可暂停，切换网络、重开应用后点「继续」。看到「已装入」再断网。比如「猫舌（ねこじた）」在 **な行**，不必装其他卷。已有云盘里的原始 ZIP 时点「从文件装入馆藏包」，可多选，不要解压。移除只删除应用内的那份，不动原始 ZIP 和学习记录。

首次启动一次后，在支持[应用快捷方式](https://developer.android.com/develop/ui/compose/system/shortcuts/creating-shortcuts)的桌面长按图标，可直接选「继续上课」「接着读」「单词复习」「日本风土志」。桌面可能只显示一部分。前两项在手机本地查找上次位置，桌面不显示书名或课号。没有记录时分别进入第一课和《手袋を買いに》全本伴读。快捷方式与正常打开使用同一份记录。

| 文件 | 补充内容 |
| --- | --- |
| dict-a.zip 至 dict-r.zip | 词典语音，按读音首字选あ、か、さ、た、な、は、ま与や、ら与わ等行。浊音和半浊音归对应清音卷 |
| dict-x.zip | 中日辨析的日文例句 |
| bunsho-language.zip | 《文章読本》语言与文章、实用文与艺术文第 11–19 幅；封面、序文、目录等前 10 幅和整本识别文字随主包装入 |
| bunsho-style.zip | 《文章読本》现代文与古典文、西方文章与日本文章第 20–49 幅 |
| bunsho-writing.zip | 《文章読本》第二章「文章の上達法」第 50–66 幅 |
| bunsho.zip | 《文章読本》第三章至封底第 67–160 幅。影印卷未安装时可联网看原图 |
| field.zip | 365 篇风土特写中的另 114 张原图（已装下方全部六个地域卷就无需本卷） |
| ground.zip | 更精细的高程、地表、夜光 |
| streets.zip | 将市町村地名点附近的街巷与建筑扩至全收录区，沿用同一套几何数据 |
| scenery.zip | 主安装包精选以外的 FIND/47 风景 |
| north.zip / east.zip / central.zip | 北海道和东北 / 关东 / 中部的地方图版 |
| kinki.zip / west.zip / south.zip | 近畿（含三重） / 中国地方和四国 / 九州和冲绳的地方图版 |

可下载的卷、文件名和体积以安装包内的列表为准。GitHub Release 中名为 `pocket-卷名-摘要.zip` 的才是手机版馆藏；还原开发目录的分包**不能**装进 APP。每一卷先核对整份文件的 SHA-256，确认无误才装入。完整地图与摄影另需约 6.7 GB（九卷，不重复装选集）。选集约 393 MB，可替代六个地域卷中的特写图，不包含这些地区的全部图版。选装卷内的照片不改动。主包中的彩色绘本和版画会同时试标准渐进扫描和分频扫描，比较放进 APK 后的大小。单幅 JPEG 在有收益时才用 [jpegtran](https://github.com/libjpeg-turbo/libjpeg-turbo/blob/main/doc/usage.txt) 重排 JPEG 扫描、优化熵编码，保留图幅、颜色信息及量化系数，并在构建时转成同一顺序后逐字节核对。含第二张图的 MPF 文件直接保留。`python scripts/verify-android-media.py --full` 可以从签完名的 APK 重新取出并独立核对。WAV 无损封装为 FLAC 时逐采样核对；`--full` 还会从安装包里把每一段解码回 PCM，对照原始音频、采样率和时长。

## 在 Windows 上构建

先按[根目录说明](../README.md)还原仓库与媒体。另需 JDK 17、Android SDK Platform 34、Build Tools 34.0.0、Python 3.11+，设置 `JAVA_HOME` 和 `ANDROID_HOME`。本机工具链若放在 `%LOCALAPPDATA%\KotonohaShoin\toolchain\jdk` 与其同级的 `sdk` 则优先使用。构建完整 APK 还要安装 [libjpeg-turbo](https://github.com/libjpeg-turbo/libjpeg-turbo/releases/tag/3.2.2) 的 `jpegtran.exe` 与配套 DLL。可将其所在目录加入 PATH，或放在工具链的 `jpeg` 子目录。音频需要 [Xiph FLAC 1.5.0](https://github.com/xiph/flac/releases/tag/1.5.0)（Windows 64 位版的 `flac.exe` 和 `libFLAC.dll`），放到工具链的 `flac` 目录或 PATH。建议使用 PowerShell 7。

```powershell
python -m pip install numpy "soundfile>=0.13"
npm run verify:media
./android/build.ps1
```

输出 `.work/android/Kotonoha.apk` 与 `.work/android/volumes/*.zip`。初次构建生成本机密钥和当前 Windows 用户加密的凭据，放在 `%LOCALAPPDATA%\KotonohaShoin\signing`，均不进 Git。**覆盖安装必须保留同一签名**，换电脑只克隆源码无法复原签名；发布更新前增加清单中的版本号。不要用调试包替换正式包。

- `-NativeOnly`：只检查原生外壳编译。
- `-ReusePacks`：本机已有该版配套馆藏，且只改了界面、正文或原生外壳时跳过分卷。公开交付前正常完整构建。
- `-DebugBuild`：包名后缀 `.dev`、不同签名、独立资料区，启用本地 WebView 调试。正式应用关闭调试。

## 校样回归

安装 Android SDK Platform Tools 并将 `adb` 放到 PATH。以下示例用一台**已启动的测试模拟器**，编号请按实际修改。

```powershell
./android/build.ps1 -DebugBuild
python scripts/verify-android-media.py --debug
adb -s emulator-5556 install --no-incremental -r .work/android/Kotonoha-dev.apk
adb -s emulator-5556 shell am start -W -n jp.kotonoha.shoin.dev/jp.kotonoha.shoin.Shoin
python -m pip install "websockets>=15"
python scripts/verify-android.py emulator-5556
python scripts/verify-android.py emulator-5556 --cross-city
```

本地媒体检查逐张比对 365 张特写题图以及内置影印和版画。加 `--full` 还会核对每卷全部原件的 SHA-256、主包和选装卷合在一起是否有缺页，以及《文章読本》各卷的分界；正式包检查时省略 `--debug`。模拟器脚本验证分段取书和街区、FLAC 播放、跟读浮层返回、长书末页、版画、街道与馆藏菜单。录音权限、文件选择器、同签名升级保留记录和飞行模式冷启动另在系统界面检查。

`--cross-city` 单独跑「同一句话」跨城路线，两轮共 18 次。报告切换后正文节点出现、原图挂载、图像解码后下一帧三个时刻（毫秒），包含地图飞行。要比较两个版本，用相同模拟器、屏幕、主题、动效和已装馆藏；软件模拟显卡与实机不能直接类比。
