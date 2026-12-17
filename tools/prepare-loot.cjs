'use strict';
// Usage: node tools/prepare-loot.cjs <directory of public map_*.js snapshots> YYYY-MM-DD
// https://game.gtimg.cn/images/dfm/cp/a20240729directory/js/lib/
// Only this optional data preparation step needs acorn. Never execute downloaded script.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const acorn = require('acorn');
const [, , dir, collected] = process.argv;
assert.ok(dir && /^\d{4}-\d{2}-\d{2}$/.test(collected), '请指定地图数据目录和整理日期 YYYY-MM-DD');

const layouts = [
  ['daba', '零号大坝', 'map_db', ['常规', '机密', '终夜', '永夜']],
  ['cgxg', '长弓溪谷', 'map_yc', ['常规', '常规·坠机', '机密', '机密·坠机', '机密·山火', '机密·坠机+山火']],
  ['htjd', '航天基地', 'map_htjd', ['机密', '机密·断桥', '绝密', '绝密·断桥']],
  ['bks', '巴克什', 'map_bks2', ['常规', '机密', '绝密'], [1, 1, 2]],
  ['cxjy', '潮汐监狱', 'map_cxjy', ['绝密']],
  ['az3', 'AZ3 核电站', 'map_az3', ['常规', '机密', '超临界']]
];
function literal(node) {
  switch (node.type) {
    case 'Literal': return node.value;
    case 'ObjectExpression': return Object.fromEntries(node.properties.map(p => [p.key.name ?? p.key.value, literal(p.value)]));
    case 'ArrayExpression': return node.elements.filter(Boolean).map(literal);
    case 'UnaryExpression': if (node.operator === '-') return -literal(node.argument); break;
    case 'Identifier': return null; // unused references to floor plans etc.
  }
  throw Error('不支持的地图数据类型 ' + node.type);
}

function readMap(key) {
  const file = path.join(dir, 'map_' + (key === 'daba' ? 'article' : key) + '.js');
  const parsed = acorn.parse(fs.readFileSync(file, 'utf8'), { ecmaVersion: 2022 });
  const fields = {};
  for (const statement of parsed.body) {
    if (statement.type !== 'VariableDeclaration') continue;
    for (const { id, init } of statement.declarations) {
      if (/^(?:selectRegion|mapArticle)/.test(id.name) || id.name === key + 'Info') fields[id.name] = literal(init);
    }
  }
  return fields;
}

// Express every map in its own displayed image plane [0, 10000] × [0, 10000].
// The museum has a few display offsets in the official map's main overview.
const museum = [
  new Set([-461305, -460454, -459334, -460257, -459631, -459328.9688, -458885, -459003, -458692]),
  new Set([-458000, -457863, -457854, -457554, -457310, -457776, -457320, -457322, -457830])
];
function project(key, frame, point) {
  if (!point.x || !point.y) return null;
  let x = Number(point.x), y = Number(point.y);
  if (key === 'bks') {
    if (typeof point.y === 'string' && museum[0].has(y)) { x += 700; y -= 200; }
    if (typeof point.y === 'string' && museum[1].has(y)) { x += 900; y += 200; }
    if (point.y === -459085) x += 300;
  }
  let u = (x - frame.centerX) / frame.width;
  let v = (y + frame.centerY) / frame.height;
  if (key === 'cgxg' || frame.rotate === 90) [u, v] = [-v, u];
  if (frame.rotate === -90) [u, v] = [v, -u];
  if (!(Math.abs(u) <= 1 && Math.abs(v) <= 1)) return null;
  return [Math.round(5000 + 5000 * u), Math.round(5000 + 5000 * v)];
}

const names = {
  大变电站: '主变电站', 酒店: '钻石皇后酒店', 雷达站: '哈夫克雷达站', 荒村: '荒废村庄',
  核心反应堆: 'RBMK反应堆', 仿星器研究院: '仿星器研究所', 小电厂: '变电站'
};
const conditions = {
  需要完成局内行动才能开启: '完成行动', 需要使用钥匙卡才能开启: '需钥匙卡', 需要密钥才能开启: '需密钥',
  硬通货任务推进到该区域: '硬通货任务', 出现渔村时: '渔村事件', 出现坠机时: '坠机事件',
  泄露区刷新: '泄漏区', 区域内随机刷新: '区域随机'
};
function condition(point) {
  const tags = new Set();
  if (point.name === '房卡房间') tags.add('需钥匙卡');
  if (point.name === '密码房') tags.add('需密码');
  for (const raw of [point.拾取条件, point.出现条件]) if (raw) tags.add(conditions[raw] || raw);
  if (point.随机) tags.add('随机刷新');
  return [...tags].join(' · ');
}

