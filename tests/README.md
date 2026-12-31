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
node tests/builder-startup.cjs
node tests/builder-links.cjs
node tests/game-code.cjs
```

`builder-links.cjs` 校验配件清单、可行槽位、重复数量、同枪筛选、精校差异及本机记录，并模拟已授权 V2 文件合并和冲突处理。浏览器测试使用临时上下文，覆盖原码反查、试装、解除、窄屏和独立离线版。可添加线上根地址复测。

`builder-startup.cjs` 在手机视口中拦截未标记版本的脚本与样式，模拟主脚本首次下载失败及旧浏览器缺少部分方法的情况，再检查重试、保留配装和切换武器。

`game-code.cjs` 检查游戏原码、自定义清单、精校分享、改枪及制造页在阻止跨站请求时的使用情况，以及三处已关闭入口。可加线上根地址检查部署。

第一项逐枪检查原码对应关系、预算、战备、属性、瞄具偏好、锁定、冲突、重复配件抵扣和分享数据还原。浏览器测试覆盖十档屏宽、原码复制与反查、配装调整、精校笔记、收藏、分享和断网触控。用 `node tests/builder.cjs https://caii612473-bot.github.io/-delta-loadouts/` 可对发布版本执行在线部分。

## 特勤处制造

```sh
node tools/update-crafting-history.cjs --check
node tests/crafting-core.cjs
node tools/package.mjs
node tests/crafting.cjs
```

本地校验无需更新行情。单元测试覆盖分级耗时、费率取整、保本边界、缺价、同一小时的材料与成品报价匹配、历史断档及异常来源数据。浏览器测试覆盖制造台切换、筛选排序、收藏、分享、批次试算、历史曲线、清单复制、CSV、窄屏和离线浏览。可用 `node tests/crafting.cjs https://caii612473-bot.github.io/-delta-loadouts/` 复测发布站点。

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

核心测试检查六图模式组合、条件、楼层、区域、物资别名、房卡说明和所有物价条目，也核对出生点数量、去重、编号搜索和图层独立性。浏览器测试在不同屏宽下检查六图标记能否点击、物资总数、图层开关、筛选、选点、收藏、分享还原、手机触控、离线跳转及旧物价入口的移除。默认拦截在线底图来检查网格降级。设置 `CHECK_TILES=1` 会检查六张图的在线底图响应，需要能访问腾讯地图图片服务。

活动测试使用固定的历史时间和非北京时间的浏览器，覆盖跨期切换、结束前 72 小时、到期隐藏和旧链接恢复。浏览器检查六图三层叠加、12 档宽度下的标记点击区域、无坐标线索、档案、收藏、手机触摸与键盘选点、独立离线 HTML。投稿测试读取预填网址和剪贴板，拦截 GitHub 发帖地址，不会产生真实 Issue。

## 机密大坝攻楼路线

```bash
node tests/routes-core.cjs
node tools/package.mjs
node tests/routes.cjs
CHECK_TILES=1 node tests/routes.cjs https://caii612473-bot.github.io/-delta-loadouts/
```

核心测试检查 14 个机密出生点与物资图一一对应、28 条主备路线的路径接续、三处入口和分享链接。浏览器检查出生点总览的 33 档宽度、全部分段定位、拖动缩放、手机点选、复制降级、分享恢复、物资图双向定位和离线版无联网请求。默认拦截地图图片来检查示意图，`CHECK_TILES=1` 会实际加载大坝底图和三处进楼口的一层平面图。浏览器和数据测试无法确认游戏内每条路线的实时通行情况。

听力测试、灵敏度与物价走势的旧界面用例仅供归档，线上关闭提示由 `game-code.cjs` 检查。
