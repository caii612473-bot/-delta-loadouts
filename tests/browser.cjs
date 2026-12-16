const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { pathToFileURL } = require('node:url');
const { once } = require('node:events');
const root = path.resolve(__dirname, '..');
const base = '/-delta-loadouts/';
const mime = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.woff2':'font/woff2', '.svg':'image/svg+xml', '.webp':'image/webp' };

async function run() {
  let server, browser;
  try {
    let address = process.argv[2];
    if (!address) {
      server = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://127.0.0.1').pathname;
        const file = url.slice(base.length) || 'index.html';
        if (!url.startsWith(base) || !/^(?:index\.html|app\.js|style\.css|data\/catalog\.js|assets\/[a-z0-9./-]+)$/.test(file) || file.includes('..') || !fs.statSync(path.join(root, file), { throwIfNoEntry: false })?.isFile()) {
          res.writeHead(404); res.end(); return;
        }
        res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
        fs.createReadStream(path.join(root, file)).pipe(res);
      });
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      address = 'http://127.0.0.1:' + server.address().port + base;
    }
    const errors = [];
    browser = await chromium.launch();
    const context = await browser.newContext({
      locale: 'zh-CN', viewport: { width: 1440, height: 900 },
      permissions: ['clipboard-read', 'clipboard-write']
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url()); });
    page.setDefaultTimeout(7000);
    const $ = s => page.locator(s);
    const click = s => $(s).first().click();
    const count = async () => Number((await $('#resultCount').textContent()).replaceAll(',', ''));
    const ids = () => $('.card').evaluateAll(nodes => nodes.map(node => node.dataset.id));
    const type = v => $('#query').fill(v);
    const fit = async hint => {
      assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth && document.documentElement.scrollWidth <= innerWidth), true, hint);
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('.card, .card-bottom, .code-preview, .filterbar, .categories, .results-head, .identity, .tabs')].every(n => n.scrollWidth <= n.clientWidth + 1)), true, hint);
    };
    await page.goto(address, { waitUntil: 'load' });
    await $('.card').first().waitFor();
    const { guns, entries } = await page.evaluate(() => window.DELTA_CATALOG);
    const byId = new Map(entries.map(e => [e.code.slice(-21), e]));
    assert.equal(await count(), entries.length);
    assert.ok(entries.length >= 1000 && Object.keys(guns).length >= 68);
    const firstId = (await ids())[0], first = byId.get(firstId);
    const firstName = guns[first.gun].short;
    const expected = predicate => entries.filter(predicate).length;
    const indexOfGun = k => entries.find(e => e.gun === k);
    await page.keyboard.press('/');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'query');
    for (const [q, gun] of [['ak12','ak-12'], ['ＡＫ－１２','ak-12'], ['m7','m7'], ['MK4','mk4'], ['AS Val','as'], ['腾龙','tenglongtujibuqiang'], ['沙鹰','shamozhiying']]) {
      await type(q);
      assert.equal(await count(), expected(e => e.gun === gun), q);
      assert.ok((await ids()).every(id => byId.get(id).gun === gun));
    }
    for (const q of [first.code, firstId, indexOfGun('as').code]) {
      await type(q);
      assert.equal(await count(), 1, q);
    }
    const partial = firstId.slice(-11).toLowerCase();
    await type(partial);
    assert.equal(await count(), expected(e => e.code.toLowerCase().includes(partial)));
    await type('满改');
    assert.equal(await count(), expected(e => e.refs[0].tag === '满改'));
    await type('000不存在的方案');
    assert.equal(await count(), 0);
    assert.ok(await $('#empty').isVisible());
    await click('#empty button');
    assert.equal(await count(), entries.length);

    for (const category of new Set(Object.values(guns).map(g => g.category))) {
      await click('[data-category="' + category + '"]');
      assert.equal(await count(), expected(e => guns[e.gun].category === category), category);
    }
    await click('[data-category="步枪"]');
    const tiers = [0, 10, 20, 30, 50, 80, Infinity].map(x => x * 10000);
    for (let tier = 0; tier < 6; tier++) {
      await $('#budget').selectOption(String(tier));
      assert.equal(await count(), expected(e => guns[e.gun].category === '步枪' && e.refs[0].price > tiers[tier] && e.refs[0].price <= tiers[tier + 1]));
    }
    await click('#reset');
    for (const order of ['low','high','new']) {
      await $('#sort').selectOption(order);
      const data = (await ids()).map(id => byId.get(id).refs[0]);
      for (let i = 1; i < data.length; i++) {
        const prev = data[i - 1], curr = data[i];
        assert.ok(order === 'low' ? prev.price <= curr.price : order === 'high' ? prev.price >= curr.price : prev.date >= curr.date);
      }
    }
    await $('#sort').selectOption('default');
    console.log('搜索、完整码反查、分类、预算与排序通过');
    await click('.card .copy');
    await page.waitForSelector('.copy.copied');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), first.code);
    await click('.card .save');
    await page.reload();
    assert.equal(await $('.card .save').first().getAttribute('aria-pressed'), 'true');
    await click('[data-tab="saved"]'); assert.equal(await count(), 1);
    const download = page.waitForEvent('download');
    await click('#export');
    const csv = fs.readFileSync(await (await download).path(), 'utf8');
    assert.ok(csv.startsWith('\ufeff') && csv.includes(first.code) && csv.includes(first.refs[0].url));
    assert.equal(csv.trimEnd().split('\r\n').length, 2);
    await click('.card .save');
    assert.equal(await count(), 0);
    await click('[data-tab="recent"]'); assert.equal(await count(), 1);
    await click('#clearHistory'); await click('[data-action=cancel]'); assert.equal(await count(), 1);
    await click('#clearHistory'); await click('[data-action=confirm]'); assert.equal(await count(), 0);
    await click('[data-tab="all"]');
    await click('.card h3 button');
    assert.equal(await $('#fullCode').inputValue(), first.code);
    await click('[data-action="link"]');
    await $('#modalStatus').waitFor();
    const deepLink = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(deepLink, address + '#code=' + firstId);
    await page.reload(); assert.equal(await $('#fullCode').inputValue(), first.code);
    await click('[data-action=same]');
    assert.equal(await $('#query').inputValue(), firstName);
    assert.equal(await count(), expected(e => e.gun === first.gun));
    await click('#clearSearch');
    await click('#guide'); assert.ok(await $('#modal').isVisible()); await page.keyboard.press('Escape');
    await click('#sources'); assert.equal(await $('#modalBody .external-list a').count(), 3); await click('#close');
    console.log('复制全文、收藏持久化、CSV、记录清空、详情链接和同款查询通过');
    // Verify that all pages partition the result set without losing rows.
    const visited = [];
    for (;;) {
      visited.push(...await ids());
      const nextPage = $('#pages [aria-label="下一页"]');
      if (await nextPage.isDisabled()) break;
      await nextPage.click();
    }
    assert.equal(visited.length, entries.length);
    assert.deepEqual(new Set(visited), new Set(byId.keys()));
    await click('#pages [data-page="1"]');
    assert.equal((await ids())[0], firstId);
    if (!process.argv[2]) {
      const missing = await page.evaluate(async () => {
        const imgs = await Promise.all(Object.keys(window.DELTA_CATALOG.guns).map(async key => {
          const img = new Image(); img.src = './assets/gear/' + key + '.webp';
          try { await img.decode(); return img.naturalWidth > 0 ? '' : key; } catch { return key; }
        }));
        return imgs.filter(Boolean);
      });
      assert.deepEqual(missing, []);
    }
    console.log('所有分页覆盖和静态图片检查通过');
    for (const width of [320, 360, 375, 390, 414, 600, 641, 740, 768, 915, 951, 975, 1024, 1051, 1180, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: width < 350 ? 640 : 860 });
      await $('#sort').selectOption('low');
      for (const view of ['grid', 'list']) {
        await click('.switcher [data-view="' + view + '"]');
        await fit(width + 'px ' + view);
      }
    }
    await page.setViewportSize({ width: 360, height: 800 });
    await click('[data-tab="all"]');
    await click('.card .save');
    await click('.card h3 button');
    await fit('窄屏详情');
    await page.keyboard.press('Escape');
    await click('[data-tab="saved"]');
    assert.equal(await count(), 1);
    await click('.card .save');
    await click('[data-tab="all"]');
    await click('.switcher [data-view="grid"]');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
      document.execCommand = () => false;
    });
    await click('.card .copy');
    assert.equal(await $('#fullCode').inputValue(), first.code);
    assert.deepEqual(await $('#fullCode').evaluate(el => [el.selectionStart, el.selectionEnd]), [0, first.code.length]);
    await click('#close');
    await click('[data-tab=recent]'); assert.equal(await count(), 0);
    console.log('18 种页面宽度和复制受限时的手动复制通过');

    const offline = path.join(root, 'dist', '烽火码库-离线版.html');
    if (fs.existsSync(offline)) {
      await context.setOffline(true);
      await page.goto(pathToFileURL(offline).href);
      await $('.card').first().waitFor();
      assert.equal(await count(), entries.length);
      await type(firstName);
      assert.equal(await count(), expected(e => e.gun === first.gun));
      assert.ok(await $('.gear').first().evaluate(el => el.complete && el.naturalWidth > 0));
      assert.ok(await page.evaluate(() => performance.getEntriesByType('resource').every(r => !r.name.startsWith('http'))));
      console.log('离线 HTML 无网络浏览与搜索通过');
    }
    assert.deepEqual(errors, []);
    console.log('浏览器回归通过 ' + address);
  } finally {
    await browser?.close();
    if (server) server.close();
  }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
