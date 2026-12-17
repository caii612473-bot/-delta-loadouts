'use strict';
const assert = require('node:assert/strict');
const C = require('../hearing-core');
for (const name of ['filters', ...Object.keys(C.surfaces)]) require('../assets/hearing/' + name + '.js');
const S = require('../hearing-sound');
assert.ok(S.ready());
assert.ok(C.isSettings(C.defaults));
assert.ok(!C.isSettings({ ...C.defaults, surface: 'toString' }));
assert.ok(!C.isSettings({ ...C.defaults, count: 0 }));
assert.throws(() => C.questions({ mode: 'unknown' }));
let seed = 11412;
const rng = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
let total = 0;
for (const mode of Object.keys(C.modes)) {
  for (const sides of [4, 8]) for (const count of [8, 12, 24]) for (const surface of ['random', ...S.names]) {
    const s = { mode, sides, count, surface };
    for (let iteration = 0; iteration < 60; iteration++) {
      const list = C.questions(s, rng);
      assert.equal(list.length, count);
      assert.ok(list.every(q => C.validChoice(s, q)));
      assert.ok(list.every((q, i) => mode === 'identity' || !i || q.dir !== list[i - 1].dir || q.distance !== list[i - 1].distance));
      for (const field of ['dir', 'distance', 'surface']) {
        const unique = new Set(list.map(q => q[field]));
        const parts = [...unique].map(v => list.filter(q => q[field] === v).length);
        assert.ok(Math.max(...parts) - Math.min(...parts) <= 1);
      }
      const cycle = (C.usesDir(s) ? sides : 1) * (C.usesDist(s) ? 3 : 1);
      const distinct = new Set(list.slice(0, cycle).map(q => q.dir + '-' + q.distance));
      assert.equal(distinct.size, Math.min(cycle, count));
      const rows = list.map((question, i) => ({ question,
        answer: i < 2 ? null : { dir: question.dir, distance: question.distance, actor: question.actor } }));
      const record = { settings: s, retry: false, rows, time: 1800000000000 };
      assert.ok(C.validReport(record));
      assert.equal(C.retry(record, rng).length, 2);
      const summary = C.summary(s, rows);
      assert.equal(summary.correct, count - 2);
      assert.equal(summary.dir, C.usesDir(s) ? count - 2 : null);
      assert.equal(summary.distance, C.usesDist(s) ? count - 2 : null);
      assert.equal(summary.actor, C.usesActor(s) ? count - 2 : null);
      if (C.usesActor(s)) assert.equal(list.filter(q => q.actor === 'bot').length, count / 2);
      assert.equal(summary.skipped, 2);
      assert.equal(C.validReport({ ...record, rows: rows.slice(0, 1) }), false);
      assert.equal(C.validReport({ ...record, retry: true, rows: rows.slice(0, 1) }), true);
      assert.equal(C.validReport({ ...record, retry: true, rows: [{ question: { ...list[0], seed: -1 }, answer: null }] }), false);
      total++;
    }
  }
}
assert.deepEqual(C.mark({ mode: 'both' }, { question: { dir: 3, distance: 2 }, answer: { dir: 3, distance: 0 } }),
  { dir: true, distance: false, actor: null, correct: false });
assert.deepEqual(C.mark({ mode: 'both' }, { question: { dir: 7, distance: 0 }, answer: { dir: 2, distance: 0 } }),
  { dir: false, distance: true, actor: null, correct: false });
assert.deepEqual(C.mark(C.defaults, { question: { dir: 7, distance: 0, actor: 'bot' }, answer: { dir: 7, distance: 0, actor: 'player' } }),
  { dir: true, distance: true, actor: false, correct: false });
