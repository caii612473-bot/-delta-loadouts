'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { serve } = require('./serve.cjs');
const root = resolve(__dirname, '..');
const start = Date.parse('2026-12-18T00:00:00+08:00');
const end = Date.parse('2027-01-11T00:00:00+08:00');
const today = start + 3600000;
const maps = { daba: 9, cgxg: 11, htjd: 13, bks: 12, cxjy: 0, az3: 10 };
const settle = p => p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

async function test() {
  let server, browser;
  try {
    let base = process.argv[2];
    if (!base) ({ server, address: base } = await serve(root));
    browser = await chromium.launch();
    const errors = [], posted = [];
    const open = async (mobile = false) => {
      const ctx = await browser.newContext({
        locale: 'zh-CN', timezoneId: 'America/Los_Angeles', isMobile: mobile, hasTouch: mobile,
        permissions: ['clipboard-read', 'clipboard-write'],
        viewport: mobile ? { width: 375, height: 790 } : { width: 1366, height: 890 }
      });
      await ctx.addInitScript(time => { window.nowForTest = time; Date.now = () => window.nowForTest; }, today);
      await ctx.route('https://game.gtimg.cn/**', route => route.abort('failed'));
      await ctx.route('https://github.com/**/issues/**', route => { posted.push(route.request().url()); return route.abort(); });
      const p = await ctx.newPage();
      p.setDefaultTimeout(6500);
      p.on('pageerror', error => errors.push(error.message));
      p.on('response', r => { if (r.status() >= 400) errors.push([r.status(), r.url()]); });
      return p;
    };
    const page = await open(), $ = s => page.locator(s);
    const click = s => $(s).first().click();
    const clock = async (time, force = true) => {
      await page.evaluate(({ time, force }) => {
        window.nowForTest = time;
        if (force) window.dispatchEvent(new Event('pageshow'));
      }, { time, force });
      await settle(page);
    };
    const reload = async hash => {
      await page.goto(base + 'loot.html' + hash, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.querySelector('#maps button'));
      await settle(page);
    };
    await reload('');
    assert.equal(await $('#eventName').textContent(), '阿萨拉暖冬节');
    assert.equal(await $('.event-pin').count(), 0);
    assert.match(await $('#eventClock').textContent(), /剩 23 天 23 小时/);
    await click('#eventFocus');
    await settle(page);
    assert.equal(await $('.event-pin').count(), 9);
    assert.equal(await $('.loot-pin,.spawn-pin').count(), 0);
    assert.equal(await $('.event-row').count(), 10);
    assert.equal(await $('#viewBar').isVisible(), false);
    for (const [map, count] of Object.entries(maps)) {
      await click('[data-map="' + map + '"]');
      await settle(page);
      assert.equal(await $('.event-pin').count(), count, map);
      assert.equal(await $('.event-row').count(), count && count + 1, map);
      if (!count) assert.match(await $('#list').innerText(), /不含潮汐监狱/);
    }
    await click('[data-map="daba"]');
    await click('[data-event-filter="winter26-tree"]');
    await settle(page);
    assert.equal(await $('.event-pin').count(), 3);
    assert.equal(await $('.event-row').count(), 3);
    await click('.event-pin');
    const pin = await $('#pinCard [data-save]').getAttribute('data-save');
    assert.match(pin, /^event-winter26-tree-daba-/);
    assert.match(await $('#pinCard').innerText(), /玩家标注，待实测/);
    assert.doesNotMatch(await $('#pinCard').innerText(), /本站暂无报价|物价走势/);
    assert.equal(await $('#pinCard .price-return').count(), 0);
    assert.equal(await $('#pinCard a').count(), 2);
    await click('#pinCard [data-save]');
    await click('#spawnLayer');
    await click('#lootLayer');
    await click('#share');
    const shared = await page.evaluate(() => navigator.clipboard.readText());
    const params = new URLSearchParams(new URL(shared).hash.slice(1));
    assert.equal(params.get('layers'), 'both');
    assert.equal(params.get('events'), '1');
    assert.equal(params.get('event'), 'winter26-tree');
    assert.equal(params.get('list'), 'events');
    assert.equal(params.get('pin'), pin);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await $('#pinCard.is-event').waitFor();
    assert.equal(await $('#pinCard [data-save]').getAttribute('data-save'), pin);
    assert.equal(await $('#pinCard [data-save]').getAttribute('aria-pressed'), 'true');
    await click('#bookmarks');
    assert.equal(await $('.event-row').count(), 1);
    assert.equal(await $('.event-row').getAttribute('data-row'), pin);
    await click('#bookmarks');
    await click('#fit');
    await click('[data-event-filter=""]');
    await click('[data-list="spawns"]');
    assert.equal(await $('.spawn-row').count(), 14);
    await click('[data-list="loot"]');
    assert.ok(await $('.point-row').count());
    await click('[data-list="events"]');
    assert.equal(await $('.event-row').count(), 10);
    console.log('六图活动覆盖、限时筛选、分享还原、收藏和三层清单切换通过');

    for (const width of [300, 320, 375, 414, 540, 680, 768, 801, 920, 1024, 1280, 1420]) {
      await page.setViewportSize({ width, height: width < 400 ? 650 : 865 });
      for (const [key, count] of Object.entries(maps)) {
        await page.evaluate(key => document.querySelector('[data-map="' + key + '"]').click(), key);
        await settle(page);
        const issues = await page.evaluate(count => {
          const view = document.querySelector('#viewport'), issues = [];
          view.scrollIntoView({ block: 'center' });
          if (document.querySelectorAll('.event-pin').length !== count) issues.push('活动标记遗失');
          if (document.querySelectorAll('.spawn-pin').length !== Number(document.querySelector('#spawnCount').textContent)) issues.push('出生标记遗失');
          const selector = 'body,.list-head,.event-row,#eventBar,#eventFilters,#viewBar,#layerBar,#maps button,#legend';
          for (const el of document.querySelectorAll(selector)) {
            if (el.scrollWidth > el.clientWidth + 1) issues.push(el.id || el.className || el.tagName);
          }
          const pins = [...view.querySelectorAll('button')];
          const rects = pins.map(el => el.getBoundingClientRect());
          for (const [i, pin] of pins.entries()) {
            const box = rects[i];
            const x = box.left + box.width / 2, y = box.top + box.height / 2;
            if (!pin.contains(document.elementFromPoint(x, y))) issues.push('无法点击 ' + pin.dataset.first);
            if (!pin.matches('.event-pin,.spawn-pin')) continue;
            for (const [j, other] of rects.entries()) {
              if (i === j) continue;
              const gap = Math.hypot(x - other.left - other.width / 2, y - other.top - other.height / 2);
              if (gap < (box.width + other.width) / 2 - 2) issues.push('遮挡 ' + pin.dataset.first);
            }
          }
          return issues;
        }, count);
        assert.deepEqual(issues, [], key + ' · ' + width + 'px ' + issues);
      }
    }
    console.log('12 档屏宽、六图三层叠加和点击区域通过');

    const search = q => $('#lootSearch').fill(q);
    await search('大坝 平安果树');
    assert.equal(await $('.event-row').count(), 3);
    await search('特殊兵种');
    await settle(page);
    assert.equal(await $('.event-row').count(), 1);
    assert.equal(await $('.event-pin').count(), 0);
    await click('.event-row [data-jump]');
    assert.match(await $('#pinCard').innerText(), /文字线索/);
    assert.doesNotMatch(await $('#pinCard').innerText(), /NaN|undefined/);
    await search('联动纸箱');
    assert.equal(await $('.event-row').count(), 0);
    assert.match(await $('#searchInfo').innerText(), /已结束/);
    await click('#viewArchive');
    assert.equal(await $('#archiveBody .active').count(), 1);
    assert.match(await $('#archiveBody .past').innerText(), /裸蛇/);
    assert.equal(await $('#archiveBody .past [data-focus]').count(), 0);
    await click('#archiveBody [data-focus]');
    await search('行政楼');
    assert.equal(await $('#lootLayer').getAttribute('aria-pressed'), 'true');
    await search('大坝 复活点 1');
    await settle(page);
    assert.equal(await $('.spawn-pin').count(), 1);
    assert.equal(await $('.event-pin').count(), 0);
    console.log('活动物资检索、全图线索、过期查询及常驻物资和出生点搜索通过');

    await reload('#map=daba&layers=events&pin=' + pin);
    await click('#correctEvent');
    assert.equal(await $('#reportItem').inputValue(), '暖冬平安果树');
    assert.match(await $('#spotText').textContent(), /网格 .* · X \d+ \/ Y \d+/);
    await $('#reportMap').selectOption('az3');
    assert.equal(await $('#spotField').isVisible(), false);
    assert.equal(await $('#reportLocation').inputValue(), '');
    await $('#reportMode').selectOption('机密');
    const details = '这是一条测试\n<&># / + 30%';
    await $('#reportDetails').fill(details);
    await click('#pickPoint');
    await $('#pickDialog[open]').waitFor();
    assert.match(await $('#mapTitle').innerText(), /AZ3/);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await $('#reportDialog[open]').waitFor();
    assert.match(await $('#mapTitle').innerText(), /零号大坝/);
    const spot = await $('#spotText').textContent();
    assert.match(spot, /网格 .* · X \d+ \/ Y \d+/);
    await $('#reportLocation').fill('某区域');
    await $('#reportEvidence').fill('https://example.org/?a=1&b=2');
    await click('#reportForm [type="submit"]');
    const url = new URL(await $('#sendReport').getAttribute('href'));
    assert.equal(url.hostname, 'github.com');
    assert.equal(url.pathname, '/caii612473-bot/-delta-loadouts/issues/new');
    assert.equal(url.searchParams.get('title'), '【活动物资】AZ3 核电站 · 暖冬平安果树');
    assert.ok(url.searchParams.get('body').includes('pin=' + pin));
    for (const value of ['机密', spot, details, '某区域', 'https://example.org/?a=1&b=2']) {
      assert.ok(url.searchParams.get('body').includes(value), value);
    }
    await click('#copyReport');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await $('#reportText').inputValue());
    await click('#editReport');
    assert.equal(await $('#reportDetails').inputValue(), details);
    await click('#pickPoint');
    await page.keyboard.press('Escape');
    await $('#reportDialog[open]').waitFor();
    assert.equal(await $('#spotText').textContent(), spot);
    await page.keyboard.press('Escape');
    assert.equal(await $('#pinCard [data-save]').getAttribute('data-save'), pin);
    console.log('投稿纠错、切图、键盘选点、撤销、预览、复制和 Issue 链接通过');

    await reload('#map=daba&layers=events');
    await clock(start - 1000);
    assert.equal(await $('#eventName').textContent(), '潜龙谍影Δ纸箱');
    assert.equal(await $('.event-pin').count(), 0);
    assert.equal(await $('.event-row').count(), 1);
    await $('#mode').selectOption('终夜');
    assert.equal(await $('.event-row').count(), 0);
    await $('#mode').selectOption('');
    await click('#openArchive');
    assert.equal(await $('#archiveBody .upcoming').count(), 1);
    assert.match(await $('#archiveBody .upcoming').innerText(), /1 秒后开启/);
    await clock(start);
    assert.equal(await $('#archiveBody .upcoming').count(), 0);
    assert.match(await $('#archiveBody .active').innerText(), /阿萨拉暖冬节/);
    await page.keyboard.press('Escape');
    assert.equal(await $('.event-pin').count(), 9);
    await clock(end - 72 * 3600000 - 1);
    assert.equal(await $('.event-pin.urgent').count(), 0);
    await clock(end - 72 * 3600000);
    assert.equal(await $('.event-pin.urgent').count(), 9);
    await click('.event-pin');
    await clock(end - 1);
    assert.match(await $('#pinCard').innerText(), /剩 1 秒/);
    await clock(end, false);
    await page.waitForFunction(() => !document.querySelector('.event-pin'));
    assert.equal(await $('#pinCard').isVisible(), false);
    assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).has('pin'), false);
    assert.equal(await $('#bookmarkCount').textContent(), '0');
    assert.equal(await $('.event-row').count(), 0);
    await click('#openArchive');
    assert.equal(await $('#archiveBody .past').count(), 2);
    assert.equal(await $('#archiveBody [data-focus]').count(), 0);
    await click('[data-campaign="winter26"] summary');
    assert.match(await $('#archiveBody details[open]').innerText(), /水泥厂西侧/);
    await page.keyboard.press('Escape');
    await reload('#map=daba&layers=events&pin=' + pin);
    assert.equal(await $('.event-pin').count(), 0);
    assert.equal(await $('#pinCard').isVisible(), false);
    assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).has('pin'), false);
    console.log('跨时区交接、预告、临期红标、到期自动隐藏、旧收藏与失效分享通过');

    const phone = await open(true);
    await phone.goto(base + 'loot.html#map=bks&layers=events', { waitUntil: 'domcontentloaded' });
    await phone.locator('.event-pin').first().tap();
    await phone.tap('#correctEvent');
    await phone.tap('#pickPoint');
    await settle(phone);
    const rect = await phone.locator('#viewport').boundingBox();
    await phone.touchscreen.tap(rect.x + rect.width * 0.45, rect.y + rect.height * 0.5);
    await phone.locator('#reportDialog[open]').waitFor();
    assert.match(await phone.locator('#spotText').textContent(), /网格/);
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const file = join(root, 'dist', '烽火物资-离线版.html');
    if (!process.argv[2] && existsSync(file)) {
      const offline = await open();
      const requests = [];
      offline.on('request', req => { if (/^https?:/.test(req.url())) requests.push(req.url()); });
      await offline.context().setOffline(true);
      await offline.goto(pathToFileURL(file).href + '#map=az3&layers=events');
      await offline.locator('.event-pin').first().waitFor();
      assert.equal(await offline.locator('.event-pin').count(), maps.az3);
      await offline.locator('.event-row [data-jump]').first().click();
      assert.match(await offline.locator('#pinCard').innerText(), /果树/);
      await offline.click('#openArchive');
      assert.equal(await offline.locator('#archiveBody .past').count(), 1);
      assert.deepEqual(requests, []);
      console.log('独立 HTML 离线活动点位、档案和无联网请求通过');
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(posted, []);
    console.log('手机触摸选点通过。未提交任何 Issue。活动浏览器测试通过 ' + base);
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
