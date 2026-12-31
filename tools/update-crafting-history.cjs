// Refresh the 7-day charts independently of the quick recipe/quote snapshot.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const M = require('../market-core.js');
const dir = path.join(__dirname, '..', 'data');
const file = path.join(dir, 'crafting-history.js');
const prefix = 'window.CRAFT_HISTORY = ';
const origin = 'https://www.yunmaku.com';

function read(file, header) {
  const text = fs.readFileSync(file, 'utf8').trim();
  assert.ok(text.startsWith(header) && text.endsWith(';'));
  return JSON.parse(text.slice(header.length, -1));
}

// The source labels 30-minute bars by start time. Record the closing trade
// of 08:30–09:00 as the hourly observation ending at 09:00, never a partial bar.
function hourly(d, id, name, now) {
  assert.ok(d && !d.stale && d.days === 7 && d.granularity === '30m', '历史行情不可用 '+id);
  assert.equal(d.objectId, id);
  assert.equal(d.name.replace(/[\u200b-\u200d\ufeff]/g, '').trim(), name);
  assert.ok(Array.isArray(d.klines) && d.klines.length <= 336 && d.klines.length === d.klineCount);
  const prices = new Map();
  let before = 0;
  for (const bar of d.klines) {
    const t = M.parseTime(bar.time);
    assert.ok(t > before && t % (M.HOUR / 2) === 0, '历史报价时刻异常 '+id);
    before = t;
    const end = t + M.HOUR / 2;
    if (end % M.HOUR || end > now || !bar.count || bar.close == null) continue;
    assert.ok(Number.isSafeInteger(bar.close) && M.validPrice(bar.close), '历史价格异常 '+id);
    prices.set(end, bar.close);
  }
  return prices;
}

// Optional files from the existing price-page archive are timestamped at
// the top of the hour. Preserve the supplied timestamps and attribution.
function readHourlyFile(raw, id, name, now) {
  if (raw.source !== 'aitags') return hourly(raw, id, name, now);
  assert.equal(raw.id,id);
  assert.equal(raw.item,name);
  const {result} = M.importSeries(JSON.stringify(raw), [], now);
  return new Map(result.map(p=>[p.t,p.price]));
}

function pack(prices) {
  const times = [...prices.keys()];
  const first = Math.min(...times), last = Math.max(...times);
  assert.ok(times.length && last - first < M.HOUR * 168, '无有效历史价格或超过 7 天');
  const ticks = [];
  for (let t = first; t <= last; t += M.HOUR) {
    const price = prices.get(t) ?? null;
    const prev = ticks.at(-1);
    if (Array.isArray(prev) && prev[0] === price) prev[1]++;
    else if (prev === price) ticks[ticks.length - 1] = [price, 2];
    else ticks.push(price);
  }
  return {start:M.asText(first).replace(' ', 'T')+'+08:00', hours:1+(last-first)/M.HOUR, samples:prices.size, ticks};
}

function ensureAvailable(response, id) {
  if (response?.status() === 429) {
    const after = response.headers()['retry-after'];
    throw Error('来源要求降低访问频率，已停止。'+(after ? 'Retry-After '+after+'。' : '')+'请稍后手动续传。');
  }
  assert.ok(response?.ok(), '公开走势图暂不可用 '+id);
}

async function fetchChart(page, id) {
  const resp = await page.goto(origin+'/market-detail?id='+id+'&source=trade',
    {waitUntil:'domcontentloaded',timeout:25000});
  ensureAvailable(resp,id);
  const button = page.getByRole('button', {name:'7天', exact:true});
  await button.waitFor({state:'visible'});
  const [res] = await Promise.all([
    page.waitForResponse(r => {
      const u = new URL(r.url());
      return u.origin === origin && u.searchParams.get('days') === '7' && u.searchParams.get('id') === id;
    }),
    button.click()
  ]);
  ensureAvailable(res,id);
  const raw = await res.json();
  assert.ok(raw.ok, '物品走势图缺失 '+id);
  return raw.data;
}

