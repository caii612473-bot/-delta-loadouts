(() => {
  'use strict';
  const { routes, map } = window.RouteCore;
  const get = id => document.getElementById(id);
  const fmt = n => Math.round(n * 10) / 10;
  const point = ([x, y]) => fmt(x) + ',' + fmt(y);
  const position = (node, x, y) => {
    node.style.left = Math.round(x) + 'px';
    node.style.top = Math.round(y) + 'px';
  };
  const areas = [
    ...map.landmarks.filter(l => !l.area.startsWith('行政')),
    { area: '工地', x: 4660, y: 2310 }, { area: '西楼', x: 5225, y: 2400 },
    { area: '东楼', x: 5570, y: 2660 }, { area: '停车场', x: 6160, y: 2830 },
    { area: '圆塔', x: 4650, y: 3110 }, { area: '野外营地', x: 5940, y: 4950 }
  ];

  // Place arrowheads at even screen distances, including on winding parts of the path.
  function arrows(points) {
    let length = 0;
    const segments = [];
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i - 1], dx = points[i][0] - x, dy = points[i][1] - y;
      const size = Math.hypot(dx, dy);
      if (size) segments.push({ x, y, dx, dy, size, start: length, end: length + size });
      length += size;
    }
    if (length < 50) return '';
    const count = Math.ceil((length - 48) / 95);
    let result = '';
    for (let i = 0; i < count; i++) {
      const d = 22 + (length - 44) * (i + 0.5) / count;
      const s = segments.find(part => part.end >= d), t = (d - s.start) / s.size;
      result += `<path class="direction" d="M-4 -4 1 0-4 4" transform="translate(${point([s.x + s.dx * t, s.y + s.dy * t])}) rotate(${fmt(Math.atan2(s.dy, s.dx) * 180 / Math.PI)})"/>`;
    }
    return result;
  }

  class RouteMap extends window.LootMap {
    constructor() {
      super();
      this.map = map;
      this.layer = 'map_db';
      const network = new Set();
      for (const route of routes) for (const plan of route.plans) for (const leg of plan.legs) {
        if (!leg.cable) network.add('M' + leg.points.map(p => point([p.x, p.y])).join('L'));
      }
      get('network').innerHTML = `<path d="${[...network].join('')}"/>`;
    }
    show(state) {
      this.state = state;
      this.floor = state.view === 'entrance' || state.step === state.plan.goal.index;
      get('scene').classList.toggle('overview', state.view === 'spawns');
      this.measure();
      this.fit();
    }
    resize() {
      if (!this.state) return;
      if (this.interacted) { super.resize(); return; }
      this.measure();
      this.fit();
    }
    frame(points, cap = Infinity, overview = false) {
      const xs = points.map(p => p.x), ys = points.map(p => p.y);
      const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
      // Allow room for the top toolbar, the zoom buttons on the right and labels below.
      const narrow = this.w < 480;
      const compact = narrow && overview;
      const scale = Math.max(.02, Math.min(cap, (this.w - (compact ? 52 : narrow ? 96 : 154)) / Math.max(1, right - left),
        (this.h - (narrow ? 126 : 158)) / Math.max(1, bottom - top)));
      return { x: (left + right) / 2 + (compact ? 0 : 16) / scale, y: (top + bottom) / 2 - (compact ? 0 : 12) / scale, scale };
    }
    measure() {
      this.w = this.viewport.clientWidth;
      this.h = this.viewport.clientHeight;
      this.center = this.frame(routes.map(r => r.spawn), Infinity, true);
      this.minScale = this.center.scale;
      this.maxScale = 1.6;
    }
    fit() {
      const { view, step, plan } = this.state;
      this.interacted = false;
      if (view === 'spawns') this.view = { ...this.center };
      else if (view === 'entrance') {
        const scale = Math.min(1.1, Math.max(.58, Math.min(this.w, this.h) / 475));
        this.view = { ...plan.goal.end, scale };
      } else if (view === 'step') this.view = this.frame(plan.legs[step].points, 1.06);
      else this.view = this.frame(plan.path, .62);
      this.schedule();
    }
    // Zooming all the way out should keep the overview until explicitly reset.
    zoom(factor, x, y) {
      if (this.view.scale * factor > this.minScale) { super.zoom(factor, x, y); return; }
      this.interacted = true;
      this.view = { ...this.center };
      this.schedule();
    }
    tilePath(z, i, j) {
      // Floor tiles are 512px each at level 5, aligned with the 16×16 outdoor level 4.
      if (this.floor && z === 4 && i >= 7 && i <= 10 && j >= 3 && j <= 5) return `daba_1f/5_${i}_${j}.jpg`;
      return super.tilePath(z, i, j);
    }
    tileStatus() {
      super.tileStatus();
      const status = get('layerStatus');
      const loaded = [...this.tiles].filter(([, img]) => img.naturalWidth);
      if (!loaded.length && status.textContent !== '读取底图') status.textContent = this.online ? '示意底图' : '离线示意图';
      if (status.textContent === '部分网格') status.textContent = '部分示意图';
      if (status.textContent === '在线底图' && loaded.some(([key]) => key.startsWith('daba_1f/'))) status.textContent = '行政楼 · 一层';
    }
    drawGrid() {
      const [x, y] = this.project({ x: 0, y: 0 });
      get('geography').setAttribute('transform', `translate(${x} ${y}) scale(${this.view.scale})`);
    }
    drawMarkers() {
      const { route, plan, view, step } = this.state;
      const overview = view === 'spawns';
      const active = view === 'entrance' ? plan.goal.index : step;
      const marks = document.createDocumentFragment(), labels = document.createDocumentFragment();
      const strokes = [], lineSamples = [];
      const ordered = [...plan.legs].sort((a, b) => Number(a.index === active) - Number(b.index === active));
      for (const leg of ordered) {
        const coords = leg.points.map(p => this.project(p));
        const dim = active >= 0 && leg.index !== active;
        const d = 'M' + coords.map(point).join('L');
        strokes.push(`<g class="trail${dim ? ' dim' : ''}${leg.cable ? ' cable' : ''}"><path class="edge" d="${d}"/><path class="trace" d="${d}"/>${dim || overview ? '' : arrows(coords)}</g>`);
        for (let i = 1; i < coords.length; i++) {
          const [x, y] = coords[i - 1], dx = coords[i][0] - x, dy = coords[i][1] - y;
          const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 10));
          for (let k = 0; k <= n; k++) lineSamples.push([x + dx * k / n, y + dy * k / n]);
        }
      }

      // Reserve the space occupied by controls, then fit numbered markers before names.
      const occupied = [];
      const room = (x, y, a, b) => x >= a + 3 && y >= b + 3 && x + a <= this.w - 3 && y + b <= this.h - 3 &&
        !occupied.some(p => Math.abs(x - p.x) < a + p.a + 3 && Math.abs(y - p.y) < b + p.b + 3);
      const reserve = (x, y, a, b) => occupied.push({ x, y, a, b });
      for (const id of ['views', 'layerStatus']) {
        const el = get(id);
        reserve(el.offsetLeft + el.offsetWidth / 2, el.offsetTop + el.offsetHeight / 2, el.offsetWidth / 2, el.offsetHeight / 2);
      }
      reserve(this.w - 24, 24, 18, 23);
      if (overview && this.w < 480) reserve(this.w - 75, this.h - 27, 72, 21);
      else reserve(this.w - 24, this.h / 2, 23, 75);
      const pending = [];
      const pin = (p, cls, key, html, name, caption, radius, pressed) => {
        const [px, py] = this.project(p);
        if (px < 0 || px > this.w || py < 0 || py > this.h) return;
        let x = px, y = py;
        // Leave the doorway itself visible on the floor plan.
        if (this.floor && key === 'entrance') {
          if (plan.goal.gate === 'west') x += 46;
          else y -= 46;
        }
        if (!room(x, y, radius, radius)) {
          // Closely spaced starts on small screens get a short leader to the true location.
          const offsets = [[0,-1],[0,1],[-1,0],[1,0],[-.8,-.8],[.8,.8],[-.8,.8],[.8,-.8]];
          const spot = [14, 24, 35, 48].flatMap(d => offsets.map(([dx, dy]) => [px + d * dx, py + d * dy]))
            .find(([u, v]) => room(u, v, radius, radius));
          if (!spot) return;
          [x, y] = spot;
        }
        if (x !== px || y !== py) {
          strokes.push(`<path class="leader" d="M${point([px, py])}L${point([x, y])}"/><circle class="anchor" cx="${px}" cy="${py}" r="3"/>`);
        }
        const button = document.createElement('button');
        button.className = 'waypoint ' + cls;
        button.dataset.key = key;
        button.innerHTML = html;
        button.setAttribute('aria-label', name);
        button.title = name;
        if (pressed) button.setAttribute('aria-current', 'true');
        position(button, x, y);
        marks.append(button);
        reserve(x, y, radius, radius);
        if (caption) pending.push({ x, y, radius, caption, cls });
      };
      const start = r => pin(r.spawn, 'start-pin', 'spawn-' + r.number, r.number, r.number + ' 号 · ' + r.name,
        overview ? r.short : r.name, overview && this.w < 480 ? 14 : 16, r === route);
      if (overview) routes.forEach(start);
      const end = plan.goal;
      pin(end.end, 'door-pin', 'entrance', '<svg class="ic" aria-hidden="true"><use href="#i-flag"/></svg>',
        '放大入口 · ' + end.title, end.title, 16, this.floor);
      if (!overview) {
        start(route);
        for (const leg of ordered.reverse()) {
          if (leg.gate) continue;
          pin(leg.end, 'leg-pin', 'step-' + leg.index, leg.index + 1, '第 ' + (leg.index + 1) + ' 步 · ' + leg.title,
            leg.title, 13, leg.index === step);
        }
      }
      function label(text, cls, x, y) {
        const el = document.createElement('span');
        el.textContent = text;
        el.className = cls;
        position(el, x, y);
        labels.append(el);
      }
      for (const { x, y, radius, caption, cls } of pending) {
        const a = caption.length * 6.6 + 7, dx = radius + a + 6, dy = radius + 17;
        const choices = [[x, y - dy], [x, y + dy], [x + dx, y], [x - dx, y],
          [x + a, y - dy], [x - a, y - dy], [x + a, y + dy], [x - a, y + dy]];
        const spot = choices.find(([u, v]) => room(u, v, a, 12) &&
          !lineSamples.some(([lx, ly]) => Math.abs(u - lx) < a + 4 && Math.abs(v - ly) < 17));
        if (!spot) continue;
        label(caption, 'mark-label ' + cls, ...spot);
        reserve(...spot, a, 12);
      }
      for (const area of areas) {
        const [x, y] = this.project(area), a = area.area.length * 7 + 5;
        if (!room(x, y, a, 10) || lineSamples.some(([lx, ly]) => Math.abs(x - lx) < a && Math.abs(y - ly) < 15)) continue;
        label(area.area, 'area-name', x, y);
        reserve(x, y, a, 10);
      }
      const focus = document.activeElement?.dataset.key;
      get('lines').innerHTML = strokes.join('');
      get('markers').replaceChildren(marks);
      get('labels').replaceChildren(labels);
      if (focus) (get('markers').querySelector('button[data-key="' + focus + '"]') || this.viewport).focus({ preventScroll: true });
    }
  }
  window.RouteMap = RouteMap;
})();
