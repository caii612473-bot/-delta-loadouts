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

## 物价档案与页面

```sh
python3 tools/update-market.py --check
python3 tests/update_market.py
node tests/market-core.cjs
node tests/market.cjs
```

前两项使用 Python 3.10 以上版本，校验已有档案并在临时目录测试合并、重复更新、缺失值和整批读取失败。后两项检查北京时间换日、日均价、曲线断档、增减幅、个人记录合并、双物品时间对齐、CSV、导入、备份与恢复。浏览器测试覆盖鼠标、触摸、键盘及多个屏幕宽度，并在与北京时间不同的系统时区验证显示结果。

要复测公开站点，请运行 `node tests/market.cjs https://caii612473-bot.github.io/-delta-loadouts/`。测试中的个人记价和导入仅写入隔离的浏览器上下文。

## 听声辨位测试

```sh
node tests/hearing-core.cjs
node tools/package.mjs
node tests/hearing.cjs
```

第一项检查 5,400 轮出题、计分、历史和重练逻辑，并对 192 组立体声信号校验左右侧能量、镜像、声道隔离、方向、峰值及三档远近。第三项通过 Playwright 在真实的 Web Audio 音频节点上读取双声道缓冲区，验证静音待机、播放结束、重听、输入、单项与综合测试、手机触控、记录清理和离线播放。测试只检查软件生成的信号，不测量实体耳机声压和个人辨位能力。

运行 `node tests/hearing.cjs https://caii612473-bot.github.io/-delta-loadouts/` 可以对线上版本执行相同的浏览器回归。
