'use strict';
const {chromium}=require('playwright');
const {serve}=require('./serve.cjs');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const root=path.resolve(__dirname,'..'),url=process.argv[2];
(async()=>{
  const server=url?null:await serve(root);
  const base=(url||server.address)+'builder.html';
  const browser=await chromium.launch(),errors=[];
  try{
    const ctx=await browser.newContext({locale:'zh-CN',permissions:['clipboard-read','clipboard-write']});
    const page=await ctx.newPage(),$=s=>page.locator(s),click=s=>$(s).first().click();
    const watch=p=>{
      p.setDefaultTimeout(url?18000:5000);
      p.on('pageerror',e=>errors.push(e.message));
      p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    };
    const param=k=>new URLSearchParams(new URL(page.url()).hash.slice(1)).get(k);
    const choose=async k=>{
      await click('#choose');await click('[data-category="自动精校"]');
      assert.equal(await $('#gunList [data-precision]').count(),67);
      await click('[data-weapon="'+k+'"]');await click('#confirmGun');
    };
    watch(page);
    await page.goto(base+'#gun=m4a1&mode=code');
    await click('#akOpen');
    assert.equal(param('mode'),'build');
    const keys=['svch','rm277','m7','kc17','m14','k416','mp7','as','sr-3m','k437','mk47','pkm','ar57','scar-h','m700','m4a1'];
    for(const [i,k] of keys.entries()){
      const width=[1280,936,768,490,390,360,300,375,640,800,1024,360,390,320,300,1440][i];
      await page.setViewportSize({width,height:900});
      await choose(k);
      assert.equal(param('gun'),k);
      assert.ok(await $('#akPanel').isVisible());
      assert.equal(await $('#akDemo').count(),0);
      assert.equal(await $('#akPanel [data-ak-tab]').count(),5);
      assert.equal(await $('#akAmmo option').count(),[4,6,6,9,6,8,6,5,5,7,7,4,8,6,6,8][i]);
      const bands=k==='mp7'?4:k==='svch'?2:k==='m700'?0:3;
      assert.equal(await $('[data-band]').count(),bands);
      if(bands){
        assert.equal(await $('[data-band="0"]').getAttribute('aria-pressed'),'true');
        const head=async()=>+await $('.ak-hit b').first().textContent();
        const initial=await head();
        await click('[data-band="'+(bands-1)+'"]');
        assert.ok(await head()<initial);
      }else{
        assert.match(await $('#akPanel').innerText(),/暂无分段数据/);
        assert.equal(await $('#optic option[value="不用"]').textContent(),'保留原厂');
        assert.match(await $('[data-attr="21"]').innerText(),/分/);
        assert.equal(await $('#akMetric option[value="0"]').count(),0);
        await click('[data-ak-tab="1"]');
        assert.equal(await $('[data-fire]').count(),0);
        assert.equal(await $('[data-attr="0"]').count(),0);
        assert.ok(await $('[data-attr="2"]').isVisible());
        await click('[data-ak-tab="0"]');
      }
      await $('#akAmmo').selectOption({index:await $('#akAmmo option').count()-1});
      assert.ok(!await $('#akPanel').evaluate(e=>/undefined|NaN/.test(e.innerText)));
      const tune=param('tune'),parts=param('parts');
      assert.ok(parts&&tune,k);
      assert.match(await $('.ak-review strong').textContent(),/已自动精校/);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),k+' overflow');
      await click('#akJump');
      for(const [slot,values] of Object.entries(JSON.parse(tune))){
        for(const [j,v] of values.entries()){
          assert.equal(+await $('input[data-dial="'+slot+'"][data-index="'+j+'"]').inputValue(),v);
        }
      }
      await click('#akTuning [data-undo]');assert.equal(param('tune'),null);
      await click('#akTuning [data-optimize]');assert.equal(param('tune'),tune);
      assert.equal(param('parts'),parts);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),k+' sliders');
    }
    const tune=param('tune'),parts=param('parts');
    await click('#saveSet');await click('#copy');
    assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/精校与状态/);
    await click('#share');
    const link=await page.evaluate(()=>navigator.clipboard.readText());
    await click('#akBare');assert.equal(param('demo'),'base');assert.equal(param('tune'),null);
    await page.goto(link);await $('#akPanel [data-optimize]').waitFor();
    await page.reload();assert.equal(param('tune'),tune);assert.equal(param('parts'),parts);
    await choose('mp7');await click('#collection');await click('[data-load="0"]');
    assert.equal(param('gun'),'m4a1');assert.equal(param('tune'),tune);
    await click('#akLimits summary');await $('#akMetric').selectOption('5');
    await $('#akValue').fill('300');await click('#akAdd');await click('[data-ak-tab="2"]');
    assert.ok(parseFloat(await $('[data-attr="5"] strong').textContent())<=300);
    await choose('svch');assert.equal(await $('[data-limit]').count(),0);
    await click('#akAuto');assert.equal(param('tune'),null);
    await click('#akAuto');assert.ok(param('tune'));
    await page.goto(base+'#gun=m7&mode=build&parts=2~13020000383');
    await page.waitForFunction(()=>document.querySelector('.ak-info b')?.textContent==='39');
    assert.match(await $('[data-band="1"]').textContent(),/65 m/);
    await click('#akBare');assert.equal(await $('.ak-info b').first().textContent(),'37');
    await page.goto(base+'#gun=as&mode=build&parts=2~13020000561');
    await page.waitForFunction(()=>document.querySelector('.ak-info b')?.textContent==='37');
    await click('[data-ak-tab="1"]');
    assert.equal(await $('[data-attr="0"]').count(),0);
    assert.match(await $('#akPanel').innerText(),/仅对比单点/);
    await click('#akBare');await click('[data-ak-tab="1"]');
    assert.ok(await $('[data-attr="0"]').isVisible());
    await page.goto(base+'#gun=m700&mode=build&demo=base');
    await page.waitForFunction(()=>document.querySelector('#akPanel')?.innerText.includes('原厂 3/7 倍镜'));
    assert.match(await $('[data-slot="11"]').innerText(),/原厂 3\/7 倍镜/);
    await click('#choose');await $('#findGun').fill('SMG-45');await click('#confirmGun');
    assert.equal(await $('#optic option[value="不用"]').textContent(),'不用');
    assert.ok(await $('#akPanel').isVisible());assert.ok(await $('#akAutoOption').isVisible());
    assert.ok(param('tune'));
    await page.goto(base+'#gun=fuhegong&mode=build');
    await page.waitForFunction(()=>document.getElementById('gunMeta').textContent.includes('箭'));
    assert.ok(await $('#akPanel').isVisible());assert.ok(await $('#akAutoOption').isHidden());
    assert.equal(param('tune'),null);
    assert.match(await $('#akAmmo').innerText(),/玻纤柳叶箭矢/);
    await page.setViewportSize({width:320,height:880});
    const issues=await page.evaluate(rows=>{
      const bad=[],C=window.SmartBuilder,$=s=>document.querySelector(s);
      for(const {k,set,tune} of rows){
        const args=new URLSearchParams({gun:k,mode:'build',parts:C.signature(set),tune:JSON.stringify(tune)});
        history.replaceState(null,'','#'+args);
        window.dispatchEvent(new HashChangeEvent('hashchange'));
        if($('#gunName').textContent!==window.DELTA_CATALOG.guns[k].name||$('#akPanel').hidden||
          $('#akAutoOption').hidden!==!window.Precision.canTune(k))bad.push(k+' panel');
        const ammo=$('#akAmmo');
        ammo.selectedIndex=ammo.options.length-1;
        ammo.dispatchEvent(new Event('change',{bubbles:true}));
        [...document.querySelectorAll('[data-band]')].at(-1)?.click();
        for(let i=0;i<5;i++){
          $('[data-ak-tab="'+i+'"]').click();
          const panel=$('#akPanel');
          if(/undefined|NaN|Infinity/.test(panel.innerText)||panel.scrollWidth>panel.clientWidth+1)bad.push(k+' tab '+i);
        }
        $('#akJump').click();
        if(document.documentElement.scrollWidth>innerWidth)bad.push(k+' sliders');
      }
      return bad;
    },require('./precision-more.json'));
    assert.deepEqual(issues,[]);
    if(!url){
      const offline=await browser.newContext({offline:true,viewport:{width:360,height:850},isMobile:true,hasTouch:true});
      const p=await offline.newPage();watch(p);
      p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
      const file=pathToFileURL(path.join(root,'dist','烽火改枪-离线版.html')).href;
      await p.goto(file+'#gun=mp7&mode=build');
      assert.equal(await p.locator('[data-band]').count(),4);
      await p.tap('[data-band="3"]');await p.tap('#akJump');
      assert.ok(await p.locator('#akLive').isVisible());
      await p.tap('#akTuning [data-undo]');assert.ok(!p.url().includes('tune='));
      await offline.close();
    }
    assert.deepEqual(errors,[]);
    console.log('67 款扩展武器、换枪筛选、自动精校、撤销、弹药和距离、收藏、分享、限制与窄屏检查通过。');
  }finally{
    await browser.close();
    server?.server.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
