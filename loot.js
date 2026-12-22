(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const db = window.LootCore;
  const data = window.DELTA_LOOT;
  const guides = window.LOOT_GUIDES;
  const { maps, itemList } = db;
  const activity = window.LootEvents;
  const byId = new Map([...db.byId, ...activity.byId]);
  const available = (row, now = Date.now()) => row && (!row.event || activity.phase(row.event, now) === 'active');
  const layerOf = row => row.event ? 'events' : row.spawn ? 'spawns' : 'loot';
  const art = id => `./assets/market/${id}.webp`;
  const escape = v => String(v ?? '').replace(/[&<>"']/g, ch =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const icon = name => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const count = n => n.toLocaleString('zh-CN');
  const storageKey = 'delta-loot-saved-v1';
  const pageSize = 24;
  const filterIds = ['kind', 'area', 'mode', 'floor', 'gate'];
  const marketHref = $('marketLink').getAttribute('href');
  const symbols = {
    daba: 'M3 5h26v3H3zM7 8 5 24m11-16v15m9-15 2 16M11 9l-1 10m11-10 1 10M3 27l4-2 4 2 5-2 5 2 4-2 4 2',
    cgxg: 'M2 25 12 7l6 10m-5 8L23 5l7 20H2Zm6-10 4 2 3-3m4 0 4 2 3-3',
    htjd: 'M13 22V10l3-6 3 6v12l-3 3-3-3Zm0-7-5 6v4l5-2m6-8 5 6v4l-5-2M16 27v3M9 8H4v19m1-14h5m4-2h4',
    bks: 'M3 27h26M5 25V13h22v12M8 13C8 7 16 8 16 3c0 5 8 4 8 10M10 26V16m12 10V16m-9 10v-5q3-7 6 0v5M3 13h26',
    cxjy: 'M3 7h26l-2-3H5L3 7Zm3 1v18m20-18v18M11 8v18m5-18v18m5-18v18M3 27h26M5 13h22M5 21h22',
    az3: 'M2 27h28M4 26q4-7 3-17h8q-1 10 3 17m-1-11h8q0 7 3 11M9 6q-1-3 4-3h7M7 20h8m4 0h6M21 12q0-3 4-3h5'
  };
  const linkOut = (url, label) =>
    `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(label)}${icon('ext')}</a>`;
  const linkPrice = item => item?.id ?
    `<a class="price-return" href="${marketHref}#item=${item.id}">${icon('trend')}物价走势</a>` : '';
  const toggle = (el, on) => el.setAttribute('aria-pressed', String(!!on));
  function loadSaved() {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(stored)) return new Set(stored.filter(id => available(byId.get(id))));
    } catch { /* storage may be disabled */ }
    return new Set();
  }
  let saved = loadSaved(), onlySaved = false, page = 0, group = null, selected = null;
  let state, all, current, materials, spawns, showingTips, toastTimer, preferredMap = '';
  let lootOn = true, spawnOn = false, eventOn = false, list = 'loot', previousLayers;
  let eventRows = [], eventType = '', eventQuery;
  let itemGroup = '热门';
  const viewer = new window.LootMap(row => selectRow(row, true), showGroup);
  const eventUI = window.createLootEventUI({
    viewer, context: () => current, focus: focusEvents, change: filterEvents,
    expire: refreshEvents, escape, linkOut, linkPrice, icon, save: row => saveBtn(row)
  });
  const total = maps.reduce((n, map) => n + map.points.length, 0);
  const spawnTotal = maps.reduce((n, map) => n + map.spawns.length, 0);
  $('snapshot').textContent = `${maps.length} 张地图 · ${count(total)} 个物资点 · ${spawnTotal} 个出生点 · ${guides.tips.length} 条线索`;
  $('asOf').textContent = `资料整理于 ${data.collected}，覆盖 ${data.kinds.length} 类标记。搜索会比较六张地图，切图时保留点位类型，区域、难度、楼层和条件可在新图重新选择。`;
  $('familySources').innerHTML = guides.familySources.map(([label, url]) => linkOut(url, label)).join('');
  $('maps').innerHTML = maps.map(m => `<button data-map="${m.key}">
    <svg viewBox="0 0 32 32" class="map-icon" aria-hidden="true"><path d="${symbols[m.key]}"/></svg>
    <span><strong>${m.name}</strong><small></small></span></button>`).join('');

  function toast(message) {
    $('toast').textContent = message;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2700);
  }
  function updateSaved() {
    $('bookmarkCount').textContent = saved.size;
    toggle($('bookmarks'), onlySaved);
    for (const btn of document.querySelectorAll('[data-save]')) {
      const active = saved.has(btn.dataset.save);
      const row = byId.get(btn.dataset.save);
      toggle(btn, active);
      btn.title = active ? '取消收藏' : '收藏';
      btn.setAttribute('aria-label', btn.title + ' ' + row.area + ' ' + (row.kind || row.names.join('、')));
    }
  }
  function bookmark(id) {
    if (!available(byId.get(id))) return;
    const added = !saved.has(id);
    if (added) saved.add(id); else saved.delete(id);
    try {
      localStorage.setItem(storageKey, JSON.stringify([...saved]));
      toast(added ? '已收藏到此浏览器' : '已取消收藏');
    } catch { toast(added ? '已临时收藏，浏览器未允许本地存储' : '已取消临时收藏'); }
    if (onlySaved) runSearch(state, { map: current.map.key, view: showingTips ? 'tips' : 'points', filters: readFilters() });
    else updateSaved();
  }
  function href() {
    const params = new URLSearchParams({ map: current.map.key });
    if (state.item?.id && !state.words.length && !state.mapKey) params.set('item', state.item.id);
    else if (state.q) params.set('q', state.q);
    params.set('view', showingTips ? 'tips' : 'points');
    const layers = lootOn ? (spawnOn ? 'both' : 'loot') : spawnOn ? 'spawns' : eventOn ? 'events' : 'none';
    if (layers !== 'loot' || state.spawnQuery || eventQuery.selected) params.set('layers', layers);
    if (eventOn && layers !== 'events') params.set('events', '1');
    if (eventOn && eventType) params.set('event', eventType);
    if ((lootOn && spawnOn) || (eventOn && (lootOn || spawnOn))) {
      if (list !== (lootOn ? 'loot' : 'spawns')) params.set('list', list);
    }
    for (const [key, value] of Object.entries(readFilters())) {
      if (value && (!showingTips || ((spawnOn || eventOn) && key === 'mode'))) params.set(key, value);
    }
    if (selected) params.set('pin', selected.id);
    return '#' + params;
  }
  function syncUrl() {
    if (!current) return;
    try { history.replaceState(null, '', href()); } catch { /* file URLs with restricted History API */ }
    const text = state.item?.name || state.q;
    const title = eventOn && list === 'events' ? '活动物资' : '物资点位';
    document.title = (text ? text + ' · ' : '') + current.map.name + title + ' · 烽火码库';
  }
  function restore() {
    const p = new URLSearchParams(location.hash.slice(1));
    onlySaved = false;
    const requested = byId.get(p.get('pin'));
    const row = available(requested) ? requested : null;
    if (requested && !row) toast('该活动未在进行中，可在活动档案查看');
    preferredMap = row?.key || p.get('map') || '';
    const parsed = db.query(p.get('q'), p.get('item'));
    const layers = p.get('layers') || (row?.spawn || parsed.spawnQuery ? 'spawns' :
      requested?.event || eventSearch(parsed).selected ? 'events' : 'loot');
    spawnOn = layers === 'both' || layers === 'spawns' || !!row?.spawn;
    lootOn = !['none', 'spawns', 'events'].includes(layers) || (!!row && !row.spawn && !row.event);
    eventOn = layers === 'events' || p.get('events') === '1' || !!row?.event;
    eventType = eventOn ? p.get('event') || '' : '';
    list = row ? layerOf(row) : p.get('list') || (lootOn ? 'loot' : spawnOn ? 'spawns' : 'events');
    runSearch(parsed, {
      map: requested?.key || p.get('map'), view: row && layerOf(row) === 'loot' ? (row.kind ? 'points' : 'tips') : p.get('view'),
      selected: row, filters: Object.fromEntries(filterIds.map(id => [id, p.get(id)]))
    });
  }
  function readFilters() {
    return Object.fromEntries(filterIds.map(id => [id, $(id).value]));
  }
  function options(id, caption, values, selected) {
    const el = $(id);
    el.replaceChildren(new Option(caption, ''));
    for (const entry of values) {
      const [key, label] = Array.isArray(entry) ? entry : [entry, entry];
      el.add(new Option(label, key));
    }
    if (selected != null && [...el.options].some(o => o.value === selected)) el.value = selected;
    el.disabled = !values.length;
  }
  function initFilters(filters = {}) {
    const { map, points } = current;
    const kinds = [];
    for (const [groupName, list] of Object.entries(db.categories)) {
      const subset = list.split(' ').filter(k => points.some(p => p.kind === k));
      if (!subset.length) continue;
      kinds.push([groupName, groupName + ' · 全部']);
      for (const k of subset) kinds.push([k, '　' + k + ' (' + points.filter(p => p.kind === k).length + ')']);
    }
    if (filters.kind && (db.kindList.includes(filters.kind) || Object.hasOwn(db.categories, filters.kind)) &&
        !kinds.some(([name]) => name === filters.kind)) kinds.unshift([filters.kind, filters.kind + ' (0)']);
    options('kind', '全部类型', kinds, filters.kind);
    const zones = [...new Set(points.map(p => p.zone))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    options('area', '全部区域', zones, filters.area);
    options('mode', '难度与事件', map.modes, filters.mode);
    const floors = [...new Set(points.map(p => p.floor))].sort((a, b) => a - b);
    const values = floors.some(f => f >= 0) ? floors.map(f => [String(f), db.floorName(f)]) : [];
    options('floor', values.length ? '楼层' : '未标楼层', values, filters.floor);
    options('gate', '全部条件', Object.keys(db.phase).filter(g => points.some(p => db.phase[g].test(p.rule))), filters.gate);
  }
  function itemButton(item, includeCount = false) {
    const figure = item.id ? `<img src="${art(item.id)}" loading="lazy" alt="">` : icon('pin');
    return `<button data-name="${escape(item.name)}">${figure}<span>${escape(item.name)}${includeCount ?
      `<small>${item.room ? '通用房卡线索' : item.tipCount ? item.tipCount + ' 条线索' : '同类容器'}</small>` : ''}</span></button>`;
  }
  function fillDirectory(groupName) {
    itemGroup = groupName;
    const hot = ['非洲之心', '海洋之泪', '显卡', '鱼月徽权杖首', '万金泪冠', '浓缩铀样本', '曼德尔超算单元',
      '火箭燃料', '测距仪', '复苏呼吸机', '等离子切割机', '钥匙卡'];
    const list = groupName === '热门' ? hot.map(name => db.byName.get(name)) :
      itemList.filter(i => i.group === groupName);
    for (const btn of $('itemGroups').children) toggle(btn, btn.textContent === itemGroup);
    $('itemGrid').innerHTML = list.map(item => itemButton(item, true)).join('');
  }
  $('itemGroups').innerHTML = ['热门', ...new Set(itemList.map(item => item.group))].map(g => `<button>${g}</button>`).join('');
  fillDirectory(itemGroup);
  function eventSearch(parsed, now = Date.now(), regular) {
    const match = activity.query(parsed, now);
    // A shared place name such as 行政楼 should still lead to containers by default.
    if (match.selected && !match.explicitly && (regular || db.search(parsed)).some(r => r.points.length || r.tips.length)) {
      match.selected = false;
    }
    return match;
  }
  function runSearch(parsed, prefs = {}) {
    state = parsed;
    if ($('lootSearch').value.trim() !== state.q) $('lootSearch').value = state.q;
    $('clearSearch').hidden = !state.q;
    const suggestions = state.suggestions.slice(0, 9);
    $('matches').hidden = !suggestions.length;
    $('matches').innerHTML = suggestions.map(item => itemButton(item)).join('');
    for (const btn of $('quick').children) toggle(btn, btn.textContent === state.q);
    const keep = onlySaved ? saved : null, now = Date.now();
    const regular = db.search(state, keep);
    eventQuery = eventSearch(state, now, regular);
    // A dedicated event search leaves the other layers available to plan a route.
    all = eventQuery.selected ? db.search(db.query(''), keep) : regular;
    for (const result of all) result.events = activity.search(result.map.key, eventQuery, keep, now);
    if (!all.some(r => r.events.some(row => row.filter === eventType))) eventType = '';
    // Automatic previews should never silently override an explicitly selected map with relevant matches.
    const preferred = all.find(r => r.map.key === preferredMap);
    const needTip = state.item && all.some(r => r.tips.length);
    const hasMatches = r => (eventQuery.selected || (eventOn && !lootOn && !spawnOn)) ? r.events.length :
      state.spawnQuery ? r.spawns.length :
      r.points.length || r.tips.length || (onlySaved && spawnOn && r.spawns.length);
    const keepMap = preferred && hasMatches(preferred) && (!needTip || preferred.tips.length);
    const result = all.find(r => r.map.key === prefs.map) || all.find(r => r.map.key === state.mapKey) ||
      (keepMap && preferred) ||
      (state.item && all.find(r => r.tips.some(t => !t.text.startsWith('旧版图鉴')))) ||
      (state.item && all.find(r => r.tips.length)) || all.find(hasMatches) ||
      (eventOn && all.find(r => r.events.length)) || all[0];
    chooseMap(result, prefs);
  }
  function mapCounts(kind) {
    for (const [i, btn] of [...$('maps').children].entries()) {
      const entry = all[i], n = kind ? db.filter(entry.points, { kind }).length : entry.points.length;
      const starts = entry.spawns.length;
      const countEvents = eventOn ? activity.filter(entry.events, eventType).length : 0;
      const empty = !(lootOn && (n || entry.tips.length)) && !(spawnOn && starts) && !countEvents;
      const itemCount = `${n} ${state.item ? '相关点' : '点位'}`;
      const text = showingTips ? entry.tips.length + ' 线索' : itemCount;
      const detail = btn.querySelector('small');
      detail.classList.toggle('map-events', eventOn);
      if (eventOn) {
        const active = countEvents ? countEvents + ' 条活动物资' : '暂无匹配活动';
        detail.textContent = active;
        detail.title = [active, lootOn && text, spawnOn && starts + ' 个出生点'].filter(Boolean).join(' · ');
      } else if (lootOn && spawnOn && !empty) {
        detail.innerHTML = text + ' <span class="map-starts">' + starts + '<span> 出生点</span></span>';
        detail.title = text + ' · ' + starts + ' 个出生点';
      } else {
        detail.removeAttribute('title');
        detail.textContent = !lootOn && !spawnOn ? '仅底图' : empty ? '暂无匹配' :
          !spawnOn ? itemCount + ' · ' + entry.tips.length + ' 线索' : starts + ' 个出生点';
      }
      btn.classList.toggle('no-data', empty);
      toggle(btn, entry === current);
    }
  }
  function chooseMap(result, prefs = {}) {
    current = result;
    const { map, points, tips } = current;
    initFilters(prefs.filters);
    showingTips = prefs.view === 'tips' || (prefs.view !== 'points' && !!tips.length && (!!state.item || !points.length));
    const item = state.item, info = $('searchInfo');
    info.hidden = !item && !onlySaved && !state.q;
    let explanation = '';
    if (eventQuery.selected) {
      const hits = all.filter(r => r.events.length).length;
      explanation = hits ? `在 ${hits} 张地图找到进行中的活动。玩家标注仅供参考。` :
        eventQuery.past ? '匹配的活动已结束，可在活动档案查看。' :
        eventQuery.upcoming ? '匹配的活动尚未开始，可在活动档案查看。' : '暂无匹配的活动物资。';
    } else if (state.spawnQuery) explanation = '按编号或最近地标查找出生点，也可勾选物资点叠加查看。';
    else if (item?.room) explanation = '这是' + mapByKey(item.room).name + '的开门卡。线索仅指通用散卡，锁房标记是用卡处。';
    else if (item?.name === '钥匙卡') explanation = '散卡种类随机。查开门位置时，直接输入房间名。';
    else if (item && !item.containers.length) explanation = '按攻略查大致区域。暂未收录可对应的容器坐标。';
    else if (item) explanation = '同类容器仅供排查，不能据此确定会掉落' + item.name + '。';
    else if (onlySaved) explanation = '仅显示这台设备上收藏的点位和线索。';
    else if (state.q) explanation = '找到 ' + all.filter(r => r.points.length + r.tips.length).length + ' 张相关地图。';
    info.innerHTML = (item ? `<strong>${escape(item.name)}</strong>` : '') +
      `<span>${escape(explanation)}</span>${linkPrice(item)}`;
    $('pointLabel').textContent = item ? '同类容器' : '容器点位';
    $('tipCount').textContent = tips.length;
    $('caveat').textContent = (map.key === 'cgxg' ? '长弓溪谷改版后，部分旧线索可能有变。' : '') +
      '「附近」为地标估算。掉落、开门条件和开放模式以当局为准。';
    render(prefs.selected, prefs.preserve);
  }
  function mapByKey(key) { return maps.find(m => m.key === key); }

  function render(row, preserve = false) {
    const filters = readFilters();
    mapCounts(showingTips ? '' : filters.kind);
    const points = db.filter(current.points, filters);
    const mode = !showingTips || spawnOn || eventOn ? filters.mode : '';
    const candidates = db.filter(current.spawns, { mode });
    materials = lootOn ? (showingTips ? current.tips : points) : [];
    spawns = spawnOn ? candidates : [];
    const eligible = activity.filter(current.events, '', mode);
    eventRows = eventOn ? activity.filter(eligible, eventType) : [];
    page = 0;
    group = null;
    const layers = { loot: materials, spawns, events: eventRows };
    selected = row && layers[layerOf(row)].includes(row) ? row : null;
    const choices = [lootOn && 'loot', spawnOn && 'spawns', eventOn && 'events'].filter(Boolean);
    if (selected) list = layerOf(selected);
    else if (!choices.includes(list) || (!layers[list].length && list !== 'events')) {
      list = choices.find(key => layers[key].length) || choices[0] || 'loot';
    }
    if (selected) page = Math.floor(visibleRows().indexOf(selected) / pageSize);
    $('pointCount').textContent = count(points.length);
    $('spawnCount').textContent = candidates.length;
    $('eventCount').textContent = eventOn ? eventRows.length : eligible.length;
    $('eventLayer').title = eventUI.counts(eventOn ? eventRows : eligible) || '本图暂无匹配的活动物资';
    $('lootLayerName').textContent = showingTips ? '物资线索' : '物资点';
    toggle($('lootLayer'), lootOn);
    toggle($('spawnLayer'), spawnOn);
    toggle($('eventLayer'), eventOn);
    eventUI.header(eventOn && !lootOn && !spawnOn);
    eventUI.filters(eventOn, eventType, all.flatMap(r => r.events));
    $('layerNote').textContent = eventOn ? eventUI.counts(eventRows) || '本图暂无活动' :
      spawnOn ? '绿框为候选出生点' : '图层可叠加';
    $('filters').hidden = (showingTips || !lootOn) && !spawnOn && !eventOn;
    $('viewBar').hidden = eventOn && !lootOn && !spawnOn && !current.events.some(r => r.modes.length);
    $('filters').classList.toggle('mode-only', !lootOn || showingTips);
    $('tipHelp').hidden = !showingTips || !lootOn || spawnOn || eventOn;
    $('resetFilters').disabled = !Object.values(filters).some(Boolean);
    for (const id of filterIds) $(id).classList.toggle('active', !!filters[id]);
    toggle($('pointsView'), lootOn && !showingTips);
    toggle($('tipsView'), lootOn && showingTips);
    $('mapEmpty').hidden = !!spawns.length || [...materials, ...eventRows].some(p => Number.isFinite(p.x)) || !choices.length;
    $('mapEmpty').textContent = eventOn ? (eventRows.length ? '无固定坐标，请看活动清单' : '本图暂无匹配的活动物资') :
      !lootOn ? '此图暂无匹配的出生点' : materials.length ? '这些线索只记载了文字位置' :
      (showingTips ? '此图暂无匹配的物资线索' : '此图暂无匹配的标记');
    $('summary').textContent = [current.map.name, lootOn ? materials.length + (showingTips ? ' 条线索' : ' 个物资点') : '',
      spawnOn ? spawns.length + ' 个出生点' : '', eventOn ? eventRows.length + ' 条活动物资' : '',
      !choices.length ? '仅底图' : ''].filter(Boolean).join(' · ');
    const keyNames = Object.keys(db.categories).filter(c => points.some(p => p.category === c));
    $('legend').innerHTML = !lootOn ? (spawnOn ?
      '<span class="spawn-key">绿标为出生点编号</span><span>有引线时，以圆点位置为准</span>' :
      eventOn ? '' : '<span>图层已隐藏，可用上方开关开启</span>') : showingTips ?
      `<span class="zone-key">${icon('pin')}区域示意</span><span>数字为线索数，未标地名的线索请看清单</span>` :
      (spawnOn ? '<span>圆标为物资数量</span>' : '<span>数字为点位数</span>') + keyNames.map(k =>
        `<button data-category="${k}" data-filter="${k}"><i class="point-dot"></i>${k}</button>`).join('');
    if (eventOn && eventRows.length) {
      const soon = eventRows.some(r => activity.urgent(r.event, Date.now()));
      const points = eventRows.some(r => r.x != null);
      const label = soon ? '活动即将结束' : points ? '活动参考点' : '活动线索';
      const hint = eventRows.find(r => r.item.hint)?.item.hint ||
        (points ? '有引线时以圆点为准，位置以当局为准' : '暂无坐标，点击清单查看获取条件');
      $('legend').insertAdjacentHTML('afterbegin', `<span class="event-key${soon ? ' urgent' : ''}">${icon('gift')}${label}</span>` +
        (!spawnOn && !lootOn ? `<span>${escape(hint)}</span>` : ''));
    } else if (eventOn && !lootOn && !spawnOn) {
      $('legend').textContent = '活动内容以国服公告为准，往期活动可查看档案';
    }
    viewer.set(current.map, mode, materials, showingTips, selected, spawns, preserve, eventRows);
    showCard(); drawList(); syncUrl();
    if (selected) revealRow();
  }
  const saveBtn = row => `<button class="icon-btn loot-save" data-save="${row.id}">${icon('star')}</button>`;
  const visibleRows = () => group ? group.rows : list === 'events' ? eventRows : list === 'spawns' ? spawns : materials;
  const hint = row => row.modes.length === current.map.modes.length && row.modes.length > 1 ?
    '所收录的全部模式' : row.modes.join('、');
  const source = row => linkOut(row.source, '出处');
  function permanentCard(row) {
    const tip = layerOf(row) === 'loot' && showingTips;
    const text = row.spawn ? '地图方位估算 · ' + hint(row) : tip ? row.text : [
      row.floor !== -1 ? db.floorName(row.floor) : '', row.rule || '条件未标注', hint(row)
    ].filter(Boolean).join(' · ');
    const title = tip ? row.names.join(' / ') : row.kind;
    const location = row.x == null ? '文字线索' : tip ? '区域示意' : '网格 ' + db.gridRef(row);
    const route = row.spawn && row.key === 'daba' && row.modes.includes('机密') &&
      (!$('mode').value || $('mode').value === '机密');
    return `<div class="pin-info">
        <div><strong>${escape(title)}</strong><span>${escape(row.position || row.area)} · ${location}</span></div>
        <p>${escape(text)} ${tip ? escape([row.gate, row.mode].filter(Boolean).join(' · ')) : ''}</p>
        ${route ? `<a class="route-open" href="${document.querySelector('.route-link').getAttribute('href')}#spawn=${row.number}">机密 · 从这里攻行政楼 ${icon('right')}</a>` : ''}
      </div>`;
  }
  function showCard() {
    const el = $('pinCard'), row = selected;
    el.hidden = !row;
    if (!row) { el.replaceChildren(); return; }
    el.classList.toggle('is-spawn', !!row.spawn);
    el.classList.toggle('is-event', !!row.event);
    el.classList.toggle('urgent', !!row.event && activity.urgent(row.event, Date.now()));
    const info = row.event ? eventUI.card(row) : permanentCard(row);
    el.innerHTML = info + saveBtn(row) + `<button id="closePin" class="icon-btn" aria-label="取消选中">${icon('close')}</button>`;
    if (row.event) $('correctEvent').onclick = () => eventUI.openReport(row);
    el.scrollTop = 0;
    $('closePin').onclick = () => selectRow(null);
  }
  function tipRow(row) {
    const name = row.names.join(' / ');
    const gate = [row.gate, row.mode && !row.gate.includes(row.mode) ? row.mode : ''].filter(Boolean).join(' · ');
    const area = row.x == null ? '仅文字' : '看区域';
    const item = row.names.map(n => db.byName.get(n)).find(i => i.id);
    return `<article class="result-row tip-row" data-row="${row.id}">
      <div class="tip-top"><h3>${escape(name)}</h3>${saveBtn(row)}</div>
      <button class="tip-detail" data-jump="${row.id}" aria-pressed="${row === selected}">
        <span class="tip-place">${icon('pin')}${escape(row.area)}${gate ? `<em>${escape(gate)}</em>` : ''}</span>
        <span class="tip-text">${escape(row.text)}</span>
      </button>
      <div class="tip-bottom"><button data-jump="${row.id}">${icon(row.x == null ? 'note' : 'crosshair')}${area}</button>
      ${row.names.length === 1 && !state.item ? linkPrice(item) : ''}${source(row)}</div>
    </article>`;
  }
  function pointRow(p) {
    const place = p.area + (p.floor !== -1 ? ' · ' + db.floorName(p.floor) : '');
    const fact = p.rule ? `<em>${escape(p.rule)}</em>` : '';
    return `<article class="result-row point-row" data-row="${p.id}" data-category="${p.category}">
      <button data-jump="${p.id}" aria-pressed="${p === selected}" title="${escape(hint(p))}">
        <span class="kind-icon">${icon(p.category === '房间' || p.category === '特殊' ? 'pin' : 'box')}</span>
        <span class="point-info"><span><strong>${escape(p.kind)}</strong>${fact}</span>
        <span>${escape(place)}</span></span>
        <span class="ref">${db.gridRef(p)}</span>
      </button>${saveBtn(p)}</article>`;
  }
  function spawnRow(p) {
    return `<article class="result-row point-row spawn-row" data-row="${p.id}">
      <button data-jump="${p.id}" aria-pressed="${p === selected}" title="${escape(hint(p))}">
        <span class="spawn-id" aria-hidden="true">${p.number}</span>
        <span class="point-info"><span><strong>${escape(p.position)}</strong></span><span>${p.kind}</span></span>
        <span class="ref">${db.gridRef(p)}</span>
      </button>${saveBtn(p)}</article>`;
  }
  function drawList(keepScroll = false) {
    const rows = visibleRows();
    const pages = Math.ceil(rows.length / pageSize);
    page = Math.max(0, Math.min(page, pages - 1));
    const first = page * pageSize;
    const tipList = showingTips && list === 'loot', eventList = list === 'events', spawnList = list === 'spawns';
    $('listTitle').textContent = group?.name || (eventList ? '活动清单' : spawnList ? '出生点清单' : tipList ? '搜寻线索' : '点位清单');
    const names = { loot: showingTips ? '看物资线索' : '看物资点', spawns: '看出生点', events: '看活动' };
    const alternatives = [lootOn && 'loot', spawnOn && 'spawns', eventOn && 'events'].filter(k => k && k !== list);
    for (const [i, id] of ['swapList', 'swapEvents'].entries()) {
      const next = alternatives[i], button = $(id);
      button.hidden = !next || !!group;
      button.dataset.list = next || '';
      button.textContent = names[next] || '';
    }
    $('listCount').textContent = count(rows.length) + (tipList || eventList ? ' 条' : ' 处');
    $('clearGroup').hidden = !group;
    $('pages').hidden = pages < 2;
    $('pageIndex').textContent = (page + 1) + ' / ' + Math.max(1, pages);
    $('prev').disabled = page === 0;
    $('next').disabled = page + 1 >= pages;
    const area = $('list');
    const old = area.scrollTop;
    if (rows.length) {
      const make = eventList ? row => eventUI.listRow(row, selected) : spawnList ? spawnRow : tipList ? tipRow : pointRow;
      area.innerHTML = rows.slice(first, first + pageSize).map(make).join('');
    } else if (eventList) {
      const { active } = activity.calendar(Date.now());
      const excluded = active.length && !active.some(a => a.maps.includes(current.map.key));
      const message = onlySaved ? '暂无收藏的进行中活动' : !active.length ? '暂无进行中的活动' :
        excluded ? '本期活动不含' + current.map.name : '本图没有匹配的活动物资';
      const help = excluded ? '选择其他地图查看本期活动，或提交新的活动线索。' :
        '已结束的活动收在档案中。可以查看活动规则、资料时间和出处。';
      area.innerHTML = `<div class="no-results">${icon('gift')}<strong>${escape(message)}</strong>
        <p>${help}</p><button class="loot-btn" id="viewArchive">活动档案</button>
        ${active.length ? '<button class="loot-btn" id="allEvents">查看进行中活动</button>' : ''}</div>`;
      $('viewArchive').onclick = eventUI.openArchive;
      if ($('allEvents')) $('allEvents').onclick = () => focusEvents('', active.flatMap(a => a.maps));
    } else if (!lootOn && !spawnOn && !eventOn) {
      area.innerHTML = `<div class="no-results">${icon('layers')}<strong>图层已隐藏</strong>
        <p>打开物资点、出生点或活动物资即可查看清单。</p><button class="loot-btn" id="openSpawns">查看出生点</button></div>`;
      $('openSpawns').onclick = () => changeLayers(false, true);
    } else if (spawnList) {
      const message = onlySaved ? '本图还没有收藏的出生点' : '本图没有匹配的出生点';
      area.innerHTML = `<div class="no-results">${icon('search')}<strong>${message}</strong>
        <button class="loot-btn" id="allSpawns">查看本图全部出生点</button></div>`;
      $('allSpawns').onclick = () => {
        onlySaved = false;
        runSearch(db.query(''), { map: current.map.key });
      };
    } else {
      const other = showingTips ? current.points.length : current.tips.length;
      const empty = onlySaved && !saved.size;
      const hasFilters = !showingTips && !$('resetFilters').disabled;
      const message = empty ? '还没有收藏' : hasFilters ? '当前筛选没有匹配点位' :
        '这张图暂无' + (showingTips ? '对应线索' : '对应点位');
      const help = empty ? '点清单右侧的星标，可把常跑的点位和线索留在这里。' :
        other ? '试试另一种查看方式。' : '可以切换上方地图，或换个物资名、区域名试试。';
      area.innerHTML = `<div class="no-results">${icon(empty ? 'star' : 'search')}<strong>${message}</strong><p>${help}</p>
        ${other ? `<button class="loot-btn" id="alternate">查看${showingTips ? '点位' : '线索'}</button>` : ''}
        <button class="loot-btn" id="showAll">${hasFilters ? '清空筛选' : '查看全部'}</button></div>`;
      $('showAll').onclick = () => {
        if (hasFilters) { initFilters(); render(); return; }
        onlySaved = false; runSearch(db.query(''), { map: current.map.key });
      };
      if ($('alternate')) $('alternate').onclick = () => changeView(!showingTips);
    }
    area.scrollTop = keepScroll ? old : 0;
    updateSaved();
  }
  function showGroup(rows, name) {
    list = 'loot';
    group = { rows, name };
    page = 0; selected = null;
    viewer.jump(null);
    showCard(); drawList(); syncUrl();
    if (matchMedia('(max-width: 800px)').matches) $('results').scrollIntoView({ block: 'nearest' });
  }
  function revealRow() {
    const el = $('list').querySelector('[aria-pressed="true"][data-jump]');
    if (el) {
      const box = $('list').getBoundingClientRect(), rect = el.getBoundingClientRect();
      if (rect.top < box.top || rect.bottom > box.bottom) $('list').scrollTop += rect.top - box.top - 8;
    }
  }
  function selectRow(row, fromMap = false) {
    if (row && !available(row)) { refreshEvents(Date.now()); return; }
    selected = row;
    const switchList = row && layerOf(row) !== list;
    if (row) list = layerOf(row);
    if (row && !visibleRows().includes(row)) group = null;
    const next = row ? Math.floor(visibleRows().indexOf(row) / pageSize) : page;
    const redraw = switchList || next !== page || $('clearGroup').hidden !== !group;
    page = next;
    viewer.jump(row); showCard();
    if (redraw) drawList();
    else {
      for (const el of $('list').querySelectorAll('[aria-pressed][data-jump]')) toggle(el, el.dataset.jump === row?.id);
      updateSaved();
    }
    if (row && fromMap) revealRow();
    if (row && !fromMap && matchMedia('(max-width: 800px)').matches) $('mapPanel').scrollIntoView({ block: 'nearest' });
    syncUrl();
  }
  function changeView(tips) {
    if (showingTips === tips && lootOn && list === 'loot') return;
    showingTips = tips; lootOn = true; list = 'loot';
    render();
  }
  function changeLayers(loot, starts) {
    lootOn = loot;
    spawnOn = starts;
    render(selected, true);
  }
  function focusEvents(query, keys) {
    onlySaved = false;
    if (query === null) {
      eventOn = false; lootOn = true; spawnOn = false; list = 'loot'; eventType = '';
      runSearch(db.query(''), { map: current.map.key, view: 'points' });
      return;
    }
    eventOn = true; lootOn = false; spawnOn = false; list = 'events'; eventType = '';
    preferredMap = keys.includes(current.map.key) ? current.map.key : keys[0];
    runSearch(db.query(query), { map: preferredMap, view: 'points' });
    if (matchMedia('(max-width: 800px)').matches) $('mapPanel').scrollIntoView({ block: 'nearest' });
  }
  function filterEvents(type) {
    list = 'events';
    eventType = type;
    render();
  }
  function refreshEvents(now) {
    if (!current) return;
    const valid = available(selected, now);
    if (selected?.event && !valid) toast('活动已结束，标记已移入活动档案');
    saved = new Set([...saved].filter(id => available(byId.get(id), now)));
    runSearch(state, { map: current.map.key, view: showingTips ? 'tips' : 'points',
      selected: valid ? selected : null, filters: readFilters(), preserve: !!valid });
  }

  function fromSearch(value, focus = false) {
    const parsed = db.query(value);
    eventType = '';
    if (parsed.spawnQuery) {
      spawnOn = true; lootOn = false; eventOn = false; list = 'spawns';
    } else if (eventSearch(parsed).selected) {
      eventOn = true; lootOn = false; spawnOn = false; list = 'events';
    } else if (parsed.q) {
      lootOn = true; list = 'loot';
      if (eventQuery.selected) eventOn = false;
    }
    const keep = !parsed.q ? current.map.key : '';
    runSearch(parsed, { map: keep });
    if (focus) $('lootSearch').focus({ preventScroll: true });
  }
  $('lootSearch').oninput = e => { if (!e.isComposing) fromSearch(e.target.value); };
  $('lootSearch').oncompositionend = e => fromSearch(e.target.value);
  $('clearSearch').onclick = () => fromSearch('', true);
  $('quick').onclick = e => {
    const btn = e.target.closest('button');
    if (btn) fromSearch(btn.textContent === state.q ? '' : btn.textContent);
  };
  $('maps').onclick = e => {
    const key = e.target.closest('[data-map]')?.dataset.map;
    if (!key) return;
    preferredMap = key;
    if (current.map.key === key) return;
    const other = all.find(r => r.map.key === key);
    const prefer = showingTips && other.tips.length ? 'tips' : (!showingTips && other.points.length ? 'points' : undefined);
    chooseMap(other, { view: prefer, filters: { kind: showingTips ? '' : $('kind').value } });
  };
  $('pointsView').onclick = () => changeView(false);
  $('tipsView').onclick = () => changeView(true);
  $('lootLayer').onclick = () => changeLayers(!lootOn, spawnOn);
  $('spawnLayer').onclick = () => changeLayers(lootOn, !spawnOn);
  $('eventLayer').onclick = () => {
    eventOn = !eventOn;
    eventType = '';
    if (eventOn) list = 'events';
    render(selected, true);
  };
  $('swapList').onclick = $('swapEvents').onclick = e => {
    list = e.currentTarget.dataset.list;
    page = 0; group = null; selected = null;
    viewer.jump(null); showCard(); drawList(); syncUrl();
  };
  function filterMap() {
    // Keep the starting position in sight while narrowing down nearby containers.
    if (selected?.spawn || selected?.event) render(selected, true);
    else render();
  }
  for (const id of filterIds) $(id).onchange = filterMap;
  $('resetFilters').onclick = () => { initFilters(); filterMap(); };
  $('legend').onclick = e => {
    const groupName = e.target.closest('[data-filter]')?.dataset.filter;
    if (groupName) { $('kind').value = $('kind').value === groupName ? '' : groupName; filterMap(); }
  };
  $('clearGroup').onclick = () => { group = null; page = 0; selectRow(null); };
  $('prev').onclick = () => { page--; drawList(); };
  $('next').onclick = () => { page++; drawList(); };
  $('bookmarks').onclick = () => {
    onlySaved = !onlySaved;
    if (onlySaved) {
      previousLayers = { lootOn, spawnOn, eventOn, list, eventType };
      const rows = [...saved].map(id => byId.get(id));
      spawnOn = rows.some(r => r.spawn);
      eventOn = rows.some(r => r.event);
      eventType = '';
      lootOn = !rows.length || rows.some(r => layerOf(r) === 'loot');
      list = lootOn ? 'loot' : spawnOn ? 'spawns' : 'events';
    } else if (previousLayers) {
      ({ lootOn, spawnOn, eventOn, list, eventType } = previousLayers);
    }
    runSearch(db.query(''), onlySaved ? {} : { map: current.map.key });
  };
  $('itemGroups').onclick = e => { if (e.target.matches('button')) fillDirectory(e.target.textContent); };
  document.addEventListener('click', event => {
    const btn = event.target.closest('button');
    if (!btn) return;
    if (btn.dataset.jump) selectRow(byId.get(btn.dataset.jump));
    if (btn.dataset.save) bookmark(btn.dataset.save);
    if (btn.dataset.name) {
      onlySaved = false;
      fromSearch(btn.dataset.name);
      $('lootSearch').scrollIntoView({ block: 'start' });
    }
  });
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.querySelector('button.close').onclick = () => dialog.close();
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  }
  $('moreInfo').onclick = $('help').onclick = () => $('dialog').showModal();
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    if (e.key === '/' && !e.target.matches('input,select,textarea')) {
      e.preventDefault(); $('lootSearch').focus(); $('lootSearch').select();
    }
    if (e.key === 'Escape' && selected && e.target !== $('lootSearch')) selectRow(null);
  });
  $('share').onclick = async () => {
    const path = location.protocol === 'file:' ? 'https://caii612473-bot.github.io/-delta-loadouts/loot.html' :
      location.href.split('#')[0];
    const link = path + href();
    try {
      await navigator.clipboard.writeText(link);
      toast(onlySaved ? '查询链接已复制，不包含私人收藏列表' : '查询链接已复制');
    } catch {
      $('copyText').value = link;
      $('copyDialog').showModal();
      $('copyText').select();
    }
  };
  window.addEventListener('storage', event => {
    if (event.key && event.key !== storageKey) return;
    saved = loadSaved();
    if (onlySaved) runSearch(state, { map: current.map.key, view: showingTips ? 'tips' : 'points', filters: readFilters() });
    else updateSaved();
  });
  window.addEventListener('hashchange', restore);
  restore();
})();
