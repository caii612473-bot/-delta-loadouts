(() => {
  'use strict';
  const raw = window.DELTA_LOOT;
  const guide = window.LOOT_GUIDES;
  const categories = {
    贵重: '保险箱 小保险箱 高级旅行箱 航空储物箱 高级储物箱 金币堆',
    电子: '服务器 电脑机箱 电脑 电脑包',
    医疗: '医疗物资堆 军用医疗包 药品保温箱',
    军需: '大武器箱 武器箱 弹药箱 野外物资箱',
    日用: '一件衣服 登山包 鸟窝 手提箱 抽屉柜 旅行包 藏匿物 收纳盒 工具柜 快递箱 储物柜 垃圾桶 搅拌车 马桶',
    房间: '房卡房间 密码房',
    特殊: '三角蚌 密钥 哈夫克返回舱 核燃料背包 工业金属储物箱 燃料储罐 应急仓 反应堆基座 仿星控制柱 污水净化器 托卡马克面板 辐射废料箱 屏蔽箱 放射性储物箱 防护服 废料桶 乏燃料堆体'
  };
  const kindList = Object.values(categories).join(' ').split(' ');
  const kindAliases = {
    保险箱: '大保险箱 大保险柜 保险柜 大保险 大保 大箱', 小保险箱: '小保险柜 小保', 服务器: '机柜', 航空储物箱: '航空箱',
    医疗物资堆: '医疗堆 药堆', 军用医疗包: '医药包 急救包', 一件衣服: '衣物 白衣 服装',
    电脑机箱: '主机', 钥匙卡: '房卡', 房卡房间: '刷卡房 钥匙房 卡房', 三角蚌: '贝壳 河蚌 蚌壳',
    大武器箱: '大绿箱', 藏匿物: '井盖 藏匿点', 搅拌车: '水泥车', 抽屉柜: '抽屉', 密码房: '密码门', 鸟窝: '鸟巢'
  };
  const mapAliases = {
    daba: '大坝 零号大坝 0号大坝 daba', cgxg: '长弓 溪谷 长弓溪谷 cgxg', htjd: '航天 航天城 航天基地 htjd',
    bks: '巴克什 巴克 bks', cxjy: '潮汐 监狱 潮汐监狱 cxjy', az3: 'AZ3 核电站 az3核电站 核电厂'
  };
  const regionAliases = {
    行政楼: '行政辖区 东楼 西楼', 行政辖区: '行政楼', 主变电站: '大变电站', 变电站: '电站',
    哈夫克雷达站: '雷达', 阿米亚小镇: '阿米娅小镇 酒镇', 蓝港码头: '码头', 蓝汀旅馆: '蓝天旅馆',
    钻石皇后酒店: '皇后酒店', 皇家博物馆: '博物馆', 中控区: '中控室 中控楼', 中控室: '中控区 中控楼',
    离心机室: '离心室', 医疗实验区: '医疗区', 电梯井: '三监', 行政区: '办公区 典狱长区',
    仿星器研究所: '仿星器研究院', RBMK反应堆: '核心反应堆 核心区', 废水堆放区: '废水堆场'
  };
  const regions = {
    东楼经理室: '行政楼', 西楼医务室: '行政楼', 西楼监控室: '行政楼', 西楼调控房: '行政楼',
    水泥厂办公室: '水泥厂', 水泥厂宿舍201: '水泥厂', 变电站技术室: '主变电站', 变电站宿舍: '小变电站',
    军营保管室: '军营', 中心贵宾室: '游客中心', 售票办公室: '游客中心', 行政辖区: '行政楼', 中控室: '中控区'
  };
  const phase = { 需钥匙卡: /卡/, 需密钥: /密钥/, 需密码: /密码/, 随机刷新: /随机/, 行动或事件: /行动|事件|任务|山火|部长|泄漏/, 未标条件: /^$/ };
  const normal = text => String(text ?? '').normalize('NFKC').toLowerCase().replace(/[\s“”‘’'"·/，,。.、_-]+/g, '');
  const fields = (...parts) => parts.filter(Boolean).map(normal).join(' ');
  function zoneName(area) {
    const region = area.split(' · ').at(-1).replace(/附近$/, '');
    return regions[region] || region;
  }
  function zoneText(area) {
    const zone = zoneName(area);
    return fields(area, zone, regionAliases[zone], regionAliases[area]);
  }
  function hash(value) {
    let h = 2166136261;
    for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
  }
  const floorName = f => f === -1 ? '楼层未标' : f === 0 ? '地下 1 层' : f + ' 层';
  const itemList = window.DELTA_MARKET.items.map(({ id, name, group, aliases }) => ({ id, name, group, aliases }));
  const byName = new Map(itemList.map(item => [item.name, item]));
  for (const name of new Set(guide.tips.flatMap(t => t.names))) {
    if (byName.has(name)) continue;
    const item = { name, group: '其他线索' };
    byName.set(name, item);
    itemList.push(item);
  }
  function familyOf(item) {
    if (item.name === '钥匙卡') return '钥匙卡';
    if (['ECMO', '复苏呼吸机'].includes(item.name)) return '医疗';
    if (item.group === '材料') return item.name === '咖啡' ? '补给' : '物料';
    if (item.group === '消耗品') return /维修/.test(item.name) ? '装备' : '医疗';
    if (item.group === '珍藏') return '工艺';
    return item.group;
  }
  const specific = {
    海洋之泪: ['三角蚌', '保险箱'], 非洲之心: ['保险箱', '小保险箱', '鸟窝'],
    显卡: ['电脑机箱', '电脑', '服务器'], CPU: ['电脑机箱', '服务器'],
    曼德尔超算单元: ['电脑', '航空储物箱'], 量子存储: ['电脑', '服务器'],
    强化碳纤维板: ['大武器箱', '高级储物箱'], 等离子切割机: ['工具柜', '高级储物箱', '登山包', '航空储物箱'],
    军用炮弹: ['大武器箱', '武器箱'], 军用炸药: ['大武器箱', '野外物资箱'],
    钥匙卡: ['一件衣服', '电脑包'], 赛伊德的怀表: [], 火箭燃料: [],
    反应堆冷却核心: [], 鱼月徽权杖首: [], 浮力补偿设备: [], 雷斯的留声机: []
  };
  const limited = {
    海洋之泪: ['cxjy'], 万金泪冠: ['bks'], '“纵横”': ['bks'], 等离子切割机: ['daba']
  };
  for (const item of itemList) {
    const aliases = [item.aliases || '', guide.aliases[item.name] || ''].join(' ').split(/\s+/).filter(Boolean);
    item.words = [item.name, ...aliases].map(normal);
    item.family = familyOf(item);
    item.containers = specific[item.name] || guide.families[item.family] || [];
    item.room = guide.roomMaps[item.name] || '';
    item.tipCount = guide.tips.filter(t => t.names.includes(item.name)).length;
  }
  const maps = raw.maps.map(data => {
    const { key, name, modes, layer } = data;
    const landmarks = data.landmarks.map(([area, x, y]) => ({ area, x, y }));
    const aliases = mapAliases[key].split(' ').map(normal);
    const points = data.points.map(([index, x, y, areaIndex, floor, ruleIndex, bits]) => {
      const kind = raw.kinds[index], rule = raw.rules[ruleIndex], area = data.areas[areaIndex];
      const category = Object.keys(categories).find(c => categories[c].split(' ').includes(kind));
      const modesHere = modes.filter((_, i) => bits & (1 << i));
      const id = key + '-p' + hash([kind, x, y, area, floor, rule].join('|'));
      const level = ['地下1层 负一楼 B1', '一楼 1楼 1F', '二楼 2楼 2F', '三楼 3楼 3F'][floor];
      const text = fields(kind, category, kindAliases[kind], zoneText(area), rule, level, ...modesHere);
      return { id, key, kind, category, x, y, area, zone: zoneName(area), rule, floor, modes: modesHere, text };
    }).sort((a, b) => kindList.indexOf(a.kind) - kindList.indexOf(b.kind) ||
      a.area.localeCompare(b.area, 'zh-CN') || a.floor - b.floor || a.y - b.y || a.x - b.x);
    const tips = guide.tips.filter(t => t.map === key).map(t => {
      const keywords = fields(...t.names.flatMap(n => byName.get(n).words), zoneText(t.area), t.text, t.gate, t.mode);
      const id = key + '-t' + hash([t.names, t.area, t.text].join('|'));
      // Area links use a named landmark, not an invented rare-item coordinate.
      const anchor = landmarks.find(p => p.area === t.area);
      return { ...t, id, key, keywords, x: anchor?.x, y: anchor?.y };
    });
    // Keep the publisher's order across filters. The number is a local callout, not an in-game ID.
    const spawns = (data.spawns || []).map(([x, y, bits], index) => {
      const id = key + '-s' + hash([x, y].join('|'));
      const number = String(index + 1).padStart(2, '0');
      const distance = p => Math.hypot(x - p.x, y - p.y);
      const nearest = landmarks.reduce((a, b) => distance(a) <= distance(b) ? a : b);
      const octant = Math.round(Math.atan2(y - nearest.y, x - nearest.x) * 4 / Math.PI);
      const direction = ['右侧', '右下方', '下方', '左下方', '左侧', '左上方', '上方', '右上方'][(octant + 8) % 8];
      const area = nearest.area;
      const position = area + (distance(nearest) < 120 ? '附近' : direction);
      const modesHere = modes.filter((_, i) => bits & (1 << i));
      const text = fields(zoneText(area), position, gridRef({ x, y }), ...modesHere);
      return { id, key, x, y, spawn: true, number, kind: '出生点 ' + number, area, position, modes: modesHere, text };
    });
    return { key, name, modes, layer, aliases, landmarks, points, tips, spawns };
  });
  const byId = new Map(maps.flatMap(m => [...m.points, ...m.tips, ...m.spawns]).map(r => [r.id, r]));
  const mapWords = maps.flatMap(m => m.aliases.map(alias => [alias, m.key])).sort((a, b) => b[0].length - a[0].length);
  function query(value, id) {
    let item = itemList.find(i => i.id && i.id === id);
    const q = (item?.name || value || '').trim().slice(0, 80);
    let mapKey = '';
    const queryText = q.normalize('NFKC').toLowerCase().replace(/普通/g, '常规');
    const spawnQuery = /出生点?|复活点?|重生点|spawn(?:s|point)?/i.test(queryText);
    let words = queryText.replace(/出生点?|复活点?|重生点|spawn(?:s|point)?/gi, ' ')
      .split(/[\s+，,、/]+/).map(normal).filter(Boolean);
    const whole = normal(q);
    if (!item) item = itemList.find(i => normal(i.name) === whole);
    if (!item) {
      // Recognise both “大坝 保险箱” and “大坝保险箱”. Avoid splitting item names, e.g. 三级监狱权限卡.
      for (const [word, key] of mapWords) {
        const i = words.findIndex(w => w.startsWith(word) || w.endsWith(word));
        if (i < 0) continue;
        mapKey = key;
        const term = words[i];
        words[i] = term.startsWith(word) ? term.slice(word.length) : term.slice(0, -word.length);
        words = words.filter(w => w && !mapWords.some(([alias, id]) => alias === w && id === key));
        break;
      }
    }
    if (spawnQuery) return { q, mapKey, spawnQuery, words, suggestions: [] };
    let extra = [];
    if (!item && words.length) {
      const joined = words.join('');
      const exact = itemList.find(i => normal(i.name) === joined);
      const aliases = itemList.filter(i => i.words.includes(joined));
      const isKind = kindList.some(k => normal(k) === joined || kindAliases[k]?.split(' ').includes(joined));
      item = exact || (!isKind && aliases.length === 1 ? aliases[0] : null);
      if (!item && words.length > 1) {
        const index = words.findIndex(word => itemList.some(i => normal(i.name) === word));
        if (index >= 0) {
          item = itemList.find(i => normal(i.name) === words[index]);
          extra = words.filter((_, j) => j !== index);
        }
      }
    }
    const suggestions = item || !words.length ? [] : itemList.filter(i => words.every(w =>
      i.words.some(a => a.includes(w)) || normal(i.group) === w));
    return { q, item, mapKey, words: item ? extra : words, suggestions };
  }

  function search(parsed, saved) {
    const { item, words, mapKey, spawnQuery } = parsed;
    const keep = r => !saved || saved.has(r.id);
    const test = text => spawnQuery || words.every(term => text.includes(term));
    return maps.map(map => {
      const { key } = map;
      // Material names and container filters should not remove unrelated spawn positions.
      const spawns = map.spawns.filter(s => keep(s) && (!spawnQuery || words.every(term =>
        /^\d{1,2}号?$/.test(term) ? Number(s.number) === parseInt(term, 10) : s.text.includes(term))));
      if (mapKey && key !== mapKey) return { map, points: [], tips: [], spawns: spawnQuery ? [] : spawns };
      const allowed = !item || ((!item.room || item.room === key) && (!limited[item.name] || limited[item.name].includes(key)));
      const points = !allowed ? [] : map.points.filter(p => keep(p) && test(p.text) && (!item ||
        item.containers.includes(p.kind) || (item.room && p.kind === '房卡房间' && p.area === item.name)));
      const tips = !allowed ? [] : map.tips.filter(t => keep(t) && test(t.keywords) &&
        (!item || t.names.includes(item.room ? '钥匙卡' : item.name)));
      return { map, points, tips, spawns };
    });
  }
  function filter(rows, { kind, area, floor, mode, gate }) {
    return rows.filter(p => (!kind || p.kind === kind || p.category === kind) &&
      (!area || p.zone === area) && (!floor || p.floor === Number(floor)) &&
      (!mode || p.modes.includes(mode)) && (!gate || phase[gate]?.test(p.rule)));
  }
  function layerFor(map, mode) {
    const event = (map.key === 'cgxg' && mode?.includes('坠机')) || (map.key === 'htjd' && mode?.includes('断桥'));
    return map.layer + (event ? '2' : '');
  }
  function gridRef(p) {
    const column = Math.min(19, Math.floor(p.x / 500)), row = Math.min(19, Math.floor(p.y / 500));
    return String.fromCharCode(65 + column) + (row + 1);
  }
  window.LootCore = { maps, byId, itemList, byName, query, search, filter, phase, categories, kindList,
    layerFor, floorName, gridRef, normal, zoneName };
})();
