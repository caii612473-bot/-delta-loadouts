'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { serve } = require('./serve.cjs');
const root = resolve(__dirname, '..');
const tileCheck = process.env.CHECK_TILES === '1';
const artHost = 'https://game.gtimg.cn/images/dfm/cp/a20240729directory/img/';
const widths = [300, 320, 345, 360, 375, 390, 414, 450, 451, 490, 491, 535, 536, 600, 660, 661,
  760, 761, 818, 819, 915, 916, 920, 921, 950, 1000, 1001, 1100, 1250, 1251, 1366, 1512, 1920];
const frames = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
const overview = '[data-view="spawns"]';
const entrance = '[data-view="entrance"]';
const full = '[data-view="route"]';
const primary = '[data-variant="0"]';
const alternate = '[data-variant="1"]';
async function test() {
  let server, browser;
  try {
    let base = process.argv[2];
    if (!base) ({ server, address: base } = await serve(root));
    const url = base + 'routes.html';
    browser = await chromium.launch();
    const context = await browser.newContext({
      viewport: { width: 1440, height: 910 }, locale: 'zh-CN', permissions: ['clipboard-read', 'clipboard-write']
    });
    const errors = [];
    function observe(page) {
      page.setDefaultTimeout(12000);
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', r => { if (r.status() >= 400) errors.push([r.status(), r.url()]); });
      page.on('requestfailed', r => {
        if (r.failure()?.errorText !== 'net::ERR_ABORTED' && !r.url().startsWith(artHost)) errors.push(r.url());
      });
    }
    const page = await context.newPage();
    observe(page);
    const $ = s => page.locator(s);
    const click = s => $(s).click();
    const read = () => page.evaluate(() => navigator.clipboard.readText());
    const jump = async hash => { await page.goto(url + hash); await frames(page); };
    const stopTiles = async p => p.route(artHost + '**', r => r.abort());
    if (!tileCheck) await stopTiles(page);
    await page.goto(base, {waitUntil:'domcontentloaded'});
    await click('.tabs .route-link');
    await $('#directions li').first().waitFor();
    assert.equal(page.url(), url + '#spawn=05');
    assert.equal(await $('.tabs [aria-current=page]').textContent(), '攻楼路线');
    assert.equal(await $('#spawnList button').count(), 14);
    assert.match(await $('#mapTitle').textContent(), /05.*军营东侧公路.*西楼西门/);
    if (tileCheck) {
      const waitTiles = async (name, folder) => {
        await page.waitForFunction(({ name, folder }) => {
          const tiles = [...document.querySelectorAll('#tiles img')];
          return tiles.some(i => i.src.includes(folder)) && tiles.every(i => i.naturalWidth && !i.hidden) &&
            document.getElementById('layerStatus').textContent === name;
        }, {name, folder}, {timeout: 25000});
      };
      await waitTiles('在线底图', 'map_db/');
      for (const hash of ['#spawn=05&view=entrance', '#spawn=05&plan=alternate&view=entrance', '#spawn=08&view=entrance']) {
        await jump(hash);
        await waitTiles('行政楼 · 一层', 'daba_1f/');
      }
      await click(overview);
      await waitTiles('在线底图', 'map_db/');
      await stopTiles(page);
      console.log('在线大坝地图及西楼两处、东楼一处入口的一层底图加载通过');
    } else {
      await page.waitForFunction(() => document.getElementById('layerStatus').textContent === '示意底图');
    }
    await click('#toggleTiles');
    await frames(page);
    assert.equal(await $('#tiles img').count(), 0);
    assert.ok(await $('#network path').getAttribute('d'));
    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 500 ? 730 : 812 });
      await click(overview);
      await frames(page);
      const check = await page.evaluate(() => {
        const all = [...document.querySelectorAll('#markers .start-pin')];
        const boxes = all.map(el => el.getBoundingClientRect());
        const collision = boxes.some((b, i) => boxes.some((a, j) => i !== j &&
          b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top));
        const selectors = '.top-inner,.tabs,.route-heading,#spawnList,#spawnList button,.route-board,.plan-choice,#plans button,.map-title,.map-title h2,.steps-head,.instructions,#mapKey';
        const overflow = [...document.querySelectorAll(selectors)].some(n => n.scrollWidth > n.clientWidth + 1);
        return [all.length, collision, overflow, document.body.scrollWidth > innerWidth];
      });
      assert.deepEqual(check, [14, false, false, false], '总览和页面宽度 ' + width);
    }
    console.log(widths.length + ' 档宽度通过，14 个出生点总览均不重叠');
    await page.setViewportSize({width:1366, height:850});
    await frames(page);
    const scenarios = await page.evaluate(() => window.RouteCore.routes.map(r => ({
      number: r.number, name: r.name, id: r.id, plans:r.plans.map(p => ({
        via:p.via, goal:p.goal.title, steps:p.legs.map(l => l.title)
      }))
    })));
    let count = 0;
    for (const route of scenarios) {
      await click(overview);
      await click(`[data-key="spawn-${route.number}"]`);
      await frames(page);
      assert.equal(page.url(), url + '#spawn=' + route.number);
      assert.equal(await $('#spawnList [aria-pressed=true]').getAttribute('data-spawn'), route.number);
      for (const [i, plan] of route.plans.entries()) {
        await click(i ? alternate : primary);
        await frames(page);
        assert.equal(await $('#plans [aria-pressed=true] strong').textContent(), plan.via);
        assert.ok((await $('#mapTitle').textContent()).includes(route.name));
        assert.equal(await $('#mapTitle strong').textContent(), plan.goal);
        assert.equal(await $('#markers .waypoint').count(), plan.steps.length + 1);
        assert.equal(await $('#directions li').count(), plan.steps.length);
        assert.equal(await $('#lines .trail').count(), plan.steps.length);
        assert.ok(await $('#lines .direction').count() > 0);
        assert.equal(await $('#lines .cable').count(), route.number === '12' && !i ? 2 : 0);
        // Walk the complete itinerary in the browser, checking the highlighted segment and share state.
        const trouble = await page.evaluate(async steps => {
          const get = id => document.getElementById(id);
          const frame = () => new Promise(done => requestAnimationFrame(done));
          get('startSteps').click();
          for (const [index, title] of steps.entries()) {
            await frame();
            const selected = get('directions').querySelector('[aria-pressed=true]');
            if (get('stepNav').hidden || Number(selected?.dataset.leg) !== index ||
                !get('segment').textContent.includes(title) || !location.hash.includes('step=' + (index + 1)) ||
                get('prevStep').disabled !== (index === 0) || get('nextStep').disabled !== (index === steps.length - 1)) return title;
            const lines = get('lines').querySelectorAll('.trail:not(.dim) .trace');
            if (lines.length !== 1) return '高亮 ' + title;
            const r = lines[0].getBoundingClientRect(), host = get('scene').getBoundingClientRect();
            if (r.left < host.left || r.top < host.top || r.right > host.right || r.bottom > host.bottom) return '越界 ' + title;
            if (index < steps.length - 1) get('nextStep').click();
          }
          get('startSteps').click();
          await frame();
          return '';
        }, plan.steps);
        assert.equal(trouble, '', route.number + ' ' + plan.via + ' ' + trouble);
        count += plan.steps.length;
      }
    }
    console.log(`逐点点击、主备切换和 ${count} 个分段定位通过`);
    await jump('#spawn=08');
    await click('[data-key="step-0"]');
    assert.equal(page.url(), url + '#spawn=08&step=1');
    await click('#nextStep');
    assert.match(await $('#segment').textContent(), /停车场西口/);
    await click('#prevStep');
    assert.match(await $('#segment').textContent(), /南墙缺口/);
    await click(full);
    await click('[data-key="entrance"]');
    assert.equal(page.url(), url + '#spawn=08&view=entrance');
    await click(alternate);
    await click('[data-leg="1"]');
    await click('#share');
    assert.equal(await read(), url + '#spawn=08&plan=alternate&step=2');
    await page.reload();
    assert.equal(await $(alternate).getAttribute('aria-pressed'), 'true');
    assert.equal(await $('[data-leg="1"]').getAttribute('aria-pressed'), 'true');
    await click('#copy');
    assert.match(await read(), /机密大坝.*08.*备选\n主变北侧丁字口 → 行政区南侧公路 → 工地南墙缺口 → 西楼正门/);
    await click('#help');
    assert.equal(await $('#sources a').count(), 4);
    await page.keyboard.press('Escape');
    assert.ok(await $('#guide').isHidden());
    await click(entrance);
    await frames(page);
    const path = () => $('#lines .trail:not(.dim) .trace').first().getAttribute('d');
    const orig = await path();
    await $('#viewport').focus();
    await page.keyboard.press('+');
    await frames(page);
    assert.notEqual(await path(), orig);
    await page.keyboard.press('Home');
    await frames(page);
    assert.equal(await path(), orig);
    const box = await $('#viewport').boundingBox();
    await page.mouse.move(box.x + 80, box.y + 130);
    await page.mouse.down();
    await page.mouse.move(box.x + 170, box.y + 160, { steps:6 });
    await page.mouse.up();
    await frames(page);
    assert.notEqual(await path(), orig);
    await click('#fit');
    await frames(page);
    assert.equal(await path(), orig);
    console.log('路线复制、分享还原、一层入口、图标、键盘和拖动复位通过');
    await click('#lootJump');
    await $('#pinCard .route-open').waitFor();
    assert.ok(page.url().includes('pin=' + scenarios[7].id));
    assert.equal(await $('#mode').inputValue(), '机密');
    assert.equal(await $('#pinCard .route-open').getAttribute('href'), './routes.html#spawn=08');
    await click('#pinCard .route-open');
    await $('#spawnList').waitFor();
    assert.equal(page.url(), url + '#spawn=08');
    for (const mode of ['常规', '机密', '']) {
      await page.goto(base + 'loot.html#' + new URLSearchParams({ map:'daba', mode, layers:'spawns', pin:scenarios[4].id }));
      await $('#pinCard.is-spawn').waitFor();
      assert.equal(await $('#pinCard .route-open').count(), mode === '常规' ? 0 : 1);
    }
    const other = await page.evaluate(() => window.LootCore.maps.find(m => m.key === 'cgxg').spawns[0].id);
    await page.goto(base + 'loot.html#layers=spawns&pin=' + other);
    await $('#pinCard.is-spawn').waitFor();
    assert.equal(await $('#pinCard .route-open').count(), 0);
    console.log('机密难度、不同地图与物资卡片双向跳转通过');
    const touch = await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:320,height:670}});
    observe(touch);
    await stopTiles(touch);
    await touch.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {value:undefined}));
    await touch.goto(url + '#spawn=99&step=99');
    await touch.tap('#pickStart');
    await touch.tap('[data-key="spawn-13"]');
    assert.equal(touch.url(), url + '#spawn=13');
    await touch.tap('[data-spawn="12"]');
    await touch.tap(alternate);
    await touch.tap('[data-leg="0"]');
    await touch.tap('#nextStep');
    assert.equal(touch.url(), url + '#spawn=12&plan=alternate&step=2');
    await touch.tap('#share');
    assert.equal(await touch.inputValue('#fullCode'), touch.url());
    await touch.tap('#copyDialog .close');
    await touch.tap('#copy');
    assert.ok((await touch.inputValue('#fullCode')).includes('山腰公路南弯'));
    await touch.close();
    console.log('手机点选、切换备选路线、翻步和受限剪贴板手动复制通过');
    const file = join(root, 'dist', '烽火路线-离线版.html');
    if (existsSync(file)) {
      const offline = await browser.newContext({ offline:true });
      const op = await offline.newPage();
      observe(op);
      const requests = [];
      op.on('request', r => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
      await op.goto(pathToFileURL(file).href + '#spawn=11&view=entrance');
      await op.locator('#markers .door-pin').waitFor();
      assert.equal(await op.textContent('#layerStatus'), '离线示意图');
      assert.ok(await op.locator('#toggleTiles').isHidden());
      assert.equal(await op.locator('#tiles img').count(), 0);
      await op.click('#lootJump');
      await op.locator('#pinCard .route-open').waitFor();
      await op.click('#pinCard .route-open');
      await op.locator('#spawnList').waitFor();
      assert.ok(op.url().endsWith('#spawn=11'));
      assert.equal(await op.innerText('#mapTitle strong'), '东楼正门');
      assert.deepEqual(requests, []);
      await offline.close();
      console.log('离线版入口示意、物资图双向定位和无联网请求通过');
    }
    assert.deepEqual(errors, []);
    console.log('机密大坝路线页浏览器回归通过', base);
  } finally { if (browser) await browser.close(); if (server) server.close(); }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
