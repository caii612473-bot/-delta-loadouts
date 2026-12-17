'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { serve } = require('./serve.cjs');
const root = path.resolve(__dirname, '..');

// Observe the stereo buffers passed to the real Web Audio output. All sources
// still play through the real graph and fire their native onended event.
function inspectOutput() {
  window.clips = [];
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    const sound = this.buffer;
    const summary = [];
    for (let c = 0; c < sound.numberOfChannels; c++) {
      let energy = 0, hash = 2166136261;
      for (const x of sound.getChannelData(c)) {
        energy += x * x; hash = Math.imul(hash ^ Math.round(x * 1e6), 16777619);
      }
      summary.push([energy, hash]);
    }
    window.clips.push({ rate: sound.sampleRate, seconds: sound.duration, summary });
    return start.apply(this, args);
  };
}
async function run() {
  let server, browser;
  try {
    let address = process.argv[2];
    if (!address) ({ server, address } = await serve(root));
    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
    await context.addInitScript(inspectOutput);
    const p = await context.newPage();
    const errors = [];
    function watch(page) {
      page.on('pageerror', e => errors.push(e.message));
      page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
      page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url()); });
      page.setDefaultTimeout(process.argv[2] ? 18000 : 6500);
    }
    watch(p);
    const $ = selector => p.locator(selector);
    const text = selector => $(selector).first().textContent();
    const click = selector => $(selector).first().click();
    const wait = selector => $(selector).first().waitFor({ state: 'visible' });
    const phase = name => wait('body[data-phase="' + name + '"]');
    const fit = async hint => {
      const out = await p.evaluate(() => [
        document.documentElement, document.body,
        ...document.querySelectorAll('.tabs,.top-inner,.sheet,.arena-head,.surface-controls,.seg,.test-actions,.response,.transport,.listen-head,.result-summary,dialog[open]')
      ].filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => [el.id || el.className || el.tagName, el.scrollWidth, el.clientWidth]));
      assert.deepEqual(out, [], hint + ' ' + JSON.stringify(out));
    };
    const latest = async () => {
      await p.waitForFunction(() => window.clips.length > 0);
      return p.evaluate(() => window.clips.at(-1));
    };
    const silent = () => p.waitForFunction(() => !document.body.classList.contains('is-playing'));
    const press = key => p.keyboard.press(key);
    await p.goto(address);
    await click('.hearing-link'); await wait('#primary:enabled');
    assert.equal(await $('[data-dir]').count(), 8);
    assert.equal(await $('[data-distance]').count(), 3);
    assert.equal(await p.evaluate(() => window.clips.length), 0);
    assert.equal(await $('#volume').inputValue(), '35');
    assert.ok(await $('#helmet img').evaluate(img => img.complete && img.naturalWidth > 0));
    for (const width of [300, 320, 360, 375, 390, 414, 490, 531, 600, 685, 686, 740, 760, 761, 768, 850, 851, 893, 894, 915, 975, 1001, 1024, 1061, 1141, 1180, 1280, 1440, 1920]) {
      await p.setViewportSize({ width, height: width <= 360 ? 645 : width < 760 ? 844 : 900 });
      await fit('自由试听 ' + width);
    }
    await p.setViewportSize({ width: 1366, height: 820 });
    await click('#help'); await wait('#popup[open]'); await click('#showSources');
    assert.ok((await text('#dialogText')).includes('Gardner'));
    await press('Escape');
    await click('#history'); await wait('.blank-history'); await click('#dismiss');
    await click('#positionMode'); await $('#zone').selectOption('free');
    await click('#leftCheck'); let clip = await latest();
    assert.equal(clip.summary[1][0], 0); assert.ok(clip.summary[0][0] > 0); assert.equal(clip.rate, 44100);
    await click('#rightCheck'); clip = await latest();
    assert.equal(clip.summary[0][0], 0); assert.ok(clip.summary[1][0] > 0);
    await press('Escape'); await silent();
    await click('[data-dir="2"]'); const right = await latest();
    assert.ok(right.summary[0][0] < right.summary[1][0]);
    await click('[data-dir="6"]'); const left = await latest();
    assert.deepEqual(right.summary[0], left.summary[1]);
    await click('[data-dir="0"]'); const front = await latest();
    assert.deepEqual(front.summary[0], front.summary[1]);
    await click('#turnPlay'); const turned = await latest();
    assert.ok(turned.summary[0][0] > turned.summary[1][0]);
    await wait('#orientation'); await click('#listen'); await silent();
    assert.ok(await $('#orientation').isHidden());
    await click('#shuffle'); assert.equal(await text('#ground'), '木板'); await press('Escape');
    await $('#volume').focus(); await press('Home');
    assert.equal(await text('#volumeValue'), '0%'); assert.ok(await $('#primary').isDisabled());
    await $('#volume').evaluate(el => { el.value = 30; el.dispatchEvent(new Event('input')); });
    await click('[data-mode="dir"]'); assert.ok(await $('#distanceButtons').isHidden());
    await click('[data-sides="4"]'); assert.equal(await $('[data-dir]').count(), 4);
    await click('[data-mode="distance"]'); assert.equal(await $('[data-dir]').count(), 0);
    assert.ok(await $('#turnPlay').isHidden());
    const volumes = [];
    for (let i = 0; i < 3; i++) { await click('[data-distance="' + i + '"]'); volumes.push((await latest()).summary[0][0]); }
    assert.ok(volumes[0] > volumes[1] && volumes[1] > volumes[2]);
    await click('[data-mode="both"]'); await click('[data-sides="8"]'); await click('[data-count="8"]');
    await $('#surface').selectOption('wood');
    await p.reload(); await wait('#primary:enabled');
    assert.equal(await $('#surface').inputValue(), 'wood');
    assert.equal(await $('#volume').inputValue(), '35');
    assert.equal(await p.evaluate(() => window.clips.length), 0);
    console.log('29 种屏宽、静音待机、左右声道、转头与音量控制通过');

    // Capture the generated question set only in this isolated test context.
    await p.evaluate(() => {
      const generate = HearingCore.questions;
      HearingCore.questions = options => {
        const rows = generate(options); window.testRows = rows; return rows;
      };
    });
    await click('#primary'); await phase('question');
    const questions = await p.evaluate(() => window.testRows);
    assert.equal(questions.length, 8);
    assert.ok(questions.every(q => q.surface === 'wood'));
    assert.equal(await $('#primary').isDisabled(), true);
    assert.equal(await $('#pass').isDisabled(), true);
    await press('Escape'); await silent();
    assert.ok(await $('#primary').isDisabled());
    await press('Space');
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i], skip = i === 1;
      assert.ok((await text('#phaseDetail')).startsWith('0' + (i + 1)));
      assert.ok(await $('#rightAnswer').isHidden());
      assert.equal(await $('[data-state="right"]').count(), 0);
      assert.equal(await $('[data-state="picked"]').count(), 0);
      await wait('#pass:enabled'); await silent();
      const original = await latest();
      assert.ok(original.seconds > 1.5 && original.seconds < 1.7);
      if (!skip) {
        const dir = i === 0 ? (q.dir + 4) % 8 : q.dir;
        const distance = i === 0 || i === 2 ? (q.distance + 1) % 3 : q.distance;
        if (i === 0) {
          await press(['w', 'e', 'd', 'c', 'x', 'z', 'a', 'q'][dir]);
          assert.ok(await $('#primary').isDisabled());
          await press(String(distance + 1)); await press('Enter');
        } else {
          await click('[data-dir="' + dir + '"]'); await click('[data-distance="' + distance + '"]');
          await click('#primary');
        }
      } else await click('#pass');
      await phase('review');
      assert.equal(await $('[data-dir][data-state="right"]').getAttribute('data-dir'), String(q.dir));
      assert.equal(await $('[data-distance][data-state="right"]').getAttribute('data-distance'), String(q.distance));
      assert.equal(await $('.azimuth:disabled').count(), 8);
      if (i === 0) {
        await click('#hearChoice'); assert.notDeepEqual((await latest()).summary, original.summary);
        await click('#hearTruth'); assert.deepEqual(await latest(), original);
        await press('Escape');
      }
      assert.equal(await $('#hearChoice').isVisible(), i === 0 || i === 2);
      await click('#primary');
    }
    await phase('report');
    assert.equal(await text('#score'), '63%');
    assert.deepEqual(await $('#metrics b').allTextContents(), ['5 / 8', '6 / 8', '5 / 8', '1 / 8']);
    assert.equal(await $('.response').count(), 8);
    const reportWidths = [300, 320, 390, 540, 690, 961, 1061, 1160, 1440];
    for (const width of reportWidths) {
      await p.setViewportSize({ width, height: 850 }); await fit('成绩 ' + width);
    }
    await click('#wrongOnly'); assert.equal(await $('.response').count(), 3);
    await click('.response [data-type=question]'); await wait('#stopReport'); await click('#stopReport'); await silent();
    await click('#retry'); await phase('question');
    assert.ok((await text('#phaseDetail')).endsWith('/ 03'));
    await click('#exit'); await click('#continue'); await phase('question');
    await click('#exit'); await click('#abandon'); await phase('setup');
    await p.reload(); await click('#history'); await click('[data-report="0"]');
    assert.equal(await text('#score'), '63%'); await click('#settings');
    await click('#history'); await click('#clearHistory'); await click('#backHistory');
    assert.equal(await $('.history-row').count(), 1);
    await click('#clearHistory'); await click('#confirmClear');
    await click('#history'); await wait('.blank-history'); await click('#dismiss');
    console.log('8 题实播、答前隐藏、键盘提交、跳过、试音对比、分项成绩、错题重练和历史清理通过');

    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await mobile.addInitScript(inspectOutput);
    const m = await mobile.newPage(); watch(m);
    const tap = q => m.locator(q).tap();
    await m.goto(address + 'market.html'); await tap('.hearing-link');
    await m.locator('#quickStart:enabled').waitFor();
    assert.equal(await m.evaluate(() => document.getElementById('quickStart').getBoundingClientRect().bottom <= innerHeight), true);
    await tap('#positionMode'); await tap('[data-mode=distance]'); await tap('#quickStart'); await tap('[data-distance="0"]');
    await m.locator('#primary:enabled').waitFor(); await tap('#primary');
    assert.equal(await m.locator('body').getAttribute('data-phase'), 'review');
    assert.equal(await m.locator('.azimuth').count(), 0);
    await tap('#exit'); await tap('#abandon'); await tap('[data-mode=dir]'); await tap('[data-sides="4"]');
    await tap('#primary'); await tap('[data-dir="6"]'); await m.locator('#primary:enabled').waitFor();
    await tap('#primary'); assert.equal(await m.locator('body').getAttribute('data-phase'), 'review');
    assert.equal(await m.locator('[data-dir]').count(), 4);
    assert.ok(await m.locator('#distanceButtons').isHidden());
    await tap('#exit'); await tap('#abandon');
    await tap('a[href$="#saved"]'); await m.locator('[data-tab="saved"][aria-pressed="true"]').waitFor();
    await mobile.close();
    console.log('触摸切换、手机快捷开始、四方位、远近单项与跨页导航通过');
    await p.goto(address + 'hearing.html');
    await p.evaluate(() => {
      window.AudioContext = window.webkitAudioContext = undefined;
      Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw Error('disabled'); } });
    });
    await click('[data-mode=dir]'); await click('#primary');
    await wait('#error'); assert.ok((await text('#error')).includes('音频'));
    assert.ok(await $('#primary').isDisabled()); await click('#exit'); await click('#abandon');
    const offline = path.join(root, 'dist', '烽火听力-离线版.html');
    if (fs.existsSync(offline)) {
      await context.setOffline(true);
      await p.goto(pathToFileURL(offline).href);
      await wait('#primary:enabled');
      assert.ok(await $('#helmet img').evaluate(el => el.complete && el.naturalWidth > 0));
      assert.ok(await p.evaluate(() => performance.getEntriesByType('resource').every(r => !r.name.startsWith('http'))));
      await click('#positionMode'); await $('#zone').selectOption('free'); await click('[data-dir="2"]');
      const offlineRight = await latest(); assert.deepEqual(offlineRight, right);
      await silent();
      await click('.market-link'); await wait('#name'); await click('.hearing-link'); await wait('#primary:enabled');
      await click('.brand'); await wait('.card'); await click('.hearing-link'); await wait('#primary:enabled');
      console.log('离线版无网络播放，音频与在线版一致，三页双向跳转通过');
    }
    assert.deepEqual(errors, []);
    console.log('听声辨位页面回归通过 ' + address);
  } finally {
    await browser?.close();
    if (server) server.close();
  }
}
module.exports = { inspectOutput };
if (require.main === module) run().catch(e => { console.error(e); process.exitCode = 1; });
