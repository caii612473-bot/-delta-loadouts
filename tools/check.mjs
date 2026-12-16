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
    urls.add(url); origins.add(url);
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
console.log(`通过校验。${ids.size} 条完整游戏分享码，${used.size} 款物品，${origins.size} 个出处页面，${allPrices.length} 份来源记录。`);
