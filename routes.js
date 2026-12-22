(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const icon = name => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const core = window.RouteCore;
  const map = new window.RouteMap();
  const lootPath = $('lootJump').getAttribute('href');
  let state;
  let toastTimer;

  $('spawnList').innerHTML = core.routes.map(r =>
    `<button data-spawn="${r.number}" aria-label="${r.number} ${r.short}，${r.name}，${r.grid}" title="${r.name} · ${r.grid}"><b>${r.number}</b><span>${r.short}</span></button>`
  ).join('');

  function render(next) {
    const { route, plan, view, variant, step } = next;
    const change = state?.plan !== plan;
    const focus = view === 'entrance' ? plan.goal.index : step;
    state = next;
    const hash = core.hash(state);
    if (location.hash !== hash) {
      try { history.replaceState(null, '', hash); } catch { /* Some browsers restrict file URL changes. */ }
    }
    if (change) {
      document.title = `${route.number} ${route.name} → ${plan.goal.title} · 机密大坝攻楼路线 · 烽火码库`;
      document.body.classList.toggle('alt', !!variant);
      for (const button of $('spawnList').children) button.setAttribute('aria-pressed', button.dataset.spawn === route.number);
      $('mapTitle').innerHTML = `<b>${route.number}</b><span>${route.name}</span>${icon('arrow')}<strong>${plan.goal.title}</strong>`;
      $('lootJump').href = lootPath + '#' + new URLSearchParams({
        map: 'daba', mode: '机密', layers: 'both', list: 'spawns', pin: route.id
      });
      $('lootJump').title = '在物资图查看 ' + route.number + ' 号出生点附近';
      for (const button of $('plans').children) {
        const index = Number(button.dataset.variant);
        button.setAttribute('aria-pressed', index === variant);
        button.querySelector('strong').textContent = route.plans[index].via;
        button.querySelector('small').textContent = ' · ' + route.plans[index].goal.title;
        button.title = route.plans[index].via + ' → ' + route.plans[index].goal.title;
      }
      $('advice').textContent = plan.when;
      $('pathKey').textContent = variant ? '备选路线' : '主路线';
      $('cableKey').hidden = !plan.legs.some(leg => leg.cable);
      $('stepCount').textContent = `${route.pace} · ${route.grid} 出发`;
      $('directions').innerHTML = plan.legs.map((leg, i) => `<li>
        <button data-leg="${i}">
          <span class="leg-number">${i + 1}</span>
          <span class="leg-title">${leg.title} <small>${leg.grid}</small>${leg.gate ? icon('flag') : icon('right')}</span>
          <span class="leg-note">${leg.note}</span>
        </button>
      </li>`).join('');
    }
    for (const button of $('directions').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', Number(button.dataset.leg) === focus);
    }
    for (const button of $('views').children) button.setAttribute('aria-pressed', button.dataset.view === view);
    $('mapHint').textContent = view === 'spawns' ? '点绿色编号选出生点' : view === 'entrance' ? '旗标为门口示意' : '点编号看分段';
    $('mapKey').hidden = focus !== -1;
    $('stepNav').hidden = focus === -1;
    $('startSteps').innerHTML = focus === -1 ? '逐步查看' + icon('right') : '返回全程' + icon('fit');
    if (focus !== -1) {
      const leg = plan.legs[focus];
      $('segment').innerHTML = `<strong>${focus + 1} / ${plan.legs.length}　${leg.title} · ${leg.grid}</strong><span>${leg.note}</span>`;
      $('prevStep').disabled = focus === 0;
      $('nextStep').disabled = focus === plan.goal.index;
    }
    map.show(state);
  }
  function onMap(view, step = -1, bringIntoView = false) {
    render({ ...state, view, step });
    if (bringIntoView) {
      const chart = document.querySelector('.route-chart');
      const bounds = chart.getBoundingClientRect();
      if (bounds.top < 0 || bounds.bottom > window.innerHeight) chart.scrollIntoView({ block: 'start' });
    }
  }
  function selectSpawn(number) {
    render(core.parse('#spawn=' + number));
  }
  $('spawnList').onclick = e => {
    const button = e.target.closest('button');
    if (button) selectSpawn(button.dataset.spawn);
  };
  $('plans').onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    const variant = Number(button.dataset.variant);
    render({ ...state, variant, plan: state.route.plans[variant], view: 'route', step: -1 });
  };
  $('pickStart').onclick = () => onMap('spawns', -1, true);
  $('views').onclick = e => {
    const button = e.target.closest('button');
    if (button) onMap(button.dataset.view);
  };
  $('markers').onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    const [kind, key] = button.dataset.key.split('-');
    if (kind === 'spawn') {
      if (state.view === 'spawns') selectSpawn(key);
      else onMap('spawns');
    } else if (kind === 'entrance') onMap('entrance');
    else onMap('step', Number(key));
  };
  $('directions').onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    const index = Number(button.dataset.leg);
    if (state.step === index) onMap('route', -1, true);
    else onMap('step', index, true);
  };
  $('startSteps').onclick = () => {
    if ($('stepNav').hidden) onMap('step', 0, true);
    else onMap('route', -1, true);
  };
  $('prevStep').onclick = () => onMap('step', (state.view === 'entrance' ? state.plan.goal.index : state.step) - 1);
  $('nextStep').onclick = () => onMap('step', state.step + 1);
  $('sources').innerHTML = window.DAM_GUIDE.sources.map(([label, url]) =>
    `<a href="${url}" target="_blank" rel="noopener noreferrer">${label} ${icon('ext')}</a>`).join('');
  $('checked').dateTime = $('checked').textContent = window.DAM_GUIDE.checked;
  $('help').onclick = $('references').onclick = () => $('guide').showModal();
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.querySelector('.close').onclick = () => dialog.close();
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  }
  async function copy(text, message) {
    clearTimeout(toastTimer);
    $('toast').hidden = true;
    try {
      await navigator.clipboard.writeText(text);
      $('toast').textContent = message;
      $('toast').hidden = false;
      toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2100);
    } catch {
      $('fullCode').value = text;
      if (!$('copyDialog').open) $('copyDialog').showModal();
      $('fullCode').focus();
      $('fullCode').select();
    }
  }
  $('copy').onclick = () => copy(core.callout(state), '已复制路线和进楼提示');
  $('share').onclick = () => {
    const path = location.protocol === 'file:' ? 'https://caii612473-bot.github.io/-delta-loadouts/routes.html' :
      location.origin + location.pathname;
    copy(path + core.hash(state), '已复制当前路线链接');
  };
  document.querySelector('.skip').onclick = e => {
    e.preventDefault();
    $('spawnList').querySelector('[aria-pressed=true]').focus();
  };
  function restore() { render(core.parse(location.hash)); }
  window.addEventListener('hashchange', restore);
  restore();
})();
