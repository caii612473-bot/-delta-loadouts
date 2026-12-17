(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const M = window.DeltaPrices;
  const market = window.DELTA_MARKET;
  if (!M || !market || !window.PriceChart || market.items.some(item => !market.series[item.id])) {
    $('snapshot').textContent = '行情文件加载不完整，请刷新页面或检查离线包。';
    $('newPrice').disabled = $('sync').disabled = true;
    return;
  }
  const icons = name => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const art = id => `./assets/market/${id}.webp`;
  const image = (id, lazy = false) => `<img src="${art(id)}" alt="" ${lazy ? 'loading="lazy"' : ''}>`;
  const money = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
  const fmt = p => money.format(p);
  const sign = v => v == null || Math.abs(v) < .005 ? '' : v > 0 ? 'rise' : 'fall';
  const rate = v => v == null ? '—' : (sign(v) === 'rise' ? '+' : '') + (sign(v) ? v.toFixed(2) : '0.00') + '%';
  const sources = { public: '公开档案', manual: '手动记价', import: '本地导入' };
  const shortTime = t => M.asText(t).slice(5);
  const normalize = v => v.normalize('NFKC').trim().toLowerCase().replace(/[\s-]/g, '');
  const prefix = 'delta-loadouts.market.v1.';
  const pageSize = 10;
  const editor = $('editor');
  const items = market.items;
  const byId = new Map(items.map(item => [item.id, item]));
  const periods = all('[data-period]');
  const chart = window.PriceChart({ fmt, rate, sources });

  let current, compare, period, grain, page = 0, arrays;
  let picker = '', wasSelecting, timer;
  let favoritesOnly = false, order = '', direction = -1;
  let includeLocal = true;
  function toast(message) {
    clearTimeout(timer);
    $('toast').textContent = message;
    $('toast').hidden = false;
    timer = setTimeout(() => { $('toast').hidden = true; }, 3000);
  }
  function error(message) {
    $('feedback').textContent = message;
    $('feedback').hidden = false;
  }
  function read(key) {
    try {
      const list = JSON.parse(localStorage.getItem(prefix + key));
      if (Array.isArray(list)) return list;
    } catch { /* Browsing is still possible when storage is disabled. */ }
    return [];
  }
  function store(key, values) {
    try {
      if (values.length) localStorage.setItem(prefix + key, JSON.stringify(values));
      else localStorage.removeItem(prefix + key);
      return true;
    } catch {
      const message = '浏览器未能保存。请检查本地存储权限和剩余空间。';
      if (editor.open) error(message); else toast(message);
      return false;
    }
  }
  const getFavorites = () => new Set(read('favorites').filter(id => byId.has(id)));
  let favorites = getFavorites();
  function localRows(item) {
    const valid = read('quotes.' + item.id).filter(p => M.localRecord(p));
    return M.combine([], valid);
  }
  function refresh(item) {
    item.rows = includeLocal ? M.combine(item.archive, item.local) : item.archive;
    item.price = item.rows.at(-1).price;
    item.change = M.dayChange(item.rows);
  }
  for (const item of items) {
    item.archive = M.unpack(market.series[item.id]);
    item.local = localRows(item);
    item.search = normalize(item.name + ' ' + item.group + ' ' + (item.aliases || ''));
    refresh(item);
  }
  const ends = items.map(item => item.archive.at(-1).t);
  const early = M.asText(Math.min(...ends)), late = M.asText(Math.max(...ends));
  const range = early === late ? early : early + ' 至 ' + (early.slice(0, 10) === late.slice(0, 10) ? late.slice(-5) : late);
  $('snapshot').textContent = `${items.length} 件物品 · 报价截至 ${range}（北京时间）`;
  $('totalItems').textContent = items.length;
  for (const group of new Set(items.map(item => item.group))) $('group').add(new Option(group, group));

  function urlState() {
    const params = new URLSearchParams(location.hash.slice(1));
    current = byId.get(params.get('item')) || items[0];
    compare = byId.get(params.get('compare'));
    if (compare === current) compare = null;
    period = periods.some(e => e.dataset.period === params.get('period')) ? params.get('period') : '168';
    grain = ['hour', 'day'].includes(params.get('grain')) ? params.get('grain') : defaultGrain();
  }
  function defaultGrain() { return ['24', '168'].includes(period) ? 'hour' : 'day'; }
  function shareHash() {
    const params = new URLSearchParams({ item: current.id, period, grain });
    if (compare) params.set('compare', compare.id);
    return '#' + params;
  }
  function syncLink() {
    try { history.replaceState(null, '', shareHash()); } catch { /* file: URL restrictions */ }
    document.title = current.name + (compare ? '与' + compare.name : '') + '价格走势 · 烽火码库';
  }
  function list() {
    const q = normalize($('search').value);
    const group = $('group').value;
    $('groupText').textContent = $('group').selectedOptions[0].text;
    $('allItems').setAttribute('aria-pressed', !favoritesOnly);
    $('favorites').setAttribute('aria-pressed', favoritesOnly);
    const filtered = items.filter(item => (!favoritesOnly || favorites.has(item.id)) &&
      (!q || item.search.includes(q)) && (group === 'all' || group === item.group) &&
      (picker !== 'compare' || item !== current));
    if (order) {
      filtered.sort((a, b) => a[order] == null ? (b[order] == null ? 0 : 1) :
        b[order] == null ? -1 : direction * (a[order] - b[order]));
    }
    for (const button of all('[data-sort]')) {
      const active = order === button.dataset.sort;
      button.querySelector('span').textContent = active ? direction === -1 ? '↓' : '↑' : '↕';
      button.setAttribute('aria-pressed', active);
    }
    const selected = picker === 'compare' ? compare : current;
    $('listResults').textContent = `找到 ${filtered.length} 件物品`;
    const noSaved = favoritesOnly && !favorites.size;
    $('itemList').innerHTML = filtered.map(item => `
      <button type="button" class="ticker" data-item="${item.id}" aria-pressed="${item === selected}" title="${item.name} · ${M.asText(item.rows.at(-1).t)}">
        <span class="item-mini">${image(item.id, true)}${favorites.has(item.id) ? icons('star') : ''}</span>
        <span class="ticker-title"><b>${item.name}</b><small>${item.group}</small></span>
        <span class="ticker-price">${fmt(item.price)}</span><span class="ticker-change ${sign(item.change)}">${rate(item.change)}</span>
      </button>`).join('') || `<div class="nothing">${noSaved ? '点击物品旁的星标加入自选' : '没有符合条件的物品'}<button data-clear>查看全部物品</button></div>`;
  }
  function resetSearch() {
    $('search').value = ''; $('group').value = 'all'; favoritesOnly = false;
    order = ''; list(); $('itemList').scrollTop = 0;
  }
  function selectedVisible() {
    const active = $('itemList').querySelector('[aria-pressed="true"]');
    if (!active) return;
    const box = $('itemList').getBoundingClientRect();
    const rect = active.getBoundingClientRect();
    if (rect.top < box.top || rect.bottom > box.bottom) {
      $('itemList').scrollTop += rect.top - box.top - (box.height - rect.height) / 2;
    }
  }
  $('search').oninput = () => { list(); $('itemList').scrollTop = 0; };
  $('group').onchange = $('search').oninput;
  $('favorites').onclick = () => { favoritesOnly = true; $('search').oninput(); };
  $('allItems').onclick = () => { favoritesOnly = false; $('search').oninput(); };
  for (const button of all('[data-sort]')) {
    button.onclick = () => {
      const key = button.dataset.sort;
      if (order !== key) { order = key; direction = -1; }
      else if (direction === -1) direction = 1;
      else order = '';
      $('search').oninput();
    };
  }
  $('itemList').onclick = e => {
    if (e.target.closest('[data-clear]')) return resetSearch();
    const row = e.target.closest('[data-item]');
    if (!row) return;
    const choice = byId.get(row.dataset.item);
    const inPicker = Boolean(picker);
    if (picker === 'compare') compare = choice;
    else {
      if (compare === choice) compare = current;
      current = choice;
    }
    if (inPicker) close();
    render();
    if (!inPicker) $('itemList').querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    else selectedVisible();
  };
  $('follow').onclick = () => {
    const next = getFavorites(), id = current.id;
    if (next.has(id)) next.delete(id); else next.add(id);
    if (!store('favorites', [...next])) return;
    favorites = next; list(); showStar();
    toast(current.name + (favorites.has(id) ? '已加入自选' : '已移出自选'));
  };
  function showStar() {
    const saved = favorites.has(current.id);
    $('follow').setAttribute('aria-pressed', saved);
    $('follow').title = saved ? '移出自选' : '加入自选';
    $('follow').setAttribute('aria-label', $('follow').title);
  }
  function quote() {
    const latest = current.rows.at(-1);
    $('icon').innerHTML = image(current.id);
    $('name').textContent = current.name;
    $('whereToFind').hash = new URLSearchParams({ item: current.id }).toString();
    $('latest').textContent = `${sources[latest.kind]} · ${M.asText(latest.t)}`;
    $('lastPrice').textContent = fmt(latest.price);
    $('lastMove').textContent = '24h  ' + rate(current.change);
    $('lastMove').className = 'delta ' + sign(current.change);
    const count = current.local.length + (compare?.local.length || 0);
    $('localControls').hidden = count === 0;
    $('useLocal').checked = includeLocal;
    $('localLogs').textContent = `本地记录（${count}）`;
    showStar();
  }
  function render() {
    syncLink(); list(); quote(); plot();
  }
  function plot() {
    page = 0;
    arrays = M.selected(current.rows, compare?.rows, period);
    const raw = arrays[0], summary = M.summarize(raw);
    periods.forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.period === period));
    $('grain').value = grain;
    $('grainText').textContent = $('grain').selectedOptions[0].text;
    $('legend').hidden = !compare;
    $('legend').innerHTML = compare ? `<span>${current.name}</span><span>${compare.name}</span><button aria-label="移除对比" title="移除对比">${icons('close')}</button><small>以各自首个${grain === 'day' ? '日均价' : '报价'}为基准</small>` : '';
    $('compare').innerHTML = icons(compare ? 'swap' : 'add') + (compare ? '更换对比' : '对比物品');
    $('high').textContent = summary ? fmt(summary.high.price) : '—';
    $('low').textContent = summary ? fmt(summary.low.price) : '—';
    for (const key of ['high', 'low']) {
      $(key).title = summary ? '首次出现于 ' + M.asText(summary[key].t) : '';
    }
    $('avg').textContent = summary ? fmt(summary.mean) : '—';
    $('movement').textContent = rate(summary?.change);
    $('movement').className = sign(summary?.change);
    const localCount = raw.filter(p => p.kind !== 'public').length;
    const shared = compare ? '共同' : '';
    const label = grain === 'day' ? '日均' : '逐时';
    const time = raw.length && M.asText(raw[0].t).slice(0, 4) !== M.asText(raw.at(-1).t).slice(0, 4) ? M.asText : shortTime;
    $('coverage').textContent = raw.length ? `${time(raw[0].t)} – ${time(raw.at(-1).t)} · ${fmt(raw.length)} 个${shared}报价${localCount ? '（含本机 ' + localCount + ' 个）' : ''}` : '所选区间内暂无同时报价';
    $('chartLabel').textContent = compare ? `统计与明细为${current.name}的原始报价` : `北京时间 · ${label}走势`;
    $('rowCount').textContent = current.name + ' · ' + fmt(raw.length) + ' 条';
    $('download').disabled = !raw.length;
    chart.render(compare ? [current, compare] : [current], M.curves(arrays, grain), grain);
    table();
  }
  for (const btn of periods) btn.onclick = () => {
    period = btn.dataset.period; grain = defaultGrain(); syncLink(); plot();
  };
  $('grain').onchange = () => { grain = $('grain').value; syncLink(); plot(); };
  $('legend').onclick = event => {
    if (event.target.closest('button')) { compare = null; render(); }
  };
  function table() {
    const raw = arrays[0];
    const rows = [];
    const count = Math.ceil(raw.length / pageSize);
    const offset = raw.length - 1 - page * pageSize;
    const crossYear = raw.length && M.asText(raw[0].t).slice(0, 4) !== M.asText(raw.at(-1).t).slice(0, 4);
    for (let i = offset; i >= 0 && i > offset - pageSize; i--) {
      const row = raw[i], change = M.change(raw[i - 1]?.price, row.price);
      const time = M.asText(row.t);
      rows.push(`<tr><td title="${time}">${crossYear ? time : time.slice(5)}</td><td>${fmt(row.price)}</td><td class="${sign(change)}">${rate(change)}</td><td><span class="source-tag ${row.kind}">${sources[row.kind]}</span></td></tr>`);
    }
    $('records').innerHTML = rows.join('') || '<tr><td colspan="4">暂无共同报价</td></tr>';
    $('tablePager').hidden = count < 2;
    $('tablePager').innerHTML = `<button data-page="0" ${!page ? 'disabled' : ''}>首页</button><button data-page="${page - 1}" ${!page ? 'disabled' : ''}>上一页</button><span>${page + 1} / ${count}</span><button data-page="${page + 1}" ${page + 1 >= count ? 'disabled' : ''}>下一页</button><button data-page="${count - 1}" ${page + 1 >= count ? 'disabled' : ''}>末页</button>`;
  }
  $('tablePager').onclick = event => {
    const btn = event.target.closest('button');
    if (!btn || btn.disabled) return;
    page = Number(btn.dataset.page); table();
  };
  function download(parts, name, type = 'text/csv;charset=utf-8') {
    const url = URL.createObjectURL(new Blob(parts, { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  $('download').onclick = () => {
    const selected = compare ? [current, compare] : [current];
    download([M.csv(selected, arrays)], selected.map(i => i.name).join('-') + '-价格走势-' + M.asText(arrays[0].at(-1).t).slice(0, 10) + '.csv');
    toast(`已导出 ${fmt(arrays[0].length * selected.length)} 条原始报价`);
  };

  function open(title, html, focus) {
    $('dialogTitle').textContent = title;
    $('feedback').hidden = true;
    $('dialogBody').innerHTML = html;
    if (!editor.open) editor.showModal();
    editor.scrollTop = 0;
    if (focus) $(focus).focus();
  }
  function restorePicker() {
    if (!picker) return;
    document.querySelector('.layout').prepend($('sidebar'));
    picker = '';
    editor.classList.remove('selection');
    ({ favoritesOnly, order, direction } = wasSelecting);
    $('search').value = wasSelecting.q; $('group').value = wasSelecting.group;
    list(); $('itemList').scrollTop = wasSelecting.scroll;
  }
  function close() { restorePicker(); editor.close(); }
  $('close').onclick = close;
  editor.addEventListener('cancel', restorePicker);
  editor.addEventListener('click', event => {
    if (event.target !== editor) return;
    const box = editor.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
  });
  function choose(mode) {
    wasSelecting = { favoritesOnly, order, direction, q: $('search').value, group: $('group').value, scroll: $('itemList').scrollTop };
    picker = mode;
    editor.classList.add('selection');
    open(mode === 'compare' ? '选择对比物品' : '切换物品', '');
    $('dialogBody').appendChild($('sidebar'));
    resetSearch();
    if (mode === 'pick') selectedVisible();
    if (matchMedia('(pointer: fine)').matches) $('search').focus();
  }
  $('pick').onclick = () => choose('pick');
  $('compare').onclick = () => choose('compare');
  $('share').onclick = async () => {
    const base = location.protocol === 'file:' ? 'https://caii612473-bot.github.io/-delta-loadouts/market.html' : location.origin + location.pathname;
    const url = base + shareHash();
    try {
      await navigator.clipboard.writeText(url);
      toast('已复制图表链接，不包含本地报价');
    } catch {
      open('分享图表', '<p>链接包含物品与时间范围，本地报价保留在本机。</p><input type="text" class="field" id="shareUrl" readonly aria-label="图表链接">');
      $('shareUrl').value = url;
      $('shareUrl').select();
    }
  };
  $('help').onclick = () => {
    open('数据说明', `<div class="guide">
      <h3>这些价格从哪里来？</h3>
      <p>选取 ${items.length} 件国服烽火地带常用物品，覆盖 6 个分类。<a class="text-link" href="${market.source}" rel="noopener noreferrer" target="_blank">三角洲改枪码大全 ${icons('ext')}</a> 提供按小时汇总的参考报价，未提供成交量。物品顺序由本站整理。</p>
      <p>公开档案截至 ${range}（北京时间）。网站随资料发布更新，价格可能滞后。进入游戏交易行可查看当前价格。</p>
      <h3>怎样看曲线？</h3>
      <p>时间从该物品最后一次报价往前计算，包含起点。折线在缺失时段断开。日均价按北京自然日计算，首尾两天可能只覆盖部分时段。</p>
      <p>24 小时涨跌使用一天前的报价，最多向前找一个小时。区间高低、均价和首尾涨跌根据原始记录统计。对比只使用共同时间点，两条线分别从 0% 起算，明细展示主物品，导出包含两者。</p>
      <h3>我能自己记录吗？</h3>
      <p>「记一笔」保存游戏里见到的价格。「补录行情」可导入公开的小时数据。同一时间优先使用手动记录，其次为公开档案，再用本机导入值补缺。</p>
      <p>自选和个人报价仅存于当前浏览器，清除网站数据后会丢失。分享链接不会带出个人记录。</p>
      <h3>导出与备份</h3>
      <button id="allQuotes" class="action-btn wide">${icons('download')} 导出全部 ${items.length} 件物品的公开报价 CSV</button>
      <p>本机备份包含自选物品、手动记录和导入价格，适合更换设备时使用。恢复时会保留已有记录。</p>
      <div class="dialog-actions"><button class="action-btn" id="backup">备份本机记录</button><button class="action-btn" id="restore">恢复备份</button></div>
      <input id="backupFile" type="file" accept=".json,application/json" aria-label="选择本机备份" hidden>
    </div>`);
    $('allQuotes').onclick = () => {
      const parts = items.map((item, i) => new Blob([M.csv([item], [item.archive], i === 0)]));
      download(parts, '烽火物价-全部公开报价-' + late.slice(0, 10) + '.csv');
    };
    $('backup').onclick = () => {
      if (!favorites.size && !items.some(item => item.local.length)) return error('还没有自选物品或个人报价。');
      download([M.backup(items, favorites)], '烽火物价-本机备份-' + M.asText(Date.now()).slice(0, 10) + '.json', 'application/json');
      $('feedback').hidden = true;
    };
    const fileInput = $('backupFile');
    $('restore').onclick = () => fileInput.click();
    fileInput.onchange = async () => {
      const file = fileInput.files[0];
      if (!file) return;
      fileInput.value = '';
      try {
        if (file.size > 10 * 1024 * 1024) throw Error('备份超过 10 MB。');
        const text = await file.text();
        if (fileInput !== $('backupFile') || !editor.open) return;
        const next = M.restore(text, items, favorites);
        const stars = next.favorites.size - favorites.size;
        if (!stars && !next.count) return error('备份中的内容已在本机，无需重复恢复。');
        if (!window.confirm(`确认在本机新增 ${stars} 件自选物品和 ${next.count} 条个人报价？`)) return;
        const saved = [];
        try {
          for (const [item, rows] of next.pending) {
            localStorage.setItem(prefix + 'quotes.' + item.id, JSON.stringify(rows));
            saved.push(item);
          }
          if (stars) localStorage.setItem(prefix + 'favorites', JSON.stringify([...next.favorites]));
        } catch {
          for (const item of saved) store('quotes.' + item.id, item.local);
          return error('无法保存备份内容，请检查存储权限或可用空间。');
        }
        favorites = next.favorites;
        for (const [item, rows] of next.pending) { item.local = rows; refresh(item); }
        close(); render(); toast(`已恢复 ${stars} 件自选物品和 ${next.count} 条个人报价`);
      } catch (e) { error(e.message || '无法读取备份'); }
    };
  };
  function updateLocal(item, rows) {
    const next = M.combine([], rows);
    if (!store('quotes.' + item.id, next)) return false;
    item.local = next;
    refresh(item);
    return true;
  }
  function afterAdd(message, stamp) {
    includeLocal = true;
    items.forEach(refresh);
    if (compare && !compare.rows.some(p => p.t === stamp)) compare = null;
    if (period !== 'all' && stamp < current.rows.at(-1).t - Number(period) * M.HOUR) {
      period = 'all'; grain = 'day';
    }
    close(); render(); toast(message);
  }
  $('newPrice').onclick = () => {
    const now = M.asText(Date.now()).replace(' ', 'T');
    open('记录报价', `
      <form id="recordForm" novalidate>
        <div class="modal-item">${image(current.id)}<div><strong>${current.name}</strong><span>上次报价 ${fmt(current.price)} 哈夫币</span></div></div>
        <label for="inputPrice">价格（哈夫币）</label>
        <input id="inputPrice" class="field" type="text" placeholder="输入交易行价格" maxlength="24" inputmode="numeric" autocomplete="off" required>
        <label for="inputTime">报价时间（北京时间）</label>
        <input id="inputTime" class="field" type="datetime-local" value="${now}" min="2000-01-01T00:00" max="${now}" required>
        <p>只保存在当前浏览器，可在图表下方管理。手动记录与公开报价时间相同时会优先显示。</p>
        <div class="dialog-actions"><button class="action-btn" type="button" id="discard">取消</button><button type="submit" class="action-btn primary">保存记录</button></div>
      </form>`, 'inputPrice');
    $('discard').onclick = close;
    $('recordForm').onsubmit = e => {
      e.preventDefault();
      const raw = $('inputPrice').value.normalize('NFKC').trim();
      const price = Number(raw.replaceAll(',', ''));
      if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw) || !M.validPrice(price)) {
        return error('请输入大于零且不超过 100 亿的价格，最多保留两位小数。');
      }
      const t = M.parseTime($('inputTime').value);
      if (!Number.isFinite(t) || t > Date.now()) return error('请输入当前或更早的北京时间。');
      const rows = localRows(current);
      const old = rows.find(p => p.t === t);
      if (old && !window.confirm(`这个时间已有本地报价 ${fmt(old.price)}，确认替换为 ${fmt(price)}？`)) return;
      const next = rows.filter(p => p.t !== t);
      next.push({ t, price, kind: 'manual' });
      if (updateLocal(current, next)) afterAdd('已记录 ' + current.name + ' · ' + fmt(price) + ' 哈夫币', t);
    };
  };
  $('sync').onclick = () => {
    const source = new URL('/wp-admin/admin-ajax.php', market.source);
    source.search = new URLSearchParams({ action: 'dfp_api_series', name: current.name, range: '90d', agg: '1h' });
    open('补录行情', `<form id="importForm">
      <p>为 <strong>${current.name}</strong> 补充小时报价，仅保存到本浏览器。已有时间点会自动跳过。</p>
      <a class="action-btn wide" href="${source.href.replaceAll('&', '&amp;')}" target="_blank" rel="noopener noreferrer" id="sourceJson">打开${current.name}近 90 天报价 ${icons('ext')}</a>
      <label for="file">选择下载的 JSON 文件</label>
      <input id="file" class="field" type="file" accept="application/json,.json,.txt">
      <label for="importText">或粘贴上面链接中的完整内容</label>
      <textarea id="importText" class="field" rows="4" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder='{"labels":[…],"values":[…]}'></textarea>
      <p>来源文件只含时间和价格，请确认属于${current.name}。导出 CSV 可备份当前图表的明细。</p>
      <div class="dialog-actions"><button class="action-btn primary" type="submit">检查并补录</button></div>
    </form>`);
    $('importText').oninput = () => { $('file').value = ''; $('feedback').hidden = true; };
    $('file').onchange = () => { $('importText').value = ''; $('feedback').hidden = true; };
    const form = $('importForm');
    form.onsubmit = async e => {
      e.preventDefault();
      try {
        const file = $('file').files[0];
        if (file && file.size > 500000) throw Error('文件过大，请选择 90 天以内的小时报价。');
        const text = file ? await file.text() : $('importText').value;
        if (form !== $('importForm') || !editor.open) return;
        const rows = localRows(current);
        const { result, shared, matched } = M.importSeries(text, M.combine(current.archive, rows));
        if (!result.length) return error('没有可新增的有效报价，已有时间点会自动跳过。');
        if ((shared < 3 || matched / shared < .9) &&
          !window.confirm(`重合记录不足以核对物品，确认把这 ${result.length} 个新报价记入${current.name}？`)) return;
        if (updateLocal(current, rows.concat(result))) afterAdd(`已补录 ${fmt(result.length)} 个报价`, result.at(-1).t);
      } catch (e) { error(e.message || '文件读取失败'); }
    };
  };
  $('useLocal').onchange = () => {
    includeLocal = $('useLocal').checked; items.forEach(refresh); render();
  };
  function localLogs() {
    const selected = compare ? [current, compare] : [current];
    if (selected.every(item => !item.local.length)) return close();
    open('本地记录', `<p>删除只会影响这台设备上的个人报价。公开档案会保留。</p>` +
      selected.filter(item => item.local.length).map(item => `
        <div class="logs-head"><strong>${item.name} · ${item.local.length} 条</strong>
          <button data-wipe="${item.id}">清空此物品</button></div>
        <div class="logs">${item.local.slice().reverse().map(p => `
          <div><span>${M.asText(p.t)}<small>${sources[p.kind]}</small></span><b>${fmt(p.price)}</b>
            <button class="icon-btn" aria-label="删除${item.name} ${M.asText(p.t)} 的记录" data-remove="${item.id}" data-stamp="${p.t}">${icons('trash')}</button></div>`).join('')}</div>`).join(''));
  }
  $('localLogs').onclick = localLogs;
  $('dialogBody').addEventListener('click', e => {
    const btn = e.target.closest('[data-wipe],[data-remove]');
    if (!btn) return;
    const id = btn.dataset.wipe || btn.dataset.remove, item = byId.get(id);
    const t = Number(btn.dataset.stamp);
    const message = btn.dataset.wipe ? `清空${item.name}在此浏览器的全部本地记录？` : `删除${item.name}在 ${M.asText(t)} 的本地记录？`;
    if (!window.confirm(message)) return;
    if (updateLocal(item, btn.dataset.wipe ? [] : localRows(item).filter(p => p.t !== t))) {
      render(); localLogs();
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || editor.open || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    e.preventDefault();
    if (!$('sidebar').offsetWidth) choose('pick');
    $('search').focus(); $('search').select();
  });
  window.addEventListener('hashchange', () => {
    if (location.hash === '#graph') return;
    if (editor.open) close();
    urlState(); render(); selectedVisible();
  });
  window.addEventListener('storage', event => {
    if (event.key && !event.key.startsWith(prefix)) return;
    favorites = getFavorites();
    for (const item of items) {
      item.local = localRows(item); refresh(item);
    }
    render();
    if (editor.open && editor.querySelector('.logs')) localLogs();
  });
  urlState(); render(); selectedVisible();
})();
