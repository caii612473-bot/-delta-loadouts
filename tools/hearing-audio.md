# 听声辨位音频

## 素材与署名

| 内容 | 出处与使用方式 |
| --- | --- |
| 脚步、鞋底接触、布料摩擦 | Kenney 的 [Impact Sounds](https://kenney.nl/assets/impact-sounds) 和 [RPG Audio](https://kenney.nl/assets/rpg-audio)，采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 授权。使用其中的 footstep 与 cloth 素材制作四种地面的短音频 |
| 双耳脉冲响应 | Bill Gardner 与 Keith Martin，[HRTF Measurements of a KEMAR Dummy-Head Microphone](https://sound.media.mit.edu/resources/KEMAR.html)，MIT Media Lab Machine Listening Group，© 1994 MIT Media Laboratory。按原作者说明署名，采用 44.1 kHz 漫射场均衡数据中水平面 0° 至 180°、间隔 15° 的 13 组响应 |

脚步声由独立音效素材混合。未提取或复刻游戏内音频。网页不读取麦克风、耳机型号或玩家设备音量。

## 如何播放

`assets/hearing` 包含 16 个单声道脚步样本，以及 13 组交错立体声滤波器。原始信号为 44.1 kHz、小端 16 位 PCM，按 Base64 封装到本地脚本中。首次点击播放时才启动浏览器的 Web Audio。使用静态脚本同时支持 GitHub Pages、直接打开本地文件和单文件离线包。

[音频引擎](../hearing-sound.js)将单声道脚步与左右耳的方向响应分别卷积。方位从正前方开始顺时针递增，左半圈由右半圈交换耳道获得。转头试听将相对角度减去 30°，回放沿用同一组脚步和节奏。每档距离以统一的双声道增益保留两耳相对时间差与声级差，再配合高频衰减和短反射声模拟远近。页面音量百分比只表示软件增益。相对距离不会换算成真实距离或游戏中的米数。

[出题及计分](../hearing-core.js)独立于播放。所有组合按周期均衡取样，题目顺序在每个周期内打乱。方位和距离分开统计。题目回顾会保存题目的地面、位置、脚步顺序编号和作答，用同一版音频引擎可复现相同声音。

## 可选的素材重建

仓库已经包含可直接播放的文件。只有重新制作音效时才需运行 [prepare-hearing.py](prepare-hearing.py)。将下列原始包按指定名称放在独立目录。Kenney 素材采用 HydeCo 集合的原始 OGG 文件，保留了作者许可说明。脚本会在读取前校验三个压缩包的 SHA-256。

| 文件名 | 来源 |
| --- | --- |
| `pack.zip` | [Impact Sounds 素材包](https://hydecogames.com/art/sounds/data/packs/kenney-impact-sounds.zip) |
| `rpg.zip` | [RPG Audio 素材包](https://hydecogames.com/art/sounds/data/packs/kenney-rpg-audio.zip) |
| `diffuse.zip` | [MIT KEMAR 漫射场均衡数据](https://sound.media.mit.edu/resources/KEMAR/diffuse.zip) |

使用包含 NumPy、SciPy 与 SoundFile 的 Python 环境，在项目根目录运行以下命令。此步骤会重新生成 `assets/hearing` 下的五个音频脚本。

```sh
python3 tools/prepare-hearing.py /path/to/archives
node tools/check.mjs
node tests/hearing-core.cjs
node tools/package.mjs
```
