'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { serve } = require('./serve.cjs');
const { inspectOutput } = require('./hearing.cjs');
const C = require('../hearing-core.js');
const root = path.resolve(__dirname, '..');
const prefix = 'delta-loadouts.hearing.v1.';
const offline = pathToFileURL(path.join(root, 'dist', '烽火听力-离线版.html')).href;

// Small local WAVs stand in for a user's own recordings; no network or mic.
function wav(frequency, seconds = .52) {
  const n = Math.round(44100 * seconds), data = Buffer.alloc(44 + n * 2);
  data.write('RIFF'); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(44100, 24); data.writeUInt32LE(88200, 28); data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) data.writeInt16LE(Math.round(1800 * Math.sin(i * frequency * 2 * Math.PI / 44100)), 44 + 2 * i);
  return data;
}
async function recordings(p) {
  const click = q => p.locator(q).click();
  const txt = q => p.locator(q).textContent();
  const upload = async (actor, name, buffer) => {
    await p.locator('#files-' + actor).setInputFiles({ name, mimeType: 'audio/wav', buffer });
    await p.waitForFunction(key => !document.getElementById('add-' + key).disabled, actor);
  };
  const before = await p.evaluate(() => { try { return JSON.stringify(localStorage); } catch { return ''; } });
  const requests = [];
  const onRequest = r => requests.push(r.url());
  p.on('request', onRequest);
  await click('#recordings');
  assert.equal(await p.locator('#startClips').isDisabled(), true);
  await upload('bot', 'corrupt.wav', Buffer.from('invalid'));
  assert.match(await txt('#clipMessage'), /无法读取/);
  await upload('bot', 'silent.wav', wav(0));
  assert.match(await txt('#clipMessage'), /没有可播放/);
  await upload('bot', 'tiny.wav', wav(145, .1));
  assert.match(await txt('#clipMessage'), /0.25/);
  const playerFile = '<img src=x onerror=alert(1)>真人.wav';
  await upload('player', playerFile, wav(167));
  assert.equal(await txt('#list-player span'), playerFile);
  assert.equal(await p.locator('#popup img').count(), 0);
  await upload('bot', 'duplicate.wav', wav(167));
  assert.match(await txt('#clipMessage'), /重复/);
  assert.ok(await p.locator('#startClips').isDisabled());
  await upload('bot', '巡逻.wav', wav(253));
  await click('#list-player .file-play');
  await p.waitForFunction(() => window.clips.at(-1).summary.length === 1);
  const sample = await p.evaluate(() => window.clips.at(-1).summary[0][1]);
  await click('#startClips');
  for (let i = 0; i < 2; i++) {
    assert.doesNotMatch(await txt('#dialogText'), /wav|巡逻/);
    assert.ok(await p.locator('[data-guess=bot]').isDisabled());
    await p.locator('[data-guess=bot]:enabled').waitFor();
    const actor = await p.evaluate(hash => window.clips.at(-1).summary[0][1] === hash ? 'player' : 'bot', sample);
    await click('[data-guess=' + (i ? actor : C.opposite(actor)) + ']');
    assert.equal(await txt('#fileName'), actor === 'player' ? playerFile : '巡逻.wav');
    assert.equal(await p.locator('#popup img').count(), 0);
    await click('#nextClip');
  }
  assert.match(await txt('#dialogText'), /答对 1 \/ 2/);
  await click('#retryClips');
  assert.match(await txt('#dialogText'), /第 1 \/ 1 题/);
  await click('#dismiss'); await click('#recordings');
  assert.equal(await p.locator('.file-row').count(), 2);
  await click('#list-bot .icon-btn'); assert.ok(await p.locator('#startClips').isDisabled());
  await click('#clearClips'); await click('#dismiss');
  assert.deepEqual(requests, []);
  assert.equal(await p.evaluate(() => { try { return JSON.stringify(localStorage); } catch { return ''; } }), before);
  p.off('request', onRequest);
}
async function run() {
  let server, browser;
  const errors = [];
  try {
    let address = process.argv[2];
    if (!address) ({ server, address } = await serve(root));
    browser = await chromium.launch();
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 890 }, locale: 'zh-CN' });
    await ctx.addInitScript(inspectOutput);
    const p = await ctx.newPage();
    p.setDefaultTimeout(process.argv[2] ? 18000 : 7200);
    p.on('pageerror', e => errors.push(e.message));
    p.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
    p.on('dialog', async d => { errors.push(d.message()); await d.dismiss(); });
    const $ = q => p.locator(q), click = q => $(q).click(), txt = q => $(q).textContent();
    const press = key => p.keyboard.press(key);
    const latest = () => p.evaluate(() => window.clips.at(-1));
    const wait = q => $(q).waitFor();
    const open = async url => { await p.goto(url); await wait('#primary:enabled'); };
    const watch = () => p.evaluate(() => {
      const orig = HearingCore.questions;
      HearingCore.questions = s => (window.questions = orig(s));
    });
    const fit = async label => {
      const violations = await p.evaluate(() => [document.documentElement, document.body,
        ...document.querySelectorAll('.sheet,.arena-head,.surface-controls,.seg,.test-actions,.response,.transport,.listen-head,.result-summary,dialog[open],#actorRow,#actorButtons,#rhythmInfo,#actorStats,.config-title,.decisions,.clip-group,.file-row,.dialog-actions')
      ].filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => [el.id || el.className, el.scrollWidth, el.clientWidth]));
      assert.deepEqual(violations, [], label);
    };
    const sweep = async name => {
      for (const width of [300, 320, 345, 360, 375, 386, 390, 414, 490, 685, 686, 740, 751, 768, 850, 851, 891, 943, 954, 1024, 1061, 1179, 1180, 1280, 1440]) {
        await p.setViewportSize({ width, height: width <= 360 ? 645 : width < 760 ? 844 : 900 });
        await fit(name + ' ' + width);
      }
    };
    const url = address + 'hearing.html';
    await open(url);
    assert.equal(await $('#zone').inputValue(), 'dam');
    assert.equal(await $('#zoneList option').count(), 6);
    assert.equal(await $('button[data-mode=all]').getAttribute('aria-pressed'), 'true');
    assert.equal(await txt('#mapTitle'), '零号大坝');
    assert.equal(await p.evaluate(() => window.clips.length), 0);
    const areas = new Set();
    for (let i = 0; i < 6; i++) {
      areas.add(await txt('#zoneName'));
      assert.notEqual(await txt('#ground'), '雪地');
      await click('#shuffle');
    }
    assert.equal(areas.size, 6);
    await click('[data-actor=player]'); const example = await latest();
    assert.match(await txt('#rhythmCaption'), /真人/);
    await press('g'); const other = await latest();
    assert.match(await txt('#rhythmCaption'), /人机/);
    assert.equal(example.seconds, other.seconds); assert.notDeepEqual(example.summary, other.summary);
    await press('f'); assert.deepEqual(await latest(), example);
    await click('#changeGait'); assert.notDeepEqual(await latest(), example);
    await press('Escape');
    await click('[data-mode=identity]'); await sweep('辨人机');
    await click('[data-mode=all]'); await $('#zone').selectOption('pipe'); await p.reload();
    assert.equal(await txt('#zoneName'), '维修管道'); assert.equal(await txt('#ground'), '金属板');
    assert.equal(await $('#zone').inputValue(), 'pipe');
    await $('#zone').selectOption('dam');
    await click('[data-count="8"]'); await watch(); await click('#primary');
    const list = await p.evaluate(() => window.questions);
    assert.equal(list.filter(x => x.actor === 'player').length, 4);
    let original;
    for (let i = 0; i < list.length; i++) {
      const q = list[i];
      assert.equal(await $('#rhythmInfo').isHidden(), true);
      assert.equal(await txt('#truthText'), ''); assert.equal(await txt('#rhythmCaption'), '');
      assert.equal(await $('[data-state=right]').count(), 0);
      assert.equal(await $('[data-state=picked]').count(), 0);
      assert.equal(await txt('#zoneName'), C.zones[q.zone].name);
      if (!i) await sweep('综合作答');
      await wait('#pass:enabled');
      const source = await latest();
      if (i !== 2) {
        await press(['w', 'e', 'd', 'c', 'x', 'z', 'a', 'q'][i === 1 ? (q.dir + 4) % 8 : q.dir]);
        await press(String(q.distance + 1)); assert.ok(await $('#primary').isDisabled());
        await press((!i ? C.opposite(q.actor) : q.actor) === 'bot' ? 'g' : 'f');
        assert.ok(await $('#primary').isEnabled()); await press('Enter');
      } else await click('#pass');
      assert.equal(await $('body').getAttribute('data-phase'), 'review');
      assert.equal(await $('[data-actor][data-state=right]').getAttribute('data-actor'), q.actor);
      assert.ok((await txt('#truthText')).includes(C.actors[q.actor]));
      if (!i) {
        original = source;
        await sweep('综合对照');
        await click('#otherRole'); const comparison = await latest();
        assert.equal(comparison.seconds, source.seconds); assert.notDeepEqual(comparison, source);
        await click('#hearChoice'); assert.deepEqual(await latest(), comparison);
        await click('#hearTruth'); assert.deepEqual(await latest(), source);
      }
      await click('#primary');
    }
    await wait('#report');
    assert.deepEqual(await $('#metrics b').allTextContents(), ['5 / 8', '6 / 8', '6 / 8', '7 / 8', '1 / 8']);
    assert.equal(await $('#actorStats>div').count(), 2);
    assert.equal(await $('.response-cue').count(), 8);
    await sweep('综合成绩');
    await click('#wrongOnly'); assert.equal(await $('.response').count(), 3);
    await click('[data-row="0"][data-type=compare]'); assert.notDeepEqual(await latest(), original);
    await click('[data-row="0"][data-type=question]'); assert.deepEqual(await latest(), original);
    await click('#retry'); await wait('#pass:enabled'); assert.match(await txt('#phaseDetail'), /03$/);
    await click('#exit'); await click('#abandon');
    await p.reload(); await click('#history'); await click('[data-report="0"]');
    await click('[data-row="0"][data-type=question]'); assert.deepEqual(await latest(), original);
    await click('#settings');
    console.log('大坝六区、真人与人机试听、综合 8 题实播、身份分项、重练、保存回放和 25 档屏宽通过');

    // A saved pre-dam round must retain its original surface and old scoring.
    const legacy = { mode: 'both', count: 8, surface: 'snow', sides: 8 };
    const rows = C.questions(legacy).map(question => ({ question,
      answer: { dir: question.dir, distance: question.distance } }));
    await p.evaluate(([prefix, legacy, rows]) => {
      localStorage.setItem(prefix + 'settings', JSON.stringify(legacy));
      localStorage.setItem(prefix + 'history', JSON.stringify([{ settings: legacy, time: Date.now(), rows, retry: false }]));
    }, [prefix, legacy, rows]);
    await p.reload(); await wait('#primary:enabled');
    assert.equal(await $('#zone').inputValue(), 'dam');
    await click('#history'); await click('[data-report="0"]'); assert.equal(await txt('#score'), '100%');
    assert.ok(await $('#actorStats').isHidden()); assert.equal(await txt('#mapTitle'), '通用练习');
    await click('[data-row="0"][data-type=question]'); assert.ok((await latest()).seconds < 1.7);
    await click('#settings');
    await p.setViewportSize({ width: 320, height: 690 }); await recordings(p);
    console.log('旧版记录、录音读取、静音和重复过滤、隐藏文件名、分组打分、错题重练、无上传和不持久化通过');

    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await mobile.addInitScript(inspectOutput);
    const m = await mobile.newPage();
    m.on('pageerror', e => errors.push(e.message));
    const tap = selector => m.locator(selector).tap();
    await m.goto(url + '#identity'); await m.locator('#quickStart:enabled').waitFor();
    assert.equal(await m.locator('button[data-mode=identity]').getAttribute('aria-pressed'), 'true');
    assert.ok(await m.locator('#distanceButtons').isHidden());
    assert.ok(await m.locator('#directionButtons').isHidden());
    assert.ok(await m.locator('#quickStart').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
    await m.goto(url + '#dam');
    await m.locator('button[data-mode=all][aria-pressed=true]').waitFor();
    assert.ok(await m.locator('#directionButtons').isVisible());
    await m.goto(url + '#identity');
    await m.locator('button[data-mode=identity][aria-pressed=true]').waitFor();
    assert.ok(await m.locator('#directionButtons').isHidden());
    await m.locator('#zone').selectOption('station');
    await tap('#quickStart'); await tap('[data-actor=player]');
    await m.goto(url + '#dam');
    assert.equal(await m.locator('body').getAttribute('data-phase'), 'question');
    assert.ok(await m.locator('#directionButtons').isHidden());
    await m.locator('#primary:enabled').waitFor(); await tap('#primary');
    assert.equal(await m.locator('body').getAttribute('data-phase'), 'review');
    await tap('#otherRole'); await tap('#listen');
    await tap('#exit'); await tap('#abandon');
    assert.equal(await m.locator('button[data-mode=all]').getAttribute('aria-pressed'), 'true');
    assert.equal(await m.locator('#zone').inputValue(), 'dam');
    await mobile.close();
    await ctx.setOffline(true);
    await open(offline);
    await click('[data-actor=player]'); assert.deepEqual(await latest(), example);
    await click('[data-actor=bot]'); assert.deepEqual(await latest(), other);
    await press('Escape'); await recordings(p);
    assert.deepEqual(errors, []);
    console.log('手机触控辨人机、深链接、离线大坝音频和本地录音盲测通过 ' + address);
  } finally {
    await browser?.close();
    if (server) server.close();
  }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