async function main() {
  const {values} = parseArgs({ options:{check: {type:'boolean'}, 'from-dir': {type:'string'}}});
  const {items} = read(path.join(dir, 'crafting.js'), 'window.CRAFT_DATA = ');
  const ids = Object.keys(items).filter(id=>items[id].price != null);
  const old = fs.existsSync(file) ? read(file, prefix) : {};
  const now = Date.now();
  const archive = values.check ? old : {};
  if (!values.check) {
    const folder = values['from-dir'];
    // Persist validated results as we go. A second invocation in the same
    // hour does not visit any item for which we already have a closing price.
    const cutoff = Math.floor(now / M.HOUR) * M.HOUR;
    const cache = path.resolve(dir, '../dist/crafting-cache');
    if (!folder) fs.mkdirSync(cache, {recursive:true});
    const browser = folder ? null : await require('playwright').chromium.launch();
    try {
      const page = await browser?.newPage({locale:'zh-CN',viewport:{width:1400,height:900}});
      page?.setDefaultTimeout(14000);
      let fetched = 0;
      for (const [n,id] of ids.entries()) {
        assert.match(id, /^\d{11}(?:-\d)?$/);
        const filename = path.join(folder || cache, id+'.json');
        if (!folder && old[id] && M.unpack(old[id]).at(-1).t === cutoff) {
          archive[id] = old[id];
          continue;
        }
        let prices, alternate=false;
        if (folder || fs.existsSync(filename)) {
          const raw = JSON.parse(fs.readFileSync(filename, 'utf8'));
          prices = readHourlyFile(raw, id, items[id].name, now);
          alternate = raw.source==='aitags';
        }
        if (!folder && !prices?.has(cutoff)) {
          if (fetched++) await page.waitForTimeout(5000);
          const raw = await fetchChart(page,id);
          prices = hourly(raw, id, items[id].name, now);
          alternate = false;
          fs.writeFileSync(filename+'.new', JSON.stringify(raw));
          fs.renameSync(filename+'.new', filename);
        }
        if (!prices.size && old[id]) throw Error('来源未返回已收录的报价 '+id);
        if (prices.size) {
          archive[id] = pack(prices);
          if (alternate) archive[id].source='aitags';
        }
        if (!folder && (n+1)%25===0) console.log('已核对 '+(n+1)+' / '+ids.length+' 个物品的公开图表');
      }
    } finally { if (browser) await browser.close(); }
  }
  const count = Object.keys(archive).length;
  assert.ok(count >= ids.length*0.9 && count >= Object.keys(old).length*0.9, '有效物品不足，保留原档案');
  let samples = 0, alternateCount = 0;
  for (const [id, series] of Object.entries(archive)) {
    assert.ok(ids.includes(id) && series.hours <= 168, '档案品类或时长异常 '+id);
    assert.ok(series.source===undefined || series.source==='aitags', '未知来源 '+id);
    if (series.source==='aitags') alternateCount++;
    const history = M.unpack(series);
    assert.ok(history.at(-1).t <= now, '含有未来报价 '+id);
    if (!values.check && old[id]) {
      assert.ok(history.at(-1).t >= M.unpack(old[id]).at(-1).t, '来源数据比档案更早 '+id);
    }
    samples += history.length;
  }
  if (!values.check) {
    const lines = Object.entries(archive).map(([id,row])=>'  '+JSON.stringify(id)+':'+JSON.stringify(row));
    fs.writeFileSync(file+'.new',prefix+'{\n'+lines.join(',\n')+'\n};\n');
    fs.renameSync(file+'.new',file);
  }
  console.log('制造历史档案共 '+count+' 件物品，'+samples+' 笔小时报价。其中 '+alternateCount+' 件使用物价页来源。');
}
if (require.main===module) main().catch(e=>{console.error('无法更新制造档案。'+e.message);process.exitCode=1;});
module.exports = {hourly, pack, ensureAvailable, readHourlyFile};
