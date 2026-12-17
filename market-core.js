/* All instants are epoch milliseconds. Display and day boundaries use UTC+8. */
(() => {
  'use strict';
  const HOUR = 3600000, DAY = 24 * HOUR, OFFSET = 8 * HOUR;
  const validPrice = p => Number.isFinite(p) && p > 0 && p <= 1e10;
  const byTime = (a, b) => a.t - b.t;
  const asText = t => new Date(t + OFFSET).toISOString().slice(0, 16).replace('T', ' ');
  function parseTime(s) {
    const stamp = String(s).replace('T', ' ');
    if (!/^20\d\d-\d\d-\d\d \d\d:\d\d$/.test(stamp)) return NaN;
    const t = Date.parse(stamp.replace(' ', 'T') + ':00+08:00');
    return Number.isFinite(t) && asText(t) === stamp ? t : NaN;
  }
  function unpack(series) {
    const rows = [];
    const start = Date.parse(series.start);
    if (!Number.isFinite(start) || start % HOUR !== 0) throw Error('档案起点错误');
    let n = 0;
    for (const tick of series.ticks) {
      const [price, count] = Array.isArray(tick) ? tick : [tick, 1];
      if (!Number.isInteger(count) || count < 1 || count > 100000 || (price !== null && !validPrice(price))) {
        throw Error('小时报价格式错误');
      }
      for (let i = 0; i < count; i++, n++) {
        if (price !== null) rows.push({ t: start + n * HOUR, price, kind: 'public' });
      }
    }
    if (!rows.length || series.hours !== n || series.samples !== rows.length) throw Error('小时报价总数不符');
    return rows;
  }
  function combine(archive, local) {
    if (!local?.length) return archive;
    const map = new Map(archive.map(p => [p.t, p]));
    for (const p of local) {
      if (p.kind === 'manual' || (p.kind === 'import' && !map.has(p.t))) map.set(p.t, p);
    }
    return [...map.values()].sort(byTime);
  }
  function importSeries(text, existing, now = Date.now()) {
    if (text.length > 500000) throw Error('文件过大，请使用 90 天以内的小时报价。');
    let data;
    try { data = JSON.parse(text.replace(/^\uFEFF/, '').trim()); }
    catch { throw Error('请粘贴完整的 JSON 报价，或选择刚下载的文件。'); }
    const { labels, values } = data || {};
    if (!Array.isArray(labels) || !Array.isArray(values) || !labels.length || values.length !== labels.length || labels.length > 2200) {
      throw Error('需要包含等长的 labels 和 values 两列。');
    }
    const stored = new Map(existing.map(p => [p.t, p]));
    let previous = 0;
    const result = [];
    let shared = 0, matched = 0;
    for (let i = 0; i < labels.length; i++) {
      const t = parseTime(labels[i]);
      if (!Number.isFinite(t) || t <= previous || t % HOUR || t > now) throw Error('报价时间必须为已经过去的整点，并按时间升序排列。');
      previous = t;
      const price = values[i];
      if (price === null || price === 0) continue;
      if (!validPrice(price)) throw Error('文件中有无效价格，未导入。');
      const old = stored.get(t);
      if (!old) result.push({ t, price, kind: 'import' });
      else if (old.kind !== 'manual') {
        shared++;
        if (Math.abs(old.price - price) <= 0.01) matched++;
      }
    }
    if (shared >= 3 && matched / shared < 0.5) throw Error('与本物品的历史记录不符，请确认物品名称。');
    return { result, matched, shared };
  }
  const change = (a, b) => validPrice(a) && validPrice(b) ? 100 * (b / a - 1) : null;
  function dayChange(rows) {
    const latest = rows.at(-1);
    if (!latest) return null;
    const time = latest.t - DAY;
    for (let i = rows.length - 2; i >= 0 && rows[i].t > time - HOUR; i--) {
      if (rows[i].t <= time) return change(rows[i].price, latest.price);
    }
    return null;
  }
  function summarize(rows) {
    if (!rows.length) return null;
    let high = rows[0], low = rows[0], total = 0;
    for (const p of rows) {
      if (p.price > high.price) high = p;
      if (p.price < low.price) low = p;
      total += p.price;
    }
    return { high, low, mean: total / rows.length, change: rows.length > 1 ? change(rows[0].price, rows.at(-1).price) : null };
  }
  function selected(rows, other, period) {
    const end = other ? Math.min(rows.at(-1).t, other.at(-1).t) : rows.at(-1).t;
    const start = period === 'all' ? -Infinity : end - Number(period) * HOUR;
    const a = rows.filter(p => p.t >= start && p.t <= end);
    if (!other) return [a];
    const map = new Map(other.map(p => [p.t, p]));
    const joint = a.filter(p => map.has(p.t));
    return [joint, joint.map(p => map.get(p.t))];
  }
  function daily(rows) {
    const out = [];
    for (const p of rows) {
      const t = Math.floor((p.t + OFFSET) / DAY) * DAY - OFFSET;
      if (out.at(-1)?.t !== t) out.push({ t, price: 0, kind: 'day', count: 0, low: p.price, high: p.price });
      const row = out.at(-1);
      row.count++; row.price += p.price;
      row.low = Math.min(row.low, p.price);
      row.high = Math.max(row.high, p.price);
    }
    for (const p of out) p.price /= p.count;
    return out;
  }
  function curves(arrays, grain) {
    return arrays.map(raw => {
      const values = grain === 'day' ? daily(raw) : raw;
      return values.map(p => ({ ...p, y: arrays.length > 1 ? change(values[0].price, p.price) : p.price }));
    });
  }
  function nearest(points, t) {
    let lo = 0, hi = points.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (points[mid].t < t) lo = mid + 1;
      else hi = mid;
    }
    return lo && t - points[lo - 1].t < points[lo].t - t ? lo - 1 : lo;
  }
  // Split lines at missing hours and days. Do not synthesize samples.
  function segments(points, step) {
    const parts = [];
    for (let i = 0; i < points.length; i++) {
      if (!i || points[i].t - points[i - 1].t > step) parts.push([]);
      parts.at(-1).push(points[i]);
    }
    return parts;
  }
  function localRecord(p, now = Date.now()) {
    return p && Number.isSafeInteger(p.t) && p.t >= Date.UTC(2000, 0, 1) - OFFSET &&
      p.t <= now && p.t % 60000 === 0 && validPrice(p.price) &&
      (p.kind === 'manual' || (p.kind === 'import' && p.t % HOUR === 0));
  }
  function backup(items, favorites) {
    const quotes = items.filter(i => i.local.length).map(i => [i.id, i.local.map(p => [p.t, p.price, p.kind])]);
    return JSON.stringify({ format: 'delta-market-v1', favorites: [...favorites], quotes });
  }
  // Restoration only fills local gaps. Never overwrite a newer personal note.
  function restore(text, items, favorites, now = Date.now()) {
    const invalid = () => { throw Error('备份格式或记录内容无效，请选择本站导出的本机备份。'); };
    let file;
    try { file = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { invalid(); }
    if (file?.format !== 'delta-market-v1' || !Array.isArray(file.favorites) || !Array.isArray(file.quotes)) invalid();
    const byId = new Map(items.map(i => [i.id, i]));
    if (file.favorites.some(id => !byId.has(id))) invalid();
    const next = new Set([...favorites, ...file.favorites]), pending = new Map(), seen = new Set();
    let count = 0;
    for (const row of file.quotes) {
      if (!Array.isArray(row) || !byId.has(row[0]) || !Array.isArray(row[1]) || seen.has(row[0])) invalid();
      const item = byId.get(row[0]);
      seen.add(item.id);
      const times = new Set(item.local.map(p => p.t)), additions = [];
      for (const value of row[1]) {
        if (!Array.isArray(value) || value.length !== 3) invalid();
        const [t, price, kind] = value;
        if (!localRecord({ t, price, kind }, now)) invalid();
        if (!times.has(t)) { additions.push({ t, price, kind }); times.add(t); }
      }
      if (additions.length) pending.set(item, item.local.concat(additions).sort(byTime));
      count += additions.length;
    }
    return { favorites: next, pending, count };
  }
  function csv(items, groups, header = true) {
    const row = fields => fields.map(v => '"' + String(v).replaceAll('"', '""') + '"').join(',');
    const lines = header ? [row(['物品名称', '分类', '时间（北京时间）', '报价（哈夫币）', '记录来源'])] : [];
    const sources = { public: '公开档案', manual: '手动记价', import: '本地导入' };
    items.forEach((item, i) => {
      for (const p of groups[i]) lines.push(row([item.name, item.group, asText(p.t), p.price, sources[p.kind]]));
    });
    return (header ? '\ufeff' : '') + lines.join('\r\n') + '\r\n';
  }
  const core = { HOUR, DAY, validPrice, asText, parseTime, unpack, combine, importSeries, change, dayChange,
    summarize, selected, daily, curves, nearest, segments, csv, localRecord, backup, restore };
  if (typeof module === 'object' && module.exports) module.exports = core;
  else window.DeltaPrices = core;
})();
