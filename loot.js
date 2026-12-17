(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const db = window.LootCore;
  const data = window.DELTA_LOOT;
  const guides = window.LOOT_GUIDES;
  const { maps, itemList, byId } = db;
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
      if (Array.isArray(stored)) return new Set(stored.filter(id => byId.has(id)));
    } catch { /* storage may be disabled */ }
    return new Set();
  }
  let saved = loadSaved(), onlySaved = false, page = 0, group = null, selected = null;
  let state, all, current, materials, spawns, showingTips, toastTimer, preferredMap = '';
  let lootOn = true, spawnOn = false, spawnList = false, previousLayers;
  let itemGroup = '热门';
  const viewer = new window.LootMap(row => selectRow(row, true), showGroup);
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
    if (!byId.has(id)) return;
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
    if (spawnOn || !lootOn || state.spawnQuery) params.set('layers', lootOn ? (spawnOn ? 'both' : 'loot') : (spawnOn ? 'spawns' : 'none'));
    if (spawnOn && lootOn && spawnList) params.set('list', 'spawns');
    for (const [key, value] of Object.entries(readFilters())) {
      if (value && (!showingTips || (spawnOn && key === 'mode'))) params.set(key, value);
    }
    if (selected) params.set('pin', selected.id);
    return '#' + params;
  }
  function syncUrl() {
    if (!current) return;
    try { history.replaceState(null, '', href()); } catch { /* file URLs with restricted History API */ }
    const text = state.item?.name || state.q;
    document.title = (text ? text + ' · ' : '') + current.map.name + '物资点位 · 烽火码库';
  }
  function restore() {
    const p = new URLSearchParams(location.hash.slice(1));
    onlySaved = false;
    const row = byId.get(p.get('pin'));
    preferredMap = row?.key || p.get('map') || '';
    const parsed = db.query(p.get('q'), p.get('item'));
    const layers = p.get('layers') || (row?.spawn || parsed.spawnQuery ? 'spawns' : 'loot');
    spawnOn = layers === 'both' || layers === 'spawns' || !!row?.spawn;
    lootOn = (layers !== 'none' && layers !== 'spawns') || (!!row && !row.spawn);
    spawnList = spawnOn && (row ? !!row.spawn : p.get('list') === 'spawns' || !lootOn);
    runSearch(parsed, {
      map: row?.key || p.get('map'), view: row && !row.spawn ? (row.kind ? 'points' : 'tips') : p.get('view'),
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
  function runSearch(parsed, prefs = {}) {
    state = parsed;
    if ($('lootSearch').value.trim() !== state.q) $('lootSearch').value = state.q;
    $('clearSearch').hidden = !state.q;
    const suggestions = state.suggestions.slice(0, 9);
    $('matches').hidden = !suggestions.length;
    $('matches').innerHTML = suggestions.map(item => itemButton(item)).join('');
    for (const btn of $('quick').children) toggle(btn, btn.textContent === state.q);
    all = db.search(state, onlySaved ? saved : null);
    // Automatic previews should never silently override an explicitly selected map with relevant matches.
    const preferred = all.find(r => r.map.key === preferredMap);
    const needTip = state.item && all.some(r => r.tips.length);
    const hasMatches = r => state.spawnQuery ? r.spawns.length :
      r.points.length || r.tips.length || (onlySaved && spawnOn && r.spawns.length);
    const keepMap = preferred && hasMatches(preferred) && (!needTip || preferred.tips.length);
    const result = all.find(r => r.map.key === prefs.map) || all.find(r => r.map.key === state.mapKey) ||
      (keepMap && preferred) ||
      (state.item && all.find(r => r.tips.some(t => !t.text.startsWith('旧版图鉴')))) ||
      (state.item && all.find(r => r.tips.length)) || all.find(hasMatches) || all[0];
    chooseMap(result, prefs);
  }
  function mapCounts(kind) {
    for (const [i, btn] of [...$('maps').children].entries()) {
      const entry = all[i], n = kind ? db.filter(entry.points, { kind }).length : entry.points.length;
      const starts = entry.spawns.length;
      const empty = !(lootOn && (n || entry.tips.length)) && !(spawnOn && starts);
      const itemCount = `${n} ${state.item ? '相关点' : '点位'}`;
      const text = showingTips ? entry.tips.length + ' 线索' : itemCount;
      const detail = btn.querySelector('small');
      if (lootOn && spawnOn && !empty) {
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
    if (state.spawnQuery) explanation = '按编号或最近地标查找出生点，也可勾选物资点叠加查看。';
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
    render(prefs.selected);
  }
  function mapByKey(key) { return maps.find(m => m.key === key); }

  function render(row, preserve = false) {
    const filters = readFilters();
    mapCounts(showingTips ? '' : filters.kind);
    const points = db.filter(current.points, filters);
    const mode = !showingTips || spawnOn ? filters.mode : '';
    const candidates = db.filter(current.spawns, { mode });
    materials = lootOn ? (showingTips ? current.tips : points) : [];
    spawns = spawnOn ? candidates : [];
    page = 0;
    group = null;
    selected = (row?.spawn ? spawns : materials).includes(row) ? row : null;
    spawnList = spawnOn && (!lootOn || (selected ? !!selected.spawn :
      (!materials.length || spawnList) && spawns.length > 0));
    if (selected) page = Math.floor(visibleRows().indexOf(selected) / pageSize);
    $('pointCount').textContent = count(points.length);
    $('spawnCount').textContent = candidates.length;
    $('lootLayerName').textContent = showingTips ? '物资线索' : '物资点';
    toggle($('lootLayer'), lootOn);
    toggle($('spawnLayer'), spawnOn);
    $('layerNote').textContent = spawnOn ? '绿框为候选出生点' : '图层可叠加';
    $('filters').hidden = (showingTips || !lootOn) && !spawnOn;
    $('filters').classList.toggle('mode-only', !lootOn || showingTips);
    $('tipHelp').hidden = !showingTips || !lootOn || spawnOn;
    $('resetFilters').disabled = !Object.values(filters).some(Boolean);
    for (const id of filterIds) $(id).classList.toggle('active', !!filters[id]);
    toggle($('pointsView'), lootOn && !showingTips);
    toggle($('tipsView'), lootOn && showingTips);
    $('mapEmpty').hidden = !!spawns.length || materials.some(p => Number.isFinite(p.x)) || (!lootOn && !spawnOn);
    $('mapEmpty').textContent = !lootOn ? '此图暂无匹配的出生点' : materials.length ? '这些线索只记载了文字位置' :
      (showingTips ? '此图暂无匹配的物资线索' : '此图暂无匹配的标记');
    $('summary').textContent = [current.map.name, lootOn ? materials.length + (showingTips ? ' 条线索' : ' 个物资点') : '',
      spawnOn ? spawns.length + ' 个出生点' : '', (!lootOn && !spawnOn) ? '仅底图' : ''].filter(Boolean).join(' · ');
    const keyNames = Object.keys(db.categories).filter(c => points.some(p => p.category === c));
    $('legend').innerHTML = !lootOn ? (spawnOn ?
      '<span class="spawn-key">绿标为出生点编号</span><span>有引线时，以圆点位置为准</span>' :
      '<span>图层已隐藏，可用上方开关开启</span>') : showingTips ?
      `<span class="zone-key">${icon('pin')}区域示意</span><span>数字为线索数，未标地名的线索请看清单</span>` :
      (spawnOn ? '<span>圆标为物资数量</span>' : '<span>数字为点位数</span>') + keyNames.map(k =>
        `<button data-category="${k}" data-filter="${k}"><i class="point-dot"></i>${k}</button>`).join('');
    viewer.set(current.map, mode, materials, showingTips, selected, spawns, preserve);
    showCard(); drawList(); syncUrl();
    if (selected) revealRow();
  }
  const saveBtn = row => `<button class="icon-btn loot-save" data-save="${row.id}">${icon('star')}</button>`;
  const visibleRows = () => group ? group.rows : spawnList ? spawns : materials;
  const hint = row => row.modes.length === current.map.modes.length && row.modes.length > 1 ?
    '所收录的全部模式' : row.modes.join('、');
  const source = row => linkOut(row.source, '出处');
  function showCard() {
    const el = $('pinCard'), row = selected;
    el.hidden = !row;
    if (!row) { el.replaceChildren(); return; }
    const tip = !row.spawn && showingTips;
    const text = row.spawn ? '地图方位估算 · ' + hint(row) : tip ? row.text : [
      row.floor !== -1 ? db.floorName(row.floor) : '', row.rule || '条件未标注', hint(row)
    ].filter(Boolean).join(' · ');
    const title = tip ? row.names.join(' / ') : row.kind;
    const location = tip ? (row.x == null ? '文字线索' : '区域示意') : '网格 ' + db.gridRef(row);
    el.classList.toggle('is-spawn', !!row.spawn);
    el.innerHTML = `<div class="pin-info">
        <div><strong>${escape(title)}</strong><span>${escape(row.position || row.area)} · ${location}</span></div>
        <p>${escape(text)} ${tip ? escape([row.gate, row.mode].filter(Boolean).join(' · ')) : ''}</p>
      </div>${saveBtn(row)}<button id="closePin" class="icon-btn" aria-label="取消选中">${icon('close')}</button>`;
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
    const tipList = showingTips && !spawnList;
    $('listTitle').textContent = group?.name || (spawnList ? '出生点清单' : tipList ? '搜寻线索' : '点位清单');
    $('swapList').hidden = !lootOn || !spawnOn || !!group;
    $('swapList').textContent = spawnList ? (showingTips ? '看物资线索' : '看物资点') : '看出生点';
    $('listCount').textContent = count(rows.length) + (tipList ? ' 条' : ' 处');
    $('clearGroup').hidden = !group;
    $('pages').hidden = pages < 2;
    $('pageIndex').textContent = (page + 1) + ' / ' + Math.max(1, pages);
    $('prev').disabled = page === 0;
    $('next').disabled = page + 1 >= pages;
    const area = $('list');
    const old = area.scrollTop;
    if (rows.length) {
      area.innerHTML = rows.slice(first, first + pageSize).map(spawnList ? spawnRow : tipList ? tipRow : pointRow).join('');
    } else if (!lootOn && !spawnOn) {
      area.innerHTML = `<div class="no-results">${icon('layers')}<strong>图层已隐藏</strong>
        <p>打开物资点或出生点即可查看清单。</p><button class="loot-btn" id="openSpawns">查看出生点</button></div>`;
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
    spawnList = false;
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
    selected = row;
    const switchList = row && !!row.spawn !== !!spawnList;
    if (row) spawnList = !!row.spawn;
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
    if (showingTips === tips && lootOn && !spawnList) return;
    showingTips = tips; lootOn = true; spawnList = false;
    render();
  }
  function changeLayers(loot, starts) {
    lootOn = loot;
    spawnOn = starts;
    render(selected, true);
  }

  function fromSearch(value, focus = false) {
    const parsed = db.query(value);
    if (parsed.spawnQuery) {
      spawnOn = true; lootOn = false; spawnList = true;
    } else if (parsed.q) {
      lootOn = true; spawnList = false;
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
  $('swapList').onclick = () => {
    spawnList = !spawnList;
    page = 0; group = null; selected = null;
    viewer.jump(null); showCard(); drawList(); syncUrl();
  };
  function filterMap() {
    // Keep the starting position in sight while narrowing down nearby containers.
    if (selected?.spawn) render(selected, true);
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
      previousLayers = { lootOn, spawnOn, spawnList };
      const rows = [...saved].map(id => byId.get(id));
      spawnOn = rows.some(r => r.spawn);
      lootOn = !rows.length || rows.some(r => !r.spawn);
      spawnList = !lootOn;
    } else if (previousLayers) {
      ({ lootOn, spawnOn, spawnList } = previousLayers);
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
