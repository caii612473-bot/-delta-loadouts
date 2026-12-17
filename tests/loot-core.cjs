'use strict';
const assert = require('node:assert/strict');
global.window = {};
for (const script of ['data/market/items', 'data/loot/points', 'data/loot/guides', 'loot-core']) require('../' + script);
const C = window.LootCore;
const query = q => C.search(C.query(q));
const hits = q => query(q).filter(r => r.points.length || r.tips.length);
const rows = (q, key) => hits(q).find(r => r.map.key === key);
const all = query('');
assert.equal(all.length, 6);
assert.equal(all.reduce((count, result) => count + result.points.length + result.tips.length + result.spawns.length, 0), C.byId.size);
assert.deepEqual(all.map(r => r.spawns.length), [14, 22, 8, 11, 13, 14]);
assert.deepEqual(query('出生点'), query('复活点'));
assert.equal(query('长弓出生点').flatMap(r => r.spawns).length, 22);
assert.deepEqual(query('大坝 复活点 01').flatMap(r => r.spawns), [C.maps[0].spawns[0]]);
assert.deepEqual(query('长弓 出生点 7号').flatMap(r => r.spawns), [C.maps[1].spawns[6]]);
assert.equal(query('AZ3 出生点 海水处理区').flatMap(r => r.spawns).length, 2);
assert.equal(query('航天 复活点 99').flatMap(r => r.spawns).length, 0);
assert.ok(query('海洋之泪').every((r, i) => r.spawns.length === C.maps[i].spawns.length));
assert.ok(all.every(r => !r.points.some(p => p.spawn || p.kind === '出生点')));
const savedSpawn = C.maps[4].spawns[2];
assert.deepEqual(C.search(C.query(''), new Set([savedSpawn.id])).flatMap(r => r.spawns), [savedSpawn]);
for (const m of C.maps) {
  assert.equal(m.spawns.length, new Set(m.spawns.map(s => C.gridRef(s) + '/' + s.x + ',' + s.y)).size);
  for (const mode of m.modes) assert.deepEqual(C.filter(m.spawns, { mode }), m.spawns, m.name + mode);
  for (const s of m.spawns) assert.equal(C.byId.get(s.id), s);
}
console.log('六图出生点数量、去重、搜索、模式、收藏与物资图层独立性通过');
for (const [i, map] of C.maps.entries()) {
  const match = hits(map.name);
  assert.equal(match.length, 1, map.name);
  assert.equal(match[0].points.length, map.points.length, map.name);
  assert.ok(match[0].tips.length > 0);
  assert.equal(map.key, all[i].map.key);
  assert.ok(map.points.some(p => p.kind === '保险箱'));
  const uniqueSources = new Set();
  for (const t of map.tips) {
    uniqueSources.add(t.source);
    assert.equal(t.key, map.key);
    assert.ok(t.x == null || t.y != null);
    assert.ok(t.names.every(n => rows(n, map.key)?.tips.includes(t)), t.names.join(' / '));
  }
  assert.ok(uniqueSources.size >= 3);
  let maskTotal = 0;
  for (const mode of map.modes) {
    const samples = C.filter(map.points, { mode });
    assert.ok(samples.length > 10);
    maskTotal += samples.length;
    assert.ok(samples.every(p => p.modes.includes(mode)));
    assert.ok(C.layerFor(map, mode).startsWith('map_'));
  }
  if (map.modes.length > 1) assert.ok(maskTotal > map.points.length);
  for (const p of map.points) {
    assert.match(C.gridRef(p), /^[A-T](?:[1-9]|1\d|20)$/);
    assert.strictEqual(C.byId.get(p.id), p);
    const filters = { kind: p.kind, area: p.zone, mode: p.modes[0], floor: String(p.floor) };
    assert.deepEqual(C.filter([p], filters), [p]);
    assert.ok(C.filter([p], { ...filters, floor: String(p.floor + 1) }).length === 0);
    if (p.rule) assert.ok(Object.keys(C.phase).some(gate => C.filter([p], { gate }).length === 1), p.rule);
  }
}
console.log('六图、区域、模式合并、标记编号、网格、楼层、条件与攻略来源通过');
assert.equal(hits('保险箱').length, 6);
assert.equal(hits('非洲之心').length, 6);
assert.equal(hits('房卡').length, 6);
assert.equal(hits('三角蚌').length, 1);
assert.equal(hits('三角蚌')[0].map.key, 'cxjy');
assert.ok(hits('海泪')[0].points.some(p => p.kind === '三角蚌'));
assert.equal(hits('海泪').length, 1);
assert.ok(rows('海洋之泪', 'cxjy').tips.some(t => t.gate === '需三级权限卡'));
assert.equal(hits('反应堆冷却核心')[0].map.key, 'az3');
assert.equal(hits('火箭燃料')[0].map.key, 'htjd');
assert.equal(hits('权杖头')[0].map.key, 'cgxg');
assert.ok(rows('棋盘', 'bks').tips.every(t => t.mode === '绝密'));
assert.deepEqual(hits('显卡'), hits('gPu'));
assert.ok(rows('显卡', 'htjd').tips.some(t => t.area === '黑室'));
assert.equal(hits('电脑')[0].points.every(p => p.kind.includes('电脑')), true);
assert.equal(hits('大坝保险箱').length, 1);
assert.equal(hits('大保险箱').length, 6);
assert.ok(hits('大保险箱').every(r => r.points.every(p => p.kind === '保险箱')));
assert.ok(rows('大坝 2楼 大保险箱', 'daba').points.every(p => p.floor === 2));
assert.deepEqual(hits('大坝 普通'), hits('大坝 常规'));
assert.deepEqual(hits('0号大坝 保险箱'), hits('大坝保险箱'));
assert.ok(rows('航天 黑室 显卡', 'htjd').tips.length > 0);
assert.equal(hits('不存在的ABCDE').length, 0);
assert.ok(hits('东楼经理室')[0].points.some(p => p.kind === '房卡房间' && p.rule.includes('卡')));
assert.ok(hits('东楼经理室')[0].tips.every(t => t.names[0] === '钥匙卡'));
assert.equal(C.layerFor(C.maps[1], '机密·坠机+山火'), 'map_yc2');
assert.equal(C.layerFor(C.maps[2], '绝密·断桥'), 'map_htjd2');
const saved = new Set([C.maps[1].points[11].id, C.maps[2].tips[2].id]);
assert.deepEqual(C.search(C.query(''), saved).flatMap(r => [...r.points, ...r.tips]).map(r => r.id), [...saved]);
assert.ok(C.search(C.query(''), new Set()).every(r => !r.tips.length && !r.points.length));
for (const item of window.DELTA_MARKET.items) {
  const match = C.query('', item.id);
  assert.equal(match.item.name, item.name);
  assert.ok(C.search(match).some(r => r.tips.length + r.points.length));
}
console.log('跨图搜索、别名、多词组合、房卡用途、事件底图、收藏与物价物品映射通过');
