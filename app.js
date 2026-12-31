(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const $$ = selector => document.querySelectorAll(selector);
  const esc = str => String(str).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const icon = name => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const fmt = n => n.toLocaleString('zh-CN');
  const price = n => (n / 10000).toLocaleString('zh-CN', { maximumFractionDigits: 1 });
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[\s.·_\-—–/]+/g, '');
  const PAGE_SIZE = 24;
  const categories = ['全部', '步枪', '冲锋枪', '射手步枪', '狙击枪', '轻机枪', '霰弹枪', '手枪', '特殊'];
  const tabs = { all: '全部方案', saved: '我的收藏', recent: '复制记录' };
  const sourceNames = {
    'www.yunmaku.com': '云码库',
    'sjz.u79.cn': '三角洲行动数据库',
    'g.aitags.cn': '三角洲改枪码大全'
  };
  const sourceName = link => sourceNames[new URL(link).hostname];
  const { collected, guns, entries } = window.DELTA_CATALOG;
  const tierBounds = [0, 10, 20, 30, 50, 80, Infinity].map(w => w * 10000);
  const localPrefix = 'delta-loadouts.v1.';
  const byId = new Map();
  const byName = new Map();
  const aliasesFor = gun => [gun.short, gun.name, ...gun.aliases.split(' ')].filter(Boolean);
  for (const [key, gun] of Object.entries(guns)) {
    for (const alias of aliasesFor(gun)) byName.set(normalize(alias), key);
  }
  const models = entries.map(entry => {
    const gun = guns[entry.gun];
    const id = entry.code.split('-烽火地带-')[1];
    const ref = entry.refs[0];
    const tag = ref.tag || '';
    const tokens = [gun.category, ...aliasesFor(gun), tag, ...entry.refs.map(r => sourceName(r.url))];
    const model = { ...entry, id, ...gun, date: ref.date, price: ref.price, tag, tokens: tokens.map(normalize) };
    byId.set(id, model);
    return model;
  });
  // Start with a mix of categories and budgets. The remaining rows alternate
  // between different items, with newer sources first for any one item.
  const showcase = [
    '6K0O4RS02BUQEC0I1CBUS', '6M3RUPC04LFIB29M6GNGK', '6LUU6B00C3MUP4PUJ02PI',
    '6M4K36007455B07A3ETOV', '6M7S25008KFQPT43SAIHN', '6HHM76G03HGRN5B0HUTCF',
    '6M4TN5C07455B07A3ETOV', '6M1T65S0C3MUP4PUJ02PI', '6M2HTR804LFIB29M6GNGK'
  ];
  const featured = new Map(showcase.map((id, i) => [id, i - showcase.length]));
  const seen = new Map();
  const newest = (a, b) => b.date.localeCompare(a.date);
  for (const m of models.sort(newest)) {
    if (featured.has(m.id)) seen.set(m.gun, 1);
  }
  for (const m of models) {
    m.rank = featured.get(m.id) ?? (seen.get(m.gun) || 0);
    if (m.rank >= 0) seen.set(m.gun, m.rank + 1);
  }
  const curated = [...models].sort((a, b) => a.rank - b.rank || newest(a, b));
  let localEnabled = true;
  function readData(key, fallback) {
    try { return JSON.parse(localStorage.getItem(localPrefix + key)) ?? fallback; }
    catch { return fallback; }
  }
  function readIds(key) {
    const ids = readData(key, []);
    return Array.isArray(ids) ? [...new Set(ids.filter(id => byId.has(id)))] : [];
  }
  function persist(key, value) {
    try { localStorage.setItem(localPrefix + key, JSON.stringify(value)); }
    catch { localEnabled = false; }
  }
  let saved = readIds('saved');
  let recent = readIds('recent').slice(0, 50);
  const state = {
    tab: 'all', category: '全部', view: readData('view', 'grid') === 'list' ? 'list' : 'grid',
    page: 1, query: '', sort: 'default', budget: 'all'
  };
  let matches = [];
  const dialog = $('modal');
  let toastTimer;
  function notify(msg, ok = true) {
    clearTimeout(toastTimer);
    const target = dialog.open ? $('modalStatus') : $('toast');
    target.innerHTML = (ok ? icon('check') : icon('info')) + esc(msg);
    target.hidden = false;
    toastTimer = setTimeout(() => { target.hidden = true; }, 2400);
  }
  function filter() {
    const items = state.tab === 'all' ? curated : (state.tab === 'saved' ? saved : recent).map(id => byId.get(id));
    const needle = normalize(state.query);
    const exact = byName.get(needle);
    const words = state.query.split(/\s+/).map(normalize).filter(Boolean);
    const tier = Number(state.budget);
    const filtered = items.filter(m => {
      if (state.category !== '全部' && state.category !== m.category) return false;
      if (state.budget !== 'all' && (m.price <= tierBounds[tier] || m.price > tierBounds[tier + 1])) return false;
      if (!needle) return true;
      if (exact) return m.gun === exact;
      if (m.tokens.some(t => t.includes(needle))) return true;
      if (needle.length >= 4 && normalize(m.code).includes(needle)) return true;
      return words.every(word => byName.has(word) ? byName.get(word) === m.gun : m.tokens.some(t => t.includes(word)));
    });
    switch (state.sort) {
      case 'low': filtered.sort((a, b) => a.price - b.price || newest(a, b)); break;
      case 'high': filtered.sort((a, b) => b.price - a.price || newest(a, b)); break;
      case 'new': filtered.sort(newest); break;
      case 'name': filtered.sort((a, b) => a.short.localeCompare(b.short, 'zh-CN', { numeric: true }) || newest(a, b)); break;
    }
    return filtered;
  }
  function imageFor(m, lazy = false) {
    return `<img class="gear" src="./assets/gear/${m.gun}.webp" alt="" decoding="async" ${lazy ? 'loading="lazy"' : ''}>`;
  }
  function saveButton(m) {
    const active = saved.includes(m.id);
    const label = active ? '取消收藏' : '收藏';
    return `<button data-action="save" class="save icon-btn" aria-label="${label} ${esc(m.short)} 方案" title="${label}" aria-pressed="${active}">${icon('star')}</button>`;
  }
  function copyButton(m) {
    return `<button class="copy" data-action="copy" aria-label="复制改枪码 ${esc(m.short)} ${price(m.price)} 万">${icon('copy')}<span>复制改枪码</span></button>`;
  }
  function card(m, index) {
    const kind = m.name.slice(m.short.length) || m.category;
    const sub = m.name.startsWith(m.short) && kind.length <= 6 ? kind : m.category;
    const ref = m.refs[0];
    return `<article class="card" data-id="${m.id}">
      <div class="card-top">
        <div class="art" aria-hidden="true">
          <span class="ticks"></span>${imageFor(m, index >= 6)}
        </div>
        <div class="identity">
          <h3><button data-action="detail" aria-label="查看 ${esc(m.short)} ${price(m.price)} 万方案详情">${esc(m.short)}</button></h3>
          <span class="kind">${esc(sub)}</span>
        </div>
        ${saveButton(m)}
        <div class="metadata">
          <span class="amount" title="参考价 ${fmt(m.price)} 哈夫币">${icon('coin')}<b>${price(m.price)}</b><small>万</small></span>
          ${m.tag ? `<span class="tag">${esc(m.tag)}</span>` : ''}
          <span class="card-date" title="资料日期">${esc(ref.date.replaceAll('-', '.'))}</span>
        </div>
      </div>
      <div class="card-bottom">
        <button class="code-preview" data-action="detail" title="查看完整码与来源"><span class="prefix">${esc(m.code.slice(0, -21))}</span>${m.id}</button>
        ${copyButton(m)}
      </div>
    </article>`;
  }
  function updateCount() {
    $('savedCount').hidden = !saved.length;
    $('savedCount').textContent = fmt(saved.length);
  }
  function renderPagination(last) {
    const pages = $('pages');
    pages.hidden = last <= 1;
    if (pages.hidden) { pages.replaceChildren(); return; }
    const { page } = state;
    const step = (n, display, label, disabled) => `<button data-page="${n}" aria-label="${label}" ${disabled ? 'disabled' : ''}>${display}</button>`;
    const numbers = new Set([1, last, page, page - 1, page + 1]);
    if (page <= 3) [2, 3, 4].forEach(n => numbers.add(n));
    if (page >= last - 2) [last - 1, last - 2, last - 3].forEach(n => numbers.add(n));
    let prev = 0;
    let html = step(page - 1, icon('right'), '上一页', page === 1);
    for (const n of [...numbers].filter(n => n > 0 && n <= last).sort((a, b) => a - b)) {
      if (n > prev + 1) html += '<span aria-hidden="true">…</span>';
      html += `<button data-page="${n}" ${n === page ? 'aria-current="page"' : ''} aria-label="第 ${n} 页">${n}</button>`;
      prev = n;
    }
    pages.innerHTML = html + step(page + 1, icon('right'), '下一页', page === last);
  }
  function render(resetPage = true) {
    if (resetPage) state.page = 1;
    updateCount();
    for (const el of $$('[data-tab]')) el.setAttribute('aria-pressed', el.dataset.tab === state.tab);
    for (const el of $$('.switcher button')) el.setAttribute('aria-pressed', el.dataset.view === state.view);
    for (const el of $$('[data-category]')) el.setAttribute('aria-pressed', el.dataset.category === state.category);
    $('clearSearch').hidden = !state.query;
    $('shortcut').hidden = !!state.query;
    $('sort').options[0].textContent = { all: '综合排序', saved: '最近收藏', recent: '最近复制' }[state.tab];
    for (const name of ['budget', 'sort']) {
      $(name).value = state[name];
      $(name + 'Text').textContent = $(name).selectedOptions[0].textContent;
    }
    $('budgetLabel').classList.toggle('active', state.budget !== 'all');
    const filtering = state.category !== '全部' || state.budget !== 'all' || state.query !== '';
    $('reset').hidden = !filtering;
    $('clearHistory').hidden = state.tab !== 'recent' || !recent.length;
    $('heading').textContent = state.tab !== 'all' ? tabs[state.tab] : state.query ? '搜索结果' : state.category === '全部' ? tabs.all : state.category + '方案';
    matches = filter();
    const last = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
    state.page = Math.min(last, state.page);
    $('resultCount').textContent = fmt(matches.length);
    $('export').disabled = !matches.length;
    const offset = (state.page - 1) * PAGE_SIZE;
    const cards = $('cards');
    cards.dataset.view = state.view;
    cards.innerHTML = matches.slice(offset, offset + PAGE_SIZE).map(card).join('');
    renderPagination(last);
    $('empty').hidden = !!matches.length;
    if (!matches.length) {
      const emptyCollection = state.tab !== 'all' && !(state.tab === 'saved' ? saved : recent).length;
      const text = !emptyCollection ? ['search', '没有匹配的方案', '试试其他枪名、标签或预算区间。']
        : state.tab === 'saved' ? ['star', '还没有收藏', '点击方案右上角的星标，把常用的改枪码留在这里。']
        : ['clock', '还没有复制记录', '成功复制的最近 50 套方案会保存在当前浏览器。'];
      $('empty').innerHTML = `${icon(text[0])}<h3>${text[1]}</h3><p>${text[2]}</p>
        <button class="secondary" data-action="${emptyCollection ? 'all' : 'reset'}">${emptyCollection ? '浏览全部方案' : '重置筛选'}</button>`;
    }
  }
  function resetFilters() {
    Object.assign(state, { category: '全部', query: '', budget: 'all', sort: 'default' });
    $('query').value = '';
    $('categories').scrollLeft = 0;
    render();
  }
  function tab(name) {
    state.tab = name;
    resetFilters();
    window.scrollTo({ top: 0 });
  }
  function toggleSaved(m) {
    const had = saved.includes(m.id);
    saved = had ? saved.filter(id => id !== m.id) : [m.id, ...saved];
    persist('saved', saved);
    updateCount();
    if (state.tab === 'saved') render(false);
    for (const el of $$(`[data-id="${m.id}"] .save`)) {
      el.setAttribute('aria-pressed', !had);
      const label = had ? '收藏' : '取消收藏';
      el.title = label;
      el.setAttribute('aria-label', `${label} ${m.short} 方案`);
    }
    notify((had ? '已取消收藏' : '已加入我的收藏') + (localEnabled ? '' : '，仅本次打开有效'));
  }
  function hideModal() {
    if (dialog.open) dialog.close();
    if (location.hash.startsWith('#code=')) {
      try { history.replaceState(null, '', location.href.split('#')[0]); }
      catch { location.hash = ''; }
    }
  }
  function showDialog(content) {
    $('toast').hidden = true;
    $('modalStatus').hidden = true;
    $('modalBody').innerHTML = content;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    $('close').focus({ preventScroll: true });
  }
  function detail(m) {
    const refs = m.refs.map(r => `<a class="source-row" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">
      <span>${sourceName(r.url)}${icon('ext')}</span><time>${r.date}</time><span>${fmt(r.price)} 哈夫币</span>
    </a>`).join('');
    const share = location.protocol.startsWith('http') ? `<button class="secondary" data-action="link">${icon('link')}分享链接</button>` : '';
    showDialog(`<div class="detail" data-id="${m.id}">
      <p class="overline">烽火地带 <span>/</span> 方案详情</p>
      <h2 id="modalTitle">${esc(m.name)}</h2>
      <div class="detail-art art">${imageFor(m)}${saveButton(m)}</div>
      <div class="detail-meta">
        <span class="amount">${icon('coin')}<b>${fmt(m.price)}</b><small>哈夫币</small></span>
        ${m.tag ? `<span class="tag">${esc(m.tag)}</span>` : ''}
        <button class="secondary" data-action="same">同款方案${icon('right')}</button>
      </div>
      <label for="fullCode" class="field-label">完整改枪码</label>
      <textarea id="fullCode" readonly rows="2" spellcheck="false">${esc(m.code)}</textarea>
      <div class="dialog-actions">${copyButton(m)}${share}</div>
      <a class="quiet-link match-link" href="${esc(document.querySelector('.builder-link').getAttribute('href'))}#code=${m.id}">在智能改枪中查看和对比 ${icon('right')}</a>
      <h3>来源与参考价</h3>
      <div class="sources">${refs}</div>
      <p class="note">资料日期和价格来自原页面，未在游戏内逐条验证。图示为游戏基础物品，实际方案和花费以导入预览为准。</p>
      <a class="quiet-link" target="_blank" rel="noopener noreferrer" href="https://playerhub.df.qq.com/playerhub/60004/object/${m.item}.png">查看原始游戏图标 ${icon('ext')}</a>
    </div>`);
  }
  function handleHash() {
    if (location.hash === '#saved' || location.hash === '#recent') {
      const target = location.hash.slice(1);
      try { history.replaceState(null, '', location.href.split('#')[0]); }
      catch { /* Navigation still works if the browser cannot rewrite local URLs. */ }
      tab(target);
      return;
    }
    if (!location.hash.startsWith('#code=')) {
      if (dialog.open) hideModal();
      return;
    }
    const m = byId.get(location.hash.slice(6));
    if (m) detail(m);
    else { hideModal(); notify('没有找到这条分享码，可按枪名重新搜索', false); }
  }
  function showDetail(m) {
    try { history.pushState(null, '', '#code=' + m.id); }
    catch { location.hash = 'code=' + m.id; }
    detail(m);
  }
  async function clipboard(value) {
    try { await navigator.clipboard.writeText(value); return true; }
    catch {
      const input = document.createElement('textarea');
      input.value = value;
      input.readOnly = true;
      input.className = 'clip-helper';
      const previous = document.activeElement;
      (dialog.open ? $('modalBody') : document.body).append(input);
      try {
        input.focus({ preventScroll: true });
        input.select();
        input.setSelectionRange(0, input.value.length);
        return document.execCommand('copy');
      } catch { return false; }
      finally { input.remove(); previous?.focus({ preventScroll: true }); }
    }
  }
  async function copyItem(m, el, share = false) {
    const value = share ? location.href.split('#')[0] + '#code=' + m.id : m.code;
    if (!await clipboard(value)) {
      if (!dialog.open) showDetail(m);
      $('fullCode').value = value;
      $('fullCode').previousElementSibling.textContent = share ? '方案链接' : '完整改枪码';
      const field = $('fullCode');
      field.focus(); field.select(); field.setSelectionRange(0, value.length);
      notify('浏览器未允许复制，请手动复制已选中的内容', false);
      return;
    }
    if (share) { notify('分享链接已复制'); return; }
    if ($('fullCode')) {
      $('fullCode').value = m.code;
      $('fullCode').previousElementSibling.textContent = '完整改枪码';
    }
    recent = [m.id, ...recent.filter(id => id !== m.id)].slice(0, 50);
    persist('recent', recent);
    if (state.tab === 'recent') render(false);
    const button = el.isConnected ? el : document.querySelector(`[data-id="${m.id}"] .copy`);
    if (button) {
      clearTimeout(button.resetTimer);
      button.classList.add('copied');
      button.setAttribute('aria-label', '已复制 ' + m.short + ' 完整改枪码');
      button.innerHTML = icon('check') + '<span>已复制</span>';
      button.resetTimer = setTimeout(() => {
        button.classList.remove('copied');
        button.setAttribute('aria-label', `复制改枪码 ${m.short} ${price(m.price)} 万`);
        button.innerHTML = icon('copy') + '<span>复制改枪码</span>';
      }, 1800);
    }
    notify(`已复制 ${m.short} 完整改枪码`);
  }
  function exportCsv() {
    const rows = [['游戏物品', '分类', '标签', '完整改枪码', '参考价（哈夫币）', '资料日期', '来源', '原始链接', '其他出处', '整理日期']];
    for (const m of matches) {
      const ref = m.refs[0];
      rows.push([m.name, m.category, m.tag, m.code, m.price, m.date, sourceName(ref.url), ref.url,
        m.refs.slice(1).map(r => r.url).join(' '), collected]);
    }
    const cell = value => '"' + String(value).replaceAll('"', '""') + '"';
    const data = rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff', data], { type: 'text/csv;charset=utf-8' }));
    link.download = `烽火码库-${tabs[state.tab]}-${matches.length}条-${collected}.csv`;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    notify(`已生成 ${fmt(matches.length)} 条方案的 CSV 文件`);
  }
  function guide() {
    showDialog(`<div class="guide">
      <p class="overline">三角洲行动 <span>/</span> 烽火地带</p>
      <h2 id="modalTitle">如何导入改枪码</h2>
      <ol class="steps">
        <li><strong>复制完整方案</strong><p>在方案卡片上点击「复制改枪码」。剪贴板里会包含枪名、烽火地带和末尾的 21 位代码。</p></li>
        <li><strong>打开游戏内的「改枪台」</strong><p>进入国服烽火地带，选择对应的游戏物品。在「改装」中打开「方案」，选择「方案导入」。</p></li>
        <li><strong>粘贴后查看预览</strong><p>粘贴整串分享码并搜索。确认游戏内预览和实际哈夫币花费，按需保存。</p></li>
      </ol>
      <p class="note">游戏更新可能改变入口或使旧码失效。若导入失败，可核对区服、模式和完整码，或打开方案详情查看其他同款方案。</p>
      <a class="quiet-link" href="https://gl.ali213.net/html/2025-1/1600315.html" target="_blank" rel="noopener noreferrer">查看图文说明 · 游侠网 ${icon('ext')}</a>
    </div>`);
  }
  function sourceInfo() {
    showDialog(`<div class="guide">
      <p class="overline">烽火码库 <span>/</span> ${collected}</p>
      <h2 id="modalTitle">数据来源与说明</h2>
      <p>本站整理《三角洲行动》国服社区公开资料，只收录明确标有「烽火地带」的完整游戏分享码。已按末尾代码去重，未在客户端逐条验证。</p>
      <h3>查阅原始资料</h3>
      <p>点开任意卡片可以查看完整码、资料日期和原始链接。日期取自来源页标注的发布或更新时间。若有多份报价，卡片优先显示日期较新的一份。</p>
      <div class="external-list">
        <a target="_blank" rel="noopener noreferrer" href="https://www.yunmaku.com/loadouts">云码库 ${icon('ext')}</a>
        <a target="_blank" rel="noopener noreferrer" href="https://sjz.u79.cn/weapon/">三角洲行动数据库 ${icon('ext')}</a>
        <a target="_blank" rel="noopener noreferrer" href="https://g.aitags.cn/delta-force-code">三角洲改枪码大全 ${icon('ext')}</a>
      </div>
      <h3>筛选与排序</h3>
      <p>价格单位为哈夫币，按原始数值筛选，区间包含上限。综合排序先展示不同价位的示例，再交替展示各款武器的方案。标签根据来源标题整理。</p>
      <h3>本地记录与版权</h3>
      <p>收藏、显示偏好和最近 50 条复制记录仅保存在当前浏览器，清理网站数据也会清除这些记录。导出可备份当前结果。</p>
      <p class="note">非官方玩家资料站。物品图标来自《三角洲行动》公开游戏图鉴，游戏名称和图标归原权利人所有。封面为原创生成插画。</p>
    </div>`);
  }
  $('total').textContent = fmt(models.length);
  $('gunCount').textContent = fmt(Object.keys(guns).length);
  $('collected').textContent = collected.replaceAll('-', '.') + ' 整理';
  $('categories').innerHTML = categories.map(c => `<button data-category="${c}" aria-pressed="false">${c === '全部' ? icon('grid') : ''}${c}</button>`).join('');
  $('categories').addEventListener('click', event => {
    const button = event.target.closest('[data-category]');
    if (!button) return;
    state.category = button.dataset.category;
    render();
  });
  for (const name of ['budget', 'sort']) $(name).addEventListener('change', () => {
    state[name] = $(name).value;
    render();
  });
  for (const el of $$('[data-tab]')) el.addEventListener('click', () => tab(el.dataset.tab));
  for (const el of $$('.switcher button')) el.addEventListener('click', () => {
    state.view = el.dataset.view;
    persist('view', state.view);
    render(false);
  });
  function search() {
    state.query = $('query').value.trim();
    render();
  }
  $('query').addEventListener('input', search);
  $('clearSearch').addEventListener('click', () => {
    $('query').value = ''; search(); $('query').focus();
  });
  $('searchForm').addEventListener('submit', event => {
    event.preventDefault();
    search();
    $('query').blur();
    $('catalog').scrollIntoView({ block: 'start' });
  });
  $('home').addEventListener('click', e => { e.preventDefault(); tab('all'); });
  $('reset').addEventListener('click', resetFilters);
  $('export').addEventListener('click', exportCsv);
  $('guide').addEventListener('click', guide);
  $('sources').addEventListener('click', sourceInfo);
  $('clearHistory').addEventListener('click', () => showDialog(`<div class="guide">
    <h2 id="modalTitle">清空复制记录？</h2><p>这会清除本浏览器中的 ${recent.length} 条复制记录，已收藏的方案仍会保留。</p>
    <div class="dialog-actions"><button class="secondary" data-action="cancel">取消</button><button class="copy" data-action="confirm">确认清空</button></div>
  </div>`));
  $('close').addEventListener('click', hideModal);
  dialog.addEventListener('cancel', e => { e.preventDefault(); hideModal(); });
  dialog.addEventListener('click', e => { if (e.target === dialog) hideModal(); });
  dialog.addEventListener('close', () => { $('modalBody').replaceChildren(); });
  $('pages').addEventListener('click', e => {
    const button = e.target.closest('button[data-page]');
    if (!button || button.disabled) return;
    state.page = Number(button.dataset.page);
    render(false);
    $('catalog').scrollIntoView({ block: 'start' });
    document.querySelector('#cards h3 button')?.focus({ preventScroll: true });
  });
  document.addEventListener('click', event => {
    const btn = event.target.closest('[data-action]');
    if (!btn) return;
    const m = byId.get(btn.closest('[data-id]')?.dataset.id);
    switch (btn.dataset.action) {
      case 'save': toggleSaved(m); break;
      case 'detail': showDetail(m); break;
      case 'copy': copyItem(m, btn); break;
      case 'link': copyItem(m, btn, true); break;
      case 'reset': resetFilters(); break;
      case 'all': tab('all'); break;
      case 'same':
        hideModal();
        tab('all');
        $('query').value = m.short;
        search();
        break;
      case 'cancel': hideModal(); break;
      case 'confirm':
        recent = []; persist('recent', recent); hideModal(); render(); notify('已清空复制记录'); break;
    }
  });
  document.addEventListener('keydown', e => {
    if (dialog.open || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    if (e.key === '/' && !e.target.matches('input,textarea,select')) {
      e.preventDefault(); $('query').focus(); $('query').select();
    }
  });
  window.addEventListener('hashchange', handleHash);
  window.addEventListener('storage', e => {
    if (e.key === null || e.key.startsWith(localPrefix)) {
      saved = readIds('saved');
      recent = readIds('recent').slice(0, 50);
      render(false);
      if (dialog.open && $('modalBody').querySelector('.detail')) handleHash();
    }
  });
  $('toTop').addEventListener('click', () => window.scrollTo({ top: 0 }));
  window.addEventListener('scroll', () => { $('toTop').hidden = window.scrollY < 700; }, { passive: true });
  render();
  handleHash();
})();
