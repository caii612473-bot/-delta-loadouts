import { cpSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { root, read, guns, entries, names, collected, market, priceScripts, hearingScripts,
  loot, lootScripts, lootData, lootEvents, sensitivityScripts } from './check.mjs';

const output = join(root, 'dist');
mkdirSync(output, { recursive: true });
const site = mkdtempSync(join(output, 'site-'));
const files = ['index.html', 'app.js', 'style.css', 'data/catalog.js', '.nojekyll', 'assets',
  'market.html', 'market.css', ...priceScripts, 'hearing.html', 'hearing.css',
  ...hearingScripts.filter(file => !file.startsWith('assets/')), 'loot.html', 'loot.css',
  ...lootScripts.filter(file => !priceScripts.includes(file)),
  'sensitivity.html', 'sensitivity.css', ...sensitivityScripts];
for (const path of files) {
  const target = join(site, path);
  mkdirSync(dirname(target), { recursive: true });
  cpSync(join(root, path), target, { recursive: true });
}
const cell = value => '"' + String(value).replaceAll('"', '""') + '"';
const csv = [
  ['游戏物品', '分类', '标签', '完整改枪码', '参考价（哈夫币）', '资料日期', '来源', '原始链接', '其他出处', '整理日期'],
  ...entries.map(({ gun, code, refs }) => {
    const { price, date, url, tag = '' } = refs[0];
    return [guns[gun].name, guns[gun].category, tag, code, price, date, names[new URL(url).hostname], url,
      refs.slice(1).map(r => r.url).join(' '), collected];
  })
].map(row => row.map(cell).join(',')).join('\r\n');
for (const target of [join(output, '烽火地带改枪码.csv'), join(site, 'data/loadouts.csv'), join(root, 'data/loadouts.csv')]) {
  writeFileSync(target, '\ufeff' + csv + '\r\n');
}

function dataURI(name) {
  const mime = { svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp' }[name.split('.').pop()];
  if (!mime) throw new Error('未知格式 ' + name);
  return 'data:' + mime + ';base64,' + readFileSync(join(root, name)).toString('base64');
}
const css = read('style.css').replace(/url\("\.\/([^"]+)"\)/g, (_, name) => 'url("' + dataURI(name) + '")');
const images = Object.fromEntries(Object.keys(guns).map(key => [key, dataURI('assets/gear/' + key + '.webp')]));
const js = read('app.js').replace('./assets/gear/\${m.gun}.webp', '\${embeddedArt[m.gun]}');
const scripts = [read('data/catalog.js'), 'const embeddedArt=' + JSON.stringify(images) + ';', js].join('\n');
const licenses = ['notosanssc', 'rajdhani'].map(font => read('assets/fonts/' + font + '-OFL.txt')).join('\n\n');
const sharedCss = css.replace(/background:url\("data:image\/webp[^"]+"\)[^;]*;/g, '');
const page = read('index.html')
  .replaceAll('./sensitivity.html', './烽火灵敏度-离线版.html')
  .replaceAll('./loot.html', './烽火物资-离线版.html')
  .replaceAll('./market.html', './烽火物价-离线版.html')
  .replaceAll('./hearing.html', './烽火听力-离线版.html')
  .replace('  <link rel="preload" href="./assets/operations.webp" as="image">', '')
  .replaceAll('./assets/mark.svg', dataURI('assets/mark.svg'))
  .replace('<link rel="stylesheet" href="./style.css">', () => '<style>' + css + '</style>')
  .replace(/<script defer src="[^"]+"><\/script>/g, '')
  .replace('也可以直接<a href="./data/catalog.js">查看原始资料</a>。', '')
  .replace('</body>', () => '<script type="text/plain" id="font-licenses">' + licenses +
    '</script>\n<script>' + scripts + '</script>\n</body>');
if (page.includes('./assets/') || page.includes('./data/')) throw new Error('离线 HTML 中还有外部资源');
writeFileSync(join(output, '烽火码库-离线版.html'), page);
const marketImages = Object.fromEntries(market.items.map(item => [item.id, dataURI('assets/market/' + item.id + '.webp')]));
const priceJs = priceScripts.map(file => file === 'market.js'
  ? read(file).replace('const art = id => `./assets/market/${id}.webp`;', () => 'const embeddedItems = ' + JSON.stringify(marketImages) + ';\n  const art = id => embeddedItems[id];')
  : read(file)).join('\n');
const pricePage = read('market.html')
  .replaceAll('./sensitivity.html', './烽火灵敏度-离线版.html')
  .replaceAll('./loot.html', './烽火物资-离线版.html')
  .replaceAll('./index.html', './烽火码库-离线版.html')
  .replaceAll('./market.html', './烽火物价-离线版.html')
  .replaceAll('./hearing.html', './烽火听力-离线版.html')
  .replaceAll('./assets/mark.svg', dataURI('assets/mark.svg'))
  .replace('<link rel="stylesheet" href="./style.css">', () => '<style>' + sharedCss + '</style>')
  .replace('<link rel="stylesheet" href="./market.css">', () => '<style>' + read('market.css') + '</style>')
  .replace(/<script defer src="[^"]+"><\/script>/g, '')
  .replace('</body>', () => '<script type="text/plain" id="font-licenses">' + licenses +
    '</script>\n<script>' + priceJs + '</script>\n</body>');
if (pricePage.includes('./assets/') || pricePage.includes('./data/')) throw new Error('物价离线 HTML 中还有外部资源');
writeFileSync(join(output, '烽火物价-离线版.html'), pricePage);
const hearingPage = read('hearing.html')
  .replaceAll('./sensitivity.html', './烽火灵敏度-离线版.html')
  .replaceAll('./loot.html', './烽火物资-离线版.html')
  .replaceAll('./index.html', './烽火码库-离线版.html')
  .replaceAll('./market.html', './烽火物价-离线版.html')
  .replaceAll('./hearing.html', './烽火听力-离线版.html')
  .replaceAll('./assets/mark.svg', dataURI('assets/mark.svg'))
  .replaceAll('./assets/hearing/listener.webp', dataURI('assets/hearing/listener.webp'))
  .replace('<link rel="stylesheet" href="./style.css">', () => '<style>' + sharedCss + '</style>')
  .replace('<link rel="stylesheet" href="./hearing.css">', () => '<style>' + read('hearing.css') + '</style>')
  .replace(/<script defer src="[^"]+"><\/script>/g, '')
  .replace('</body>', () => '<script type="text/plain" id="font-licenses">' + licenses +
    '</script>\n<script>' + hearingScripts.map(read).join('\n') + '</script>\n</body>');
if (hearingPage.includes('./assets/') || hearingPage.includes('./data/')) throw new Error('听力离线 HTML 中还有外部资源');
writeFileSync(join(output, '烽火听力-离线版.html'), hearingPage);
const lootJs = lootScripts.map(file => file === 'loot.js'
  ? read(file).replace('const art = id => `./assets/market/${id}.webp`;', () =>
      'const embeddedItems = ' + JSON.stringify(marketImages) + ';\n  const art = id => embeddedItems[id];')
  : read(file)).join('\n');
const lootPage = read('loot.html')
  .replaceAll('./sensitivity.html', './烽火灵敏度-离线版.html')
  .replaceAll('./index.html', './烽火码库-离线版.html')
  .replaceAll('./market.html', './烽火物价-离线版.html')
  .replaceAll('./hearing.html', './烽火听力-离线版.html')
  .replaceAll('./loot.html', './烽火物资-离线版.html')
  .replaceAll('./assets/mark.svg', dataURI('assets/mark.svg'))
  .replace('<link rel="stylesheet" href="./style.css">', () => '<style>' + sharedCss + '</style>')
  .replace('<link rel="stylesheet" href="./loot.css">', () => '<style>' + read('loot.css') + '</style>')
  .replace(/<script defer src="[^"]+"><\/script>/g, '')
  .replace('</body>', () => '<script type="text/plain" id="font-licenses">' + licenses +
    '</script>\n<script>' + lootJs + '</script>\n</body>');
if (lootPage.includes('./assets/') || lootPage.includes('./data/')) throw new Error('物资离线 HTML 中还有外部资源');
writeFileSync(join(output, '烽火物资-离线版.html'), lootPage);
const sensitivityPage = read('sensitivity.html')
  .replaceAll('./index.html', './烽火码库-离线版.html')
  .replaceAll('./market.html', './烽火物价-离线版.html')
  .replaceAll('./loot.html', './烽火物资-离线版.html')
  .replaceAll('./hearing.html', './烽火听力-离线版.html')
  .replaceAll('./sensitivity.html', './烽火灵敏度-离线版.html')
  .replaceAll('./assets/mark.svg', dataURI('assets/mark.svg'))
  .replace('<link rel="stylesheet" href="./style.css">', () => '<style>' + sharedCss + '</style>')
  .replace('<link rel="stylesheet" href="./sensitivity.css">', () => '<style>' + read('sensitivity.css') + '</style>')
  .replace(/<script defer src="[^"]+"><\/script>/g, '')
  .replace('</body>', () => '<script type="text/plain" id="font-licenses">' + licenses +
    '</script>\n<script>' + sensitivityScripts.map(read).join('\n') + '</script>\n</body>');
if (sensitivityPage.includes('./assets/') || sensitivityPage.includes('./data/')) throw new Error('灵敏度离线 HTML 中还有外部资源');
writeFileSync(join(output, '烽火灵敏度-离线版.html'), sensitivityPage);
const lootCsv = [
  ['地图', '资料类型', '名称', '区域', '楼层', '条件', '模式或事件', '网格', '线索', '来源', '整理日期'],
  ...loot.maps.flatMap(map => [
    ...map.spawns.map(p => [map.name, '出生点', p.kind, p.position, '', '', p.modes.join('、'), loot.gridRef(p),
      '按图中最近地标估算方位，候选位置不代表本局一定有队伍', lootData.source + '?map=' + map.key, lootData.collected]),
    ...map.points.map(p => [map.name, '地图标记', p.kind, p.area, loot.floorName(p.floor), p.rule || '条件未标注',
      p.modes.join('、'), loot.gridRef(p), '标记不保证当局出现或掉落指定物资', lootData.source + '?map=' + map.key, lootData.collected]),
    ...map.tips.map(t => [map.name, '攻略线索', t.names.join('、'), t.area, '', t.gate, t.mode, '', t.text, t.source, lootData.collected])
  ])
].map(row => row.map(cell).join(',')).join('\r\n');
writeFileSync(join(output, '烽火物资-点位与线索.csv'), '\ufeff' + lootCsv + '\r\n');
const eventCsv = [
  ['活动', '开始（北京时间）', '结束（北京时间，不含）', '地图', '适用范围', '物资', '获取方式', '难度',
    '位置说明', '参考网格', 'X', 'Y', '标注依据', '条件', '用途', '公告', '攻略', '备注', '核对日期', '物价 ID', '条目 ID'],
  ...lootEvents.rows.map(r => [r.event.name, lootEvents.stamp(r.event.start), lootEvents.stamp(r.event.end),
    loot.maps.find(m => m.key === r.key).name, r.event.scope, r.kind, r.item.method, lootEvents.modeLabel(r),
    r.area, r.x == null ? '' : loot.gridRef(r), r.x ?? '', r.y ?? '', r.item.evidence, r.item.rule, r.item.use,
    r.event.source, r.event.guide || '', r.event.note, r.event.checked, r.price?.id || '', r.id])
].map(row => row.map(cell).join(',')).join('\r\n');
writeFileSync(join(output, '烽火物资-活动档案.csv'), '\ufeff' + eventCsv + '\r\n');
console.log('静态站点目录 ' + site);
console.log('另已生成独立 HTML 和 CSV，位于 ' + output);