assert.ok(!C.isSettings({ ...C.defaults, zone: 'valueOf' }));
for (const mode of Object.keys(C.modes)) for (const zone of ['dam', ...Object.keys(C.zones)]) {
  for (const sides of [4, 8]) for (const count of [8, 12, 24]) for (let iteration = 0; iteration < 20; iteration++) {
    const s = { ...C.defaults, mode, zone, sides, count };
    const list = C.questions(s, rng);
    assert.ok(list.every(q => q.surface !== 'snow' && q.surface === C.zones[q.zone].surface));
    assert.equal(new Set(list.map(q => q.zone)).size, zone === 'dam' ? 6 : 1);
    if (mode === 'all' && count === 24) assert.equal(new Set(list.map(q => q.dir + '-' + q.distance)).size, sides * 3);
    if (mode === 'identity') assert.ok(list.every(q => q.dir === 0 && q.distance === 1));
    if (C.usesActor(s)) {
      for (const actor of ['player', 'bot']) {
        const subset = list.filter(q => q.actor === actor);
        assert.equal(subset.length, count / 2);
        assert.equal(new Set(subset.map(q => q.seed % 6)).size, Math.min(count / 2, 6));
        if (zone === 'dam' && count !== 8) assert.equal(new Set(subset.map(q => q.zone)).size, 6);
      }
      assert.ok(!C.validChoice(s, { ...list[0], actor: 'unknown' }));
      assert.ok(!C.validChoice(s, { ...list[0], actor: null }));
    }
    const rows = list.map((question, i) => ({ question, answer: i < 3 ? null :
      { actor: question.actor, dir: question.dir, distance: question.distance } }));
    const report = { time: Date.now(), retry: false, settings: s, rows };
    assert.ok(C.validReport(JSON.parse(JSON.stringify(report))));
    assert.equal(C.summary(s, rows).correct, count - 3);
    assert.deepEqual(new Set(C.retry(report, rng).map(JSON.stringify)), new Set(list.slice(0, 3).map(JSON.stringify)));
    for (const invalid of [{ seed: 60000 }, { zone: '__proto__' }, { surface: 'snow' }, { actor: 'unknown' }]) {
      assert.ok(!C.validReport({ ...report, retry: true, rows: [{ question: { ...list[0], ...invalid }, answer: null }] }));
    }
    total++;
  }
}
console.log('出题平衡、题量、方向、远近、计分、历史及错题重练通过 ' + total + ' 轮');

function power(input) {
  let sum = 0;
  for (const v of input) { assert.ok(Math.abs(v) < .801); sum += v * v; }
  return sum;
}
function brightness(stereo) {
  let delta = 0, energy = 0;
  for (const t of stereo) for (let i = 1; i < t.length; i++) {
    delta += (t[i] - t[i - 1]) ** 2;
    energy += t[i] ** 2;
  }
  return delta / energy;
}
function diff(a, b) {
  let error = 0;
  for (let i = 0; i < a.length; i++) error += (a[i] - b[i]) ** 2;
  return error;
}
const testSignal = { dir: 0, distance: 1, surface: 'concrete', seed: 5 };
assert.throws(() => S.render({ ...testSignal, distance: 3 }));
assert.throws(() => S.render({ ...testSignal, dir: -1 }));
assert.throws(() => S.render({ ...testSignal, seed: 1000 }));
assert.throws(() => S.render({ ...testSignal, channel: 3 }));
for (const channel of [0, 1]) {
  const { tracks } = S.render({ ...testSignal, channel });
  assert.ok(power(tracks[channel]) > 5);
  assert.equal(power(tracks[1 - channel]), 0);
}
let rendered = 0;
for (const surface of S.names) {
  for (const turn of [0, 30]) {
    const sets = [];
    for (let dir = 0; dir < 8; dir++) {
      const levels = [], sharpness = [];
      for (let distance = 0; distance < 3; distance++) {
        const spec = { surface, dir, distance, turn, seed: 5 };
        const { tracks, length, rate } = S.render(spec);
        assert.equal(rate, 44100);
        assert.ok(length / rate > 1.5 && length / rate < 1.7);
        const [left, right] = tracks.map(power);
        if (!turn && dir % 4 === 0) assert.equal(diff(tracks[0], tracks[1]), 0);
        else if (Math.sin((dir * 45 - turn) * Math.PI / 180) > 0) assert.ok(left < right, JSON.stringify(spec));
        else assert.ok(left > right, JSON.stringify(spec));
        if (distance === 1) sets.push(tracks);
        levels.push(left + right);
        sharpness.push(brightness(tracks));
        rendered++;
      }
      assert.ok(levels[0] > levels[1] * 2.8 && levels[1] > levels[2] * 2.8 && levels[2] > 24);
      assert.ok(sharpness[0] > sharpness[1] && sharpness[1] > sharpness[2]);
    }
    if (!turn) {
      assert.ok(diff(sets[0][0], sets[4][0]) > .1);
      for (const dir of [1, 2, 3]) {
        assert.equal(diff(sets[dir][0], sets[8 - dir][1]), 0);
        assert.equal(diff(sets[dir][1], sets[8 - dir][0]), 0);
      }
    }
  }
  const a = S.render({ ...testSignal, surface, dir: 3 }), b = S.render({ ...testSignal, surface, dir: 3 });
  assert.deepEqual(a.tracks, b.tracks);
}
console.log('左右声道隔离、镜像、前后不同、转头方位、三档能量、清晰度与峰值检查通过 ' + rendered + ' 组');

