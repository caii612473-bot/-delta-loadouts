'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {serve}=require('./serve.cjs');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),remote=process.argv[2];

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
    await p.close();
    const page=await browser.newPage({viewport:{width:1280,height:830}});
    page.setDefaultTimeout(remote?18000:6000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route(/^https?:/,route=>{
      const target=new URL(route.request().url());
      if(target.origin===new URL(url).origin)return route.continue();
      errors.push('跨站请求 '+target.origin);
      return route.abort();
    });
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}});
    });
    const copy=async selector=>{
      await page.evaluate(()=>{window.copied='';});
      await page.click(selector);
      await page.waitForFunction(()=>window.copied);
      return page.evaluate(()=>window.copied);
    };
    const checkBuild=async base=>{
      await page.goto(base+'#gun=akm&mode=build&demo=control');
      assert.equal(await page.locator('#copy').innerText(),'复制配件清单');
      assert.equal(await page.getByRole('button',{name:'生成改枪码'}).count(),0);
      assert.equal(await page.locator('a[download]').count(),0);
      const list=await copy('#copy');
      assert.match(list,/手动配件清单/);
      assert.match(list,/精校与状态/);
      await page.click('#akJump');
      await page.locator('input[data-note]').first().fill('私有备注不带出');
      const link=new URL(await copy('#share'));
      assert.equal(link.href.split('#')[0],base);
      const params=new URLSearchParams(link.hash.slice(1));
      assert.equal(params.get('parts').split(',').length,10);
      assert.equal(Object.keys(JSON.parse(params.get('tune'))).length,3);
      assert.doesNotMatch(decodeURIComponent(link.hash),/私有备注/);
      await page.click('#help');
      assert.match(await page.locator('#pop').innerText(),/手动装配/);
      await page.click('#dismiss');
      await page.click('[data-mode="code"]');
      const code=await copy('#copy');
      assert.ok(await page.evaluate(c=>window.DELTA_CATALOG.entries.some(r=>r.code===c),code));
    };
    await checkBuild(url+'builder.html');
    await page.goto(url+'crafting.html');
    await page.locator('#list tr').first().waitFor();
    await page.click('#help');
    assert.match(await page.locator('#dialogBody').innerText(),/本地清单/);
    if(!remote){
      await page.context().setOffline(true);
      await checkBuild(pathToFileURL(path.join(root,'dist','烽火改枪-离线版.html')).href);
    }
    assert.deepEqual(errors,[]);
    console.log('原码复制、配装清单、精校分享、本地计算与三处关闭提示通过。');
  }finally{await browser.close();server?.server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
