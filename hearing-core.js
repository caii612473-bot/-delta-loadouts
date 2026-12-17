/* Pure scoring, question generation and history validation. */
(() => {
  'use strict';
  const directions = ['正前', '右前', '正右', '右后', '正后', '左后', '正左', '左前'];
  const distances = ['近处', '中距', '远处'];
  const surfaces = { concrete: '水泥地', wood: '木板', grass: '草地', snow: '雪地' };
  const modes = { both: '综合训练', dir: '辨方向', distance: '辨远近' };
  const defaults = { mode: 'both', sides: 8, surface: 'random', count: 12 };
  const choices = sides => sides === 4 ? [0, 2, 4, 6] : [0, 1, 2, 3, 4, 5, 6, 7];
  const usesDir = s => s.mode !== 'distance';
  const usesDist = s => s.mode !== 'dir';
  const isSettings = s => Boolean(s && typeof s.mode === 'string' && Object.hasOwn(modes, s.mode) &&
    [4, 8].includes(s.sides) && typeof s.surface === 'string' && (s.surface === 'random' || Object.hasOwn(surfaces, s.surface)) &&
    [8, 12, 24].includes(s.count));
  function shuffle(values, rng = Math.random) {
    const out = values.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
  function questions(settings, rng = Math.random) {
    if (!isSettings(settings)) throw Error('无效的测试设置');
    const dirs = usesDir(settings) ? choices(settings.sides) : [0];
    const ranges = usesDist(settings) ? [0, 1, 2] : [1];
    const cycle = dirs.length * ranges.length;
    const surfacePool = settings.surface === 'random' ? Object.keys(surfaces) : [settings.surface];
    const out = [], ground = [];
    while (ground.length < settings.count) ground.push(...shuffle(surfacePool, rng));
    while (out.length < settings.count) {
      const a = shuffle(dirs, rng), b = shuffle(ranges, rng);
      // 4 or 8 directions and 3 distances are coprime. This visits every pair
      // once, and partial rounds also differ by at most one per category.
      const pairs = Array.from({ length: Math.min(cycle, settings.count - out.length) },
        (_, i) => ({ dir: a[i % a.length], distance: b[i % b.length] }));
      const block = shuffle(pairs, rng), prev = out.at(-1);
      if (prev && prev.dir === block[0].dir && prev.distance === block[0].distance && block.length > 1) {
        block.push(block.shift());
      }
      out.push(...block);
    }
    return out.map((q, i) => ({ ...q, surface: ground[i], seed: Math.floor(rng() * 16) }));
  }
  function blank(s) { return { dir: usesDir(s) ? null : 0, distance: usesDist(s) ? null : 1 }; }
  function validChoice(s, p) {
    return Boolean(p && (usesDir(s) ? choices(s.sides).includes(p.dir) : p.dir === 0) &&
      (usesDist(s) ? [0, 1, 2].includes(p.distance) : p.distance === 1));
  }
  function describe(s, target) {
    if (!target) return '跳过';
    return [usesDir(s) && directions[target.dir], usesDist(s) && distances[target.distance]].filter(Boolean).join(' · ');
  }
  function mark(s, { question, answer }) {
    const dir = usesDir(s) ? answer?.dir === question.dir : null;
    const distance = usesDist(s) ? answer?.distance === question.distance : null;
    return { dir, distance, correct: dir !== false && distance !== false };
  }
  function summary(s, rows) {
    const scores = rows.map(row => mark(s, row));
    const count = key => scores.filter(score => score[key] === true).length;
    const total = rows.length, correct = count('correct');
    return { total, correct, rate: total ? Math.round(100 * correct / total) : 0,
      dir: usesDir(s) ? count('dir') : null, distance: usesDist(s) ? count('distance') : null,
      skipped: rows.filter(row => !row.answer).length };
  }
  function validReport(report) {
    if (!report || !isSettings(report.settings) || !Number.isSafeInteger(report.time) || report.time <= 0 ||
        report.time > 8640000000000000 || typeof report.retry !== 'boolean' || !Array.isArray(report.rows) ||
        !report.rows.length || report.rows.length > report.settings.count ||
        (!report.retry && report.rows.length !== report.settings.count)) return false;
    const s = report.settings;
    return report.rows.every(row => {
      const q = row?.question;
      return validChoice(s, q) && typeof q.surface === 'string' && Object.hasOwn(surfaces, q.surface) &&
        (s.surface === 'random' || q.surface === s.surface) && Number.isInteger(q.seed) && q.seed >= 0 && q.seed < 16 &&
        (row.answer === null || validChoice(s, row.answer));
    });
  }
  function retry(report, rng = Math.random) {
    return shuffle(report.rows.filter(row => !mark(report.settings, row).correct).map(row => ({ ...row.question })), rng);
  }
  const api = { directions, distances, surfaces, modes, defaults, choices, usesDir, usesDist, isSettings,
    questions, retry, blank, validChoice, describe, mark, summary, validReport };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.HearingCore = api;
})();
