(() => {
  'use strict';
  const core = window.LootCore;
  const get = id => document.getElementById(id);
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const imageBase = 'https://game.gtimg.cn/images/dfm/cp/a20240729directory/img/';
  const element = (type, cls, text = '') => {
    const el = document.createElement(type);
    el.className = cls;
    el.textContent = text;
    return el;
  };
  function place(el, x, y) {
    el.style.left = Math.round(x) + 'px';
    el.style.top = Math.round(y) + 'px';
  }

  // Align to the 0–10000 plane from prepare-loot. Tile images remain on the publisher's site.
  class LootMap {
    constructor(select, group) {
      this.viewport = get('viewport');
      this.tiles = new Map();
      this.select = select;
      this.group = group;
      this.online = location.protocol === 'https:' || location.protocol === 'http:';
      this.useArt = this.online;
      this.view = { x: 5000, y: 5000, scale: 0.1 };
      this.pending = 0;
      this.bind();
      this.observer = new ResizeObserver(() => this.resize());
      this.observer.observe(this.viewport);
    }
    resize() {
      if (!this.map) return;
      const factor = this.view.scale / this.minScale;
      this.measure();
      if (factor <= 1.02) this.fit();
      else { this.view.scale = this.minScale * factor; this.schedule(); }
    }
    measure() {
      this.w = this.viewport.clientWidth;
      this.h = this.viewport.clientHeight;
      const bounds = [...this.map.points, ...this.spawns, ...this.events];
      const x = bounds.map(p => p.x), y = bounds.map(p => p.y);
      const left = Math.min(...x), right = Math.max(...x), top = Math.min(...y), bottom = Math.max(...y);
      this.center = { x: (left + right) / 2, y: (top + bottom) / 2 };
      const compact = (this.spawns.length || this.events.length) && this.w < 550;
      const padding = compact ? 68 : this.w < 550 ? 100 : 122;
      this.minScale = Math.max(0.028, Math.min((this.w - padding) / (right - left),
        (this.h - (compact ? 78 : 100)) / (bottom - top)));
      this.center.x += (compact ? 8 : this.w < 550 ? 17 : 13) / this.minScale;
      this.maxScale = 2;
    }
    set(map, mode, rows, tips, selected, spawns = [], preserve = false, events = []) {
      const stay = preserve && map === this.map && (selected || this.interacted) && this.view.scale > this.minScale * 1.02;
      this.map = map;
      this.mode = mode;
      this.layer = core.layerFor(map, mode);
      this.tips = tips;
      this.rows = rows.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
      this.spawns = spawns;
      this.events = events.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
      this.selected = selected;
      if (!stay) this.interacted = false;
      get('mapTitle').textContent = map.name + (mode ? ' · ' + mode : '');
      get('mapSource').href = window.DELTA_LOOT.source + '?map=' + map.key;
      this.measure();
      if (stay) { this.schedule(); return; }
      this.fit();
      if (selected) this.jump(selected);
      else if (!spawns.length && !this.events.length && !tips && this.rows.length && this.rows.length < map.points.length) this.fitRows(this.rows);
    }
    fit() {
      this.interacted = false;
      this.view = { ...this.center, scale: this.minScale };
      this.schedule();
    }
    reset() {
      // Close the detail panel so the full map is usable, including bottom-row spawns.
      if (this.selected) this.select(null);
      this.fit();
    }
    fitRows(rows, limit = 0.45) {
      const xs = rows.map(p => p.x), ys = rows.map(p => p.y);
      const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
      const scale = Math.min((this.w - 98) / Math.max(1, right - left),
        (this.h - 116) / Math.max(1, bottom - top), limit);
      this.view = { x: (left + right) / 2 + 17 / scale, y: (top + bottom) / 2, scale: Math.max(this.minScale, scale) };
      this.schedule();
    }
    jump(row) {
      this.selected = row;
      if (Number.isFinite(row?.x)) {
        const scale = row.spawn || row.event ? Math.max(this.view.scale, this.minScale * 2.3, 0.18) :
          this.tips ? Math.max(this.minScale * 1.55, 0.17) : Math.max(this.view.scale, 0.54);
        const offset = row.event ? Math.min(this.h * 0.23, 100) : Math.min(this.h * 0.15, 76);
        this.view = { x: row.x, y: row.y + offset / scale, scale };
      }
      this.schedule();
    }
    project({ x, y }) {
      return [(x - this.view.x) * this.view.scale + this.w / 2, (y - this.view.y) * this.view.scale + this.h / 2];
    }
    // Reuse the same projection, zoom and offline grid for player submissions.
    pickPoint(map, mode, done) {
      const { map: original, mode: originalMode, rows, tips, selected, spawns, events, view, interacted } = this;
      const scene = get('scene'), dialog = get('pickDialog');
      get('pickHint').textContent = '点击地图选点，回车可选中心';
      dialog.prepend(scene);
      dialog.showModal();
      this.set(map, mode, [], false, null);
      this.viewport.focus({ preventScroll: true });
      let picked;
      this.pick = (left, top) => {
        const x = Math.round(this.view.x + (left - this.w / 2) / this.view.scale);
        const y = Math.round(this.view.y + (top - this.h / 2) / this.view.scale);
        if (Math.min(x, y) < 0 || Math.max(x, y) > 10000) {
          get('pickHint').textContent = '超出地图边界，请在网格内选点';
          return;
        }
        picked = { x, y };
        dialog.close();
      };
      dialog.onclose = () => {
        this.pick = null;
        get('legend').before(scene);
        this.set(original, originalMode, rows, tips, selected, spawns, false, events);
        this.interacted = interacted;
        this.view = view;
        this.schedule();
        done(picked);
      };
    }
    zoom(factor, x = this.w / 2, y = this.h / 2) {
      this.interacted = true;
      const v = this.view, scale = clamp(v.scale * factor, this.minScale, this.maxScale);
      v.x += (x - this.w / 2) * (1 / v.scale - 1 / scale);
      v.y += (y - this.h / 2) * (1 / v.scale - 1 / scale);
      v.scale = scale;
      if (scale === this.minScale) this.reset();
      else this.schedule();
    }
    schedule() {
      if (!this.pending) this.pending = requestAnimationFrame(() => { this.pending = 0; this.draw(); });
    }
    draw() {
      if (!this.map || !this.w || !this.h) return;
      const v = this.view;
      v.scale = clamp(v.scale, this.minScale, this.maxScale);
      // The overview can be wider than a map. Keep its playable section in reach.
      for (const axis of ['x', 'y']) {
        const reach = (1 - this.minScale / v.scale) * 6000;
        v[axis] = clamp(v[axis], Math.max(0, this.center[axis] - reach), Math.min(10000, this.center[axis] + reach));
      }
      this.drawTiles();
      this.drawGrid();
      this.drawMarkers();
      get('zoomIn').disabled = v.scale >= this.maxScale;
      get('zoomOut').disabled = v.scale <= this.minScale;
    }
    tileStatus() {
      const tiles = [...this.tiles.values()];
      const ok = tiles.filter(img => img.naturalWidth > 0).length;
      const failed = tiles.some(img => img.dataset.failed);
      const loading = tiles.some(img => !img.complete);
      get('layerStatus').textContent = this.useArt && ok ? failed ? '部分网格' : '在线底图' :
        this.useArt && loading ? '读取底图' : this.online ? '坐标网格' : '离线网格';
      get('scene').classList.toggle('has-map', !!ok);
    }
    tilePath(z, i, j) {
      return `${this.layer}/${z}_${i}_${j}.jpg`;
    }
    drawTiles() {
      const large = 10000 * this.view.scale;
      const z = clamp(Math.ceil(Math.log2(large / 256)), 2, 4);
      const columns = 2 ** z, edge = large / columns;
      const [x0, y0] = this.project({ x: 0, y: 0 });
      const wanted = new Set();
      if (this.useArt) {
        const firstX = Math.max(0, Math.floor(-x0 / edge)), firstY = Math.max(0, Math.floor(-y0 / edge));
        const lastX = Math.min(columns - 1, Math.floor((this.w - x0) / edge));
        const lastY = Math.min(columns - 1, Math.floor((this.h - y0) / edge));
        for (let i = firstX; i <= lastX; i++) for (let j = firstY; j <= lastY; j++) {
          const path = this.tilePath(z, i, j);
          wanted.add(path);
          let img = this.tiles.get(path);
          if (!img) {
            img = new Image();
            img.alt = '';
            img.draggable = false;
            img.referrerPolicy = 'no-referrer';
            img.onload = () => this.tileStatus();
            img.onerror = () => { img.dataset.failed = '1'; img.hidden = true; this.tileStatus(); };
            this.tiles.set(path, img);
            get('tiles').append(img);
            img.src = imageBase + path;
          }
          place(img, x0 + i * edge, y0 + j * edge);
          img.width = img.height = Math.ceil(edge) + 1;
        }
      }
      for (const [path, img] of this.tiles) {
        if (!wanted.has(path)) { img.remove(); this.tiles.delete(path); }
      }
      this.tileStatus();
    }
    drawGrid() {
      const grid = get('terrain'), step = this.view.scale * 500;
      const [x, y] = this.project({ x: 0, y: 0 });
      grid.style.backgroundPosition = `${x}px ${y}px`;
      grid.style.backgroundSize = `${step}px ${step}px`;
      const labels = document.createDocumentFragment();
      for (let i = 0; i < 20; i++) {
        const left = x + step * (i + 0.5), top = y + step * (i + 0.5);
        if (left > 10 && left < this.w - 10) {
          const col = element('span', 'grid-ref', String.fromCharCode(65 + i));
          place(col, left, this.h - 11); labels.append(col);
        }
        if (top > 24 && top < this.h - 16) {
          const row = element('span', 'grid-ref', String(i + 1));
          place(row, 12, top); labels.append(row);
        }
      }
      grid.replaceChildren(labels);
    }

    // Screen-space grouping keeps dense buildings selectable even on a narrow phone.
    clusters() {
      // Make room for the independent green numbers at overview zoom.
      const crowded = this.events.length && this.spawns.length && this.w < 380;
      const extra = (this.spawns.length || this.events.length) && this.view.scale < 0.2 ? (crowded ? 21 : this.w < 500 ? 10 : 7) : 0;
      const clusters = [], radius = (this.w < 500 ? 47 : 57) + extra - Math.min(16, this.view.scale * 17);
      for (const row of this.rows) {
        const [x, y] = this.project(row);
        if (x < -10 || x > this.w + 10 || y < -10 || y > this.h + 10) continue;
        const hit = this.tips ? clusters.find(g => g.first.area === row.area) :
          clusters.find(g => (x - g.x) ** 2 + (y - g.y) ** 2 < radius ** 2);
        if (!hit) clusters.push({ first: row, rows: [row], x, y });
        else {
          hit.rows.push(row);
          hit.x += (x - hit.x) / hit.rows.length;
          hit.y += (y - hit.y) / hit.rows.length;
        }
      }
      // Averaging a growing cluster can move its centre on top of another marker.
      if (!this.tips) {
        for (let i = 0; i < clusters.length; i++) {
          const a = clusters[i];
          for (let j = i + 1; j < clusters.length; j++) {
            const b = clusters[j];
            const gap = (this.w < 500 ? 36 : 42) - (a.rows.length === 1 && b.rows.length === 1 ? 6 : 0);
            if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 >= gap ** 2) continue;
            const weight = b.rows.length / (b.rows.length + a.rows.length);
            a.x += weight * (b.x - a.x);
            a.y += weight * (b.y - a.y);
            a.rows.push(...b.rows);
            clusters.splice(j, 1);
            j = i;
          }
        }
      }
      return clusters;
    }
    expand(cluster) {
      const rows = cluster.rows;
      if (rows.length === 1) { this.select(rows[0]); return; }
      if (this.tips || this.view.scale >= this.maxScale * 0.98 ||
          rows.every(r => r.x === rows[0].x && r.y === rows[0].y)) {
        this.group(rows, this.tips ? rows[0].area : '相邻点位');
        return;
      }
      const old = this.view.scale;
      this.interacted = true;
      this.fitRows(rows, Math.min(this.maxScale, old * 2.6));
    }
    drawLayer(rows, name, badgeAt) {
      const fragment = document.createDocumentFragment();
      const size = this.w < 500 ? 14 : 15;
      const now = Date.now();
      for (const row of rows) {
        const [px, py] = this.project(row);
        if (px < 0 || px > this.w || py < 0 || py > this.h) continue;
        const chosen = row === this.selected;
        const urgent = row.event && window.LootEvents.urgent(row.event, now);
        const [x, y] = badgeAt(px, py, size, name + '-leader' + (urgent ? ' urgent' : ''));
        const pin = element('button', name + '-pin' + (urgent ? ' urgent' : ''), row.item?.mark || row.number);
        pin.title = [row.kind, row.position || row.area, '网格 ' + core.gridRef(row), row.item?.method,
          row.item?.evidence, urgent ? '即将结束' : ''].filter(Boolean).join(' · ');
        pin.setAttribute('aria-label', pin.title);
        pin.setAttribute('aria-pressed', String(chosen));
        pin.dataset.first = row.id;
        pin.onclick = () => this.select(row);
        place(pin, x, y);
        fragment.append(pin);
      }
      get(name + 'Markers').replaceChildren(fragment);
    }
    drawMarkers() {
      const active = document.activeElement?.dataset?.first;
      const fragment = document.createDocumentFragment(), labels = document.createDocumentFragment();
      const clusters = this.clusters().sort((a, b) => b.rows.length - a.rows.length);
      const blocked = [
        { x: this.w - 30, y: 84, half: 25, height: 87 },
        { x: 81, y: 21, half: 81, height: 20 },
        { x: this.w - 54, y: this.h - 10, half: 54, height: 12 }
      ];
      const fits = (x, y, half, height) => !blocked.some(o => Math.abs(x - o.x) < o.half + half + 3 &&
        Math.abs(y - o.y) < o.height + height + 3);
      // Keep each spawn and event individually clickable, then fit the movable counts.
      const badgeAt = (px, py, size, style) => {
        const free = (x, y) => x > size && x < this.w - size && y > size && y < this.h - size &&
          fits(x, y, size, size);
        let x = px, y = py;
        if (!free(x, y)) {
          const reach = this.events.length && this.w < 380 ? Math.max(150, this.h * 0.65) : 150;
          outer: for (let r = 5; r <= reach; r += 5) {
            const steps = Math.ceil(2 * Math.PI * r / 5);
            for (let i = 0; i < steps; i++) {
              const a = 2 * Math.PI * i / steps;
              const left = px + r * Math.sin(a), top = py - r * Math.cos(a);
              if (!free(left, top)) continue;
              x = left; y = top; break outer;
            }
          }
        }
        const length = Math.hypot(x - px, y - py);
        if (length > size) {
          const line = element('i', style);
          place(line, px, py);
          line.style.width = length + 'px';
          line.style.transform = 'rotate(' + Math.atan2(y - py, x - px) + 'rad)';
          labels.append(line);
        }
        blocked.push({ x, y, half: size, height: size });
        return [x, y];
      };
      this.drawLayer(this.events, 'event', badgeAt);
      this.drawLayer(this.spawns, 'spawn', badgeAt);
      const chooseY = (x, y, half, height, shifts) => shifts.map(offset => y + offset).find(top =>
        top >= height + 2 && top <= this.h - height - 2 && fits(x, top, half, height));
      // Try both axes. Several named areas share a narrow column on AZ3 and the prison.
      const freeLabel = (x, y, half) => {
        let best = null, distance = Infinity;
        for (let left = half + 5; left <= this.w - half - 4; left += 4) {
          for (let top = 20; top <= this.h - 22; top += 4) {
            const d = (left - x) ** 2 + (top - y) ** 2;
            if (d >= distance || !fits(left, top, half, 16)) continue;
            best = [left, top];
            distance = d;
          }
        }
        return best;
      };
      for (const group of clusters) {
        const { first, rows } = group;
        const chosen = this.selected && rows.includes(this.selected);
        const pin = element('button', this.tips ? 'loot-pin area-pin' : rows.length > 1 ? 'loot-pin cluster' : 'loot-pin single');
        let { x, y } = group;
        if (chosen) {
          [x, y] = this.project(this.selected);
          pin.classList.add('chosen');
          pin.setAttribute('aria-pressed', 'true');
        }
        if (this.tips) {
          pin.textContent = first.area;
          pin.append(element('b', '', String(rows.length)));
          pin.title = first.area + ' ' + rows.length + ' 条物资线索';
          const half = first.area.length * (this.w < 490 ? 6 : 6.5) + 22;
          const free = freeLabel(x, y, half);
          if (!free) continue;
          [x, y] = free;
          if (Math.abs(y - group.y) > 10 || Math.abs(x - group.x) > 10) {
            const line = element('i', 'area-leader');
            place(line, group.x, group.y);
            line.style.width = Math.hypot(y - group.y, x - group.x) + 'px';
            line.style.transform = 'rotate(' + Math.atan2(y - group.y, x - group.x) + 'rad)';
            labels.append(line);
          }
          blocked.push({ x, y, half, height: 16 });
        } else {
          pin.dataset.category = first.category;
          if (rows.length === 1) {
            pin.title = first.area + ' · ' + first.kind + (first.floor === -1 ? '' : ' · ' + core.floorName(first.floor));
            pin.append(element('i', 'point-dot'));
          } else {
            pin.textContent = String(rows.length);
            pin.title = '展开 ' + rows.length + ' 个相邻点位';
            pin.classList.toggle('dense', rows.length >= 15);
          }
          const size = rows.length < 15 ? 16 : (this.w < 500 ? 17 : 19);
          if (this.spawns.length || this.events.length) [x, y] = badgeAt(x, y, size, 'loot-leader');
          else blocked.push({ x, y, half: size, height: size });
        }
        pin.setAttribute('aria-label', pin.title);
        pin.dataset.first = first.id;
        place(pin, x, y);
        pin.onclick = () => this.expand(group);
        fragment.append(pin);
      }
      const occupied = new Set(this.tips ? this.rows.map(r => r.area) : []);
      for (const landmark of this.map.landmarks) {
        if (occupied.has(landmark.area)) continue;
        const [x, y] = this.project(landmark), half = landmark.area.length * 6.6 + 4;
        if (x < half || x > this.w - half || y < 0 || y > this.h) continue;
        const top = chooseY(x, y, half, 9, [0, -28, 28, -44, 44]);
        if (top === undefined) continue;
        const name = element('span', 'landmark', landmark.area);
        place(name, x, top); labels.append(name);
        blocked.push({ x, y: top, half, height: 10 });
      }
      get('landmarks').replaceChildren(labels);
      get('markers').replaceChildren(fragment);
      if (active) {
        const replacement = this.viewport.querySelector('[data-first="' + active + '"]');
        (replacement || this.viewport).focus({ preventScroll: true });
      }
    }
    bind() {
      get('fit').onclick = () => this.reset();
      get('zoomIn').onclick = () => this.zoom(1.65);
      get('zoomOut').onclick = () => this.zoom(1 / 1.65);
      get('toggleTiles').hidden = !this.online;
      get('toggleTiles').onclick = () => {
        this.useArt = !this.useArt;
        get('toggleTiles').setAttribute('aria-pressed', this.useArt);
        this.schedule();
      };
      const box = this.viewport;
      box.addEventListener('keydown', e => {
        if (e.target !== box) return;
        const delta = 68 / this.view.scale;
        if (e.key === 'Enter' && this.pick) {
          e.preventDefault();
          this.pick(this.w / 2, this.h / 2);
          return;
        }
        switch (e.key) {
          case 'ArrowLeft': this.view.x -= delta; break;
          case 'ArrowRight': this.view.x += delta; break;
          case 'ArrowUp': this.view.y -= delta; break;
          case 'ArrowDown': this.view.y += delta; break;
          case 'Home': this.reset(); break;
          case '+': case '=': this.zoom(1.65); break;
          case '-': this.zoom(1 / 1.65); break;
          default: return;
        }
        e.preventDefault();
        if (e.key.startsWith('Arrow')) this.interacted = true;
        this.schedule();
      });
      box.addEventListener('wheel', e => {
        if (e.ctrlKey || e.metaKey || (e.deltaY > 0 && this.view.scale <= this.minScale)) return;
        e.preventDefault();
        const rect = box.getBoundingClientRect();
        this.zoom(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - rect.left, e.clientY - rect.top);
      }, { passive: false });
      const pointers = new Map();
      let start, drag = false;
      const geometry = () => {
        const [a, b = a] = pointers.values();
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
      };
      const record = e => {
        const rect = box.getBoundingClientRect();
        pointers.set(e.pointerId, { x: e.clientX - rect.left, y: e.clientY - rect.top });
      };
      box.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        record(e);
        drag = pointers.size > 1; start = geometry();
      });
      box.addEventListener('pointermove', e => {
        if (!pointers.has(e.pointerId)) return;
        record(e);
        const next = geometry(), dx = next.x - start.x, dy = next.y - start.y;
        if (!drag && Math.hypot(dx, dy) < 5) return;
        drag = true;
        this.interacted = true;
        box.setPointerCapture(e.pointerId);
        box.classList.add('dragging');
        this.view.x -= dx / this.view.scale;
        this.view.y -= dy / this.view.scale;
        if (next.distance && start.distance) this.zoom(next.distance / start.distance, next.x, next.y);
        start = next;
        this.schedule();
      });
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) box.addEventListener(name, e => {
        pointers.delete(e.pointerId);
        if (pointers.size) start = geometry();
        else box.classList.remove('dragging');
      });
      box.addEventListener('click', e => {
        if (drag && e.detail) { e.stopPropagation(); e.preventDefault(); }
        else if (this.pick) {
          const rect = box.getBoundingClientRect();
          this.pick(e.clientX - rect.left, e.clientY - rect.top);
        }
        drag = false;
      }, true);
    }
  }
  window.LootMap = LootMap;
})();
