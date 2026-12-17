(() => {
  'use strict';

  // Optical presets describe this practice range. They are editable, not game constants.
  const optics = [
    ['hip', '腰射', 90], ['dot', '红点', 75], ['x2', '2 倍', 53],
    ['x3', '3 倍', 37], ['x4', '4 倍', 28], ['x6', '6 倍', 19]
  ];
  const limit = 8, minGain = 0.55, maxGain = 1.65;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const round = v => Math.round(v * 1000) / 1000;
  const radians = degrees => degrees * Math.PI / 180;
  function median(values) {
    if (!values.length) return null;
    const data = [...values].sort((a, b) => a - b);
    const i = Math.floor(data.length / 2);
    return data.length % 2 ? data[i] : (data[i - 1] + data[i]) / 2;
  }

  // All motion, target positions and hit radii use angles. Changing monitor size
  // changes the projection, never the number of mouse counts for a full turn.
  function distance360(config) {
    return config.cm > 0 ? config.cm * 360 / config.turn : null;
  }
  // Keep the original test baseline immutable when calibrating a saved report.
  // In particular, old uncalibrated runs used the range preset, not the user's
  // game slider. Filling in cm later must not change how fast that test ran.
  function testDistance(config) {
    return distance360(config) || 32 / Math.tan(radians(config.fov / 2)) / (config.presetScale ?? 1);
  }
  function gameSetting(config, factor, reference = config) {
    if (config.input !== 'mouse' || !Number.isFinite(factor) || factor <= 0 ||
        !Number.isFinite(reference.base) || reference.base <= 0) return null;
    const target = testDistance(config) / factor;
    const measured = distance360(reference);
    // Without measured game travel, only the percentage change is transferable.
    const value = reference.base * (measured ? measured / target : factor);
    if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(target) || target <= 0) return null;
    return { value, target, measured, base:reference.base };
  }
  function settingName(scope) {
    if (scope === 'hip') return '鼠标灵敏度（腰射）';
    if (scope === 'dot') return '红点 / 1 倍开镜灵敏度';
    return optics.find(o=>o[0]===scope)[1]+'开镜灵敏度';
  }
  function angularGain(config, factor, width) {
    if (config.input === 'drag') return radians(config.fov) * 1.05 * factor / width;
    const unitsPerCm = config.unitsPerCm || config.dpi / 2.54;
    const cm = testDistance(config);
    return 2 * Math.PI * factor / (cm * unitsPerCm);
  }
  function view(width, height, fov) {
    const halfX = radians(fov) / 2;
    const focal = width / 2 / Math.tan(halfX);
    return { width, height, focal, halfX, halfY: Math.atan(height / (2 * focal)) };
  }
  function targets(count, frame, pattern, random = Math.random) {
    const { halfX, halfY, focal, width, height } = frame;
    const size = pattern === 'fine' ? 0.026 : pattern === 'wide' ? 0.044 : 0.036;
    const radius = Math.atan(Math.max(9, Math.min(width, height) * size) / focal);
    const list = [];
    // Mirror each exercise and shuffle its order. Each side gets the same distribution
    // of distances, even on the shortest test. Leave room for the HUD.
    const min = pattern === 'fine' ? 0.19 : pattern === 'wide' ? 0.57 : 0.28;
    const max = pattern === 'fine' ? 0.43 : pattern === 'wide' ? 0.84 : 0.79;
    for (let i = 0; i < count / 2; i++) {
      const fraction = (i + random()) * 2 / count;
      const x = Math.max(3 * radius, halfX * (min + (max - min) * fraction));
      const y = (random() * 2 - 1) * Math.min(halfY * 0.52, halfX * 0.29);
      list.push({ x, y, radius }, { x: -x, y: -y, radius });
    }
    for (let i = list.length - 1; i>0; --i) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  function follow(sec, frame) {
    const x = Math.min(frame.halfX * 0.54, frame.halfY * 1.2);
    return {
      x: x * Math.sin(sec * 2.7), y: Math.min(frame.halfX, frame.halfY) * 0.28 * Math.sin(sec * 4.1),
      radius: Math.atan(Math.max(11, Math.min(frame.width, frame.height) * 0.048) / frame.focal)
    };
  }

  // Resolve the first deliberate flick, before a slower correction hides its sign.
  // A pause or a real reversal terminates the initial stroke. Jitter and clicks
  // without motion cannot vote for a higher setting.
  function evaluate(target, path, elapsed, expired = false) {
    const { x, y, radius } = target, distance = Math.hypot(x, y);
    let peak = 0, first = null, last = null, peakPoint, turn = 0, travel = 0;
    let extreme = 0, direction = 1;
    const dead = Math.max(radius * 0.30, distance * 0.022);
    for (const p of path) {
      const projected = (x * p.x + y * p.y) / distance;
      const side = (x * p.y - y * p.x) / distance;
      const point = { projected, side, t: p.t };
      if (last) {
        if (!first && peak > distance * 0.17 && p.t - last.t >= 76) first = last;
        travel += Math.hypot(projected - last.projected, side - last.side);
      } else travel += Math.hypot(projected, side);
      if (projected > peak) { peak = projected; peakPoint = point; }
      if (!first && peak > distance * 0.17 && peak - projected > dead) first = peakPoint;
      if ((projected - extreme) * direction > 0) extreme = projected;
      if ((extreme - projected) * direction > dead) {
        if (peak > distance * 0.17) turn++;
        direction *= -1;
        extreme = projected;
      }
      last = point;
    }
    first ||= last;
    const error = first ? (first.projected - distance) / distance : null;
    const tolerance = clamp(0.8 * radius / distance, 0.04, 0.13);
    const valid = !!first && !expired && first.projected >= distance * 0.17 &&
      Math.abs(first.side) <= Math.max(radius * 2, distance * 0.30) && travel < distance * 6;
    const hitTest = p => Math.hypot(p.projected - distance, p.side) <= radius;
    const corrected = !!first && !!last && first !== last &&
      Math.hypot(first.projected - last.projected, first.side - last.side) > dead;
    return {
      side: Math.sign(x || y), hit: !expired && !!last && hitTest(last), valid, expired,
      firstHit: valid && hitTest(first), error: valid ? clamp(error, -1, 2) : null,
      bias: !valid ? null : error < -tolerance ? -1 : error > tolerance ? 1 : 0,
      time: Math.round(elapsed), corrections: Math.max(turn, corrected ? 1 : 0),
      firstTime: valid ? Math.round(first.t) : null
    };
  }

  function summarize(shots, gain, tracking = null) {
    const count = shots.length;
    const valid = shots.filter(s => s.valid), n = valid.length;
    const hits = shots.filter(s => s.hit).length, direct = valid.filter(s => s.firstHit).length;
    const under = valid.filter(s => s.bias === -1).length, over = valid.filter(s => s.bias === 1).length;
    const errors = valid.map(s => s.error);
    const center = median(errors), abs = median(errors.map(Math.abs));
    const bias = side => {
      const part = valid.filter(s => s.side === side);
      return part.length >= Math.max(2, count * 0.25) ?
        part.reduce((sum, s) => sum + s.bias, 0) / part.length : null;
    };
    const left = bias(-1), right = bias(1);
    const usable = n >= count * 0.7 && left != null && right != null;
    const balanced = usable && Math.max(Math.abs(left), Math.abs(right)) <= 0.4;
    const accurate = balanced && hits >= count * 0.80 && direct >= count * 0.55 &&
      n >= count * 0.8 && n - under - over >= n * 0.60 && Math.abs(center) <= 0.055 && abs <= 0.10;
    const time = median(shots.filter(s => !s.expired && s.valid).map(s => s.time));
    const corrections = valid.reduce((total, s) => total + s.corrections, 0);
    const drift = usable && Math.abs(over - under) >= n * 0.30 && Math.max(over, under) >= n * 0.50;
    let direction = !drift || accurate ? 0 :
      left <= -0.15 && right <= -0.15 && center < -0.035 ? 1 :
      left >= 0.15 && right >= 0.15 && center > 0.035 ? -1 : 0;
    // Close targets have a large angular tolerance. A repeatable small offset can
    // lie inside the ring but just outside the verification band. Require agreement
    // on both sides and take a smaller step than for a clear miss.
    let fine = false;
    if (usable && !accurate && !direction && Math.abs(center) >= 0.04) {
      const sign = Math.sign(center);
      const consistent = side => {
        const part = valid.filter(s => s.side === side);
        return part.filter(s => s.error * sign > 0.025).length >= part.length * 0.7;
      };
      if (consistent(-1) && consistent(1)) { direction = -sign; fine = true; }
    }
    // Prioritize accuracy and first landings. Faster misses never win a round.
    const quality = 46 * hits / count + 32 * direct / count +
      14 * Math.max(0, 1 - (abs ?? 1) / 0.35) + 8 * Math.max(0, 1 - (time ?? 2000) / 2000) * hits / count;
    const score = tracking === null ? quality : quality * 0.9 + tracking * 10;
    return {
      gain, count, valid: n, hits, direct, under, over, time, tracking,
      expired: shots.filter(s => s.expired).length, center, abs, corrections,
      usable, accurate, direction, fine, score: round(score)
    };
  }
  function best(rounds) {
    const eligible = rounds.filter(r => r.usable);
    if (!eligible.length) return null;
    return eligible.reduce((best, r) => Number(r.accurate) > Number(best.accurate) ||
      (r.accurate === best.accurate && r.score > best.score) ? r : best);
  }
  // Keep each setting fixed for a full round. A sign change brackets the preferred
  // setting. Only recommend tested gains, never the as-yet untested next step.
  function decide(rounds) {
    const r = rounds.at(-1), prev = rounds.at(-2);
    const result = (reason, next = r.gain, stable = false) =>
      ({ reason, next, stable, last: rounds.length >= limit });
    if (r.accurate && prev?.accurate && prev.gain === r.gain &&
        Math.abs(r.score - prev.score) <= 12 && Math.abs(r.time - prev.time) <= Math.max(170, prev.time * 0.35)) {
      return result('stable', r.gain, true);
    }
    if (rounds.length >= limit) return result('limit');
    if (!r.usable) return result('sample');
    if (r.accurate) return result('verify');
    if (!r.direction) {
      const high = best(rounds);
      if (high && high.gain !== r.gain && high.score > r.score + 12) return result('return', high.gain);
      return result('mixed');
    }
    const other = rounds.slice(0, -1).reverse().find(p => p.direction === -r.direction &&
      (p.gain - r.gain) * r.direction > 0);
    const error = Math.abs(r.center);
    const step = r.fine ? 0.02 : error >= 0.15 ? 0.10 : error >= 0.075 ? 0.05 : 0.025;
    const amount = Math.min(step * r.gain, other ? Math.abs(other.gain - r.gain) / 2 : Infinity);
    if (amount < 0.004) return result('fine', best(rounds).gain);
    const next = round(clamp(r.gain + r.direction * amount, minGain, maxGain));
    if (r.gain === next) return result('bound');
    return result(r.direction === 1 ? 'up' : 'down', next);
  }
  function fineTune(gain, direction) {
    return round(clamp(gain * (1 + Math.sign(direction) * 0.02), minGain, maxGain));
  }
  window.SensitivityCore = { optics, limit, minGain, maxGain, clamp, median, radians, fineTune,
    distance360, testDistance, gameSetting, settingName, angularGain, view, targets, follow, evaluate, summarize, best, decide };
})();
