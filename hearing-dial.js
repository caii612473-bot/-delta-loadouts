/* Compass geometry is independent of the sound being played. Only a preview,
 * the user's selection, or a submitted answer may change a highlighted sector. */
globalThis.HearingDial = function HearingDial(onChoose) {
  'use strict';
  const $ = id => document.getElementById(id);
  const C = globalThis.HearingCore;
  const keys = ['W', 'E', 'D', 'C', 'X', 'Z', 'A', 'Q'];
  const pos = (angle, r) => {
    const a = angle * Math.PI / 180;
    return [220 + Math.sin(a) * r, 220 - Math.cos(a) * r].map(n => +n.toFixed(2));
  };
  function wedge(angle, span, inner, outer) {
    const a = angle - span / 2, b = angle + span / 2;
    return `M${pos(a, inner)} L${pos(a, outer)} A${outer} ${outer} 0 0 1 ${pos(b, outer)} L${pos(b, inner)} A${inner} ${inner} 0 0 0 ${pos(a, inner)}Z`;
  }
  function guides() {
    let marks = '';
    for (let i = 0; i < 144; i++) {
      const a = i * 2.5, main = i % 18 === 0;
      marks += `<path class="${main ? 'major' : i % 3 ? 'minor' : 'middle'}" d="M${pos(a, 196)} L${pos(a, main ? 215 : i % 3 ? 200 : 205)}"/>`;
      if (main) marks += `<path class="axis" d="M${pos(a, 77)} L${pos(a, 189)}"/>`;
    }
    $('guides').innerHTML = `<circle r="211" cx="220" cy="220" class="outer-guide"/>
      <circle r="192" cx="220" cy="220"/><circle r="86" cx="220" cy="220" class="guide-dot"/>
      <circle r="78" cx="220" cy="220" class="center-guide"/>${marks}`;
  }
  let rendered = '';
  function draw(settings) {
    const withDir = C.usesDir(settings), sides = settings.sides;
    const id = withDir ? 'compass' + sides : C.usesDist(settings) ? 'range' : 'identity';
    if (rendered === id) return;
    rendered = id;
    $('dial').dataset.layout = id;
    $('directionButtons').hidden = !withDir;
    let paths = '', buttons = '';
    if (withDir) {
      for (const dir of C.choices(sides)) {
        const a = dir * 45, angle = 360 / sides;
        const [x, y] = pos(a, 140);
        paths += `<g data-sector="${dir}"><path class="slice" d="${wedge(a, angle - 1.5, 90, 188)}"/>
          <path class="rim" d="${wedge(a, angle - 3, 184.5, 188)}"/>
          <path class="chevron" d="M${pos(a - 2.4, 170)} L${pos(a, 176)} L${pos(a + 2.4, 170)}"/></g>`;
        buttons += `<button class="azimuth" data-dir="${dir}" aria-label="${C.directions[dir]}" aria-pressed="false" aria-keyshortcuts="${keys[dir]}" style="left:${x / 4.4}%;top:${y / 4.4}%"><span>${C.directions[dir]}</span><kbd>${keys[dir]}</kbd></button>`;
      }
    } else if (id === 'identity') {
      // A neutral dial in identity-only practice. Its decoration never follows
      // the sound level or footfall times of the question.
      paths = '<circle class="echo-ring" cx="220" cy="220" r="118"/><circle class="echo-ring" cx="220" cy="220" r="166"/>';
      for (let i = 0; i < 144; i++) {
        const angle = i * 2.5, size = 3 + 9 * Math.cos(i * Math.PI / 12) ** 4 + 4 * Math.sin(i * Math.PI / 3) ** 2;
        paths += `<path class="echo-bar" d="M${pos(angle, 142 - size)} L${pos(angle, 142 + size)}"/>`;
      }
      paths += '<text class="fixed-position" x="220" y="331" text-anchor="middle">正前 · 中距</text>';
    } else {
      for (let i = 0; i < 3; i++) {
        paths += `<circle cx="220" cy="220" r="${100 + i * 35}" data-band="${i}" class="distance-band"/>
          <text x="220" y="${326 + i * 35}" class="band-label" text-anchor="middle">${C.distances[i]}</text>`;
      }
    }
    $('sectors').innerHTML = paths;
    $('directionButtons').innerHTML = buttons;
  }
  function applyState(nodes, value, picked, correct, label) {
    const state = correct === value ? 'right' : value !== picked ? '' : correct == null ? 'picked' : 'wrong';
    for (const node of nodes) {
      node.dataset.state = state;
      if (node.tagName === 'BUTTON') {
        node.setAttribute('aria-pressed', value === picked);
        const key = node.querySelector('kbd').textContent;
        node.setAttribute('aria-keyshortcuts', key);
        node.setAttribute('aria-label', label + ' ' + key + (state === 'right' ? '，正确答案' : state === 'wrong' ? '，选错' : ''));
      }
    }
  }
  function update(settings, selected, solution = null) {
    draw(settings);
    for (const button of $('directionButtons').children) {
      const i = +button.dataset.dir;
      button.disabled = !!solution;
      applyState([button, $('sectors').querySelector(`[data-sector="${i}"]`)], i, selected.dir, solution?.dir, C.directions[i]);
    }
    $('distanceButtons').hidden = !C.usesDist(settings);
    for (const button of $('distanceButtons').children) {
      const i = +button.dataset.distance;
      const band = $('sectors').querySelector(`[data-band="${i}"]`);
      button.disabled = !!solution;
      applyState(band ? [button, band] : [button], i, selected.distance, solution?.distance, C.distances[i]);
    }
    $('actorRow').hidden = !C.usesActor(settings);
    for (const button of $('actorButtons').children) {
      const actor = button.dataset.actor;
      button.disabled = !!solution;
      applyState([button], actor, selected.actor, solution?.actor, C.actors[actor] + '脚步');
    }
    $('dial').classList.toggle('locked', !!solution);
  }
  for (const button of $('actorButtons').children) {
    button.onclick = () => onChoose('actor', button.dataset.actor);
  }
  function locate(target) {
    const node = target.closest('[data-dir],[data-sector],[data-band],[data-distance]');
    if (!node) return null;
    const { dir, sector, band, distance } = node.dataset;
    return dir != null || sector != null ? ['dir', Number(dir ?? sector)] : ['distance', Number(band ?? distance)];
  }
  for (const parent of [$('dial'), $('distanceButtons')]) {
    parent.addEventListener('click', e => {
      const choice = locate(e.target);
      if (choice && !$('dial').classList.contains('locked')) onChoose(...choice);
    });
    parent.addEventListener('pointerover', e => {
      const choice = locate(e.target);
      if (choice && e.pointerType !== 'touch') {
        const prop = choice[0] === 'dir' ? 'sector' : 'band';
        $('sectors').querySelector(`[data-${prop}="${choice[1]}"]`)?.classList.add('over');
      }
    });
    parent.addEventListener('pointerout', () => {
      $('sectors').querySelectorAll('.over').forEach(p => p.classList.remove('over'));
    });
  }

  // Decorative, synthetic elevation contours. No real terrain or game map.
  function terrain() {
    const canvas = $('map'), ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = 900, h = 720, pitch = 5;
    canvas.width = w * 1.5; canvas.height = h * 1.5;
    ctx.scale(1.5, 1.5);
    const height = (x, y) =>
      Math.cos(x * .0097 + Math.sin(y * .023) * .25) * 30 + Math.sin(.018 * y + .003 * x) * 20 +
      Math.sin(.011 * x + .012 * y) * 30 + Math.cos(.023 * x - .017 * y) * 7 +
      Math.cos(.048 * x + .042 * y) * 1.8 + Math.sin(.068 * x - .013 * y) * 1.3 +
      Math.cos(.092 * y + .025 * x) * .85 + Math.sin(.16 * x + .11 * y) * .28;
    ctx.lineWidth = 1; ctx.strokeStyle = '#9db5c9';
    ctx.beginPath();
    let prev = [];
    for (let y = 0; y <= h; y += pitch) {
      const now = [];
      for (let x = 0; x <= w; x += pitch) {
        const i = now.length;
        now.push(height(x, y));
        if (!i || !y) continue;
        const corners = [now[i], now[i - 1], prev[i - 1], prev[i]];
        const low = Math.min(...corners), high = Math.max(...corners);
        const level = Math.ceil(low / 6) * 6;
        if (level > high) continue;
        const pts = [[x, y], [x - pitch, y], [x - pitch, y - pitch], [x, y - pitch]];
        let n = 0;
        for (let j = 0; j < 4; j++) {
          const k = (j + 1) % 4;
          if ((corners[j] < level) === (corners[k] < level)) continue;
          const t = (level - corners[j]) / (corners[k] - corners[j]);
          const px = pts[j][0] + t * (pts[k][0] - pts[j][0]);
          const py = pts[j][1] + t * (pts[k][1] - pts[j][1]);
          if (n++ % 2) ctx.lineTo(px, py); else ctx.moveTo(px, py);
        }
      }
      prev = now;
    }
    ctx.stroke();
  }
  guides(); terrain();
  return { update, keys };
};
