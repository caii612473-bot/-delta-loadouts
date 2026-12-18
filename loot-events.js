(() => {
  'use strict';
  const core = window.LootCore;
  const market = window.DELTA_MARKET.items;
  const hour = 3600000;
  const urgentHours = 72;
  const campaigns = window.LOOT_EVENTS.map(entry => ({
    ...entry, begins: Date.parse(entry.start), ends: Date.parse(entry.end)
  })).sort((a, b) => a.ends - b.ends);
  const rows = campaigns.flatMap(event => event.items.flatMap(item => {
    const price = market.find(m => item.marketId ? m.id === item.marketId : m.name === item.name);
    const filter = event.id + '-' + item.id;
    return event.maps.flatMap(key => {
      const spots = item.spots?.[key] || (item.area ? [[0, item.area]] : []);
      const modes = item.modes?.[key] || [];
      return spots.map(([n, area, x, y]) => {
        const id = 'event-' + filter + '-' + key + '-' + n;
        const text = [event.name, item.name, item.short, item.keywords, item.method, area, ...modes,
          x != null ? core.gridRef({ x, y }) : '全图线索'].map(core.normal).join(' ');
        return { id, key, event, item, filter, kind: item.name, price, area, x, y, text, modes };
      });
    });
  }));
  const byId = new Map(rows.map(row => [row.id, row]));
  function phase(event, now) {
    if (now < event.begins) return 'upcoming';
    if (now >= event.ends) return 'past';
    return 'active';
  }
  function urgent(event, now) {
    return phase(event, now) === 'active' && event.ends - now <= urgentHours * hour;
  }
  function calendar(now) {
    const dates = { active: [], upcoming: [], past: [] };
    for (const event of campaigns) dates[phase(event, now)].push(event);
    dates.upcoming.sort((a, b) => a.begins - b.begins);
    dates.past.reverse();
    return dates;
  }
  function countdown(event, now) {
    const status = phase(event, now);
    if (status === 'past') return '已结束';
    const target = status === 'upcoming' ? event.begins : event.ends;
    const left = target - now;
    const minutes = Math.ceil(left / 60000), hours = Math.floor(minutes / 60);
    const duration = left < 60000 ? Math.ceil(left / 1000) + ' 秒' :
      hours >= 24 ? Math.floor(hours / 24) + ' 天 ' + hours % 24 + ' 小时' :
      hours ? hours + ' 小时 ' + minutes % 60 + ' 分' : minutes + ' 分钟';
    return status === 'upcoming' ? duration + '后开启' : '剩 ' + duration;
  }
  // Dates in the data file are explicitly +08:00. Preserve that wall time even overseas.
  const stamp = time => time.slice(0, 16).replace('T', ' ');
  const range = event => stamp(event.start) + ' 至 ' + stamp(event.end);
  const modeLabel = row => row.modes.length ? row.modes.join('、') : '难度未细分';
  function query(parsed, now) {
    const terms = parsed.words.map(w => w.replace(/^(活动物资|活动|限时物资|限时)/, '')).filter(Boolean);
    const explicitly = parsed.words.some(w => /^(活动|限时)/.test(w));
    const matches = rows.filter(r => (!parsed.item || r.price?.id === parsed.item.id) &&
      terms.every(word => r.text.includes(word)));
    const relevant = matches.filter(r => !parsed.mapKey || r.key === parsed.mapKey);
    const selected = !parsed.spawnQuery && (explicitly || (!parsed.item && terms.length > 0 && matches.length > 0));
    return { selected, explicitly, matches: new Set(relevant), past: selected && relevant.some(r => phase(r.event, now) === 'past'),
      upcoming: selected && relevant.some(r => phase(r.event, now) === 'upcoming') };
  }
  function search(key, parsed, saved, now) {
    return rows.filter(row => row.key === key && phase(row.event, now) === 'active' &&
      (!saved || saved.has(row.id)) && (!parsed.selected || parsed.matches.has(row)));
  }
  const filter = (list, type, mode) => list.filter(r => (!type || r.filter === type) &&
    (!mode || !r.modes.length || r.modes.includes(mode)));
  function report({ item, event, map, mode, location, spot, method, details, evidence, original }) {
    const title = '【活动物资】' + map + ' · ' + item;
    const body = [
      '活动名称　' + (event || '待确认'), '物资名称　' + item, '地图　' + map, '模式 / 难度　' + (mode || '待确认'),
      '地点　' + location, spot && '站内标记　' + spot, '获取方式　' + method,
      '实测情况　' + details, '时间 / 证据　' + (evidence || '请在此处补充局内截图或公告链接'),
      original && '原条目　https://caii612473-bot.github.io/-delta-loadouts/loot.html#layers=events&pin=' + original
    ].filter(Boolean).join('\n\n');
    const base = 'https://github.com/caii612473-bot/-delta-loadouts/issues/new';
    return { title, body, url: base + '?' + new URLSearchParams({ title, body }) };
  }
  window.LootEvents = { campaigns, rows, byId, phase, urgentHours, urgent, calendar, countdown,
    stamp, range, modeLabel, query, search, filter, report };
})();
