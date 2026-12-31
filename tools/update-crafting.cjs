// Run manually with Playwright. Read only the public recipe catalogue, one page at a time.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const gaps = require('./crafting-gaps.json');
const root = path.resolve(__dirname, '..');
const file = path.join(root, 'data/crafting.js');
const atlasFile = path.join(root, 'assets/crafting.webp');
const source = 'https://www.yunmaku.com/crafting';
const imageRoot = 'https://playerhub.df.qq.com/playerhub/60004/object/';
const prefix = 'window.CRAFT_DATA = ';
const fields = ['workbench', 'tech', 'pharmacy', 'armory'];
const integer = (n, max = 1e9) => Number.isSafeInteger(n) && n > 0 && n <= max;
const byId = (a,b) => a.localeCompare(b,'en');

function build(pages, extra = gaps, additional = []) {
  const total = pages[0].total;
  const expectedPages = pages[0].totalPages;
  assert.ok(integer(total, 2000) && expectedPages === pages.length, '配方页数不完整');
  const items = new Map(), rows = new Map(), pricesAt = [], names = new Set();
  const item = p => {
    const key = p.objectId;
    const name = p.name.replace(/[\u200b-\u200d\ufeff]/g, '').trim();
    assert.match(key, /^\d{11}(?:-\d)?$/);
    assert.ok(name && name.length <= 90 && !/[<>\x00-\x1f]/.test(name));
    assert.ok(integer(p.currentPrice) && Number.isInteger(p.grade) && p.grade >= 0 && p.grade <= 6);
    assert.match(p.lastUpdate, /^20\d\d-\d\d-\d\d \d\d:\d\d$/);
    pricesAt.push(p.lastUpdate);
    assert.ok(p.pic.startsWith(imageRoot) && !p.pic.includes('..'));
    const url = p.pic.slice(imageRoot.length);
    assert.match(url, /^[A-Za-z0-9_.+/-]+\.png$/);
    const info = { name, grade: p.grade, price: p.currentPrice, icon: url };
    if (items.has(key)) assert.deepEqual(info, items.get(key), '同一物品跨页报价不一致，请稍后重试');
    items.set(key, info);
    return key;
  };
  for (const [i, page] of pages.entries()) {
    assert.ok(!page.stale && !page.apiError && page.total === total && page.page === i+1 &&
      page.totalPages === expectedPages && page.recipes.length > 0, '行情已过期或分页不完整');
    for (const r of page.recipes) {
      const out = item(r.output);
      assert.ok(fields.includes(r.place) && !rows.has(out), '配方重复或出现未知制造台');
      assert.ok(integer(r.requiredLevel,3) && integer(r.perCount,10000));
      const levels = [1, 2, 3].map(lv => {
        if (lv < r.requiredLevel) return null;
        const {formula_id: formula, duration_seconds: seconds} = r.durationsByLevel[lv];
        assert.ok(integer(formula) && integer(seconds/60, 60*168));
        return [formula, seconds/60];
      });
      assert.ok(r.materialsCount === r.materials.length && r.materials.length && !r.hasMissingPrice);
      const needs = r.materials.map(m => {
        assert.ok(m.hasPrice && m.unitPrice === m.currentPrice && integer(m.requiredCount, 10000));
        return [item(m), m.requiredCount];
      });
      assert.equal(new Set(needs.map(m => m[0])).size, needs.length);
      const cost = needs.reduce((n,[id,qty]) => n + items.get(id).price*qty,0);
      const sale = r.perCount * r.output.currentPrice;
      assert.equal(r.feeRate, 0.13, '来源费率变化，请复核算法');
      assert.equal(cost, r.estimatedMaterialCost);
      assert.equal(sale - Math.round(sale*13/100) - cost, r.estimatedProfit);
      const high = [r.todayMaxProfit, r.sevenDayMaxProfit];
      assert.ok(high.every(n => n == null || Number.isSafeInteger(n)));
      rows.set(out, {out, station:r.place, qty:r.perCount, levels, needs, high});
      names.add(items.get(out).name);
    }
  }
  assert.equal(rows.size,total,'配方记录数不匹配');
  assert.ok(fields.every(s=>[...rows.values()].some(r=>r.station===s)), '缺少制造台');
  // Unquoted outputs may still have a known bill of materials. Match the
  // supplement by object ID, preferring full recipes if trading resumes.
  for (const p of additional) {
    assert.ok(extra.materials[p.objectId]?.quoted && extra.materials[p.objectId].name===p.name);
    if (!items.has(p.objectId)) item(p);
  }
  for (const {station, out, name, qty, grade, icon, minutes, needs} of extra.rows) {
    if (rows.has(out) || names.has(name)) continue;
    assert.match(out,/^\d{11}(?:-1)?$/);
    assert.ok(fields.includes(station) && integer(qty) && minutes.length===3 && needs.length);
    assert.match(icon, /^[A-Za-z0-9_.+/-]+\.png$/);
    assert.ok(!icon.includes('..') && !items.has(out));
    const levels = minutes.map(n => {
      if (n == null) return null;
      assert.ok(integer(n,60*168));
      return [null,n];
    });
    items.set(out,{name,grade,price:null,icon});
    for (const [id,n] of needs) {
      assert.ok(integer(n,10000));
      if (items.has(id)) continue;
      const m=extra.materials[id];
      assert.ok(m && !m.quoted, '未能核对补充材料 '+id);
      assert.match(id,/^\d{11}$/);
      items.set(id,{name:m.name,grade:m.grade,price:null,icon:id+'.png'});
    }
    rows.set(out,{out,station,qty,levels,needs,high:[null,null]});
  }
  const icons = [...new Set([...items.values()].map(i => i.icon))].sort();
  items.forEach(i => { i.icon = icons.indexOf(i.icon); });
  const list = [...rows.values()].sort((a,b) => byId(a.out,b.out));
  pricesAt.sort();
  return { source, supplement:extra.source, checked:extra.checked, from:pricesAt[0], to:pricesAt.at(-1),
    icons, items:Object.fromEntries([...items].sort((a,b)=>byId(a[0],b[0]))), recipes:list };
}

