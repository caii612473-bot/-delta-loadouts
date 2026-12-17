'use strict';
const assert = require('node:assert/strict');
const M = require('../market-core.js');
const hour = M.HOUR, t = M.parseTime('2026-01-01 23:00');
const point = (offset, price, kind = 'public') => ({ t: t + offset * hour, price, kind });

assert.equal(M.asText(t), '2026-01-01 23:00');
assert.equal(M.parseTime('2026-01-01T23:00'), t);
assert.equal(t, Date.parse('2026-01-01T15:00:00Z'));
for (const bad of ['2026-02-29 12:00', '2026-02-30 00:00', '2026-01-01 24:00', '2019-09-31T01:13', '', undefined]) {
  assert.ok(Number.isNaN(M.parseTime(bad)));
}
const input = { start: '2026-01-01T23:00+08:00', samples: 4, hours: 6, ticks: [100, [120, 2], [null, 2], 140.5] };
const pub = M.unpack(input);
assert.deepEqual(pub, [point(0, 100), point(1, 120), point(2, 120), point(5, 140.5)]);
assert.throws(() => M.unpack({ ...input, hours: 3 }));
assert.throws(() => M.unpack({ ...input, ticks: [0, -1, 30, 40] }));
assert.throws(() => M.unpack({ ...input, ticks: [[42, 1e8]] }));
assert.throws(() => M.unpack({ ...input, samples: 100 }));
assert.deepEqual(M.segments(pub, hour).map(x => x.length), [3, 1]);
const flat = [point(0, 5), point(1, 5)];
assert.equal(M.summarize(flat).change, 0);
assert.equal(M.summarize([]), null);
assert.equal(M.summarize(pub).mean, 120.125);
assert.equal(M.summarize(pub).high.price, 140.5);
assert.equal(M.summarize(pub).low.price, 100);
assert.equal(M.dayChange(pub), null);
assert.equal(M.dayChange([point(0, 100), point(24, 125)]), 25);
assert.equal(M.dayChange([point(0, 100), point(24.5, 50)]), -50);
assert.equal(M.dayChange([point(0, 100), point(25, 50)]), null);
assert.equal(M.nearest(pub, t - hour), 0);
assert.equal(M.nearest(pub, t + hour * 1.6), 2);
assert.equal(M.nearest(pub, t + hour * 7), 3);
const daily = M.daily(pub);
assert.equal(daily.length, 2);
assert.equal(daily[1].count, 3);
assert.equal(daily[1].price, 380.5 / 3);
assert.equal(M.asText(daily[1].t), '2026-01-02 00:00');
assert.equal(daily[1].low, 120); assert.equal(daily[1].high, 140.5);

const secondary = [point(1, 50), point(2, 75), point(3, 33), point(7, 45)];
const aligned = M.selected(pub, secondary, 'all');
assert.deepEqual(aligned[0].map(p => p.t), aligned[1].map(p => p.t));
assert.equal(aligned[1].length, 2);
assert.deepEqual(M.curves(aligned, 'hour').map(s => s.map(p => p.y)), [[0, 0], [0, 50]]);
assert.deepEqual(M.curves(M.selected(pub, [point(3, 90)], '24'), 'day'), [[], []]);
assert.equal(M.curves([pub], 'day')[0][1].y, daily[1].price);
assert.equal(M.selected(pub, null, '3')[0].length, 2);
const manual = point(1, 118, 'manual');
const merged = M.combine(pub, [point(0, 66, 'import'), manual, point(4, 112, 'import')]);
assert.equal(merged.length, 5);
assert.equal(merged[0].price, 100);
assert.equal(merged[1].price, 118);
assert.equal(pub[1].price, 120);
assert.equal(merged[3].price, 112);

const now = t + 9 * hour;
const inputSeries = JSON.stringify({ labels: [0, 1, 2, 3, 4, 5, 6].map(n => M.asText(t + n * hour)), values: [100, 120, 120, 0, 159, 140.5, null] });
const batch = M.importSeries(inputSeries, pub, now);
assert.equal(batch.matched, 4);
assert.deepEqual(batch.result, [point(4, 159, 'import')]);
assert.equal(M.importSeries(inputSeries, M.combine(pub, batch.result), now).result.length, 0);
assert.throws(() => M.importSeries(inputSeries, pub, t));
assert.throws(() => M.importSeries(inputSeries.replaceAll('120', '121').replace('100', '300'), pub, now), /不符/);
for (const value of ['oops', '[1]', '{}', '{"labels":[1]}', inputSeries.replace('159', '-1'), inputSeries.replace('159', '"21"'), inputSeries.replace('00:00', '02:00')]) {
  assert.throws(() => M.importSeries(value, pub, now));
}
const items = [{ name: '测试物品', group: '材料', id: 'one', local: [manual, point(4, 199, 'import')] }];
const backup = M.backup(items, new Set(['one']));
const newer = point(1, 555, 'manual');
const target = { ...items[0], local: [newer] };
const recovered = M.restore(backup, [target], new Set(), now);
assert.equal(recovered.count, 1);
assert.equal(recovered.favorites.size, 1);
assert.deepEqual(recovered.pending.get(target), [newer, items[0].local[1]]);
assert.equal(M.restore(backup, items, new Set(['one']), now).count, 0);
for (const malformed of [backup.replaceAll('one', 'unknown'), backup.replace('199', '-8'),
  backup.replace('manual', 'public'), '[]', '<html>']) {
  assert.throws(() => M.restore(malformed, items, new Set(), now));
}
const csv = M.csv(items, [merged]);
assert.ok(csv.startsWith('\ufeff'));
assert.ok(csv.includes('手动记价') && csv.includes('本地导入') && csv.includes('公开档案'));
assert.equal(csv.trimEnd().split('\r\n').length, merged.length + 1);
assert.equal(M.csv(items, [merged], false), csv.slice(csv.indexOf('\r\n') + 2));
console.log('北京时间换日、小时档案、断档、涨跌、日均、对比、去重、个人报价与 CSV 测试通过。');
