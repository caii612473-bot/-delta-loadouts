(() => {
  'use strict';
  const { routes: entries } = window.DAM_GUIDE;
  const { maps, gridRef } = window.LootCore;
  const map = maps.find(m => m.key === 'daba');
  const starts = map.spawns.filter(row => row.modes.includes('机密'));
  const routes = starts.map(spawn => {
    const entry = entries.find(e => e.id === spawn.id);
    if (!entry) throw new Error('缺少大坝出生点路线 ' + spawn.id);
    const plans = entry.plans.map(plan => {
      let previous = { x: spawn.x, y: spawn.y };
      const path = [previous];
      const legs = plan.legs.map((leg, index) => {
        const points = [previous];
        for (let i = 0; i < leg.path.length; i += 2) {
          const p = { x: leg.path[i], y: leg.path[i + 1] };
          points.push(p);
          path.push(p);
        }
        previous = points.at(-1);
        return { ...leg, index, points, end: previous, grid: gridRef(previous) };
      });
      return { ...plan, legs, path, goal: legs.at(-1) };
    });
    return { ...entry, spawn, number: spawn.number, grid: gridRef(spawn), plans };
  });
  function parse(hash) {
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const key = params.get('spawn') || params.get('pin') || '';
    const route = routes.find(r => r.number === key.padStart(2, '0') || r.id === key) ||
      routes.find(r => r.number === '05') || routes[0];
    const variant = params.get('plan') === 'alternate' ? 1 : 0;
    const plan = route.plans[variant];
    const step = Number(params.get('step')) - 1;
    let view = params.get('view');
    if (!['spawns', 'entrance'].includes(view)) view = plan.legs[step] ? 'step' : 'route';
    return { route, variant, plan, view, step: view === 'step' ? step : -1 };
  }
  function hash({ route, variant, view, step }) {
    const params = new URLSearchParams({ spawn: route.number });
    if (variant) params.set('plan', 'alternate');
    if (view === 'step') params.set('step', step + 1);
    else if (view !== 'route') params.set('view', view);
    return '#' + params;
  }
  function callout({ route, variant, plan }) {
    const path = [route.name, ...plan.legs.map(leg => leg.title)].join(' → ');
    return `机密大坝 · ${route.number} 号（${route.grid}）· ${variant ? '备选' : '主路线'}\n${path}\n${plan.when}`;
  }
  window.RouteCore = { map, routes, parse, hash, callout };
})();
