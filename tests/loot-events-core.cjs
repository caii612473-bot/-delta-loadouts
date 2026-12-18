'use strict';
const assert = require('node:assert/strict');
global.window = {};
for (const script of ['data/market/items', 'data/loot/points', 'data/loot/guides', 'data/loot/events', 'loot-core', 'loot-events']) {
  require('../' + script);
}
const C = window.LootCore, E = window.LootEvents;
const winter = E.campaigns.find(e => e.id === 'winter26'), boxes = E.campaigns.find(e => e.id === 'mgs26');
const date = Date.parse('2026-12-18T13:30:00+08:00');
const lookup = (q, now = date, saved) => {
  const parsed = E.query(C.query(q), now);
  return C.maps.map(m => E.search(m.key, parsed, saved, now));
};
assert.equal(boxes.ends, winter.begins);
for (const e of E.campaigns) {
  assert.equal(E.phase(e, e.begins - 1), 'upcoming');
  assert.equal(E.phase(e, e.begins), 'active');
  assert.equal(E.phase(e, e.ends - 1), 'active');
  assert.equal(E.phase(e, e.ends), 'past');
  const warning = Math.max(e.begins, e.ends - E.urgentHours * 3600000);
  assert.equal(E.urgent(e, warning - 1), false);
  assert.equal(E.urgent(e, warning), true);
  assert.equal(E.urgent(e, e.ends - 1), true);
  assert.equal(E.urgent(e, e.ends), false);
  assert.equal(E.countdown(e, e.begins - 1), '1 秒后开启');
  assert.equal(E.countdown(e, e.ends - 1), '剩 1 秒');
  assert.equal(E.countdown(e, e.ends), '已结束');
  for (const row of E.rows.filter(r => r.event === e)) {
    const parsed = E.query(C.query('活动'), e.begins);
    assert.ok(E.search(row.key, parsed, null, e.begins).includes(row));
    assert.ok(!E.search(row.key, parsed, null, e.ends).includes(row));
  }
}
assert.equal(E.range(winter), '2026-12-18 00:00 至 2027-01-11 00:00');
assert.equal(E.calendar(winter.ends).past[0], winter);
assert.equal(E.calendar(winter.begins - 1).upcoming[0], winter);
assert.equal(E.calendar(winter.begins).active[0], winter);
console.log('北京时间、活动交接、最后 72 小时和截止瞬间通过');

const counts = q => lookup(q).map(rows => rows.length);
assert.deepEqual(counts('活动物资'), [10, 12, 14, 13, 0, 11]);
assert.deepEqual(counts('圣诞树'), [3, 3, 3, 3, 0, 3]);
assert.deepEqual(counts('空投'), [6, 8, 10, 9, 0, 7]);
assert.deepEqual(counts('大坝 平安果树'), [3, 0, 0, 0, 0, 0]);
assert.deepEqual(counts('长弓 雷达站 果树'), [0, 1, 0, 0, 0, 0]);
assert.deepEqual(counts('AZ3 空投'), [0, 0, 0, 0, 0, 7]);
assert.deepEqual(counts('潮汐监狱 暖冬'), [0, 0, 0, 0, 0, 0]);
assert.deepEqual(counts('活动 夏娃'), [0, 0, 0, 0, 0, 0]);
const paper = lookup('联动纸箱', winter.begins - 1000)[0];
assert.equal(paper.length, 1);
assert.equal(E.filter(paper, '', '终夜').length, 0);
assert.equal(E.filter(paper, '', '常规').length, 1);
const anchor = lookup('暖冬')[0][0];
assert.equal(anchor.price, undefined);
assert.deepEqual(lookup('活动', date, new Set([anchor.id])).flat(), [anchor]);
assert.equal(lookup('活动', winter.ends, new Set([anchor.id])).flat().length, 0);
assert.ok(lookup('特殊兵种').flat().every(r => r.x == null && r.y == null));
assert.equal(lookup('特殊兵种').flat().length, 5);
assert.equal(lookup('活动').flat().filter(r => r.x != null).length, 55);
assert.equal(E.filter(lookup('活动')[0], anchor.filter, '机密').length, 3);
assert.ok(E.query(C.query('潜龙谍影'), date).past);
assert.ok(E.query(C.query('暖冬节'), date - 86400000).upcoming);
assert.ok(!E.query(C.query('大坝 复活点'), date).selected);
assert.ok(!E.query(C.query('保险箱'), date).selected);
console.log('六图搜索、候选空投、果树、无坐标掉落、模式和活动收藏过滤通过');

const input = {
  map: 'AZ3 核电站', item: '示例 & # ? + Δ', event: '31% + 25%', mode: '机密', location: '某地',
  spot: 'G8', method: '待核实', details: '两行文字\n后半行 <标记>', evidence: 'https://example.org/?a=1&b=2'
};
const report = E.report(input);
const url = new URL(report.url);
assert.equal(url.origin + url.pathname, 'https://github.com/caii612473-bot/-delta-loadouts/issues/new');
assert.equal(url.searchParams.get('title'), report.title);
assert.equal(url.searchParams.get('body'), report.body);
for (const value of Object.values(input)) assert.ok(report.body.includes(value));
assert.equal(url.hash, '');
console.log('投稿文字和 GitHub 参数往返通过');
