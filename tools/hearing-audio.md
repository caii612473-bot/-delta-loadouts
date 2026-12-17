# 听声辨位音频

## 素材与署名

| 内容 | 出处与使用方式 |
| --- | --- |
| 脚步、鞋底接触、布料摩擦、踏板共振 | Kenney 的 [Impact Sounds](https://kenney.nl/assets/impact-sounds) 和 [RPG Audio](https://kenney.nl/assets/rpg-audio)，采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 授权。使用 footstep、cloth、impactMetal 与 impactPlate 素材制作五种地面的短音频 |
| 双耳脉冲响应 | Bill Gardner 与 Keith Martin，[HRTF Measurements of a KEMAR Dummy-Head Microphone](https://sound.media.mit.edu/resources/KEMAR.html)，MIT Media Lab Machine Listening Group，© 1994 MIT Media Laboratory。按原作者说明署名，采用 44.1 kHz 漫射场均衡数据中水平面 0° 至 180°、间隔 15° 的 13 组响应 |

脚步声由独立音效素材混合。未提取或复刻游戏内音频。网页不读取麦克风、耳机型号或玩家设备音量。

## 如何播放

`assets/hearing` 包含 20 个单声道脚步样本，以及 13 组交错立体声滤波器。原始信号为 44.1 kHz、小端 16 位 PCM，按 Base64 封装到本地脚本中。首次点击播放时才启动浏览器的 Web Audio。使用静态脚本同时支持 GitHub Pages、直接打开本地文件和单文件离线包。

[音频引擎](../hearing-sound.js)将单声道脚步与左右耳的方向响应分别卷积。方位从正前方开始顺时针递增，左半圈由右半圈交换耳道获得。转头试听将相对角度减去 30°，回放沿用同一组脚步和节奏。每档距离以统一的双声道增益保留两耳相对时间差与声级差，再配合高频衰减和短反射声模拟远近。页面音量百分比只表示软件增益。相对距离不会换算成真实距离或游戏中的米数。

## 大坝练习设计

区域名称参考[官方地图工具](https://www.playdeltaforce.com/act/mapswiki/)与[中文区域索引](https://wiki.biligame.com/deltaoperation2024/零号大坝)。地面搭配及早期反射是本练习的设计，未在游戏中实测。反射声在双耳处理后混合，每个区域使用一组延迟和增益。相同材质在不同模拟空间内也会有不同的声音。

| 区域 | 练习环境 | 声音设计 |
| --- | --- | --- |
| 行政楼 | 走廊，水泥地 | 近墙产生较短的反射 |
| 水泥厂 | 厂房，水泥地 | 反射间隔和尾音较长 |
| 主变电站 | 栈道，金属板 | 板面共振和少量反射 |
| 军营 | 营地外，草地 | 开阔地面较少的反射 |
| 游客中心 | 大厅，木板 | 木板的二次接触声和厅内反射 |
| 维修管道 | 通道，金属板 | 短而密集的反射 |

身份题练习听步频、停顿和重音。参考[社区声音指南](https://sjzwiki.com/game/sound-mechanics)和[玩家关于人机脚步变化的讨论](https://www.taptap.cn/moment/823664343492067499)。这些经验会随版本、动作与设备而变化。练习中每类有六种自行编排的节奏，都有连续移动和停顿的例子。身份标签表示本题选用的脚本，不能据此鉴定对局录音。

同一题的两类样例共用地面、位置、音色顺序、步数和首尾时刻。内部按每步的间隔、重音、擦地和落地方式区分。混合时统一双耳总能量目标，再柔和限制峰值。节奏示意条只在试听和提交后出现。

[出题及计分](../hearing-core.js)独立于播放。方位和距离按周期均衡取样，身份在一轮内各占一半，区域和身份配对打乱。题目回顾会保存题目的区域、地面、位置、身份、脚步顺序编号和作答，同版音频引擎可复现相同声音。

## 自备录音

[录音盲测](../hearing-clips.js)只在页面内存中读取用户选择的短片段。浏览器离线音频上下文负责解码，保留原单声道或双耳信号，限制过高的峰值与整体电平，并在首尾加短淡变。系统不会对录音重新施加大坝模拟效果，不读取麦克风，不上传或保存片段。分组按用户提供的标签计分，两类等量抽题，提交后显示本题文件名。刷新后清空。

## 可选的素材重建

仓库已经包含可直接播放的文件。只有重新制作音效时才需运行 [prepare-hearing.py](prepare-hearing.py)。将下列原始包按指定名称放在独立目录。Kenney 素材采用 HydeCo 集合的原始 OGG 文件，保留了作者许可说明。脚本会在读取前校验三个压缩包的 SHA-256。

| 文件名 | 来源 |
| --- | --- |
| `pack.zip` | [Impact Sounds 素材包](https://hydecogames.com/art/sounds/data/packs/kenney-impact-sounds.zip) |
| `rpg.zip` | [RPG Audio 素材包](https://hydecogames.com/art/sounds/data/packs/kenney-rpg-audio.zip) |
| `diffuse.zip` | [MIT KEMAR 漫射场均衡数据](https://sound.media.mit.edu/resources/KEMAR/diffuse.zip) |

使用包含 NumPy、SciPy 与 SoundFile 的 Python 环境，在项目根目录运行以下命令。此步骤会重新生成 `assets/hearing` 下的六个音频脚本。

```sh
python3 tools/prepare-hearing.py /path/to/archives
node tools/check.mjs
node tests/hearing-core.cjs
node tools/package.mjs
```
