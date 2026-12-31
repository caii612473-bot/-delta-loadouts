/* Responsive SVG line chart. Each vertex is a real observation or daily mean. */
window.PriceChart = function PriceChart(format) {
  'use strict';
  const { fmt, rate, sources } = format;
  const M = window.DeltaPrices;
  const graph = document.getElementById('graph'), svg = document.getElementById('plot');
  const tip = document.getElementById('tooltip');
  const colors = ['#ff8145', '#61c6fc'];
  let items, groups, grain, cursor = 0, layout;
  const round = n => Math.round(n * 100) / 100;
  function scale(low, high, compare) {
    // Use uniform tick spacing and keep a constant series in the middle of the plot.
    if (low === high) {
      const padding = compare ? 1 : Math.max(1, Math.abs(high) * .03);
      low -= padding; high += padding;
    }
    const span = high - low, power = 10 ** Math.floor(Math.log10(span / 4));
    let best = null;
    for (const multiple of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12]) {
      const step = multiple * power;
      const min = Math.floor(Math.max(compare || format.allowNegative ? -Infinity : 0, low - span * .03) / step);
      const max = Math.ceil((high + span * .03) / step);
      const n = max - min;
      const score = Math.abs(n - 5) * .25 + (n * step - span) / span;
      if (!best || score < best.score) best = { score, min: min * step, max: max * step, n, step };
    }
    const { min, max, n, step } = best;
    const unit = compare ? 1 : max >= 1e8 ? 1e8 : max >= 1e4 ? 1e4 : 1;
    const suffix = compare ? '%' : unit === 1e8 ? '亿' : unit === 1e4 ? '万' : '';
    const digits = Math.min(12, Math.max(0, 1 - Math.floor(Math.log10(step / unit))));
    const ticks = Array.from({ length: n + 1 }, (_, i) => {
      const value = min + step * i;
      const text = String(Number((value / unit).toFixed(digits))) + suffix;
      return { value, text };
    });
    return { min, max, ticks };
  }
  function lineTime(t) {
    const stamp = M.asText(t);
    return grain === 'day' ? stamp.slice(0, 10) + ' · 日均' : stamp;
  }
  function readout() {
    const first = groups[0][cursor];
    return lineTime(first.t) + '，' + groups.map((series, j) =>
      items[j].name + ' ' + fmt(series[cursor].price) + ' 哈夫币' + (items.length > 1 ? '，' + rate(series[cursor].y) : '')
    ).join('，');
  }
  function paint() {
    if (!groups) return;
    const w = graph.clientWidth, h = graph.clientHeight;
    if (!w || !h) return;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    tip.hidden = true;
    const main = groups[0], count = main.length;
    const comparing = groups.length === 2;
    graph.setAttribute('aria-valuemax', Math.max(count - 1, 0));
    graph.setAttribute('aria-valuenow', cursor);
    graph.setAttribute('aria-valuetext', count ? readout() : '暂无共同报价');
    graph.setAttribute('aria-disabled', !count);
    if (!count) {
      layout = null;
      svg.innerHTML = '<text class="no-chart" x="50%" y="50%" text-anchor="middle">暂无共同报价，请扩大时间范围</text>';
      return;
    }
    let high = -Infinity, low = Infinity;
    for (const curve of groups) for (const p of curve) { high = Math.max(high, p.y); low = Math.min(low, p.y); }
    const { min, max, ticks } = scale(low, high, comparing);
    const compact = w < 510;
    const left = Math.max(compact ? 44 : 55, Math.max(...ticks.map(tick => tick.text.length)) * (compact ? 6 : 7) + 15);
    const right = w - 10, top = 14, bottom = h - 29;
    const start = main[0].t, end = main.at(-1).t, span = end - start;
    const x = t => span === 0 ? (left + right) / 2 : round(left + (t - start) / span * (right - left));
    const y = price => round(bottom - (price - min) / (max - min) * (bottom - top));
    layout = { w, h, left, right, top, bottom, start, end, x, y };
    let html = `<defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff762f" stop-opacity=".3"/><stop offset="1" stop-color="#ff762f" stop-opacity=".017"/></linearGradient></defs>`;
    for (const tick of ticks) {
      const yy = y(tick.value);
      html += `<path class="gridline${(comparing || format.allowNegative) && Math.abs(tick.value) < 1e-8 ? ' zero' : ''}" d="M${left} ${yy}H${right}"/><text x="${left - 10}" y="${yy + 4}" text-anchor="end">${tick.text}</text>`;
    }
    const useTime = span <= M.DAY && grain === 'hour';
    const room = right - left;
    const maxLabels = Math.min(8, Math.max(2, Math.floor(room / (compact ? 63 : 87)) + 1));
    const tickStep = useTime ? M.HOUR : M.DAY;
    // Use evenly spaced whole dates or hours. Never show the same calendar label twice.
    const offset = 8 * M.HOUR;
    const firstTick = Math.ceil((start + offset) / tickStep) * tickStep - offset;
    const n = Math.floor((end - firstTick) / tickStep) + 1;
    const stride = Math.max(1, Math.ceil((n - 1) / (maxLabels - 1)));
    const axis = [];
    if (!span) axis.push(start);
    else for (let t = firstTick; t <= end; t += tickStep * stride) axis.push(t);
    for (const t of axis) {
      const xx = x(t);
      const text = useTime ? M.asText(t).slice(11) : M.asText(t).slice(5, 10).replace('-', '/');
      if (xx > left + 3 && xx < right - 3) html += `<path class="vgrid" d="M${xx} ${top}V${bottom}"/>`;
      html += `<text x="${Math.min(xx, w - 18)}" y="${h - 5}" text-anchor="middle">${text}</text>`;
    }
    groups.forEach((points, j) => {
      const color = colors[j];
      for (const part of M.segments(points, grain === 'day' ? M.DAY : M.HOUR)) {
        const first = part[0], last = part.at(-1);
        const path = 'M' + part.map(p => x(p.t) + ' ' + y(p.y)).join('L');
        if (part.length > 1) {
          if (!comparing) html += `<path d="${path}V${bottom}H${x(first.t)}Z" fill="url(#shade)"/>`;
          html += `<path class="price-curve" stroke="${color}" d="${path}" fill="none" stroke-width="${points.length > 800 ? 1.35 : 2.15}" stroke-linecap="round" stroke-linejoin="round"/>`;
        }
        if (part.length <= 3 || points.length <= 31) {
          for (const p of part) html += `<circle cx="${x(p.t)}" cy="${y(p.y)}" r="2.5" fill="${color}"/>`;
        }
      }
      const last = points.at(-1);
      html += `<circle cx="${x(last.t)}" cy="${y(last.y)}" r="8" fill="${color}" opacity=".2"/><circle cx="${x(last.t)}" cy="${y(last.y)}" r="3.8" fill="${color}" stroke="#171b21" stroke-width="1.25"/>`;
      for (const p of points) {
        if (p.kind === 'manual') html += `<circle class="manual-point" cx="${x(p.t)}" cy="${y(p.y)}" r="4" fill="#f5e195" stroke="#171b21" stroke-width="1.5"/>`;
      }
    });
    svg.innerHTML = html + '<g class="crosshair"></g>';
  }
  function hide() {
    const layer = svg.querySelector('.crosshair');
    if (layer) layer.replaceChildren();
    tip.hidden = true;
  }
  function show(index) {
    if (!layout) return;
    cursor = Math.max(0, Math.min(groups[0].length - 1, index));
    const first = groups[0][cursor], { w, h, top, bottom, x, y } = layout;
    const xx = x(first.t), yy = y(first.y);
    graph.setAttribute('aria-valuenow', cursor);
    graph.setAttribute('aria-valuetext', readout());
    let marks = `<path d="M${xx} ${top}V${bottom}" stroke="#ccd3d8" stroke-opacity=".6" stroke-dasharray="4 4"/>`;
    let label = `<div class="tip-time">${lineTime(first.t)}</div>`;
    groups.forEach((series, j) => {
      const p = series[cursor], color = colors[j];
      marks += `<circle cx="${xx}" cy="${y(p.y)}" r="5" fill="${color}" stroke="#16191d" stroke-width="2"/>`;
      label += `<div class="tip-title"><i style="background:${color}"></i>${items[j].name}<b>${fmt(p.price)}</b></div>`;
      const detail = p.kind === 'day' ? `${p.count} 个报价 · ${fmt(p.low)} – ${fmt(p.high)}` : sources[p.kind];
      label += `<div class="tip-source">${groups.length > 1 ? rate(p.y) + ' · ' : ''}${detail}</div>`;
    });
    svg.querySelector('.crosshair').innerHTML = marks;
    tip.innerHTML = label;
    tip.hidden = false;
    const width = tip.offsetWidth, height = tip.offsetHeight;
    const left = xx + width + 18 < w ? xx + 15 : xx - width - 15;
    const above = yy > h / 2;
    tip.style.left = Math.max(0, Math.min(w - width, left)) + 'px';
    tip.style.top = Math.max(0, Math.min(h - height, above ? yy - height - 16 : yy + 16)) + 'px';
  }
  function locate(event) {
    if (!layout) return;
    const { start, end, left, right } = layout;
    const x = event.clientX - graph.getBoundingClientRect().left;
    show(M.nearest(groups[0], start + (x - left) / (right - left) * (end - start)));
  }
  graph.addEventListener('pointermove', locate);
  graph.addEventListener('pointerdown', locate);
  graph.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') hide(); });
  graph.addEventListener('pointercancel', hide);
  document.addEventListener('pointerdown', event => { if (!graph.contains(event.target)) hide(); });
  graph.addEventListener('blur', hide);
  graph.addEventListener('keydown', event => {
    if (!layout) return;
    if (event.key === 'Escape') { hide(); return; }
    const targets = { ArrowLeft: cursor - 1, ArrowRight: cursor + 1, ArrowUp: cursor + 1, ArrowDown: cursor - 1,
      Home: 0, End: groups[0].length - 1, PageUp: cursor + 10, PageDown: cursor - 10 };
    if (Object.hasOwn(targets, event.key)) { event.preventDefault(); show(targets[event.key]); }
  });
  if (window.ResizeObserver) new ResizeObserver(paint).observe(graph);
  else window.addEventListener('resize', paint);
  return {
    render(selected, curves, resolution) {
      items = selected; groups = curves; grain = resolution;
      cursor = Math.max(0, groups[0].length - 1);
      paint();
    }
  };
};
