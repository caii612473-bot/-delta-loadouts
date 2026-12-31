# 浏览器回归测试

先运行 `node tools/check.mjs`。如需测试独立离线版，再运行 `node tools/package.mjs`。浏览器测试使用 Playwright 和 Chromium，站点自身不依赖这些工具。

在项目根目录执行以下命令。已有 Playwright 环境可跳过安装步骤。

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/browser.cjs
```

默认测试在回环地址临时启动只读静态服务，以 GitHub Pages 项目路径 `/-delta-loadouts/` 访问站点。脚本会检查浏览器中实际写入的剪贴板内容、受限剪贴板的降级处理、按条件查询、收藏与历史、导出、分享链接、分页、窄屏布局、图片和离线文件。浏览器上下文与个人日常使用的浏览器隔离。

如需针对已发布站点复测，可运行 `node tests/browser.cjs https://caii612473-bot.github.io/-delta-loadouts/`。测试不会向仓库写入数据，也不会登录游戏。

## 智能改枪

```sh
node tests/builder-core.cjs
node tools/package.mjs
node tests/builder.cjs
```

第一项逐枪检查原码对应关系、预算、战备、属性、瞄具偏好、锁定、冲突、重复配件抵扣和分享数据还原。浏览器测试覆盖十档屏宽、原码复制与反查、配装调整、精校笔记、收藏、分享和断网触控。用 `node tests/builder.cjs https://caii612473-bot.github.io/-delta-loadouts/` 可对发布版本执行在线部分。

## 特勤处制造

```sh
node tools/update-crafting-history.cjs --check
node tests/crafting-core.cjs
node tools/package.mjs
node tests/crafting.cjs
```

本地校验无需更新行情。单元测试覆盖分级耗时、费率取整、保本边界、缺价、同一小时的材料与成品报价匹配、历史断档及异常来源数据。浏览器测试覆盖制造台切换、筛选排序、收藏、分享、批次试算、历史曲线、清单复制、CSV、窄屏和离线浏览。可用 `node tests/crafting.cjs https://caii612473-bot.github.io/-delta-loadouts/` 复测发布站点。

## 物价档案与页面

```sh
python3 tools/update-market.py --check
python3 tests/update_market.py
node tests/market-core.cjs
node tests/market.cjs
```

前两项使用 Python 3.10 以上版本，校验已有档案并在临时目录测试合并、重复更新、缺失值和整批读取失败。后两项检查北京时间换日、日均价、曲线断档、增减幅、个人记录合并、双物品时间对齐、CSV、导入、备份与恢复。浏览器测试覆盖鼠标、触摸、键盘及多个屏幕宽度，并在与北京时间不同的系统时区验证显示结果。

要复测公开站点，请运行 `node tests/market.cjs https://caii612473-bot.github.io/-delta-loadouts/`。测试中的个人记价和导入仅写入隔离的浏览器上下文。

## 自适应灵敏度

```sh
node tests/sensitivity-core.cjs
node tools/package.mjs
node tests/sensitivity.cjs
node tests/sensitivity-axes.cjs
node tests/sensitivity.cjs https://caii612473-bot.github.io/-delta-loadouts/
node tests/sensitivity-axes.cjs https://caii612473-bot.github.io/-delta-loadouts/
```

核心测试检查视野、靶位、角度换算、首次停点、有效样本、方向一致性、自动步幅和稳定性，用有噪声的模拟移动验证能否逐轮接近目标倍率。另检查六种镜别的目标距离、不同角度的转身测量、同比粗估与旧报告补算。浏览器测试用完整 Chromium 进行指针锁定、暂停、自动变速、盲测、跟枪、手机拖动、导出、历史与离线检查，并验证 `#parameters` 入口、按镜别汇总、纯数字复制、校准结果持久化和样本不足时不显示试填值。可重复的鼠标轨迹和 5 cm 尺量使用合成输入，不能替代实体设备与游戏内的手感验证。

分轴测试覆盖水平偏短同时垂直过冲、同方向的两侧偏差冲突、单轴样本不足、俯仰距离和网页转速、600 组模拟轨迹、两个方向各自的统计和手动微调。浏览器分别完成腰射和举枪瞄准，验证两种原值隔离、四项复制、不同 DPI 提示、按方向导出 CSV、历史报告及离线打开。

## 六图物资与出生点

```sh
node tests/loot-core.cjs
node tests/loot-events-core.cjs
node tools/package.mjs
node tests/loot.cjs
node tests/loot-events.cjs
node tests/loot-events.cjs https://caii612473-bot.github.io/-delta-loadouts/
CHECK_TILES=1 node tests/loot.cjs https://caii612473-bot.github.io/-delta-loadouts/
```

核心测试检查六图模式组合、条件、楼层、区域、物资别名、房卡说明和所有物价条目，也核对出生点数量、去重、编号搜索和图层独立性。浏览器测试在不同屏宽下检查六图标记能否点击、物资总数、图层开关、筛选、选点、收藏、分享还原、手机触控、离线跳转及物价双向链接。默认拦截在线底图来检查网格降级。设置 `CHECK_TILES=1` 会检查六张图的在线底图响应，需要能访问腾讯地图图片服务。

活动测试使用固定的历史时间和非北京时间的浏览器，覆盖跨期切换、结束前 72 小时、到期隐藏和旧链接恢复。浏览器检查六图三层叠加、12 档宽度下的标记点击区域、无坐标线索、档案、收藏、手机触摸与键盘选点、独立离线 HTML。投稿测试读取预填网址和剪贴板，拦截 GitHub 发帖地址，不会产生真实 Issue。

## 机密大坝攻楼路线

```bash
node tests/routes-core.cjs
node tools/package.mjs
node tests/routes.cjs
CHECK_TILES=1 node tests/routes.cjs https://caii612473-bot.github.io/-delta-loadouts/
```

核心测试检查 14 个机密出生点与物资图一一对应、28 条主备路线的路径接续、三处入口和分享链接。浏览器检查出生点总览的 33 档宽度、全部分段定位、拖动缩放、手机点选、复制降级、分享恢复、物资图双向定位和离线版无联网请求。默认拦截地图图片来检查示意图，`CHECK_TILES=1` 会实际加载大坝底图和三处进楼口的一层平面图。浏览器和数据测试无法确认游戏内每条路线的实时通行情况。

## 听声辨位测试

```sh
node tests/hearing-core.cjs
node tools/package.mjs
node tests/hearing.cjs
node tests/hearing-dam.cjs
```

第一项检查 15,000 轮出题、计分、历史和重练逻辑，对 240 组立体声信号校验左右侧能量、镜像、声道隔离、方向、峰值及三档远近。另检查 108 对真人和人机脚步的时长、能量、区别和复播一致性。

两项浏览器测试通过 Playwright 在实际 Web Audio 节点上读取音频缓冲区，验证播放结束、重听、输入、手机触控、记录清理和离线播放。大坝测试还覆盖六个区域、身份单项、综合出题、逐题对照、旧版成绩、录音过滤和自备录音盲测。录音使用在测试内生成的 WAV，检查全过程没有上传或持久化。测试只检查软件生成的信号，不测量实体耳机声压或个人辨位能力。

运行 `node tests/hearing.cjs https://caii612473-bot.github.io/-delta-loadouts/` 和 `node tests/hearing-dam.cjs https://caii612473-bot.github.io/-delta-loadouts/` 可以对线上版本执行相同的浏览器回归。