function index(list, value) {
  const i = list.indexOf(value);
  return i < 0 ? list.push(value) - 1 : i;
}

const kinds = [], rules = [''];
const maps = layouts.map(([key, name, layer, modes, branch]) => {
  const raw = readMap(key), frame = raw[key + 'Info'], suffix = key === 'daba' ? '' : '_' + key;
  const coords = point => project(key, frame, point);
  const landmarks = raw['selectRegion' + suffix].filter(region => !region.points?.length)
    .map(region => [region.name, ...coords(region)]);
  const areas = [], records = new Map(), starts = new Map();
  let invalid = 0, invalidStarts = 0, repeatedStarts = 0;
  modes.forEach((mode, i) => {
    const n = branch ? branch[i] : i + 1;
    const list = raw['mapArticle' + (n === 1 ? '' : n) + suffix];
    for (const point of list) {
      const kind = point.name;
      // Several AZ3 utility markers also have type "revive". Match the actual spawn symbol.
      if (kind === '出生点') {
        assert.ok(point.type === 'revive' && point.icon === 'csd', '请检查出生点类型 ' + name);
        const xy = coords(point);
        if (!xy) { invalidStarts++; continue; }
        const id = xy.join(',');
        if (!starts.has(id)) starts.set(id, [...xy, 0]);
        const entry = starts.get(id);
        if (entry[2] & (1 << i)) repeatedStarts++;
        entry[2] |= (1 << i);
        continue;
      }
      if (point.catalog === 'fish' || /撤离|接取站|^\[|清洗间|辐射区/.test(kind)) continue;
      const xy = coords(point);
      if (!xy) { invalid++; continue; }
      const [x, y] = xy;
      const room = point.sub_name || point.自定义区域 || '';
      let area = names[room] || room;
      if (area === '码头' && key === 'cgxg') area = '蓝港码头';
      if (!area || /^(每局|行动奖励|普通区域|野外)/.test(area) ||
          (key === 'htjd' && /^(西区|东区|中心区)$/.test(area))) {
        const distance = ([, a, b]) => Math.hypot(x - a, y - b);
        const nearest = landmarks.reduce((best, next) => distance(next) < distance(best) ? next : best);
        const prefix = key === 'htjd' && area.endsWith('区') ? area + ' · ' : '';
        area = prefix + nearest[0] + '附近';
      }
      const floor = point.floor == null || point.floor === '' ? -1 : Number(point.floor);
      assert.ok([-1, 0, 1, 2, 3].includes(floor));
      const row = [index(kinds, kind), x, y, index(areas, area), floor, index(rules, condition(point))];
      const id = row.join(',');
      if (!records.has(id)) records.set(id, [...row, 0]);
      records.get(id)[6] |= (1 << i);
    }
  });
  const points = Array.from(records.values()).sort((a, b) => a[0] - b[0] || a[3] - b[3] || a[2] - b[2] || a[1] - b[1]);
  for (const extra of ['巴别塔', '小变电站', '行政楼', '渔村', '阿萨拉营地']) {
    if (!areas.includes(extra) || landmarks.some(([n]) => n === extra)) continue;
    const same = points.filter(p => areas[p[3]] === extra);
    const mean = i => Math.round(same.reduce((s, p) => s + p[i], 0) / same.length);
    landmarks.push([extra, mean(1), mean(2)]);
  }
  const spawns = Array.from(starts.values());
  assert.ok(modes.every((_, i) => spawns.some(row => row[2] & (1 << i))), '缺少出生坐标 ' + name);
  console.log(name, points.length, '个物资标记，跳过无效坐标', invalid, '出生位置', spawns.length,
    '各模式越界记录', invalidStarts, '模式内重复记录', repeatedStarts);
  return { key, name, layer, modes, landmarks, areas, spawns, points };
});
const header = '// 国服官方互动地图公开点位整理。字段说明与再生成方法见 tools/prepare-loot.cjs 和 README。\n';
const data = JSON.stringify({ collected, source: 'https://df.qq.com/cp/a20240729directory/', kinds, rules, maps })
  .replaceAll('},{"key"', '},\n{"key"').replaceAll('],"points":[', '],\n"points":[')
  .replace(/(?:\[[\d,-]+\],){12}/g, '$&\n');
fs.mkdirSync(path.join(__dirname, '../data/loot'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '../data/loot/points.js'), header + 'window.DELTA_LOOT = ' + data + ';\n');