async function readPages(browser) {
  const page = await browser.newPage({locale:'zh-CN', viewport:{width:1380,height:980}});
  try {
    await page.goto(source,{waitUntil:'domcontentloaded',timeout:25000});
    await page.waitForFunction(()=>window.CRAFTING_CONFIG?.initialRecipes?.length, null,{timeout:11000});
    const first = await page.evaluate(()=>{
      const {initialPagination,initialRecipes,stale} = window.CRAFTING_CONFIG;
      return {...initialPagination,recipes:initialRecipes,stale};
    });
    assert.ok(integer(first.totalPages,40));
    const pages = [first];
    for (let i=2; i<=first.totalPages; i++) {
      await page.waitForTimeout(800);
      const [res] = await Promise.all([
        page.waitForResponse(r=>{
          const u = new URL(r.url());
          return u.origin===new URL(source).origin && u.pathname.includes('crafting') && u.searchParams.get('p')===String(i);
        }, {timeout:15000}),
        page.locator('button[data-page="'+i+'"]:visible').first().click({timeout:9500})
      ]);
      assert.ok(res.ok(),'公开数据暂不可用');
      const json = await res.json();
      assert.ok(json.ok);
      pages.push(json.data);
    }
    return pages;
  } finally { await page.close(); }
}

// Two materials occur only in recipes whose outputs cannot be priced.
// Look up their public market cards separately. Do not turn absent quotes into zero.
async function readAdditional(browser) {
  const wanted = Object.entries(gaps.materials).filter(([,i])=>i.quoted);
  if (!wanted.length) return [];
  const page = await browser.newPage({locale:'zh-CN',viewport:{width:1400,height:900}});
  page.setDefaultTimeout(15000);
  try {
    const response = await page.goto('https://www.yunmaku.com/market',{waitUntil:'domcontentloaded',timeout:25000});
    assert.ok(response.ok(),'公开交易市场暂不可用');
    const input = page.getByPlaceholder('搜索装备名称...');
    const result = [];
    for (const [id,m] of wanted) {
      await page.waitForTimeout(1000);
      const [res] = await Promise.all([
        page.waitForResponse(r=>{
          const url=new URL(r.url());
          return url.origin===new URL(source).origin && url.searchParams.get('q')===m.name &&
            ['xhr','fetch'].includes(r.request().resourceType());
        }),
        input.fill(m.name).then(()=>input.press('Enter'))
      ]);
      assert.ok(res.ok(),'材料报价暂不可用');
      const raw=await res.json();
      assert.ok(raw.ok && !raw.data.apiError && !raw.data.stale);
      const card=raw.data.items.find(x=>x.objectID===id && x.name===m.name);
      assert.ok(card,'未找到材料 '+m.name);
      result.push({...card,objectId:id});
    }
    return result;
  } finally { await page.close(); }
}