assert.throws(() => S.render({ ...testSignal, actor: 'other' }));
assert.throws(() => S.render({ ...testSignal, zone: 'other' }));
assert.throws(() => S.render({ ...testSignal, actor: 'bot', seed: 60000 }));
let pairs = 0, maxGap = 0;
for (const [zone, { surface }] of Object.entries(C.zones)) {
  for (let variant = 0; variant < 6; variant++) {
    const seed = 6 * Math.floor(rng() * 10000) + variant;
    const a = S.rhythm('player', seed), b = S.rhythm('bot', seed);
    assert.ok(a.label && b.label && a.cue && b.cue && a.label !== b.label);
    assert.notDeepEqual(a.starts, b.starts);
    assert.equal(a.starts.length, b.starts.length);
    assert.equal(a.starts.at(-1), b.starts.at(-1));
    for (const pat of [a, b]) {
      assert.equal(pat.weights.length, pat.starts.length);
      assert.ok(pat.starts.every((t, i, list) => !i || t - list[i - 1] > .16));
    }
    let previous = Infinity;
    const dir = variant < 3 ? variant + 1 : variant + 2;
    for (const distance of [0, 1, 2]) {
      const spec = { surface, zone, dir, distance, seed, turn: variant % 2 ? 30 : 0 };
      const player = S.render({ ...spec, actor: 'player' });
      const bot = S.render({ ...spec, actor: 'bot' });
      assert.equal(player.length, bot.length);
      assert.ok(player.length / S.rate >= 2.45 && player.length / S.rate < 3.1);
      const energies = [player, bot].map(sound => {
        const [left, right] = sound.tracks.map(power);
        assert.ok(dir < 4 ? left < right : right < left);
        return left + right;
      });
      assert.ok(energies[0] > 20 && energies[0] < previous / 2.6);
      previous = energies[0];
      const gap = Math.abs(10 * Math.log10(energies[0] / energies[1]));
      maxGap = Math.max(maxGap, gap);
      assert.ok(gap < .20, JSON.stringify({ gap, spec }));
      assert.ok(diff(player.tracks[0], bot.tracks[0]) > 1);
      if (distance === 1) assert.deepEqual(S.render({ ...spec, actor: 'player' }), player);
      pairs++;
    }
  }
}
const direct = { ...testSignal, actor: 'player', seed: 5432 };
assert.ok(diff(S.render({ ...direct, zone: 'admin' }).tracks[0], S.render({ ...direct, zone: 'plant' }).tracks[0]) > 1);
console.log('大坝六区、两类步态、等长对比、响度和复播验证通过 ' + pairs + ' 对，最大能量差 ' + maxGap.toFixed(3) + ' dB');
