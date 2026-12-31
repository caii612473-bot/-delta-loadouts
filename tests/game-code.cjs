'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {serve}=require('./serve.cjs');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),remote=process.argv[2];
global.window={};
for(const file of ['data/catalog','data/builder','data/akm','data/precision','builder-core','akm-core','precision-core','tools/game-helper/plan'])require('../'+file+'.js');
const {SmartBuilder:C,Precision:P,FhPlan}=window;
const data=P.rules(window.BUILDER_DATA);
const rows=require('./precision-more.json').concat(require('./precision-samples.json'));
const fragment=(gun,parts,tune='')=>'#fh1&'+new URLSearchParams({gun,parts,tune});
for(const key of Object.keys(data.guns)){
  const kit=C.compile(data,key),{model}=P.forGun(key,kit);
  const row=key==='akm'?{set:window.AKM_DATA.examples[3].set,tune:window.SolAKM.control}:rows.find(x=>x.k===key);
  const plan=FhPlan.read(fragment(key,C.signature(row.set),model.encode(model.clean(row.set,row.tune))));
  assert.equal(plan.cells.length,Object.keys(row.set).length);
  assert.equal(plan.cells.filter(c=>c.values).length,Object.keys(row.tune).length);
  assert.ok(plan.cells.every(c=>c.slot&&c.name));
  if(row.stats)assert.deepEqual(plan.stats,row.stats);
}
for(const hash of ['#bad',fragment('constructor','1~13030000170'),fragment('akm','bad'),
  fragment('akm','1~13030000170','{"1":[999,1]}'),fragment('akm','1~13030000170')+'&gun=akm',
  fragment('akm','1~13030000170')+'&source=evil',fragment('akm','1~13140000035')]){
  assert.throws(()=>FhPlan.read(hash));
}
(async()=>{
  const server=remote?null:await serve(root),url=remote||server.address;
  const browser=await chromium.launch(),errors=[];
  try{
    const p=await browser.newPage({viewport:{width:320,height:765}});
    p.setDefaultTimeout(remote?18000:6000);
    p.on('pageerror',e=>errors.push(e.message));
    for(const key of ['market','sensitivity','hearing']){
      await p.goto(url+key+'.html#old');
      assert.match(await p.locator('h1').innerText(),/已关闭/);
      assert.equal(await p.locator('script').count(),0);
      assert.equal(await p.locator('main a').getAttribute('href'),'./index.html');
    }
    for(const key of ['index','crafting','loot','routes','builder']){
      await p.goto(url+key+'.html',{waitUntil:'domcontentloaded'});
      assert.equal(await p.locator('a[href*="market.html"],a[href*="hearing.html"],a[href*="sensitivity.html"]').count(),0);
    }
    await p.waitForSelector('#modeHint');
    assert.ok(await p.locator('#gameBar').isHidden());
    await p.goto(url+'builder.html#gun=akm&mode=build&demo=control');
    await p.click('#gameCreate');
    const get=async()=>new URL(await p.locator('#gameTarget').getAttribute('href'));
    const target=await get();
    assert.equal(target.origin+target.pathname,'https://moligod.com/gunsmith/');
    assert.equal(target.search,'');
    const plan=FhPlan.read(target.hash);
    assert.equal(plan.cells.length,10);
    assert.equal(plan.cells.filter(c=>c.values).length,3);
    assert.ok(await p.locator('#pop').evaluate(el=>el.scrollWidth<=el.clientWidth));
    assert.equal(await p.locator('#helperDownload').getAttribute('href'),'./game-helper.zip');
    const response=await p.request.get(url+'game-helper.zip');
    assert.deepEqual(await response.body(),fs.readFileSync(path.join(root,'game-helper.zip')));
    await p.click('#dismiss');
    await p.click('#akJump');
    await p.locator('input[data-note]').first().fill('私有备注不带出');
    await p.locator('input[data-dial]').first().press('Home');
    await p.click('#gameCreate');
    const next=await get();
    assert.doesNotMatch(decodeURIComponent(next.hash),/私有备注/);
    assert.notEqual(target.hash,next.hash);
    assert.deepEqual(FhPlan.read(next.hash).cells.map(c=>c.name),plan.cells.map(c=>c.name));
    await p.click('#dismiss');
    await p.click('#clearParts');
    assert.ok(await p.locator('#gameBar').isHidden());
    await p.goto(url+'builder.html#gun=akm&mode=build&demo=state');
    await p.click('#gameCreate');
    assert.doesNotMatch(decodeURIComponent((await get()).hash),/laser|pod/);
    if(!remote){
      const off=await browser.newPage({offline:true});
      await off.goto(pathToFileURL(path.join(root,'dist','烽火改枪-离线版.html')).href+'#gun=akm&mode=build');
      await off.click('#gameCreate');
      const data=await off.locator('#helperDownload').getAttribute('href');
      assert.match(data,/^data:application\/zip;base64,/);
      assert.deepEqual(Buffer.from(data.split(',')[1],'base64'),fs.readFileSync(path.join(root,'game-helper.zip')));
    }
    assert.deepEqual(errors,[]);
    console.log('68 款配装传递、精校与笔记隔离、下载包、窄屏和三个关闭入口通过。');
  }finally{await browser.close();server?.server.close();}
})().catch(e=>{console.error(e.message.slice(0,550),e.stack.split('\n').at(-1));process.exitCode=1;});