// Bundle original product thumbnails into a single square sheet for GitHub Pages and file://.
async function packIcons(browser, names, load) {
  const page = await browser.newPage();
  try {
    await page.evaluate(count=>{
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = Math.ceil(Math.sqrt(count))*96;
      document.body.append(canvas);
    },names.length);
    for (const [index,name] of names.entries()) {
      const url = imageRoot + name;
      let bytes;
      if (load) bytes = load(url);
      else {
        const res = await page.request.get(url,{timeout:17000,maxRedirects:0});
        assert.ok(res.ok() && res.headers()['content-type']==='image/png','无法读取缩略图 '+name);
        bytes = await res.body();
        await res.dispose();
        await page.waitForTimeout(120);
      }
      assert.ok(bytes.length < 3000000);
      await page.evaluate(async ({index, data})=>{
        const canvas = document.querySelector('canvas'), ctx = canvas.getContext('2d');
        const image = new Image();
        image.src = 'data:image/png;base64,' + data;
        await image.decode();
        const size = canvas.width/96, k = 92/Math.max(image.width,image.height);
        const w=image.width*k, h=image.height*k;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, (index%size)*96+(96-w)/2, Math.floor(index/size)*96+(96-h)/2, w,h);
      },{index,data:bytes.toString('base64')});
    }
    const sheet = await page.evaluate(()=>document.querySelector('canvas').toDataURL('image/webp',0.84));
    assert.ok(sheet.startsWith('data:image/webp;base64,'));
    return Buffer.from(sheet.split(',')[1],'base64');
  } finally { await page.close(); }
}

function encode(data) {
  const {items,recipes,...meta}=data;
  const head = JSON.stringify(meta).slice(0,-1);
  const lines = Object.entries(items).map(([key,item])=>JSON.stringify(key)+':'+JSON.stringify(item));
  return prefix + head + ',\n"items":{\n' + lines.join(',\n') + '\n},\n"recipes":[\n' +
    recipes.map(r=>JSON.stringify(r)).join(',\n') + '\n]};\n';
}

async function main() {
  const {chromium} = require('playwright');
  const browser = await chromium.launch();
  try {
    const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8').slice(prefix.length).trim().slice(0,-1)) : null;
    const data = build(await readPages(browser),gaps,await readAdditional(browser));
    const previous = old?.recipes.filter(r=>old.items[r.out].price!=null).length ?? 0;
    const current = data.recipes.filter(r=>data.items[r.out].price!=null).length;
    assert.ok(!old || (data.to >= old.to && current >= previous * 0.9), '报价倒退或配方数大幅减少');
    const needIcons = !fs.existsSync(atlasFile) || data.icons.join('|') !== old?.icons.join('|');
    const sheet = needIcons ? await packIcons(browser,data.icons) : null;
    if (sheet) fs.writeFileSync(atlasFile+'.new',sheet);
    fs.writeFileSync(file+'.new',encode(data));
    if (sheet) fs.renameSync(atlasFile+'.new',atlasFile);
    fs.renameSync(file+'.new',file);
    console.log('北京时间 '+data.from+' 至 '+data.to+'，已核对 '+current+' 条完整配方，另有 '+(data.recipes.length-current)+' 条缺价。');
  } finally { await browser.close(); }
}
if (require.main === module) main().catch(e=>{console.error('无法更新制造数据。'+e.message);process.exitCode=1;});
module.exports = { build, encode, packIcons, readPages, readAdditional };
