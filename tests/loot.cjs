'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { serve } = require('./serve.cjs');
const root = resolve(__dirname, '..');
const artHost = 'https://game.gtimg.cn/images/dfm/cp/a20240729directory/img/';
const tileCheck = process.env.CHECK_TILES === '1';
const ids = ['daba', 'cgxg', 'htjd', 'bks', 'cxjy', 'az3'];
async function test() {
  let server, browser;
  try {
    let base = process.argv[2];
    if (!base) ({ server, address: base } = await serve(root));
    browser = await chromium.launch();
    const errors = [];
    const context = await browser.newContext({
      locale: 'zh-CN', permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 1440, height: 945 }
    });
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    function observe(p) {
      p.on('pageerror', e => errors.push(e.message));
      p.on('response', r => { if (r.status() >= 400) errors.push([r.status(), r.url()]); });
      p.on('requestfailed', r => {
        if (r.failure()?.errorText === 'net::ERR_ABORTED' || r.url().startsWith(artHost)) return;
        errors.push(r.url());
      });
    }
    observe(page);
    if (!tileCheck) await context.route(artHost + '**', route => route.abort('failed'));
    const $ = selector => page.locator(selector);
    const click = selector => $(selector).first().click();
    const active = async () => $('#maps [aria-pressed=true]').getAttribute('data-map');
    const number = async selector => Number((await $(selector).textContent()).replace(/\D/g, ''));
    const fill = value => $('#lootSearch').fill(value);
    const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    const fit = async hint => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('.tabs,.view-bar,#maps button,#itemGrid button,.title-bar,.list-head,.heading-actions,.filter-line,.result-row,#workspace,#layerBar')].every(el => el.scrollWidth <= el.clientWidth + 1)), hint);
    };
    const checkTiles = async map => {
      if (!tileCheck) return;
      await page.waitForFunction(() => {
        const imgs = [...document.querySelectorAll('#tiles img')];
        return imgs.length > 0 && imgs.every(img => img.complete);
      }, null, { timeout: 25000 });
      assert.ok(await $('#tiles img').evaluateAll(imgs => imgs.every(img => img.naturalWidth === 256)), map);
      assert.equal(await $('#layerStatus').textContent(), '在线底图');
    };
    await page.goto(base);
    await click('.loot-link');
    await $('#maps [data-map]').first().waitFor();
    assert.equal(await active(), 'daba');
    assert.equal(await $('#maps button').count(), 6);
    const count = await page.evaluate(() => window.LootCore.maps.map(m => ({
      key: m.key, size: m.points.length, tips: m.tips.length, starts: m.spawns.length,
      modes: Object.fromEntries(m.modes.map(mode => [mode, m.points.filter(p => p.modes.includes(mode)).length]))
    })));
    assert.deepEqual(count.map(m => m.key), ids);
    assert.deepEqual(count.map(m => m.starts), [14, 22, 8, 11, 13, 14]);
    assert.equal(await $('#lootLayer').getAttribute('aria-pressed'), 'true');
    assert.equal(await $('#spawnLayer').getAttribute('aria-pressed'), 'false');
    assert.equal(await $('.spawn-pin').count(), 0);
    if (!tileCheck) await page.waitForFunction(() => document.querySelector('#layerStatus').textContent === '坐标网格');
    for (const map of count) {
      await click('[data-map=' + map.key + ']');
      await settle();
      assert.equal(await number('#pointCount'), map.size, map.key);
      assert.equal(await number('#tipCount'), map.tips);
      assert.equal(await $('#mapSource').getAttribute('href'), 'https://df.qq.com/cp/a20240729directory/?map=' + map.key);
      assert.equal(await $('#markers button').evaluateAll(pins => pins.reduce((sum, pin) =>
        sum + (Number(pin.textContent) || 1), 0)), map.size, map.key + ' 全图标记完整');
      await checkTiles(map.key);
    }
    await click('#toggleTiles');
    await settle();
    assert.equal(await $('#tiles img').count(), 0);
    await click('#spawnLayer');
    const checkOverlay = async (map, supplies) => {
      await settle();
      const n = await number('#spawnCount');
      assert.equal(n, map.starts, map.key);
      assert.deepEqual(await $('.spawn-pin').allTextContents(),
        Array.from({ length: n }, (_, i) => String(i + 1).padStart(2, '0')), '全图编号 ' + map.key);
      assert.equal(await $('#markers button').evaluateAll(pins => pins.reduce((sum, pin) =>
        sum + (Number(pin.textContent) || 1), 0)), supplies, map.key + ' 出生点不计入物资');
      assert.deepEqual(await page.evaluate(() => {
        document.getElementById('mapPanel').scrollIntoView({ block: 'center', behavior: 'instant' });
        return Array.from(document.querySelectorAll('.spawn-pin,.loot-pin')).filter(pin => {
          const r = pin.getBoundingClientRect();
          return !pin.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }).map(pin => pin.title);
      }), [], map.key + ' 标记中心可点击');
    };
    for (const width of [1440, 1041, 801, 681, 390, 375, 320, 300]) {
      await page.setViewportSize({ width, height: width <= 320 ? 620 : 945 });
      for (const map of count) {
        await click('[data-map=' + map.key + ']');
        await checkOverlay(map, map.size);
      }
      await fit('图层溢出 ' + width);
    }
    await click('#lootLayer');
    for (const map of count) {
      await click('[data-map=' + map.key + ']');
      await checkOverlay(map, 0);
      assert.equal(await $('.spawn-row').count(), map.starts);
      assert.ok(!await $('#kind').isVisible() && await $('#mode').isVisible());
    }
    await click('#spawnLayer');
    await settle();
    assert.equal(await $('#viewport button').count(), 0);
    await click('#openSpawns');
    await page.setViewportSize({ width: 1440, height: 945 });
    await fill('大坝 复活点 01');
    await settle();
    assert.equal(await active(), 'daba');
    assert.equal(await $('.spawn-pin').count(), 1);
    await click('.spawn-pin');
    const spawnId = await $('#pinCard [data-save]').getAttribute('data-save');
    assert.match(spawnId, /^daba-s/);
    assert.match(await $('#pinCard').textContent(), /出生点 01.*网格 [A-T]\d+/);
    await click('#pinCard [data-save]');
    await click('#lootLayer');
    await $('#kind').selectOption('保险箱');
    await settle();
    assert.equal(await $('#pinCard [data-save]').getAttribute('data-save'), spawnId);
    await click('#share');
    const spawnLink = await page.evaluate(() => navigator.clipboard.readText());
    const params = new URLSearchParams(new URL(spawnLink).hash.slice(1));
    assert.equal(params.get('pin'), spawnId);
    assert.equal(params.get('layers'), 'both');
    assert.equal(params.get('kind'), '保险箱');
    await page.reload();
    await $('#pinCard:not([hidden])').waitFor();
    assert.equal(await $('#pinCard [data-save]').getAttribute('aria-pressed'), 'true');
    assert.equal(await $('.spawn-row [data-jump][aria-pressed=true]').getAttribute('data-jump'), spawnId);
    assert.equal(await $('#kind').inputValue(), '保险箱');
    await click('#toggleTiles');
    await click('#fit');
    assert.ok(await $('#pinCard').isHidden());
    await click('#swapList');
    assert.ok(await $('.point-row:not(.spawn-row)').count());
    await click('#bookmarks');
    await settle();
    assert.equal(await $('#lootLayer').getAttribute('aria-pressed'), 'false');
    assert.equal(await $('.spawn-row').count(), 1);
    assert.equal(await $('.spawn-row').getAttribute('data-row'), spawnId);
    await click('.spawn-row [data-save]');
    assert.equal(await number('#bookmarkCount'), 0);
    await click('#bookmarks');
    await checkOverlay(count[0], count[0].size);
    await fill('显卡');
    await settle();
    assert.equal(await $('#tipsView').getAttribute('aria-pressed'), 'true');
    assert.equal(await $('.spawn-pin').count(), await number('#spawnCount'));
    assert.ok(await $('.area-pin').count());
    await click('#clearSearch');
    await click('#pointsView');
    await click('[data-map=cgxg]');
    await $('#mode').selectOption('机密·坠机+山火');
    await $('#kind').selectOption('保险箱');
    await checkOverlay(count[1], await number('#pointCount'));
    await click('#resetFilters');
    await click('#spawnLayer');
    console.log('六图叠加、仅出生点、隐藏图层、编号搜索、独立筛选、按点分享和收藏通过');
    for (const map of count) {
      await click('[data-map=' + map.key + ']');
      for (const [mode, value] of Object.entries(map.modes)) {
        await $('#mode').selectOption(mode);
        assert.equal(await number('#pointCount'), value, map.key + mode);
      }
      await click('#resetFilters');
      await click('#tipsView');
      await settle();
      assert.ok(await $('.area-pin').count() >= 3);
      assert.ok((await $('.tip-row .tip-text').first().textContent()).length >= 5);
      await click('#pointsView');
    }
    console.log('六图和全部难度事件、底图与网格、物资线索和点位合计通过');
    await click('[data-map=bks]');
    await fill('保险箱');
    assert.equal(await active(), 'bks');
    await $('#kind').selectOption('小保险箱');
    const nextMapCount = await $('#maps [data-map=htjd] small').textContent();
    await click('[data-map=htjd]');
    assert.equal(await $('#kind').inputValue(), '小保险箱');
    assert.equal(await number('#pointCount'), parseInt(nextMapCount, 10));
    await fill('反应堆冷却核心');
    assert.equal(await active(), 'az3');
    await click('#clearSearch');
    await click('#pointsView');
    await click('[data-map=cgxg]');
    await $('#mode').selectOption('机密·坠机+山火');
    await $('#gate').selectOption('行动或事件');
    assert.ok(await number('#pointCount'));
    assert.ok((await $('#list').textContent()).includes('山火'));
    await click('[data-map=daba]');
    await $('#kind').selectOption('保险箱');
    await $('#gate').selectOption('需钥匙卡');
    await $('#floor').selectOption('2');
    await $('#area').selectOption('行政楼');
    assert.ok(await number('#pointCount') > 0);
    const first = await $('.point-row').first().getAttribute('data-row');
    await click('.point-row [data-jump]');
    assert.ok((await $('#pinCard').textContent()).includes('2 层'));
    await click('#pinCard [data-save]');
    assert.equal(await number('#bookmarkCount'), 1);
    await click('#share');
    const url = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(new URLSearchParams(new URL(url).hash.slice(1)).get('pin'), first);
    await page.reload();
    await $('#pinCard:not([hidden])').waitFor();
    assert.equal(await $('#gate').inputValue(), '需钥匙卡');
    assert.equal(await $('#floor').inputValue(), '2');
    assert.equal(await $('#area').inputValue(), '行政楼');
    assert.equal(await $('#pinCard [data-save]').getAttribute('aria-pressed'), 'true');
    await click('#resetFilters');
    await click('#next');
    assert.match(await $('#pageIndex').textContent(), /^2 /);
    await click('#prev');
    await settle();
    const size = () => $('#terrain').evaluate(grid => parseFloat(grid.style.backgroundSize));
    const initial = await size();
    await click('#markers .cluster');
    await settle();
    assert.ok(await size() > initial);
    await click('#fit');
    await settle();
    assert.equal(await size(), initial);
    await $('#viewport').focus();
    await page.keyboard.press('=');
    await settle();
    const position = () => $('#terrain').evaluate(g => g.style.backgroundPosition);
    const before = await position();
    await page.keyboard.press('ArrowRight');
    await settle();
    assert.notEqual(await position(), before);
    const rect = await $('#scene').boundingBox();
    const from = await position();
    const x = rect.x + 150, y = rect.y + 160;
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x + 75, y + 21, { steps: 9 }); await page.mouse.up();
    await settle();
    assert.notEqual(await position(), from);
    await click('#fit');
    console.log('楼层与门槛、多条件筛选、跨刷新收藏、分享还原、翻页、键盘和拖动通过');
    await page.keyboard.press('/');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'lootSearch');
    await fill('海泪');
    assert.equal(await active(), 'cxjy');
    assert.ok((await $('#list').textContent()).includes('三级权限卡'));
    await click('.area-pin');
    assert.ok(await $('#clearGroup').isVisible());
    await click('#clearGroup');
    await click('.tip-detail');
    await click('#pinCard [data-save]');
    assert.equal(await number('#bookmarkCount'), 2);
    await click('#bookmarks');
    assert.equal(await number('#pointCount'), 1);
    assert.equal(await active(), 'daba');
    await click('[data-map=cxjy]');
    assert.equal(await number('#tipCount'), 1);
    await click('.tip-row [data-save]');
    await click('[data-map=daba]');
    await click('.point-row [data-save]');
    assert.equal(await number('#bookmarkCount'), 0);
    await click('#bookmarks');
    await fill('大坝 保险箱');
    assert.equal(await active(), 'daba');
    assert.ok((await number('#pointCount')) >= 10);
    await fill('显卡');
    assert.equal(await active(), 'htjd');
    assert.match(await $('#list').textContent(), /黑室/);
    await click('#pointsView');
    assert.equal(await $('#pointLabel').textContent(), '同类容器');
    await click('#searchInfo a');
    await page.waitForFunction(() => document.querySelector('#name')?.textContent === '显卡');
    await click('#whereToFind');
    await $('#lootSearch').waitFor();
    assert.equal(await $('#lootSearch').inputValue(), '显卡');
    await fill('东楼经理室');
    assert.match(await $('#searchInfo').textContent(), /开门卡/);
    await fill('AZ3 核电站');
    assert.equal(await active(), 'az3');
    await fill('不存在的<script>');
    assert.equal(await number('#pointCount'), 0);
    await click('#showAll');
    await click('#help');
    assert.ok(await $('dialog[open]').isVisible());
    await page.keyboard.press('Escape');
    await click('#itemGrid [data-name="鱼月徽权杖首"]');
    assert.equal(await active(), 'cgxg');
    await click('#clearSearch');
    await click('#pointsView');
    for (const width of [1920, 1440, 1180, 1060, 1041, 1010, 961, 921, 906, 801, 800, 761, 720, 681, 665, 600, 540, 480, 446, 424, 390, 375, 360, 320, 300]) {
      await page.setViewportSize({ width, height: 825 });
      await settle();
      await fit('地图页面溢出 ' + width);
    }
    console.log('物资与区域检索、房卡说明、物价双向跳转、空结果、25 档屏宽通过');

    const mobile = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    const phone = await mobile.newPage();
    observe(phone);
    await mobile.route(artHost + '**', route => route.abort());
    await phone.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
      Object.defineProperty(window, 'localStorage', { get() { throw Error('Storage disabled'); } });
    });
    await phone.goto(base + 'loot.html#q=海洋之泪');
    await phone.tap('[data-map=cxjy]');
    await phone.locator('.tip-detail').first().tap();
    await phone.tap('#pinCard [data-save]');
    assert.ok((await phone.locator('#toast').textContent()).includes('临时'));
    await phone.tap('#share');
    assert.ok(await phone.locator('#copyDialog').isVisible());
    assert.ok((await phone.locator('#copyText').inputValue()).includes('pin=cxjy-'));
    await phone.tap('#copyDialog .close');
    await phone.tap('#clearSearch');
    await phone.tap('[data-map=az3]');
    await phone.tap('#zoomIn');
    await phone.tap('#fit');
    assert.equal(await phone.locator('#mapTitle').textContent(), 'AZ3 核电站');
    await phone.tap('#spawnLayer');
    await phone.tap('#lootLayer');
    await phone.locator('.spawn-pin').last().tap();
    assert.match(await phone.locator('#pinCard').textContent(), /出生点 14/);
    await phone.tap('#share');
    assert.match(await phone.locator('#copyText').inputValue(), /layers=spawns.*pin=az3-s/);
    await phone.tap('#copyDialog .close');
    await phone.tap('#fit');
    await phone.locator('.spawn-row [data-jump]').first().tap();
    assert.match(await phone.locator('#pinCard').textContent(), /出生点 01/);
    await mobile.close();

    const file = join(root, 'dist', '烽火物资-离线版.html');
    if (existsSync(file)) {
      const offline = await browser.newContext({ offline: true });
      const op = await offline.newPage();
      observe(op);
      const remoteRequests = [];
      op.on('request', r => { if (/^https?:/.test(r.url())) remoteRequests.push(r.url()); });
      await op.goto(pathToFileURL(file).href + '#item=15080050142');
      assert.equal(await op.locator('#layerStatus').textContent(), '离线网格');
      assert.equal(await op.locator('#mapTitle').textContent(), '潮汐监狱');
      assert.equal(await op.locator('#tiles img').count(), 0);
      await op.click('#searchInfo a');
      await op.waitForFunction(() => document.querySelector('#name')?.textContent === '海洋之泪');
      await op.click('#whereToFind');
      await op.locator('#lootSearch').waitFor();
      assert.equal(await op.locator('#lootSearch').inputValue(), '海洋之泪');
      await op.click('.hearing-link');
      await op.click('.loot-link');
      await op.click('.brand');
      await op.click('.loot-link');
      await op.click('#itemGrid [data-name="浓缩铀样本"]');
      assert.equal(await op.locator('#mapTitle').textContent(), 'AZ3 核电站');
      await op.goto(pathToFileURL(file).href + '#map=cgxg&layers=spawns');
      await op.locator('.spawn-pin').first().waitFor();
      assert.equal(await op.locator('.spawn-pin').count(), 22);
      assert.equal(await op.locator('.loot-pin').count(), 0);
      await op.locator('.spawn-pin').last().click();
      assert.match(await op.locator('#pinCard').textContent(), /出生点 22/);
      assert.deepEqual(remoteRequests, []);
      await offline.close();
      console.log('离线网格、物品图标、价格查询和四个离线页面间跳转通过');
    }
    assert.deepEqual(errors, []);
    console.log('物资点位浏览器测试通过', base);
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
  }
}
test().catch(e => { console.error(e); process.exitCode = 1; });
