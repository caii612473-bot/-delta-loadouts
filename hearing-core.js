/* Pure scoring, question generation and history validation. */
(() => {
  'use strict';
  const directions = ['正前', '右前', '正右', '右后', '正后', '左后', '正左', '左前'];
  const distances = ['近处', '中距', '远处'];
  const surfaces = { concrete: '水泥地', wood: '木板', grass: '草地', snow: '雪地', metal: '金属板' };
  const actors = { player: '真人', bot: '人机' };
  // These are training environments, not a reconstruction of game geometry.
  const zones = {
    admin: { name: '行政楼', surface: 'concrete', place: '走廊' },
    plant: { name: '水泥厂', surface: 'concrete', place: '厂房' },
    station: { name: '主变电站', surface: 'metal', place: '栈道' },
    camp: { name: '军营', surface: 'grass', place: '营地外' },
    visitor: { name: '游客中心', surface: 'wood', place: '大厅' },
    pipe: { name: '维修管道', surface: 'metal', place: '通道' }
  };
  const modes = { all: '综合训练', identity: '辨人机', both: '方向和远近', dir: '辨方向', distance: '辨远近' };
  const defaults = { mode: 'all', sides: 8, surface: 'random', zone: 'dam', count: 12 };
  const choices = sides => sides === 4 ? [0, 2, 4, 6] : [0, 1, 2, 3, 4, 5, 6, 7];
  const usesDir = s => s.mode !== 'distance' && s.mode !== 'identity';
  const usesDist = s => s.mode !== 'dir' && s.mode !== 'identity';
  const usesActor = s => s.mode === 'identity' || s.mode === 'all';
  const isDam = s => s.zone !== undefined && s.zone !== 'free';
  const zoneName = q => zones[q.zone]?.name || surfaces[q.surface];
  const opposite = actor => actor === 'player' ? 'bot' : 'player';
  const isSettings = s => Boolean(s && typeof s.mode === 'string' && Object.hasOwn(modes, s.mode) &&
    (!isDam(s) || (typeof s.zone === 'string' && (s.zone === 'dam' || Object.hasOwn(zones, s.zone)))) &&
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
  // Pair the two identities within each environment before shuffling, to
  // prevent location from acting as a proxy label. With eight questions some
  // locations appear just once. The order of the two identities stays random.
  function environments(s, rng) {
    const locations = isDam(s)
      ? (s.zone === 'dam' ? Object.keys(zones) : [s.zone])
      : (s.surface === 'random' ? Object.keys(surfaces) : [s.surface]);
    const pool = shuffle(locations, rng);
    const roles = shuffle(Object.keys(actors), rng);
    const rows = Array.from({ length: s.count }, (_, i) => {
      const key = pool[i % pool.length];
      const spec = isDam(s) ? { zone: key, surface: zones[key].surface } : { surface: key };
      if (usesActor(s)) spec.actor = roles[(i % pool.length + Math.floor(i / pool.length)) % 2];
      return spec;
    });
    return shuffle(rows, rng);
  }
  function questions(settings, rng = Math.random) {
    if (!isSettings(settings)) throw Error('无效的测试设置');
    const dirs = usesDir(settings) ? choices(settings.sides) : [0];
    const ranges = usesDist(settings) ? [0, 1, 2] : [1];
    const cycle = dirs.length * ranges.length;
    const out = [], ground = environments(settings, rng);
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
    // All variants of a rhythm are eligible for both roles. Rotate through
    // every pattern before reusing one. The high bits vary tempo and attack.
    const patterns = { player: [], bot: [] };
    return out.map((q, i) => {
      const area = ground[i], pool = patterns[area.actor];
      if (!pool) return { ...q, ...area, seed: Math.floor(rng() * 16) };
      if (!pool.length) pool.push(...shuffle([0, 1, 2, 3, 4, 5], rng));
      return { ...q, ...area, seed: Math.floor(rng() * 10000) * 6 + pool.pop() };
    });
  }
  function blank(s) {
    return { dir: usesDir(s) ? null : 0, distance: usesDist(s) ? null : 1, ...(usesActor(s) ? { actor: null } : {}) };
  }
  function validChoice(s, p) {
    return Boolean(p && (usesDir(s) ? choices(s.sides).includes(p.dir) : p.dir === 0) &&
      (usesActor(s) ? typeof p.actor === 'string' && Object.hasOwn(actors, p.actor) : p.actor === undefined) &&
      (usesDist(s) ? [0, 1, 2].includes(p.distance) : p.distance === 1));
  }
  function describe(s, target) {
    if (!target) return '跳过';
    return [usesActor(s) && actors[target.actor], usesDir(s) && directions[target.dir],
      usesDist(s) && distances[target.distance]].filter(Boolean).join(' · ');
  }
  function mark(s, { question, answer }) {
    const dir = usesDir(s) ? answer?.dir === question.dir : null;
    const distance = usesDist(s) ? answer?.distance === question.distance : null;
    const actor = usesActor(s) ? answer?.actor === question.actor : null;
    return { dir, distance, actor, correct: dir !== false && distance !== false && actor !== false };
  }
  function summary(s, rows) {
    const scores = rows.map(row => mark(s, row));
    const count = key => scores.filter(score => score[key] === true).length;
    const total = rows.length, correct = count('correct');
    return { total, correct, rate: total ? Math.round(100 * correct / total) : 0,
      dir: usesDir(s) ? count('dir') : null, distance: usesDist(s) ? count('distance') : null,
      actor: usesActor(s) ? count('actor') : null,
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
      if (!validChoice(s, q) || typeof q.surface !== 'string' || !Object.hasOwn(surfaces, q.surface) ||
          !Number.isInteger(q.seed) || q.seed < 0 || q.seed >= (usesActor(s) ? 60000 : 16) ||
          (row.answer !== null && !validChoice(s, row.answer))) return false;
      if (isDam(s)) return typeof q.zone === 'string' && Object.hasOwn(zones, q.zone) &&
        (s.zone === 'dam' || q.zone === s.zone) && zones[q.zone].surface === q.surface;
      return q.zone === undefined && (s.surface === 'random' || q.surface === s.surface);
    });
  }
  function retry(report, rng = Math.random) {
    return shuffle(report.rows.filter(row => !mark(report.settings, row).correct).map(row => ({ ...row.question })), rng);
  }
  const api = { directions, distances, surfaces, actors, zones, modes, defaults, choices, usesDir, usesDist,
    usesActor, isDam, zoneName, opposite, isSettings, questions, retry, blank, validChoice, describe, mark, summary, validReport };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.HearingCore = api;
})();
