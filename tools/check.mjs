import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { Script, runInNewContext } from 'node:vm';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const read = path => readFileSync(join(root, path), 'utf8');
const context = { window: {} };
runInNewContext(read('data/catalog.js'), context, { timeout: 1500 });
export const { collected, guns, entries } = context.window.DELTA_CATALOG;
export const names = {
  'www.yunmaku.com': '云码库',
  'sjz.u79.cn': '三角洲行动数据库',
  'g.aitags.cn': '三角洲改枪码大全'
};

const checkDate = d => {
  assert.match(d, /^20\d{2}-\d{2}-\d{2}$/);
  assert.equal(new Date(d).toISOString().slice(0, 10), d);
};
checkDate(collected);
const ids = new Set();
const used = new Set();
const origins = new Set();
const allPrices = [];
const cat = ['步枪', '冲锋枪', '射手步枪', '狙击枪', '轻机枪', '霰弹枪', '手枪', '特殊'];
const validSources = [
  /^https:\/\/www\.yunmaku\.com\/loadout\?id=\d+$/,
  /^https:\/\/sjz\.u79\.cn\/weapon\/[a-z0-9-]+\/$/,
  /^https:\/\/g\.aitags\.cn\/weapons\/[a-z0-9-]+#mc-\d+$/
];
for (const [key, info] of Object.entries(guns)) {
  assert.match(key, /^[a-z0-9-]+$/);
  assert.match(info.item, /^\d+$/);
  assert.ok(info.name && info.short && cat.includes(info.category), key);
  assert.ok(!/[<>\r\n=+@]/.test(info.name + info.short + info.aliases), key);
  const bytes = readFileSync(join(root, 'assets/gear', key + '.webp'));
  assert.equal(bytes.subarray(8, 12).toString(), 'WEBP', key);
  assert.ok(bytes.length > 500, key);
}
assert.equal(readdirSync(join(root, 'assets/gear')).length, Object.keys(guns).length, '清理未使用的缩略图');
assert.ok(entries.length > 0);
for (const { gun, code, refs } of entries) {
  assert.ok(Object.hasOwn(guns, gun), code);
  const match = /^(.+)-烽火地带-(6[A-Z0-9]{20})$/.exec(code);
  assert.ok(match, code);
  const [, prefix, id] = match;
  const namesForGun = [guns[gun].name];
  if (gun === 'gangganshibuqiang') namesForGun.push('Marlin杠杆步枪');
  assert.ok(namesForGun.includes(prefix), code);
  assert.ok(!ids.has(id), '重复分享码 ' + id);
  ids.add(id); used.add(gun);
  assert.ok(refs.length > 0, id);
  let previousDate = collected;
  const urls = new Set();
  for (const { url, price, date, tag = '' } of refs) {
    const site = new URL(url);
    assert.ok(validSources.some(pattern => pattern.test(url)), url);
    assert.ok(Object.hasOwn(names, site.hostname));
    assert.ok(!urls.has(url), id);
    urls.add(url);
    // Numbered row anchors share a page. Keep the query, which can be the page ID.
    origins.add(site.origin + site.pathname + site.search);
    assert.ok(Number.isSafeInteger(price) && price > 0, id);
    allPrices.push(price);
    checkDate(date);
    assert.ok(date <= previousDate, '日期顺序异常 ' + id);
    previousDate = date;
    assert.match(tag, /^[\u4e00-\u9fff]{0,6}$/);
  }
}
assert.equal(used.size, Object.keys(guns).length);
const html = read('index.html'), app = read('app.js'), style = read('style.css');
new Script(app, { filename: 'app.js' });
for (const [, path] of (html + style).matchAll(/(?:src="|href="|url\(")\.\/([^"]+)"/g)) {
  assert.ok(existsSync(join(root, path)), '缺少 ' + path);
}
for (const [, id] of app.matchAll(/'(6[A-Z0-9]{20})'/g)) {
  assert.ok(ids.has(id), '缺少列表首屏的方案 ' + id);
}
assert.ok(!/<(?:script|img|link)[^>]+(?:src|href)="https?:/i.test(html), '静态资源必须来自本地目录');
for (const path of ['.nojekyll', 'assets/operations.webp', 'assets/mark.svg', 'assets/fonts/rajdhani-OFL.txt', 'assets/fonts/notosanssc-OFL.txt']) {
  assert.ok(existsSync(join(root, path)), path);
}
// The packager imports this module before regenerating the downloadable file.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const csv = read('data/loadouts.csv');
  assert.ok(csv.startsWith('\ufeff'), 'CSV 缺少 UTF-8 签名');
  const [, ...lines] = csv.trimEnd().split(/\r?\n/);
  assert.equal(lines.length, entries.length, 'CSV 行数与方案数不同，请运行 node tools/package.mjs');
  for (const [i, { gun, code, refs }] of entries.entries()) {
    const { date, price, url, tag = '' } = refs[0];
    const fields = [guns[gun].name, guns[gun].category, tag, code, price, date, names[new URL(url).hostname],
      url, refs.slice(1).map(ref => ref.url).join(' '), collected];
    assert.equal(lines[i], fields.map(s => '"' + String(s).replaceAll('"', '""') + '"').join(','),
      'CSV 与原始资料不一致，请运行 node tools/package.mjs');
  }
}
console.log(`通过校验。${ids.size} 条完整游戏分享码，${used.size} 款物品，${origins.size} 个出处页面，${allPrices.length} 份来源记录。`);

const marketHtml = read('market.html');
const marketContext = { window: {} };
const priceScripts = [...marketHtml.matchAll(/<script defer src="\.\/([^"]+)"><\/script>/g)].map(m => m[1]);
for (const file of priceScripts) {
  const script = new Script(read(file), { filename: file });
  if (file !== 'market.js') script.runInNewContext(marketContext, { timeout: 1500 });
}
export const market = marketContext.window.DELTA_MARKET;
export { priceScripts };
const tools = marketContext.window.DeltaPrices;
const imageSources = JSON.parse(read('tools/market-icons.json'));
assert.equal(market.source, 'https://g.aitags.cn/price2');
assert.equal(typeof marketContext.window.PriceChart, 'function');
assert.ok(priceScripts.at(-1) === 'market.js');
assert.equal(new Set(market.items.map(i => i.id)).size, market.items.length);
assert.equal(new Set(market.items.map(i => i.name)).size, market.items.length);
assert.equal(Object.keys(market.series).length, market.items.length);
assert.equal(Object.keys(imageSources).length, market.items.length);
assert.equal(readdirSync(join(root, 'assets/market')).length, market.items.length);
assert.ok(html.includes('href="./market.html"') && marketHtml.includes('href="./index.html"'));
assert.ok(!/<(?:script|img|link)[^>]+(?:src|href)="https?:/i.test(marketHtml), '物价页静态资源仅可使用本地文件');
for (const [, path] of (marketHtml + read('market.css')).matchAll(/(?:src="|href="|url\(")\.\/([^"]+)"/g)) {
  assert.ok(existsSync(join(root, path.split('#')[0])), '物价页缺少 ' + path);
}
for (const [, id] of marketHtml.matchAll(/<use href="#(i-[\w-]+)"/g)) {
  assert.ok(marketHtml.includes('<symbol id="' + id + '"'), '未定义物价图标 ' + id);
}
let quotes = 0;
for (const { name, id, group } of market.items) {
  assert.match(id, /^[a-z0-9-]{1,32}$/);
  assert.match(name, /^[\p{Script=Han}A-Za-z0-9“”][\p{Script=Han}A-Za-z0-9“” -]*$/u);
  assert.ok(['珍藏', '消耗品', '材料', '电子', '钥匙卡', '装备'].includes(group), name);
  const records = tools.unpack(market.series[id]);
  assert.ok(records.at(-1).t <= Date.now(), '报价时间超出当前时刻 ' + name);
  assert.ok(records.every((p, idx) => p.kind === 'public' && p.t % tools.HOUR === 0 &&
    tools.validPrice(p.price) && (!idx || records[idx - 1].t < p.t)), name);
  quotes += records.length;
  assert.match(imageSources[id], /^https:\/\/(?:playerhub\.df\.qq\.com|orzice\.com)\//);
  const art = readFileSync(join(root, 'assets/market', id + '.webp'));
  assert.equal(art.subarray(8, 12).toString(), 'WEBP', name);
  assert.ok(art.length > 500, name);
}
console.log(`物价档案通过校验。${market.items.length} 件物品，${quotes.toLocaleString('zh-CN')} 个小时报价。`);

const hearingHtml = read('hearing.html');
export const hearingScripts = [...hearingHtml.matchAll(/<script defer src="\.\/([^"]+)"><\/script>/g)].map(m => m[1]);
const audio = { atob };
for (const file of hearingScripts) {
  const script = new Script(read(file), { filename: file });
  if (file !== 'hearing.js') script.runInNewContext(audio, { timeout: 1500 });
}
assert.equal(hearingScripts.at(-1), 'hearing.js');
assert.ok([html, marketHtml, hearingHtml].every(page => page.includes('href="./hearing.html"')));
assert.ok(!/<(?:script|img|link)[^>]+(?:src|href)="https?:/i.test(hearingHtml));
for (const [, path] of (hearingHtml + read('hearing.css')).matchAll(/(?:src="|href="|url\(")\.\/([^"]+)"/g)) {
  assert.ok(existsSync(join(root, path.split('#')[0])), '听力页缺少 ' + path);
}
for (const [, id] of hearingHtml.matchAll(/<use href="#(i-[\w-]+)"/g)) {
  assert.ok(hearingHtml.includes('<symbol id="' + id + '"'), '未定义听力页图标 ' + id);
}
assert.equal(typeof audio.HearingDial, 'function');
assert.equal(typeof audio.HearingClips, 'function');
assert.equal(audio.HearingSound.ready(), true);
assert.equal(audio.DELTA_AUDIO.rate, 44100);
assert.equal(audio.HearingCore.directions.length, 8);
assert.deepEqual(Object.keys(audio.HearingCore.surfaces), Object.keys(audio.DELTA_AUDIO.samples));
for (const [surface, bank] of Object.entries(audio.DELTA_AUDIO.samples)) {
  const clips = new Set(bank);
  assert.equal(clips.size, 4, surface);
  for (const clip of clips) assert.equal(Buffer.from(clip, 'base64').length, 14994 * 2, surface);
}
for (const ir of Object.values(audio.DELTA_AUDIO.impulses)) assert.equal(Buffer.from(ir, 'base64').length, 128 * 4);
assert.equal(readFileSync(join(root, 'assets/hearing/listener.webp')).subarray(8, 12).toString(), 'WEBP');
const groundCount = Object.keys(audio.DELTA_AUDIO.samples).length;
const zones = Object.values(audio.HearingCore.zones);
assert.equal(zones.length, 6);
for (const zone of zones) assert.ok(Object.hasOwn(audio.DELTA_AUDIO.samples, zone.surface));
assert.equal(Object.keys(audio.DELTA_AUDIO.impulses).length, 13);
console.log(`听声辨位资料通过校验。${zones.length} 个大坝区域，${groundCount} 种地面，${groundCount * 4} 个脚步样本，13 组双耳脉冲响应。`);

const lootHtml = read('loot.html');
const lootContext = { window: {} };
export const lootScripts = [...lootHtml.matchAll(/<script defer src="\.\/([^"]+)"><\/script>/g)].map(m => m[1]);
for (const file of lootScripts) {
  const script = new Script(read(file), { filename: file });
  if (file !== 'loot.js') script.runInNewContext(lootContext, { timeout: 3000 });
}
export const loot = lootContext.window.LootCore;
export const lootData = lootContext.window.DELTA_LOOT;
export const lootGuides = lootContext.window.LOOT_GUIDES;
assert.equal(typeof lootContext.window.LootMap, 'function');
assert.ok([html, marketHtml, hearingHtml, lootHtml].every(page => page.includes('href="./loot.html"')));
assert.ok(!/<(?:script|img|link)[^>]+(?:src|href)="https?:/i.test(lootHtml));
assert.equal(lootScripts.at(-1), 'loot.js');
assert.equal(lootData.source, 'https://df.qq.com/cp/a20240729directory/');
checkDate(lootData.collected);
assert.equal(loot.maps.map(m => m.key).join('/'), 'daba/cgxg/htjd/bks/cxjy/az3');
assert.equal(new Set(loot.kindList).size, lootData.kinds.length);
assert.ok(lootData.kinds.every(kind => loot.kindList.includes(kind)));
let lootCount = 0, spawnCount = 0;
for (const map of loot.maps) {
  assert.ok(map.points.length && map.tips.length && map.landmarks.length && map.modes.length, map.name);
  const unique = new Set();
  for (const p of map.points) {
    assert.ok(p.area && p.category && p.kind && p.zone && p.modes.length, p.id);
    for (const n of [p.x, p.y]) assert.ok(Number.isInteger(n) && n >= 0 && n <= 10000, p.id);
    assert.ok([-1, 0, 1, 2, 3].includes(p.floor));
    assert.ok(!/撤离|出生点|接取站/.test(p.kind), p.id);
    assert.ok(!/[<>"\r\n=+@]/.test(p.kind + p.area + p.rule), p.id);
    if (p.kind === '房卡房间') assert.ok(p.rule.includes('需钥匙卡'));
    unique.add([p.kind, p.area, p.x, p.y, p.rule, p.floor].join('|'));
  }
  assert.equal(unique.size, map.points.length, map.name);
  assert.ok(map.spawns.length, map.name + ' 缺少出生点');
  assert.equal(new Set(map.spawns.map(p => p.x + ',' + p.y)).size, map.spawns.length, '出生位置重复');
  for (const [i, s] of map.spawns.entries()) {
    assert.equal(s.number, String(i + 1).padStart(2, '0'));
    assert.ok(s.spawn && s.modes.length && s.area && s.position && s.key === map.key, s.id);
    assert.ok(map.landmarks.some(l => l.area === s.area), s.id);
    for (const coordinate of [s.x, s.y]) assert.ok(Number.isInteger(coordinate) && coordinate >= 0 && coordinate <= 10000, s.id);
  }
  for (const mode of map.modes) {
    const points = loot.filter(map.points, { mode });
    assert.ok(points.length && points.every(p => p.modes.includes(mode)), mode);
    assert.ok(loot.filter(map.spawns, { mode }).length, map.name + mode + ' 缺少出生标记');
  }
  for (const t of map.tips) {
    assert.ok(t.names.every(name => loot.byName.has(name)));
    assert.equal(new URL(t.source).protocol, 'https:', t.id);
    assert.ok(t.text && t.area && !/[<>\r\n]/.test(t.text), t.id);
    assert.ok(t.x == null || map.landmarks.some(l => l.area === t.area && l.x === t.x && l.y === t.y));
  }
  lootCount += map.points.length;
  spawnCount += map.spawns.length;
}
assert.equal(loot.byId.size, lootCount + spawnCount + lootGuides.tips.length, '点位编号冲突');
for (const item of loot.itemList) {
  assert.ok(item.containers.every(x => loot.kindList.includes(x)), item.name);
  assert.ok(loot.search(loot.query(item.name, item.id)).some(m => m.tips.length || m.points.length), item.name);
}
for (const item of market.items) assert.equal(loot.query('', item.id).item.name, item.name);
console.log(`物资资料通过校验。${loot.maps.length} 张地图，${lootCount} 个物资点，${spawnCount} 个出生位置，${lootGuides.tips.length} 条攻略线索，${loot.itemList.length} 个物资条目。`);

const sensitivityHtml = read('sensitivity.html');
export const sensitivityScripts = [...sensitivityHtml.matchAll(/<script defer src="\.\/([^"]+)"><\/script>/g)].map(m => m[1]);
assert.deepEqual(sensitivityScripts, ['sensitivity-core.js','sensitivity-axes.js','sensitivity-range.js','sensitivity-run.js','sensitivity.js']);
const aim = { window: {} };
for (const file of sensitivityScripts) {
  const script = new Script(read(file), { filename:file });
  if (file !== 'sensitivity.js') script.runInNewContext(aim, { timeout:1500 });
}
assert.equal(typeof aim.window.SensitivityRange, 'function');
assert.equal(typeof aim.window.SensitivityRun, 'function');
assert.equal(typeof aim.window.SensitivityAxes.targets, 'function');
assert.equal(aim.window.SensitivityCore.optics.length, 6);
assert.ok([html, marketHtml, hearingHtml, lootHtml, sensitivityHtml].every(page => page.includes('href="./sensitivity.html"')));
assert.ok(!/<(?:script|img|link)[^>]+(?:src|href)="https?:/i.test(sensitivityHtml));
for (const [, path] of (sensitivityHtml + read('sensitivity.css')).matchAll(/(?:src="|href="|url\(")\.\/([^"]+)"/g)) {
  assert.ok(existsSync(join(root, path.split('#')[0])), '灵敏度页缺少 ' + path);
}
for (const [, id] of sensitivityHtml.matchAll(/<use href="#(i-[\w-]+)"/g)) {
  assert.ok(sensitivityHtml.includes('<symbol id="' + id + '"'), '未定义灵敏度页图标 ' + id);
}
console.log('灵敏度测试脚本、镜别设置、页面入口与静态资源通过校验。');
