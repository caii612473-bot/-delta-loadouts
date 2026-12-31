import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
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

const marketHtml = read('tools/retired/market.html.txt');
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

const hearingHtml = read('tools/retired/hearing.html.txt');
export const hearingScripts = [...hearingHtml.matchAll(/<script defer src="\.\/([^"]+)"><\/script>/g)].map(m => m[1]);
const audio = { atob };
for (const file of hearingScripts) {
  const script = new Script(read(file), { filename: file });
  if (file !== 'hearing.js') script.runInNewContext(audio, { timeout: 1500 });
}
assert.equal(hearingScripts.at(-1), 'hearing.js');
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
assert.ok([html, lootHtml].every(page => page.includes('href="./loot.html"')));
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

export const lootEvents = lootContext.window.LootEvents;
const seenEvents = new Set();
const eventString = value => typeof value === 'string' && !!value.trim() && !/[<>\r\n]|^\s*[=+@-]/.test(value);
for (const event of lootEvents.campaigns) {
  assert.match(event.id, /^[a-z][a-z0-9]*$/);
  assert.ok(!seenEvents.has(event.id), '活动 ID 重复 ' + event.id);
  seenEvents.add(event.id);
  assert.ok([event.name, event.scope, event.note].every(eventString), event.id);
  checkDate(event.checked);
  for (const time of [event.start, event.end]) {
    assert.match(time, /^20\d\d-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:00\+08:00$/);
    checkDate(time.slice(0, 10));
  }
  assert.ok(event.begins < event.ends, '活动起止时间有误 ' + event.id);
  assert.equal(new URL(event.source).protocol, 'https:');
  if (event.guide) assert.equal(new URL(event.guide).protocol, 'https:');
  assert.ok(event.maps.length && new Set(event.maps).size === event.maps.length);
  for (const key of event.maps) {
    assert.ok(loot.maps.some(m => m.key === key), '未知活动地图 ' + key);
    assert.ok(lootEvents.rows.some(r => r.event === event && r.key === key), '该图没有活动条目 ' + key);
  }
  assert.ok(event.items.length && new Set(event.items.map(i => i.id)).size === event.items.length);
  for (const item of event.items) {
    assert.match(item.id, /^[a-z][a-z0-9]*$/);
    assert.ok([item.name, item.short, item.mark, item.method, item.evidence, item.rule, item.use].every(eventString), item.id);
    assert.equal([...item.mark].length, 1, '活动标记需为单字');
    assert.ok(['官方公告', '玩家标注', '已实测', '待核实'].includes(item.evidence));
    if (item.evidence === '玩家标注') assert.ok(event.guide, '玩家点位需要出处');
    if (item.marketId) assert.ok(market.items.some(m => m.id === item.marketId), '未收录物价 ' + item.marketId);
    assert.notEqual(!!item.spots, !!item.area, '请填写 spots 或 area 其中之一');
    assert.ok(lootEvents.rows.some(r => r.item === item), '缺少活动物资资料 ' + item.id);
    for (const [key, modes] of Object.entries(item.modes || {})) {
      const map = loot.maps.find(m => m.key === key);
      assert.ok(event.maps.includes(key) && modes.length && modes.every(mode => map.modes.includes(mode)), '活动模式无效 ' + key);
    }
    for (const [key, spots] of Object.entries(item.spots || {})) {
      assert.ok(event.maps.includes(key) && spots.length, '点位不在活动范围 ' + key);
      const coords = new Set();
      for (const spot of spots) {
        const [n, area, x, y] = spot;
        assert.ok(Number.isInteger(n) && n > 0 && eventString(area), item.id);
        if (spot.length === 2) continue;
        assert.equal(spot.length, 4);
        for (const value of [x, y]) assert.ok(Number.isInteger(value) && value >= 0 && value <= 10000);
        assert.ok(!coords.has(x + ',' + y), '活动坐标重复 ' + key + ' ' + item.id);
        coords.add(x + ',' + y);
      }
    }
  }
}
assert.equal(lootEvents.byId.size, lootEvents.rows.length, '活动点位编号冲突');
assert.ok(lootEvents.rows.every(r => eventString(r.area) && !loot.byId.has(r.id)));
for (const [, id] of lootHtml.matchAll(/<use href="#(i-[\w-]+)"/g)) {
  assert.ok(lootHtml.includes('<symbol id="' + id + '"'), '未定义物资页图标 ' + id);
}
console.log(`活动资料通过校验。${seenEvents.size} 期，${lootEvents.rows.filter(r => r.x != null).length} 个参考点，${lootEvents.rows.filter(r => r.x == null).length} 条地图文字线索（含往期）。`);

