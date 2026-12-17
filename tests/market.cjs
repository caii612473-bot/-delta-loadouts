'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { serve } = require('./serve.cjs');
const M = require('../market-core.js');
const root = path.resolve(__dirname, '..');
const fmt = v => v.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
const price = '32,000,040';

async function run() {
  let server, browser;
  try {
    let address = process.argv[2];
    if (!address) ({ server, address } = await serve(root));
    const errors = [];
    browser = await chromium.launch();
    const context = await browser.newContext({
      locale: 'zh-CN', timezoneId: 'America/New_York', viewport: { width: 1440, height: 900 },
      permissions: ['clipboard-read', 'clipboard-write']
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url()); });
    page.setDefaultTimeout(process.argv[2] ? 20000 : 7000);
    const $ = s => page.locator(s);
    const click = s => $(s).first().click();
    const show = s => $(s).first().waitFor();
    const txt = s => $(s).first().textContent();
    const fit = async label => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('.panel,.tabs,.quote,.stats,.periods,.history-head,.pager,.graph-tools,.name-box,.market-head,.market-actions,dialog[open]')]
          .every(el => !el.clientWidth || el.scrollWidth <= el.clientWidth + 1)), label);
    };
    async function exportCsv() {
      const download = page.waitForEvent('download');
      await click('#download');
      const csv = fs.readFileSync(await (await download).path(), 'utf8');
      assert.ok(csv.startsWith('\ufeff') && csv.includes('时间（北京时间）'));
      return csv.trimEnd().split('\r\n');
    }
    await page.goto(address);
    await click('.tabs a.market-link');
    await show('#plot .price-curve');
    const { items, series } = await page.evaluate(() => window.DELTA_MARKET);
    const [main, second] = items;
    assert.ok(items.length >= 84);
    const pub = M.unpack(series[main.id]), latest = pub.at(-1);
    const initial = M.selected(pub, null, '168')[0];
    const chartNumber = async id => Number((await txt(id)).replaceAll(',', ''));
    assert.equal(await txt('#name'), main.name);
    assert.ok((await txt('#latest')).endsWith(M.asText(latest.t)));
    assert.equal(await chartNumber('#lastPrice'), latest.price);
    assert.equal(await txt('#high'), fmt(Math.max(...initial.map(p => p.price))));
    assert.equal(await txt('#low'), fmt(Math.min(...initial.map(p => p.price))));
    assert.equal(await txt('#avg'), fmt(initial.reduce((sum, p) => sum + p.price, 0) / initial.length));
    assert.equal(await $('.ticker').count(), items.length);
    const csv = await exportCsv();
    assert.equal(csv.length, initial.length + 1);
    assert.equal(csv.at(-1), [main.name, main.group, M.asText(latest.t), latest.price, '公开档案'].map(v => '"' + v + '"').join(','));
    await click('#tablePager button:last-child');
    assert.ok((await txt('#records tr:last-child')).includes(M.asText(initial[0].t).slice(5)));
    await click('#tablePager button:first-child');
    console.log('物价入口、跨时区时间、价格统计、分页及原始 CSV 已通过');

    await page.keyboard.press('/');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'search');
    await $('#search').fill('ＧＰＵ'); assert.equal(await $('.ticker').count(), 1);
    await click('.ticker'); assert.equal(await txt('#name'), '显卡');
    await $('#search').fill('一条不存在的物品'); await click('[data-clear]');
    await $('#group').selectOption('电子');
    assert.equal(await $('.ticker').count(), items.filter(item => item.group === '电子').length);
    await $('#group').selectOption('all');
    for (const column of ['price', 'change']) {
      for (const d of [-1, 1]) {
        await click('[data-sort="' + column + '"]');
        const numbers = await $('.ticker-' + column).evaluateAll(nodes => nodes.map(n => Number(n.textContent.replace(/[,%+]/g, ''))).filter(Number.isFinite));
        assert.ok(numbers.every((v, i) => !i || d * (v - numbers[i - 1]) >= -.01));
      }
      await click('[data-sort="' + column + '"]');
    }
    await click('[data-item="' + main.id + '"]'); await click('#follow'); await page.reload();
    assert.equal(await $('#follow').getAttribute('aria-pressed'), 'true');
    await click('#favorites'); assert.equal(await $('.ticker').count(), 1);
    await click('#follow'); assert.equal(await $('.ticker').count(), 0); await click('#allItems');
    for (const period of ['24', '168', '720', '2160', 'all']) {
      await click('[data-period="' + period + '"]');
      const expected = M.selected(pub, null, period)[0];
      assert.ok((await txt('#rowCount')).includes(fmt(expected.length)));
      for (const grain of ['hour', 'day']) {
        await $('#grain').selectOption(grain);
        const size = grain === 'day' ? M.daily(expected).length : expected.length;
        assert.equal(await $('#graph').getAttribute('aria-valuemax'), String(size - 1));
        assert.ok(!/NaN|Infinity/.test(await $('#plot').innerHTML()));
      }
    }
    await click('[data-period="168"]');
    await $('#graph').hover(); await show('#tooltip');
    await $('#graph').focus(); await page.keyboard.press('Home');
    assert.ok((await txt('#tooltip')).includes(M.asText(initial[0].t)));
    await page.keyboard.press('ArrowRight');
    assert.ok((await txt('#tooltip')).includes(M.asText(initial[1].t)));
    await page.keyboard.press('End'); assert.ok((await txt('#tooltip')).includes(fmt(latest.price)));
    await page.keyboard.press('Escape'); assert.ok(await $('#tooltip').isHidden());
    await click('#compare'); await click('#editor [data-item="' + second.id + '"]');
    assert.equal(await $('.price-curve').count(), 2);
    await click('#share');
    const link = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(link.includes('compare=' + second.id) && link.includes('item=' + main.id));
    await page.reload(); await show('#legend'); assert.ok((await txt('#legend')).includes(second.name));
    const joint = M.selected(pub, M.unpack(series[second.id]), '168');
    const compared = await exportCsv();
    assert.equal(compared.length, 1 + 2 * joint[0].length);
    assert.ok(compared.at(-1).includes(second.name));
    await click('#legend button'); assert.equal(await $('.price-curve').count(), 1);
    console.log('检索、分组、涨跌排序、自选持久化、曲线粒度、触点读数、对比与分享已通过');

    // Use one existing hour so the same test also works just after an update.
    await click('#newPrice');
    await $('#inputPrice').fill('0'); await click('#recordForm [type=submit]'); await show('#feedback');
    await $('#inputPrice').fill(price);
    await $('#inputTime').fill('2099-01-01T12:00'); await click('#recordForm [type=submit]');
    assert.ok((await txt('#feedback')).includes('北京时间'));
    await $('#inputTime').fill(M.asText(latest.t).replace(' ', 'T'));
    await click('#recordForm [type=submit]'); await show('#localControls');
    assert.equal(await txt('#lastPrice'), price);
    assert.ok((await txt('#records tr:first-child')).includes('手动记价'));
    assert.equal(await $('.manual-point').count(), 1);
    assert.ok((await exportCsv()).at(-1).includes('手动记价'));
    await page.reload(); assert.equal(await txt('#lastPrice'), price);
    await click('#follow'); await click('#help');
    const backupRequest = page.waitForEvent('download');
    await click('#backup');
    const backup = fs.readFileSync(await (await backupRequest).path());
    const exported = JSON.parse(backup.toString());
    assert.equal(exported.quotes[0][1].length, 1);
    assert.deepEqual(exported.favorites, [main.id]);
    const allRequest = page.waitForEvent('download');
    await click('#allQuotes');
    const fullCsv = fs.readFileSync(await (await allRequest).path(), 'utf8');
    const totalSamples = items.reduce((sum, item) => sum + series[item.id].samples, 0);
    assert.ok(fullCsv.startsWith('\ufeff') && fullCsv.includes('公开档案') && !fullCsv.includes('手动记价'));
    assert.equal(fullCsv.split('\ufeff').length, 2);
    assert.equal(fullCsv.trimEnd().split('\r\n').length, totalSamples + 1);
    await click('#close'); await click('#follow');
    await click('#share');
    assert.ok(!(await page.evaluate(() => navigator.clipboard.readText())).includes('32000040'));
    await click('#useLocal'); assert.equal(await chartNumber('#lastPrice'), latest.price);
    await click('#useLocal'); await click('#localLogs');
    page.once('dialog', d => d.dismiss()); await click('[data-remove]'); assert.equal(await $('.logs>div').count(), 1);
    page.once('dialog', d => d.accept()); await click('[data-remove]'); assert.ok(await $('#localControls').isHidden());
    assert.equal(await chartNumber('#lastPrice'), latest.price);
    await click('#help');
    const restoreFile = { name: 'save.json', mimeType: 'application/json', buffer: backup };
    page.once('dialog', d => d.accept()); await $('#backupFile').setInputFiles(restoreFile);
    await show('#localControls'); assert.equal(await txt('#lastPrice'), price);
    assert.equal(await $('#follow').getAttribute('aria-pressed'), 'true');
    await click('#help'); await $('#backupFile').setInputFiles(restoreFile);
    await show('#feedback'); assert.ok((await txt('#feedback')).includes('无需重复'));
    await click('#close'); await click('#localLogs');
    page.once('dialog', d => d.accept()); await click('[data-wipe]');
    assert.equal(await chartNumber('#lastPrice'), latest.price);
    console.log('全部公开报价导出、本地备份与去重恢复通过');
    await click('#sync');
    const rawUrl = new URL(await $('#sourceJson').getAttribute('href'));
    assert.equal(rawUrl.searchParams.get('name'), main.name);
    const pts = pub.slice(0, 5);
    const input = { labels: [M.asText(pub[0].t - M.HOUR), ...pts.map(p => M.asText(p.t))], values: [pub[0].price, ...pts.map(p => p.price)] };
    const submit = '#importForm button[type=submit]';
    await $('#importText').fill('{bad json}'); await click(submit); await show('#feedback');
    await $('#importText').fill(JSON.stringify({ ...input, values: input.values.map(v => v + 100) })); await click(submit);
    assert.ok((await txt('#feedback')).includes('不符'));
    await $('#file').setInputFiles({ name: 'rows.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(input)) });
    await click(submit); await show('#localControls');
    assert.ok((await txt('#rowCount')).includes(fmt(pub.length + 1)));
    assert.ok((await exportCsv())[1].includes('本地导入'));
    await click('#sync'); await $('#importText').fill(JSON.stringify(input)); await click(submit);
    assert.ok((await txt('#feedback')).includes('没有可新增'));
    await click('#close'); await click('#localLogs');
    page.once('dialog', d => d.accept()); await click('[data-wipe]'); assert.ok(await $('#localControls').isHidden());
    assert.ok((await txt('#rowCount')).includes(fmt(pub.length)));
    console.log('手动记价、输入校验、公开值还原、文件导入、重复排除和删除已通过');

    if (!process.argv[2]) {
      const complete = await page.evaluate(async () => {
        const missing = [];
        const all = window.DELTA_MARKET.items;
        for (const item of all) {
          const image = new Image(); image.src = './assets/market/' + item.id + '.webp';
          try { await image.decode(); } catch { missing.push(item.id); }
          document.querySelector('[data-item="' + item.id + '"]').click();
          for (const btn of document.querySelectorAll('[data-period]')) {
            btn.click();
            if (!document.querySelector('#plot .price-curve') || /NaN|Infinity/.test(document.querySelector('#plot').innerHTML)) missing.push(item.name);
          }
        }
        return missing;
      });
      assert.deepEqual(complete, []);
    }
    await page.goto(address + 'market.html#item=14060000004&period=168&grain=hour');
    assert.equal(await txt('#name'), '高级护甲维修组合');
    for (const width of [300, 320, 360, 375, 390, 414, 450, 490, 600, 621, 740, 761, 768, 915, 951, 975, 1024, 1051, 1141, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: width < 350 ? 640 : 860 });
      await fit(width + 'px');
      await click('#compare'); await fit(width + 'px 对比物品');
      await page.keyboard.press('Escape');
      assert.equal(await $('.layout>.sidebar').count(), 1);
    }
    await page.setViewportSize({ width: 320, height: 690 });
    await click('#pick'); await $('#search').fill('海泪'); await click('.ticker');
    assert.equal(await txt('#name'), main.name);
    await click('#compare'); await click('#editor [data-item="' + second.id + '"]'); await fit('窄屏对比');
    for (const action of ['#newPrice', '#sync', '#help']) {
      await click(action); await fit(action); await click('#close');
    }
    for (const tab of ['saved', 'recent']) {
      await click('.tabs a[href$="#' + tab + '"]');
      await show('[data-tab="' + tab + '"][aria-pressed=true]');
      await click('.tabs a.market-link'); await show('#name');
    }
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
      Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw Error('storage disabled'); } });
    });
    await click('#share'); await show('#shareUrl'); await click('#close');
    await click('#newPrice'); await $('#inputPrice').fill('1234'); await click('#recordForm [type=submit]');
    assert.ok((await txt('#feedback')).includes('未能保存')); await click('#close');
    assert.equal(await chartNumber('#lastPrice'), latest.price);
    console.log('物品缩略图、22 种屏幕宽度、导航和受限浏览器降级已通过');
    const mobile = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
    mobile.on('pageerror', e => errors.push(e.message));
    await mobile.goto(address + 'market.html');
    await mobile.locator('#graph').tap();
    assert.ok(await mobile.locator('#tooltip').isVisible());
    await mobile.locator('#pick').tap();
    await mobile.locator('#editor [data-item="' + second.id + '"]').tap();
    assert.equal(await mobile.locator('#name').textContent(), second.name);
    await mobile.close();
    const offline = path.join(root, 'dist', '烽火物价-离线版.html');
    if (fs.existsSync(offline)) {
      await context.setOffline(true);
      await page.goto(pathToFileURL(offline).href);
      await show('#plot .price-curve');
      assert.equal(await chartNumber('#lastPrice'), latest.price);
      assert.ok(await $('#icon img').evaluate(el => el.complete && el.naturalWidth > 0));
      assert.ok(await page.evaluate(() => performance.getEntriesByType('resource').every(r => !r.name.startsWith('http'))));
      await click('.brand'); await show('.card');
      await click('.market-link'); await show('#plot .price-curve');
      console.log('离线图表及两个独立 HTML 间的跳转已通过');
    }
    assert.deepEqual(errors, []);
    console.log('物价页浏览器回归通过 ' + address);
  } finally {
    await browser?.close();
    if (server) server.close();
  }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
