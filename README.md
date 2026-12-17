# 烽火码库

[打开烽火码库](https://caii612473-bot.github.io/-delta-loadouts/) · [物价走势](https://caii612473-bot.github.io/-delta-loadouts/market.html) · [听力测试](https://caii612473-bot.github.io/-delta-loadouts/hearing.html) · [下载改枪码 CSV](https://caii612473-bot.github.io/-delta-loadouts/data/loadouts.csv) · [查看资料](data/catalog.js) · [反馈失效码](https://github.com/caii612473-bot/-delta-loadouts/issues/new)

《三角洲行动》国服烽火地带的非官方游戏分享码索引。2026 年 12 月 16 日整理，共 1,094 条去重方案，覆盖 68 款游戏物品。资料来自玩家社区，未经游戏客户端逐条导入验证，价格和适用性请以游戏内预览为准。

## 使用

- 按 `/` 聚焦搜索。支持完整分享码、尾码、标签和枪名，如 `AK-12`、`AK12` 或 `腾龙`。
- 按武器类别和哈夫币预算筛选，可切换卡片、列表视图，也可以按资料日期或价格排序。
- 「复制改枪码」会复制带枪名和模式的完整字符串。进入游戏内的「改枪台」，在「改装」的「方案」中选择「方案导入」。[导入图文参考](https://gl.ali213.net/html/2025-1/1600315.html)
- 点击卡片可查看完整码、原始出处、历史报价和同款方案。在线版可以分享指向单条方案的链接。
- 收藏、最近 50 条复制记录和显示偏好仅保存在当前浏览器。可导出当前筛选的全部结果为带 UTF-8 签名的 CSV 文件。

## 脚步听声辨位

[打开听力测试](https://caii612473-bot.github.io/-delta-loadouts/hearing.html)练习脚步方向和远近。戴好立体声耳机，先调低设备音量。点「左声道」与「右声道」核对耳机方向，再点击训练盘的方位、距离试听。可参考[世界卫生组织的安全听声建议](https://www.who.int/zh/news-room/questions-and-answers/item/deafness-and-hearing-loss-safe-listening)。

| 模式 | 练习内容 |
| --- | --- |
| 综合训练 | 同时判断方位、远近，两项都选对才得分 |
| 辨方向 | 声源固定在中距，练习 4 个或 8 个方向 |
| 辨远近 | 声源在正前方，选择近处、中距或远处 |

- 每轮 8、12 或 24 题，地面可选水泥地、木板、草地、雪地或随机。8 方位的 24 题综合训练覆盖所有方位与距离组合。
- 不确定前后时可点「转头重听」，模拟向右转头 30°。转头时脚步位置保持不动，作答时仍按屏幕上方为正前方。重听不扣分，跳过按答错计。
- 键盘可按上排 `Q W E`、中排 `A D`、下排 `Z X C` 来选择方位，`1 2 3` 分别代表近、中、远。焦点在训练盘容器时，空格可以播放或停止，回车可以提交或进入下一题。播放时可按 `Esc` 停止。
- 提交后可对照同一组脚步在所选位置和正确位置的声音。点「查看成绩」会在当前浏览器保存最近 20 轮记录，支持只练错题及清空记录。

页面使用本地音效和双耳脉冲响应模拟空间位置，不需要麦克风。近、中、远是相对距离，与游戏中的实际米数没有固定换算关系，成绩仅供练习。声音由 Kenney 的两组 CC0 素材混合，空间数据来自 Bill Gardner 和 Keith Martin 的 [MIT KEMAR 测量](https://sound.media.mit.edu/resources/KEMAR.html)。详见[音频素材与处理说明](tools/hearing-audio.md)。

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

本项目使用原生 HTML、CSS 和 JavaScript。运行时无需构建、后端、密钥或第三方网络请求。双击 `index.html` 可以离线浏览。也可在仓库根目录运行 `python3 -m http.server 8080 --bind 127.0.0.1`，然后访问 [本地预览](http://127.0.0.1:8080/)。

GitHub Pages 使用分支的根目录 `/(root)`，入口为 `index.html`，保留 `.nojekyll`。发布分支可在[仓库的 Pages 设置](https://github.com/caii612473-bot/-delta-loadouts/settings/pages)核对。若选用 `gh-pages`，更新 `main` 后请将发布分支快进到对应提交。若选用 `main`，推送到该分支即更新。参阅 [GitHub Pages 发布源文档](https://docs.github.com/zh/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。

- 使用 Node.js 18 或以上运行 `node tools/check.mjs` 检查完整码、重复项、来源、价格、日期与本地资源。
- 运行 `node tools/package.mjs` 在 `dist` 中生成静态站点目录、改枪码 CSV、`烽火码库-离线版.html`、`烽火物价-离线版.html` 和 `烽火听力-离线版.html`。三个页面都可以单独打开，放在同一目录时可以互相跳转。该命令也会同步更新 [data/loadouts.csv](data/loadouts.csv)。
- 浏览器回归测试使用 Playwright 和 Chromium，运行方式见 [tests/README.md](tests/README.md)。

## 素材

游戏名称与物品图标归相应权利人所有。图标用于标识游戏基础物品，不展示每套导入结果。原图地址可在各方案详情和[物价图标清单](tools/market-icons.json)中查阅。封面为原创生成插画，详见[素材说明](tools/artwork.md)。[Rajdhani](assets/fonts/rajdhani-OFL.txt) 与 [Noto Sans SC](assets/fonts/notosanssc-OFL.txt) 字体按 SIL Open Font License 使用。