const sensitivityHtml = read('tools/retired/sensitivity.html.txt');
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
assert.ok(!/<(?:script|img|link)[^>]+(?:src|href)="https?:/i.test(sensitivityHtml));
for (const [, path] of (sensitivityHtml + read('sensitivity.css')).matchAll(/(?:src="|href="|url\(")\.\/([^"]+)"/g)) {
  assert.ok(existsSync(join(root, path.split('#')[0])), '灵敏度页缺少 ' + path);
}
for (const [, id] of sensitivityHtml.matchAll(/<use href="#(i-[\w-]+)"/g)) {
  assert.ok(sensitivityHtml.includes('<symbol id="' + id + '"'), '未定义灵敏度页图标 ' + id);
}
console.log('灵敏度归档资料通过校验。');

const routeHtml = read('routes.html');
export const routeScripts = [...routeHtml.matchAll(/<script defer src="\.\/([^"]+)"><\/script>/g)].map(m => m[1]);
const guideContext = { window: {}, URLSearchParams };
assert.equal(routeScripts.at(-1), 'routes.js');
for (const file of routeScripts) {
  const script = new Script(read(file), { filename: file });
  if (file !== 'routes.js') script.runInNewContext(guideContext, { timeout: 1500 });
}
const { DAM_GUIDE, RouteCore, RouteMap } = guideContext.window;
assert.equal(typeof RouteMap, 'function');
checkDate(DAM_GUIDE.checked);
for (const [name, url] of DAM_GUIDE.sources) {
  assert.ok(eventString(name));
  assert.ok(new URL(url).protocol === 'https:' && !/["<>]/.test(url));
}
const starts = loot.maps.find(m => m.key === 'daba').spawns.filter(s => s.modes.includes('机密'));
assert.equal(starts.length, 14, '大坝出生点变化，请重新核对攻楼路线');
assert.deepEqual(Array.from(DAM_GUIDE.routes, r => r.id).sort(), Array.from(starts, s => s.id).sort(), '路线与出生点未一一对应');
const gates = { west: '西楼西门', front: '西楼正门', east: '东楼正门' };
const routePaths = new Set();
for (const r of RouteCore.routes) {
  assert.ok([r.name, r.short, r.pace].every(eventString), r.id);
  assert.equal(r.plans.length, 2, '需要主路线和备选路线 ' + r.id);
  for (const plan of r.plans) {
    assert.ok([plan.via, plan.when].every(eventString) && plan.legs.length >= 2, r.id);
    assert.ok(plan.goal.gate && plan.goal.title === gates[plan.goal.gate], '缺少行政楼入口 ' + r.id);
    for (const leg of plan.legs) {
      assert.ok([leg.title, leg.note].every(eventString), r.id);
      assert.ok(leg.path.length && leg.path.length % 2 === 0 &&
        leg.path.every(n => Number.isInteger(n) && n >= 0 && n <= 10000), '检查路线折点 ' + r.id);
      if (leg !== plan.goal) assert.ok(!leg.gate, '入口应当放在最后 ' + r.id);
    }
    const key = JSON.stringify(plan.path);
    assert.ok(!routePaths.has(key), '路线重复 ' + r.id);
    routePaths.add(key);
  }
}
for (const page of [html, lootHtml, routeHtml]) {
  assert.equal((page.match(/class="route-link" href="\.\/routes\.html"/g) || []).length, 1);
}
for (const [, path] of (routeHtml + read('routes.css')).matchAll(/(?:src="|href="|url\(")\.\/([^"]+)"/g)) {
  assert.ok(existsSync(join(root, path.split('#')[0])), '路线页缺少 ' + path);
}
for (const [, id] of routeHtml.matchAll(/<use href="#(i-[\w-]+)"/g)) {
  assert.ok(routeHtml.includes('<symbol id="' + id + '"'), '未定义路线页图标 ' + id);
}
console.log(`机密大坝行政楼路线通过校验。${starts.length} 个出生点，${routePaths.size} 条路线。`);

const craftHtml = read('crafting.html');
export const craftScripts = [...craftHtml.matchAll(/<script defer src="\.\/([^"]+)"><\/script>/g)].map(m=>m[1]);
const craftContext = {window:{}};
assert.equal(craftScripts.at(-1),'crafting.js');
for (const script of craftScripts) {
  const parsed = new Script(read(script),{filename:script});
  if (script!=='crafting.js') parsed.runInNewContext(craftContext,{timeout:1500});
}
const { CRAFT_DATA:craftData, CraftCore:craftCore } = craftContext.window;
const recipes = craftCore.catalogue(craftData);
const historySeries = craftContext.window.CRAFT_HISTORY;
for (const [id, series] of Object.entries(historySeries)) {
  assert.ok(craftData.items[id] && series.hours<=169, '未匹配制造报价 '+id);
  const rows = craftContext.window.DeltaPrices.unpack(series);
  assert.equal(rows.length,series.samples);
}
assert.ok(Object.keys(historySeries).length>=Object.values(craftData.items).filter(i=>i.price!=null).length*.9);
const coverage = recipes.filter(r=>{
  if (!historySeries[r.out] || !r.needs.every(([id])=>historySeries[id])) return false;
  const series = {};
  for (const id of [r.out,...r.needs.map(([id])=>id)]) series[id]=craftContext.window.DeltaPrices.unpack(historySeries[id]);
  const {profits} = craftCore.historical(r,series);
  assert.ok(profits.every(p=>Number.isSafeInteger(p.price)));
  return profits.length>0;
});
assert.ok(coverage.length>0);
checkDate(craftData.checked);
checkDate(craftData.from.slice(0,10));
checkDate(craftData.to.slice(0,10));
assert.ok(craftData.from<=craftData.to);
for (const src of ['data/crafting.js','data/crafting-history.js']) assert.ok(!read(src).toLowerCase().includes('</script'));
assert.equal(new Set(recipes.map(r=>r.out)).size,recipes.length);
assert.equal(new Set(craftData.icons).size,craftData.icons.length);
const stationNames = Object.keys(craftCore.stations);
assert.ok(stationNames.every(k=>recipes.some(r=>r.station===k && r.needs.length)));
for (const [id,i] of Object.entries(craftData.items)) {
  assert.match(id,/^\d{11}(?:-\d)?$/);
  assert.ok(i.name.length && !/[<>\n\r]/.test(i.name));
  assert.ok(i.price===null || craftCore.validPrice(i.price,1));
  assert.ok(Number.isInteger(i.icon) && craftData.icons[i.icon]);
}
const formulas = new Set();
for (const r of recipes) {
  assert.ok(stationNames.includes(r.station) && r.qty>0 && r.unlock>0 && r.levels.length===3);
  assert.ok(r.needs.length && new Set(r.needs.map(([id])=>id)).size===r.needs.length);
  for (const m of r.materials) assert.ok(m.name && m.qty>0 && (r.price===null || m.price>0));
  for (const lv of [1,2,3]) {
    const calc=craftCore.calculate(r,lv,craftCore.defaultFee);
    if (lv<r.unlock) {assert.equal(calc,null);continue;}
    assert.ok(Number.isInteger(calc.minutes) && calc.minutes>0);
    if (r.price==null) {assert.equal(calc.profit,null);assert.equal(calc.hourly,null);continue;}
    assert.ok(Number.isSafeInteger(calc.formula) && Number.isSafeInteger(calc.profit));
    assert.ok(calc.total>0 && calc.sale>0 && Number.isFinite(calc.hourly));
  }
  for (const code of r.codes) {
    assert.ok(!formulas.has(code),'配方 ID 冲突 '+code);
    formulas.add(code);
  }
}
for (const page of [html,lootHtml,routeHtml,craftHtml]) {
  assert.equal((page.match(/class="crafting-link" href="\.\/crafting\.html"/g)||[]).length,1);
}
for (const [,file] of (craftHtml+read('crafting.css')).matchAll(/(?:src="|href="|url\(")\.\/([^"]+)"/g)) {
  assert.ok(existsSync(join(root,file.split('#')[0])),'制造页缺少 '+file);
}
for (const [,id] of craftHtml.matchAll(/<use href="#(i-[\w-]+)"/g)) assert.ok(craftHtml.includes('<symbol id="'+id+'"'));
assert.ok(!/<(?:script|img|link)[^>]+(?:src|href)="https?:/i.test(craftHtml));
console.log('特勤处制造校验通过。'+recipes.length+' 项，'+recipes.filter(r=>r.price!=null).length+' 项可估价，'+formulas.size+' 个分级配方 ID，'+coverage.length+' 项有全套小时报价。');

// Keep each cached script and stylesheet tied to the contents expected by this page.
const builderSource=read('builder.html');
const builderHtml=builderSource.replace(/(<(?:script defer src|link rel="stylesheet" href)="\.\/)([^"?]+\.(?:js|css))(?:\?v=[\da-f]+)?"/g,
  (_,prefix,file)=>prefix+file+'?v='+createHash('sha256').update(read(file)).digest('hex').slice(0,12)+'"');
if(builderHtml!==builderSource){
  assert.ok(process.argv.includes('--update-builder-assets'),'智能改枪资源有变化，请运行 node tools/check.mjs --update-builder-assets');
  writeFileSync(join(root,'builder.html'),builderHtml);
}
for(const key of ['market','hearing','sensitivity']){
  const notice=read(key+'.html');
  assert.ok(notice.includes('已关闭')&&notice.includes('href="./index.html"')&&!notice.includes('<script'));
  for(const page of [html,craftHtml,builderHtml,lootHtml,routeHtml]){
    assert.ok(!page.includes('href="./'+key+'.html"'),'发现已关闭的入口 '+key);
  }
}
export const builderScripts = [...builderHtml.matchAll(/<script defer src="\.\/([^"?]+)\?v=[\da-f]{12}"><\/script>/g)].map(m=>m[1]);
assert.equal(builderScripts.length,(builderHtml.match(/<script defer src=/g)||[]).length);
const builderEnv={window:{}};
assert.equal(builderScripts.at(-1),'builder.js');
for(const file of builderScripts) {
  const script=new Script(read(file),{filename:file});
  if(file!=='builder.js')script.runInNewContext(builderEnv,{timeout:1800});
}
const {BUILDER_DATA:builder,SmartBuilder:optimizer}=builderEnv.window;
const {SolAKM:akm,AKM_DATA:samples}=builderEnv.window;
checkDate(samples.date);
const akmKit=optimizer.compile(akm.rules(builder),'akm');
assert.deepEqual(Object.keys(akmKit.parts).sort(),Object.keys(samples.parts).sort(),'请同步更新 AKM 配件数据');
assert.equal(samples.base.length,akm.metrics.length);
for(const vector of Object.values(samples.parts)){
  assert.ok(vector.length===samples.base.length&&vector.every(n=>Number.isFinite(n)&&n>0));
}
for(const [id,index] of Object.entries(samples.tunes))assert.ok(akmKit.parts[id]&&samples.profiles[index]);
for(const row of samples.examples)assert.equal(akmKit.problem(row.set),'');
assert.ok(!read('data/akm.js').toLowerCase().includes('</script'));
const {PRECISION_DATA:precision,Precision:panels}=builderEnv.window;
checkDate(precision.date);
assert.ok(!read('data/precision.js').toLowerCase().includes('</script'));
const withPanels=panels.rules(builder);
assert.ok(Object.keys(builder.guns).every(panels.has));
const {CODE_PARTS:partCodes,PartCodes:match}=builderEnv.window;
checkDate(partCodes.date);
const associations=new Set();
for(const row of partCodes.rows){
  assert.ok(match.checkCode({guns},row.gun,row.code),row.code);
  const tail=row.code.slice(-21);
  assert.ok(!associations.has(tail));
  if(ids.has(tail))assert.ok(entries.some(e=>e.code===row.code&&e.gun===row.gun));
  associations.add(tail);
  if(row.provider==='orzice')checkDate(row.collected);
  else if(row.slug)assert.match(row.slug,/^[a-z0-9-]+$/);
  else assert.ok(row.snapshot);
  if(row.snapshot){
    checkDate(row.snapshot);
    assert.ok(row.snapshot<=partCodes.date&&Number.isSafeInteger(row.usage)&&row.usage>=0);
  }
  assert.ok(row.parts.length&&row.parts.every(id=>Object.hasOwn(withPanels.guns[row.gun].mods,id)));
}
assert.ok(associations.size);
assert.equal(new Set(partCodes.rows.map(r=>r.gun)).size,Object.keys(guns).length);
for(const [key,weapon] of Object.entries(withPanels.guns)){
  const kit=optimizer.compile(withPanels,key);
  for(const [from,id,target,,options] of weapon.mounts){
    assert.ok(kit.names.has(from)&&kit.parts[id]&&kit.order.indexOf(from)<kit.order.indexOf(target),key+' '+target);
    assert.ok(options.length&&options.every(x=>kit.parts[x]),key+' '+id);
  }
  assert.ok(partCodes.rows.some(r=>r.gun===key&&match.arrange(kit,r.parts)),key+' 缺少完整试装方案');
}
console.log('原码配件清单通过校验。'+associations.size+' 条，覆盖 '+new Set(partCodes.rows.map(r=>r.gun)).size+' 款武器。');
for(const [key,g] of Object.entries(precision.guns)){
  const kit=optimizer.compile(withPanels,key),{model}=panels.forGun(key,kit);
  assert.equal(g.base.length,akm.metrics.length);
  assert.ok(g.base.every((n,i)=>Number.isFinite(n)&&(n>0||g.noRecoil&&i<5&&n===0)));
  assert.deepEqual(model.analyze({},g.stats).v,g.base);
  const ids=new Set([...kit.w.slots,...kit.w.adds].flatMap(row=>row.at(-1)));
  assert.deepEqual(new Set([...Object.keys(g.sampled),...(kit.w.unmeasured||[])]),ids,'请同步更新配件数据 '+key);
  for(const row of [g,...Object.values(g.variants)]){
    assert.equal(row.ammo.length,g.labels.length);
    for(const ammo of row.ammo)assert.equal(ammo.length,row.bands.length||1);
  }
}
checkDate(builder.date);
assert.equal(builder.source,'https://www.yunmaku.com/gunsmith');
assert.ok(existsSync(join(root,'assets/builder.webp')));
assert.ok(!read('data/builder.js').toLowerCase().includes('</script'));
const validStats=arr=>Array.isArray(arr)&&arr.length===5&&arr.every(v=>Number.isFinite(v)&&Math.abs(v)<5000);
for(const [id,stats] of Object.entries(builder.codes))assert.ok(ids.has(id)&&validStats(stats),'未知方案属性 '+id);
assert.ok(Object.keys(builder.codes).length>0);
for(const [id,[name,cost,gear,idx]] of Object.entries(builder.parts)){
  assert.match(id,/^\d{11}$/);
  assert.ok(name&&!/[<>]/.test(name)&&cost>0&&gear>0&&builder.icons[idx]);
}
assert.equal(Object.keys(builder.guns).length,Object.keys(guns).length);
for(const key of Object.keys(guns)) {
  const model=optimizer.compile(builder,key);
  const {w}=model;
  assert.ok(w.gear>0&&w.price>0&&validStats(w.base)&&w.slots.length>0);
  for(const [id,mods] of Object.entries(w.mods))assert.ok(builder.parts[id]&&validStats(mods));
  for(const row of [...w.slots,...w.adds]){
    assert.match(row.at(-3),/^\d+(?:>\d+)*$/);
    assert.ok(row.at(-1).every(id=>model.parts[id]));
  }
  assert.equal(model.problem({}),'');
}
for(const page of [html,craftHtml,builderHtml,lootHtml,routeHtml]) {
  assert.equal((page.match(/class="builder-link" href="\.\/builder\.html"/g)||[]).length,1);
}
assert.ok(!/<(?:script|img|link)[^>]+(?:src|href)="https?:/i.test(builderHtml));
console.log('智能改枪校验通过。'+Object.keys(builder.guns).length+' 款武器，'+Object.keys(builder.parts).length+' 件配件，'+Object.keys(builder.codes).length+' 条原码有面板属性。');
