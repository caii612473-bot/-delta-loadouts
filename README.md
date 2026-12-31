# 烽火码库

[打开烽火码库](https://caii612473-bot.github.io/-delta-loadouts/) · [智能改枪](https://caii612473-bot.github.io/-delta-loadouts/builder.html) · [物价走势](https://caii612473-bot.github.io/-delta-loadouts/market.html) · [特勤制造](https://caii612473-bot.github.io/-delta-loadouts/crafting.html) · [物资点位](https://caii612473-bot.github.io/-delta-loadouts/loot.html) · [攻楼路线](https://caii612473-bot.github.io/-delta-loadouts/routes.html) · [听力测试](https://caii612473-bot.github.io/-delta-loadouts/hearing.html) · [灵敏度实验室](https://caii612473-bot.github.io/-delta-loadouts/sensitivity.html) · [下载改枪码 CSV](https://caii612473-bot.github.io/-delta-loadouts/data/loadouts.csv) · [查看资料](data/catalog.js) · [反馈失效码](https://github.com/caii612473-bot/-delta-loadouts/issues/new)

《三角洲行动》国服烽火地带的非官方游戏分享码索引。2026 年 12 月 16 日整理，共 1,094 条去重方案，覆盖 68 款游戏物品。资料来自玩家社区，未经游戏客户端逐条导入验证，价格和适用性请以游戏内预览为准。

## 使用

- 按 `/` 聚焦搜索。支持完整分享码、尾码、标签和枪名，如 `AK-12`、`AK12` 或 `腾龙`。
- 按武器类别和哈夫币预算筛选，可切换卡片、列表视图，也可以按资料日期或价格排序。
- 「复制改枪码」会复制带枪名和模式的完整字符串。进入游戏内的「改枪台」，在「改装」的「方案」中选择「方案导入」。[导入图文参考](https://gl.ali213.net/html/2025-1/1600315.html)
- 点击卡片可查看完整码、原始出处、历史报价和同款方案。在线版可以分享指向单条方案的链接。
- 收藏、最近 50 条复制记录和显示偏好仅保存在当前浏览器。可导出当前筛选的全部结果为带 UTF-8 签名的 CSV 文件。

## 智能改枪

[匹配改枪码](https://caii612473-bot.github.io/-delta-loadouts/builder.html) · [试算 M4A1 配装](https://caii612473-bot.github.io/-delta-loadouts/builder.html#gun=m4a1&mode=build) · [查看 MP7 四档衰减](https://caii612473-bot.github.io/-delta-loadouts/builder.html#gun=mp7&mode=build)

默认选用 AKM、零号大坝行政楼和 30 万哈夫币预算。按 `/` 切换武器。选择地图或改装偏好，或分别调整后坐、操控、稳定、腰射、射程的权重。方案卡最多显示三种选择，点击可对比相对裸枪的变化。

- **匹配改枪码**按收录时的整套价格筛选 1,094 条原码。其中 735 条按完整码匹配了[三角洲行动数据库](https://sjz.u79.cn/weapon/akm/)的面板，按属性相对裸枪的变化和预算排序。其余按价格列在后面。点「查看全部」可以浏览预算内的所有原码，点「查改枪码」可粘贴完整码或尾码反查。
- **生成配装**使用[云码库改枪模拟器](https://www.yunmaku.com/gunsmith)的公开资料，覆盖 68 款武器和 578 件有参考价、战备值的配件。按槽位、前置条件和冲突筛选，每一步保留部分高分、低价或接近战备要求的组合，结果不保证全局最优。可以手动选装、锁定或禁用配件。「扣除已有配件」对每种已标记的配件最多抵扣一件。复制的配件清单供手动装配，本站未接入游戏的改枪码签发服务。
- **方案对比**可直接比较推荐方案、收藏和裸枪。点「固定当前」保存 A，换枪、装配或手调后点「方案对比」，查看 B 相对 A 的价格、战备、五项分数、细分属性和配件差异。可交换两边，或选择「同配件 · 默认精校」单独核对滑块效果。收录码只比较参考价和已有面板分数。
- **自动精校**覆盖 67 款武器，包含 [SMG-45](https://caii612473-bot.github.io/-delta-loadouts/builder.html#gun=smg-45&mode=build)、P90、M4A1 和 [M700](https://caii612473-bot.github.io/-delta-loadouts/builder.html#gun=m700&mode=build)。在「切换武器 → 自动精校」中筛选支持的武器。[生成配装](https://caii612473-bot.github.io/-delta-loadouts/builder.html#gun=akm&mode=build)默认开启自动精校。点「配件精校」查看滑块值，点「只精校当前配装」保留配件和开关。可以撤销、微调或关闭自动精校。复合弓暂未找到能影响属性的精校项。
- **详细属性**覆盖 68 款武器，包含基础属性、后坐力控制、操控速度、据枪稳定性和腰射精度。可切换弹药和衰减距离，比较精校前后的变化。M700 的原厂瞄准镜已计入裸枪，未提供分段伤害时仅显示射程分。SR9 缺少后坐细分读数，精校与比较会跳过这些指标。详见[扩展武器的数据与误差](tools/precision.md)。AKM 可以直接打开[压枪十件套](https://caii612473-bot.github.io/-delta-loadouts/builder.html#gun=akm&mode=build&demo=control)或[脚架与镭指](https://caii612473-bot.github.io/-delta-loadouts/builder.html#gun=akm&mode=build&demo=state)。详见[AKM 对照方法](tools/akm.md)。
- 分享链接含原码编号或配件组合。支持精校的武器还会保存精校滑块和设备开关。收藏、已有、禁用和文字笔记保存在当前浏览器。笔记不参与计算。价格取自资料快照，属性与战备为估算，最终以游戏内预览为准。

维护时运行 `node tools/prepare-builder.cjs <本地资料目录> YYYY-MM-DD` 更新[配装资料](data/builder.js)。目录中 `facts.txt` 是公开武器表的 `window.__GW_DATA__=` 赋值文本，`cards/<武器键>.html` 是码库中对应武器的数据库详情页。图标列表有变化时，另需 Playwright、Chromium 和 `art/<原图网址的 SHA-256 十六进制摘要>.png`。工具只读取本地资料，运行后请执行 `node tools/check.mjs` 和 `node tests/builder-core.cjs`。

## 六图物资、出生点与限时活动

[跨图搜索](https://caii612473-bot.github.io/-delta-loadouts/loot.html) · [显卡](https://caii612473-bot.github.io/-delta-loadouts/loot.html#item=15030050001) · [海洋之泪](https://caii612473-bot.github.io/-delta-loadouts/loot.html#item=15080050142) · [核电站冷却核心](https://caii612473-bot.github.io/-delta-loadouts/loot.html#item=15080050221)

2026 年 12 月 17 日整理了 3,351 个物资标记、82 个候选出生位置和 150 条攻略线索。输入物资、容器、出生点、区域或组合词，如 `大坝 保险箱`、`航天 黑室 显卡`、`三角蚌`。六个地图按钮会显示每张图的结果数，点击切换视图。物价页的「查刷新地点」会带入当前物品。

在「物资点位」页勾选「出生点」即可[叠加查看零号大坝的物资与出生点](https://caii612473-bot.github.io/-delta-loadouts/loot.html#map=daba&layers=both)。取消勾选「物资点」可[只看出生点](https://caii612473-bot.github.io/-delta-loadouts/loot.html#layers=spawns)。两层同时开启时，点清单标题旁的按钮可以切换清单，地图保持在当前位置。

**[只看活动物资](https://caii612473-bot.github.io/-delta-loadouts/loot.html#map=daba&layers=events)** · [叠加出生点和物资点](https://caii612473-bot.github.io/-delta-loadouts/loot.html#map=daba&layers=both&events=1&list=events) · [活动资料文件](data/loot/events.js)

在地图上方勾选「活动物资」，或输入活动名、物资名、地图与关键词组合，例如 `大坝 果树`、`长弓 空投`。紫标内的字表示物资类型，最后 72 小时转红。点击标记能看到获取条件、用途、剩余时间和出处。未确认坐标的掉落保留在活动清单内。地图按钮上的活动条数包含文字线索。

活动以北京时间计，使用设备时钟。已录入的活动到点后显示，结束时从地图、搜索结果和本机收藏视图中隐藏。「活动档案」保留规则、参考网格和来源，也展示已录入但尚未开启的活动。旧链接不会重新显示已结束的点位。

暖冬节按[国服更新公告](https://www.taptap.cn/moment/882306383456767501)记录，时间为 2026 年 12 月 18 日零点至 2027 年 1 月 10 日 24 时。[玩家攻略](https://bbs.hupu.com/644674822.html)的空投和果树标注通过底图道路、建筑对齐后估算，尚未逐点实测。按公告剔除潮汐监狱，五图合计 40 个候选空投位置、15 个果树参考位置。每局仅投放一个暖冬空投。各图都有特殊兵种概率掉落的文字线索。

### 更新活动物资

**玩家投稿**　点击「提交活动物资」，或从已有点位的「补充 / 纠错」进入。选择地图和难度，写明地点与刷新条件。有坐标可以在地图上直接选点，拖动、滚轮和键盘操作与主地图相同。预览后点「去 GitHub 提交」，登录、补充已遮挡个人信息的截图，再创建公开 Issue。也可先复制文字。页面不会代为发帖。

**维护者收录**　核实[待处理投稿](https://github.com/caii612473-bot/-delta-loadouts/issues)及国服公告后，只需修改 [data/loot/events.js](data/loot/events.js)。它独立于常驻物资和出生点。站点不会爬取新活动，也不会自动发布投稿。

1. 复制一期记录，给每次返场分配新的 `id`，保留旧记录。时间写成带 `+08:00` 的完整日期，`start` 包含起点，`end` 不包含终点。例如 1 月 10 日 24 点结束就填 `2027-01-11T00:00:00+08:00`。更新核对日期 `checked`、公告链接 `source`、攻略链接 `guide` 和限制说明 `scope`。
2. `maps` 只列公告覆盖的地图。对应关系为大坝 `daba`、长弓 `cgxg`、航天 `htjd`、巴克什 `bks`、监狱 `cxjy`、核电站 `az3`。同一活动的物资各用不同的 `id`，`mark` 用单字，`short` 用于地图筛选。`method` 写获取方式，`rule` 写触发条件，`use` 写用途或奖励，`keywords` 写搜索别名。
3. 只有全图掉落时用 `area: '全图 · 特殊兵种'`。分地图记录用 `spots: { daba: [[1, '水泥厂西侧', 3140, 3540], [2, '行政楼附近']] }`。每条的前三项含义依次为稳定编号、位置描述、可选的横坐标，提供横坐标时也要提供纵坐标。校正位置时沿用编号，保持收藏和链接有效。仅有地名时省略两项坐标。`area` 和 `spots` 任选其一。
4. `evidence` 可用「官方公告」「玩家标注」「已实测」「待核实」，玩家标注需提供攻略链接。公告明确限制难度时填 `modes: { daba: ['常规', '机密'] }`，否则不填。已经收录报价的同名物资能打开物价走势，异名可以填写 `marketId` 关联[物价清单](data/market/items.js)。没有报价时只显示获取说明。
5. 用 `node tools/check.mjs` 核对编号、时间、地图、坐标、来源和物价关联。按下方「部署与维护」更新发布分支。离线版使用 `node tools/package.mjs` 重新生成，其中 `烽火物资-活动档案.csv` 同时保存当期和历史记录，便于核对。网页端的日常倒计时和下架无需重新部署。

### 常驻物资和出生点统计

| 地图 | 物资点 | 候选出生点 | 物资线索 | 收录的难度与事件 |
| --- | ---: | ---: | ---: | --- |
| [零号大坝](https://caii612473-bot.github.io/-delta-loadouts/loot.html#map=daba&layers=both) | 396 | 14 | 21 | 常规、机密、终夜、永夜 |
| [长弓溪谷](https://caii612473-bot.github.io/-delta-loadouts/loot.html#map=cgxg&layers=both) | 448 | 22 | 33 | 常规和机密，含坠机、机密山火及组合事件 |
| [航天基地](https://caii612473-bot.github.io/-delta-loadouts/loot.html#map=htjd&layers=both) | 342 | 8 | 30 | 机密和绝密，含断桥事件 |
| [巴克什](https://caii612473-bot.github.io/-delta-loadouts/loot.html#map=bks&layers=both) | 484 | 11 | 18 | 常规、机密、绝密 |
| [潮汐监狱](https://caii612473-bot.github.io/-delta-loadouts/loot.html#map=cxjy&layers=both) | 504 | 13 | 30 | 绝密 |
| [AZ3 核电站](https://caii612473-bot.github.io/-delta-loadouts/loot.html#map=az3&layers=both) | 1,177 | 14 | 18 | 常规、机密、超临界 |

- **出生点**来自[国服官方地图工具](https://df.qq.com/cp/a20240729directory/)。绿色方框是本站按图编排的编号。点击可查看网格和最近地标的估算方位，有引线时以小圆点为准。可搜 `大坝 复活点 01` 或 `长弓 出生点 7号`。物资类型、区域和楼层筛选不会隐藏出生点。候选位置不能推断当局的队伍数量和实际分布。
- **容器点位**来自同一地图工具，涵盖搜刮容器、锁房、特殊交互点等。圆标数字代表相邻物资标记的数量。点击展开，也可以从清单直接定位。按类型、区域、模式、楼层与条件筛选，切图时保留类型。资料未给出的条件保留空缺。「附近」按最近的已知地标推算。底图取总览，各楼层叠在同一平面。
- **物资线索**按区域展示玩家攻略中的具体搜法，每条附出处。散落物只提示大致区域。房卡名称指向开门用途，散卡线索无法确定具体卡种。搜索物品时，「同类容器」按物品分类提供排查建议。地图标记不保证本局出现或能搜出目标物品。不同赛季的地图、条件和掉落会变化，请以当局为准。
- 拖动地图平移，滚轮、双指或加减按钮缩放。键盘聚焦地图后可用方向键、加减号和 `Home`。出生点、物资点和线索均可收藏到本机。「分享」会复制当前查询、图层和所选地点的链接，个人收藏列表不会随链接传递。

### 地图资料维护

[点位数据](data/loot/points.js)按地图保存编号、地名、模式和标记。每行依次为类型索引、横坐标、纵坐标、地区索引、楼层、条件索引、模式位掩码。坐标系左上为零，横纵轴各 10,000 单位，网格每格 500 单位。楼层 `-1` 表示来源未标，`0` 表示地下一层。相同类型、坐标、区域、楼层和条件只计一次，模式按位合并。不同模式可能互斥。巴克什常规和机密沿用来源中的同一组数据。

每张图的 `spawns` 单独保存出生点的横坐标、纵坐标和模式位掩码。来源中的「出生点」还需符合 `type=revive` 和 `icon=csd`，以免混入其他设施。按图合并同一平面坐标，剔除越界位置。本次航天基地有一处越界，潮汐监狱有两条记录坐标重合。收藏与分享使用按地图和坐标计算的标识。离线导出的 `烽火物资-点位与线索.csv` 可按「资料类型」筛选出生点。

如需重建快照，在装有 Acorn 8 的 Node.js 环境下运行 `node tools/prepare-loot.cjs 资料目录 YYYY-MM-DD`。目录需包含[官方工具](https://df.qq.com/cp/a20240729directory/)所用的 `map_article.js`、`map_cgxg.js`、`map_htjd.js`、`map_bks.js`、`map_cxjy.js` 和 `map_az3.js` 公开数据文件。脚本只解析静态字面量，排除无效坐标、撤离点、任务接取站和鱼类范围。地图改版时应先核对模式对应关系、投影和地标，再检查变更。[物资线索](data/loot/guides.js)按地图和攻略出处独立维护，页面不会定时抓取。

## 机密大坝 · 行政楼进攻路线

[地图选出生点](https://caii612473-bot.github.io/-delta-loadouts/routes.html#spawn=05&view=spawns) · [05 军营东侧 → 西楼西门](https://caii612473-bot.github.io/-delta-loadouts/routes.html#spawn=05) · [08 主变北口 → 东楼正门](https://caii612473-bot.github.io/-delta-loadouts/routes.html#spawn=08) · [12 坝顶山腰 → 山脚公路](https://caii612473-bot.github.io/-delta-loadouts/routes.html#spawn=12&plan=alternate)

覆盖机密难度的 14 个候选出生点。点编号或附近地标，查看主路线和备选路线的途经位置、改道时机和入口。也可以在物资图选中大坝出生点，点「机密 · 从这里攻行政楼」。路线页的「物资图」会带回同一个点并选中机密难度。

- 点步骤或路线上的数字可放大对应路段，左右按钮依次换段。「入口放大」对准西楼西门、西楼正门或东楼正门。旗标有引线时以线端的小圆点为准，虚线表示滑索方向。
- 「复制路线」生成适合发给队友的路线和提醒。「分享」保存当前出生点、走法和视角。例如 [08 号备选路线第二段](https://caii612473-bot.github.io/-delta-loadouts/routes.html#spawn=08&plan=alternate&step=2)。
- 2026 年 12 月 22 日根据[腾讯地图工具](https://df.qq.com/cp/a20240729directory/?map=daba)、[大坝路线规划](https://www.taptap.cn/moment/573915867717305413)、[出生区走法](https://www.taptap.cn/moment/693858203456243301)和[行政楼结构](https://www.taptap.cn/moment/563388630949694595)手工标注。起点沿用物资图编号，地标简称、远近和路线为本站整理，尚未逐条实战验证。入口、转角和滑索仅供参考，请以当局地形、交互提示和交火情况为准。

维护时改 [data/loot/routes.js](data/loot/routes.js)。每个出生点通过物资图 ID 与常驻数据关联。每段从上一段的终点接续，第一段从出生点开始，折点使用相同的 0–10000 坐标。调整后运行 `node tools/check.mjs` 和 `node tests/routes-core.cjs`，并在页面上复核墙口、桥面、转弯和一层入口。

## 自适应灵敏度测试

**用 PC 鼠标测四项游戏参数**。先[测腰射](https://caii612473-bot.github.io/-delta-loadouts/sensitivity.html#hip-axes)，在游戏里核对并应用这组值，再[测开镜](https://caii612473-bot.github.io/-delta-loadouts/sensitivity.html#ads-axes)。两次都选「水平 + 垂直」，用同一 DPI。测试前填入游戏中同名项目的当前值，确认结果后手动填写报告顶部的两个「游戏内试填值」。[端游设置项参考](https://ol.3dmgame.com/gl/283506_2.html)

| 测试镜别 | 水平方向填写 | 垂直方向填写 | 保持不变 |
| --- | --- | --- | --- |
| 腰射 | 水平灵敏度 | 垂直灵敏度 | 鼠标灵敏度 |
| 红点或常用倍镜 | 举枪瞄准水平灵敏度 | 举枪瞄准垂直灵敏度 | 鼠标灵敏度、举枪灵敏度加成及各倍镜倍率 |

用原浏览器打开[游戏参数](https://caii612473-bot.github.io/-delta-loadouts/sensitivity.html#parameters)，顶部显示腰射和开镜各自最近一次有可用数值的报告。开镜以所选瞄具为参考。两个方向的举枪瞄准原值由各瞄具共用，距离和视野按瞄具分别保存。可以逐项复制数字，四项齐全且 DPI 一致时也可以一起复制。某个方向命中或样本不足时，该项会留空。旧的整体报告仍在「整体灵敏度」和「测试记录」中，未分别测量的方向需要重新测试。

打开[灵敏度实验室](https://caii612473-bot.github.io/-delta-loadouts/sensitivity.html)，点「试练 3 靶」熟悉操作。分轴测试每轮 12、20 或 32 靶，平均分配到左、右、上、下四个方向，分别判断水平和垂直快慢。整体测试每轮 10、20 或 30 靶。移动鼠标，让白色准星对准橙色圆靶，单击左键。每次从中央开始，5 秒超时。按 `Esc` 或 `P` 暂停。可加练 5 秒跟枪，保持准星跟随移动的圆靶，无需点击。

1. **在游戏里测量。** 保持常用 DPI 和游戏设置，实测水平转身 360°、180°、90° 或 45° 所需的鼠标距离。垂直方向测已知俯仰角变化 15°、30°、45°、60° 或 90° 时鼠标前后移动的距离。避免触及俯仰上限。角度不确定时留空，两个方向可以各自补填。
2. **在网页里校准。** 选择相同镜别，填写鼠标 DPI、游戏当前灵敏度、已测角度和厘米数。可根据实际情况修改水平视野。六个镜别各自保存灵敏度、视野和转身测量值。预设视野为练习参数。可在「校准向导」用尺子做两次 5 cm 水平移动，按空格标记起止。两次差异超过 10% 时保留原设置。
3. **根据首次停点调整。** 靶位对称，顺序随机。一轮内转速固定。网页估算首次停点，记录命中、定位用时及后续修正。每个方向连续偏短会调快，过冲会调慢，方向反转后缩小步幅。有效样本不足七成或两侧趋势不一致时保持该方向复测。盲测会暂时隐藏具体倍率。
4. **确认手感。** 连续两轮表现稳定后可确认，或按手感对其中一个方向微调约 2% 再试。每次至多 8 轮，允许提前结束。水平、垂直可各自查看命中和逐轮对比。最近 20 份报告保存在本机浏览器，可以复制、导出 CSV 或清空。页面不上传鼠标轨迹。
5. **把参数填回游戏。** 分轴测试按上表填写。若选「整体灵敏度」，腰射结果填入鼠标灵敏度，红点和其他倍镜只改对应的开镜倍率。调整整体值后，需用新设置重新校准对应方向。保持相同 DPI，在训练场复测转身距离和手感。网页不会修改游戏文件或系统设置。

**如何理解报告中的数字**

- 按距离换算时，网页目标距离 = 测试时的起始距离 ÷ 选中轮次的网页倍率。游戏内试填值 = 游戏当前值 × 实测距离 ÷ 同角度的网页目标距离。两轴分别计算，垂直只显示所选俯仰角。比如水平原值 1.20，实测 360° 用 34 cm，本轮倍率 ×1.10，水平试填 1.32。同轮垂直原值 0.80，实测 30° 用 5 cm，垂直倍率 ×0.90，垂直试填 0.72。
- 未测距离时，分轴练习以 1.00 为预设基准，分别乘上两项原值作为各自的起始速度。整体模式从练习预设速度开始。两种模式均按游戏原值乘网页倍率给出「同比粗估」，不能保证两边手感一致。请核对游戏原值，尤其是保留默认 1.00 的报告。切换 DPI 或更改某项原值后，对应的分轴测量会暂停使用，改回原设置后可恢复。
- 旧报告可以在「补填或修改游戏参数」里填写同一 DPI、同一镜别下的游戏当前值与实测转身距离。换算沿用原测试的网页目标距离，只更新本份报告，原始输入与成绩保留。游戏设置与转速按线性关系估算，实际的输入加速、视野、镜别缩放与数值精度可能影响结果。

PC 模式使用 [Pointer Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API) 尝试获取未加速的相对位移，无法使用时会尝试标准指针锁定。[浏览器返回的位移单位](https://developer.mozilla.org/en-US/docs/Web/API/MouseEvent/movementX)可能有所不同。手机或无法锁定鼠标时可选「拖动体验」，按住滑动，松手判定。拖动体验、试练和样本不足的报告均不生成 PC 游戏参数。大坝靶场用程序绘制原创场景，在线和离线均无需加载游戏资源。

## 脚步听声辨位

[零号大坝综合训练](https://caii612473-bot.github.io/-delta-loadouts/hearing.html#dam) · [单练真人和人机](https://caii612473-bot.github.io/-delta-loadouts/hearing.html#identity)

戴好立体声耳机，先调低设备音量。点「左声道」与「右声道」核对耳机方向。在同一个位置交替点「真人脚步」和「人机脚步」，对比落脚轻重和停顿前后的步频。点「换一组」试听其他节奏。可参考[世界卫生组织的安全听声建议](https://www.who.int/zh/news-room/questions-and-answers/item/deafness-and-hearing-loss-safe-listening)。

| 模式 | 练习内容 |
| --- | --- |
| 综合训练 | 同时判断身份、方位和远近，三项全对计一题，另有分项成绩 |
| 辨人机 | 声源固定在正前方中距，专练真人和人机脚步的区别 |
| 练位置 | 选择「方向和远近」，也可固定在中距练方向，或固定在正前方练远近 |
| 自备录音盲测 | 在「测试设置」右侧进入。将已确认身份的片段分组添加，打乱后按自己的标记评分 |

- 默认练零号大坝，支持全区轮换，也能单选行政楼、水泥厂、主变电站、军营、游客中心和维修管道。地面和反射声随区域变化。选「通用练习」还可自选水泥地、木板、草地、金属板或雪地。
- 内置训练每轮 8、12 或 24 题。身份题两类各半。在全区轮换的 12 题训练里，每区各有一个真人和一个人机示例。8 方位的 24 题综合训练覆盖每个方位与距离组合。
- 不确定前后时可点「转头重听」，模拟向右转头 30°。转头时脚步位置保持不动，作答时仍按屏幕上方为正前方。重听不扣分，跳过按答错计。
- 键盘用 `F` 选真人，`G` 选人机。用上排 `Q W E`、中排 `A D`、下排 `Z X C` 选择方位，`1 2 3` 分别代表近、中、远。焦点在训练盘容器时，空格可以播放或停止，回车可以提交或进入下一题。播放时可按 `Esc` 停止。
- 提交后可对照原题和自己的选择。点「对比」只换身份，位置不变。点「查看成绩」会在当前浏览器保存最近 20 轮内置训练记录，可查看两种误判次数、只练错题或清空记录。旧版位置练习的记录仍能打开和回放。
- 自备录音每类至少一段，建议选择多段长度和响度相近的对局录音。每段 0.25 至 20 秒，最多 12 MB，每类至多 12 段，合计最多 96 秒。支持浏览器能解码的 WAV、MP3 等文件。片段与盲测结果只在当前页面使用，刷新即清空，不上传，不写入成绩记录。

内置声音使用独立素材模拟脚步和大坝声场，没有提取游戏音轨。两类身份由练习脚本设定。实战中真人也可能匀速移动，人机也会停步或变速，单凭节奏无法可靠确认身份。近、中、远是相对距离，与游戏中的米数没有固定换算关系。网页不需要麦克风。声音由 Kenney 的两组 CC0 素材混合，空间数据来自 Bill Gardner 和 Keith Martin 的 [MIT KEMAR 测量](https://sound.media.mit.edu/resources/KEMAR.html)。详见[音频素材与处理说明](tools/hearing-audio.md)。

## 特勤处制造

[制造收益表](https://caii612473-bot.github.io/-delta-loadouts/crafting.html) · [四台时薪排行](https://caii612473-bot.github.io/-delta-loadouts/crafting.html#station=all&level=3&sort=hourly) · [试算 4.6×30mm AP SX](https://caii612473-bot.github.io/-delta-loadouts/crafting.html#recipe=37260500001&level=3)

2026 年 12 月 31 日核对了工作台 71 项、技术中心 103 项、制药台 13 项和防具台 42 项。共 229 项，全部可查材料和用量。其中 211 项有完整报价，其余 18 项缺价用「—」表示。可直接复制用料清单，或在详情中补齐单价后试算。请在游戏内确认能否交易。

- 选择制造台的实际等级，列表只显示该等级已解锁的配方。上方四张卡片分别列出各台每小时利润最高的产物。再点一次选中的卡片可查看全部制造台。
- 按产物、材料、物品等级（如 `5级`）或配方 ID 搜索，按净利润、每小时利润、耗时、成本或历史最高排序。收藏的条目会置顶。导出 CSV 包含筛选结果的全部页。
- 点「详情」查看产量和用料。修改单价、批次可立即试算，点「保存单价」才会将新价格应用到使用同种物品的其他配方。可复制材料清单或分享配方链接。等级、收藏、手续费和自定价保存在本机浏览器，分享链接不含个人报价。
- 单批净利润 = 产量 × 成品单价 − 全部材料成本 − 出售手续费。默认费率 13%，手续费按每批出售总额计算，四舍五入到整数。每小时利润按实际制造分钟数折算。保本单价为扣费后不亏的最低整数单价。
- 详情的「历史走势」可选 24 小时或近 7 个自然日，查看成品和各项材料的单价、总成本或单批净利润。云码库的数据取每个北京时间整点前半小时的收盘价，未结束的时段不计入。部分材料采用[三角洲改枪码大全](https://g.aitags.cn/price2)的整点报价，具体来源见各条曲线。材料与成品在同一整点都有报价时才计算利润，缺失时段断开。历史利润按 13% 估算，列表的当日和 7 日最高取来源公布的单批峰值，可能高于小时图的峰值。二者均不使用本机改价。

### 手动更新制造行情

参考 [moligod 特勤处制造](https://moligod.com/crafting) 的分类和清单。[云码库制造页](https://www.yunmaku.com/crafting) 提供完整配方、用量、等级、耗时和行情快照，[公开物品详情](https://www.yunmaku.com/market-detail?id=37260500001&source=trade) 提供历史走势。页面显示的哈夫币价格随站点发布，实际买卖前请核对游戏内交易行。

按[浏览器测试说明](tests/README.md)准备 Playwright 和 Chromium。在仓库根目录执行以下命令，更新快照与历史走势可各自单独运行。

```sh
node tools/update-crafting.cjs
node tools/update-crafting-history.cjs
node tools/update-crafting-history.cjs --check
node tools/check.mjs
```

更新工具逐页核对公开数据，验证成本和利润后将快照写入 [data/crafting.js](data/crafting.js)。图标清单变化时会重建缩略图。缺价项单独维护在 [tools/crafting-gaps.json](tools/crafting-gaps.json)，同一产物出现完整报价时优先使用完整配方。缺价配方独有的高性能燃油和电子干扰器取公开交易市场的同名、同编号报价。走势图更新逐件读取公开的 7 天图表，压缩连续相同的报价后写入 [data/crafting-history.js](data/crafting-history.js)。历史更新会复用已完成的整点记录，缓存位于 `dist/crafting-cache/`。来源限流时停止访问，待恢复后可重新运行命令续传。访问失败、数据倒退或校验失败时保留相应的旧文件。检查变更后按「部署与维护」发布。

首版历史共 279 件物品，包含云码库的 261 件和物价页来源的 18 件，覆盖 211 项配方的利润走势。可用 `node tools/update-crafting-history.cjs --from-dir 目录` 只读取本地档案。每个已报价物品对应一个 `物品ID.json` 文件，可使用云码库 7 天图表的原始数据对象，或包含 `source`（值为 `aitags`）、`id`、`item`（精确名称）、`labels` 和 `values` 的已核对小时记录。后一种格式沿用物价页的北京时间整点，保留原始来源，不插值。

## 热门物品价格曲线

[打开物价走势](https://caii612473-bot.github.io/-delta-loadouts/market.html)可查看 84 件常用物品，包括[海洋之泪与非洲之心的 7 天对比](https://caii612473-bot.github.io/-delta-loadouts/market.html#item=15080050142&period=168&grain=hour&compare=15080050006)和[笔记本电脑的 30 天日均价](https://caii612473-bot.github.io/-delta-loadouts/market.html#item=15030050007&period=720&grain=day)。选集覆盖珍藏、电子、材料、消耗品、钥匙卡和装备，按常用物品整理，来源未披露成交量。

- 电脑上可按 `/` 查找物品，手机上点「切换物品」。点星标加入自选。列表可按报价或 24 小时涨跌排序。
- 可选 24 小时、7 天、30 天、90 天或全部历史。移动鼠标、触摸曲线或使用方向键可读出具体时刻和报价。小时走势遇到缺失时段会断开，日均价使用当日已有样本的算术平均值。
- 价格单位为哈夫币，时间采用北京时间。区间从最后一次报价往前计算，包含起点。24 小时涨跌与一天前的报价比较，最多向前找一个小时。区间高低、平均值和首尾涨跌均来自原始样本。
- 「对比物品」仅取两个物品同时有报价的时刻，各自按图中的首个值计算涨跌百分比。下方统计与明细展示主物品，导出的 CSV 会包含两者。
- 「记一笔」可手动填写时间和价格。「补录行情」提供当前物品的公开小时数据链接，打开后把完整 JSON 粘贴回来或选择下载的文件。同一时间优先使用手动记录，其次为公开档案，最后用本机导入的报价补缺。可在曲线下方切换是否合并本机报价，或管理、删除个人记录。
- 「数据说明」可下载所有物品的公开报价 CSV。此处也能备份和恢复个人记录及自选列表，恢复时只补充本机没有的记录。个人数据保存在当前浏览器，清除站点数据前请备份，分享链接只携带图表选项。

[三角洲改枪码大全价格走势](https://g.aitags.cn/price2)提供小时参考报价，[价格排行](https://g.aitags.cn/price-rank)用于核对物品名称。参考报价可能与游戏内实时成交价不同。公开档案从 2026 年 9 月 17 日开始，个别物品开始时间较晚。每件物品最近一次报价时间见图表上方。GitHub Pages 展示随提交发布的快照，页面不会在后台定时采集。

## 更新公开物价

在仓库根目录使用 Python 3.10 或更高版本运行下列命令，无需密钥或第三方包。

```sh
python3 tools/update-market.py
python3 tools/update-market.py --check
node tools/check.mjs
git diff --stat -- data/market
```

更新工具按[物品清单](data/market/items.js)逐件读取 7、30 或 90 天的小时报价，保留原有历史。可用 `--item 海洋之泪` 单独更新，或用 `--days 90` 重新核对最近 90 天。`--from-dir 目录` 可从本地的 `<物品 ID>.json` 读取含 `labels` 和 `values` 的来源文件。`--check` 只读校验，不访问网络。

同一时间收到修订价格会更新原值，空值不会覆盖有效报价。网络或数据校验失败时保留原档案。建议在来源保留期内更新，超过 90 天的缺口可能无法补回。检查差异后将 `data/market` 的变动提交至 `main`，再将 `gh-pages` 快进到同一提交即可发布。工具不写入浏览器个人记录，也不代为提交代码。

`data/market` 中各类别的 `start` 为首个北京时间整点，`hours` 为覆盖的小时数，`samples` 表示有效样本数。`ticks` 按小时顺序存放价格，`[价格, 次数]` 表示连续同价，`null` 表示该时段缺失。站点不插值补价。

## 数据与出处

| 来源 | 取值说明 |
| --- | --- |
| [云码库](https://www.yunmaku.com/loadouts) | 采用方案详情页的发布时间及页面标价 |
| [三角洲行动数据库](https://sjz.u79.cn/weapon/) | 采用条目注明的更新日与哈夫币金额 |
| [三角洲改枪码大全](https://g.aitags.cn/delta-force-code) | 采用方案表的上线日期与价格栏 |

只收录原文带有「-烽火地带-」和 21 位数字、字母尾码的完整游戏分享串。短码不自行补全，名称异常、模式冲突的记录不纳入。按尾码去重，保留同一码的多份出处。卡片使用日期较新的参考价，预算筛选按原始整数计算，各档包含上限。综合排序先展示数套不同预算的方案，再交替列出不同游戏物品的方案。标签由来源标题归纳。

`data/catalog.js` 中的 `collected` 表示资料整理日期，`guns` 存放物品信息，`entries` 中每条记录保留完整 `code`、物品键 `gun` 和按日期倒序的 `refs`。每个来源包含 `url`、`date`、以哈夫币为单位的整数 `price` 及可选的 `tag`。补充资料时，请用完整原码并保留可追溯的网页。

## 部署与维护

本项目使用原生 HTML、CSS 和 JavaScript。运行时无需构建、后端或密钥。物资页和路线页的在线底图直接加载腾讯地图工具公开图片，可分别切换为坐标网格和路线示意图。离线打开时不加载外部图片。双击 `index.html` 可以离线浏览。也可在仓库根目录运行 `python3 -m http.server 8080 --bind 127.0.0.1`，然后访问 [本地预览](http://127.0.0.1:8080/)。

GitHub Pages 使用分支的根目录 `/(root)`，入口为 `index.html`，保留 `.nojekyll`。发布分支可在[仓库的 Pages 设置](https://github.com/caii612473-bot/-delta-loadouts/settings/pages)核对。若选用 `gh-pages`，更新 `main` 后请将发布分支快进到对应提交。若选用 `main`，推送到该分支即更新。参阅 [GitHub Pages 发布源文档](https://docs.github.com/zh/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。

- 使用 Node.js 18 或以上运行 `node tools/check.mjs` 检查完整码、重复项、来源、价格、日期与本地资源。
- 运行 `node tools/package.mjs` 在 `dist` 中生成静态站点目录、改枪码 CSV、`烽火物资-点位与线索.csv`、`烽火码库-离线版.html`、`烽火改枪-离线版.html`、`烽火物价-离线版.html`、`烽火制造-离线版.html`、`烽火物资-离线版.html`、`烽火物资-活动档案.csv`、`烽火路线-离线版.html`、`烽火听力-离线版.html` 和 `烽火灵敏度-离线版.html`。八个页面都可以单独打开，放在同一目录时可以互相跳转。该命令也会同步更新 [data/loadouts.csv](data/loadouts.csv)。
- 浏览器回归测试使用 Playwright 和 Chromium，运行方式见 [tests/README.md](tests/README.md)。

## 素材

游戏名称与物品图标归相应权利人所有。图标用于标识游戏基础物品，不展示每套导入结果。原图地址可在各方案详情和[物价图标清单](tools/market-icons.json)中查阅。封面为原创生成插画，详见[素材说明](tools/artwork.md)。[Rajdhani](assets/fonts/rajdhani-OFL.txt) 与 [Noto Sans SC](assets/fonts/notosanssc-OFL.txt) 字体按 SIL Open Font License 使用。
