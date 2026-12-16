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
