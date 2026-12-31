'use strict';
const {chromium}=require('playwright');
const {serve}=require('./serve.cjs');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const root=path.resolve(__dirname,'..'),url=process.argv[2];
(async()=>{
  const server=url?null:await serve(root),base=(url||server.address)+'builder.html';
  const browser=await chromium.launch(),errors=[];
  try{
    const page=await browser.newPage({locale:'zh-CN',viewport:{width:1360,height:910}});
    const $=s=>page.locator(s),click=s=>$(s).first().click();
    page.setDefaultTimeout(url?18000:8000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    const text=()=>$('#popBody').innerText();
    const selected=k=>$('#cmp'+k+' option:checked').textContent();
    const open=async()=>{
      await click('#cmpOpen');await $('#cmpSwap').waitFor();
      assert.doesNotMatch(await text(),/undefined|NaN|Infinity/);
    };
    const choose=async(k,tag)=>{
      const value=await $('#cmp'+k+' option').filter({hasText:tag}).first().getAttribute('value');
      await $('#cmp'+k).selectOption(value);
    };
    await page.goto(base+'#gun=m4a1&mode=build');
    await click('#saveSet');
    const original=page.url();
    await open();
    assert.match(await selected('A'),/当前方案/);
    const priceRow=$('#cmpNumbers tr').filter({hasText:'整套参考价'}).locator('td');
    const values=async()=> (await priceRow.allTextContents()).map(s=>Number(s.replaceAll(',','')));
    const [a,b,delta]=await values();
    assert.ok(a>b&&delta===b-a);
    await click('#cmpSwap');
    assert.deepEqual(await values(),[b,a,-delta]);
    await choose('A','同配件 · 默认精校');
    assert.ok(!await priceRow.count());
    assert.match(await $('#cmpParts').innerText(),/毫米|格|配重/);
    await click('#cmpOnly');
    assert.match(await text(),/全自动垂直后坐/);
    assert.equal(await $('#cmpNumbers tbody tr:not(.cmp-group)').count(),32);
    await choose('A','裸枪');
    assert.equal(await priceRow.count(),3);
    await click('#cmpBack');assert.equal(page.url(),original);
    await click('#cmpPin');assert.ok(await $('#cmpPin').isDisabled());
    await click('#akPanel [data-undo]');
    assert.ok(await $('#cmpPin').isEnabled());
    await open();assert.match(await selected('A'),/已固定/);
    assert.match(await selected('B'),/当前方案/);
    assert.match(await text(),/配件与精校/);
    await click('#cmpBack');
    await page.goto(base+'#gun=smg-45&mode=build');
    await page.reload();
    assert.match(await $('#cmpStatus').textContent(),/M4A1/);
    const second=page.url();
    await open();
    assert.match(await selected('A'),/M4A1/);
    assert.match(await selected('B'),/SMG-45/);
    assert.match(await text(),/跨枪/);
    for(const width of [768,390,320,300]){
      await page.setViewportSize({width,height:800});
      assert.ok(await page.evaluate(()=>[document.documentElement,document.getElementById('pop'),
        ...document.querySelectorAll('.cmp-view th,.cmp-view td')].every(e=>e.scrollWidth<=e.clientWidth+1)),width+'px');
    }
    await click('#cmpSwap');await click('#cmpKeep');
    assert.equal(page.url(),second);
    assert.match(await $('#cmpStatus').textContent(),/SMG-45/);
    await click('#cmpClear');await open();
    await choose('B','收藏');assert.match(await selected('B'),/M4A1/);
    await click('#cmpBack');
    await click('#cmpPin');await click('[data-mode="code"]');
    await open();
    assert.match(await text(),/收录码/);
    assert.doesNotMatch(await text(),/举镜时间|配件与精校/);
    await click('#cmpBack');await click('#cmpClear');
    await page.goto(base+'#gun=sr9&mode=build');
    await click('[data-ak-tab="1"]');
    assert.match(await $('#akPanel').innerText(),/暂无可核对/);
    assert.equal(await $('#akMetric option[value="4"]').count(),0);
    await open();await click('#cmpOnly');
    assert.doesNotMatch(await text(),/单点垂直后坐|全自动水平后坐/);
    await click('#cmpBack');
    if(!url){
      const p=await browser.newPage({offline:true,viewport:{width:360,height:800}});
      p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
      p.on('pageerror',e=>errors.push(e.message));
      await p.goto(pathToFileURL(path.join(root,'dist','烽火改枪-离线版.html')).href+'#gun=akm&mode=build&demo=control');
      await p.click('#cmpOpen');
      await p.waitForFunction(()=>[...document.querySelectorAll('.cmp-select img')].filter(i=>i.naturalWidth).length===2);
      await p.click('#cmpSwap');await p.click('#cmpBack');
    }
    assert.deepEqual(errors,[]);
    console.log('方案对比的数值、交换、手调、跨枪、收藏、原码、刷新、缺失读数和窄屏检查通过。');
  }finally{await browser.close();server?.server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
