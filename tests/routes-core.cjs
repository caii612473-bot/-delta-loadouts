'use strict';
const assert = require('node:assert/strict');
global.window = {};
for (const file of ['data/market/items', 'data/loot/points', 'data/loot/guides', 'data/loot/routes', 'loot-core', 'routes-core']) {
  require('../' + file + '.js');
}
const { map, routes, parse, hash, callout } = window.RouteCore;
const { gridRef } = window.LootCore;
const secret = map.spawns.filter(s => s.modes.includes('机密'));
assert.equal(map.key, 'daba');
assert.equal(secret.length, 14);
assert.deepEqual(routes.map(r => r.spawn), secret);
const goals = new Map();
let steps = 0, cases = 0;
for (const r of routes) {
  assert.equal(r.number, r.spawn.number);
  assert.equal(r.grid, gridRef(r.spawn));
  assert.equal(parse('#pin=' + r.id).route, r);
  assert.equal(parse('#spawn=' + Number(r.number)).route, r);
  assert.notEqual(r.plans[0].via, r.plans[1].via);
  assert.notDeepEqual(r.plans[0].path, r.plans[1].path);
  for (const [variant, plan] of r.plans.entries()) {
    const { goal, legs } = plan;
    assert.equal(goal, legs.at(-1));
    if (goals.has(goal.gate)) assert.deepEqual(goals.get(goal.gate), goal.end, '同一扇门应使用同一落点');
    goals.set(goal.gate, goal.end);
    assert.deepEqual(plan.path[0], { x:r.spawn.x, y:r.spawn.y });
    assert.deepEqual(plan.path.at(-1), goal.end);
    assert.deepEqual(plan.path, [plan.path[0], ...legs.flatMap(l => l.points.slice(1))]);
    for (const [i, leg] of legs.entries()) {
      assert.equal(leg.index, i);
      assert.equal(leg.grid, gridRef(leg.end));
      assert.equal(leg.points.length * 2, leg.path.length + 2);
      assert.equal(leg.points[0], i ? legs[i - 1].end : plan.path[0]);
      assert.equal(leg.points.at(-1), leg.end);
      assert.ok(leg.title.length >= 3 && leg.note.length > 16);
      for (const [n, p] of leg.points.entries()) {
        if (n) assert.notDeepEqual(p, leg.points[n - 1]);
        assert.ok(p.x >= 2200 && p.x <= 8000 && p.y >= 1500 && p.y <= 6650);
      }
      steps++;
    }
    const scenarios = [['route', -1], ['spawns', -1], ['entrance', -1], ...legs.map(l => ['step', l.index])];
    for (const [view, step] of scenarios) {
      const state = { route: r, variant, plan, view, step };
      const link = hash(state);
      assert.deepEqual(parse(link), state);
      assert.ok(!link.includes('step=0'));
      const text = callout(state);
      for (const field of [r.number, r.grid, r.name, ...legs.map(l => l.title), plan.when]) assert.ok(text.includes(field));
      cases++;
    }
  }
}
assert.deepEqual([...goals.keys()].sort(), ['east', 'front', 'west']);
assert.equal(parse('#spawn=05').plan.goal.gate, 'west');
assert.equal(parse('#spawn=05&plan=alternate').plan.goal.gate, 'front');
assert.equal(parse('#spawn=08').plan.legs[0].title, '停车场南墙缺口');
assert.equal(parse('#spawn=11').plan.legs[0].title, '停车场东口');
assert.equal(parse('#spawn=12').plan.legs.filter(l => l.cable).length, 2);
assert.ok(!parse('#spawn=12&plan=alternate').plan.legs.some(l => l.cable));
for (const input of ['', '#spawn=999', '#spawn=constructor', '#plan=toString&step=-2', '#spawn=bad&step=1.2',
  '#view=unknown&step=500', '#spawn=%22%3E%3Csvg%3E', '#pin=other-map&step=Infinity']) {
  assert.equal(hash(parse(input)), '#spawn=05');
}
assert.equal(hash(parse('#spawn=7&step=1&view=entrance')), '#spawn=07&view=entrance');
console.log(`机密大坝 14 个出生点、28 条主备路线、${steps} 段连续路径、3 个入口和 ${cases} 组分享链接往返通过`);
