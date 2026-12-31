'use strict';
const {chromium}=require('playwright');
const {serve}=require('./serve.cjs');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const root=path.resolve(__dirname,'..'),url=process.argv[2];
(async()=>{
  const server=url?null:await serve(root);
  const base=(url||server.address)+'builder.html';
  const browser=await chromium.launch(),errors=[];
  try {
    const ctx=await browser.newContext({locale:'zh-CN',permissions:['clipboard-read','clipboard-write']});
    const page=await ctx.newPage(),$=s=>page.locator(s),click=s=>$(s).first().click();
    const watch=p=>{
      p.setDefaultTimeout(url?16000:5000);
      p.on('pageerror',e=>errors.push(e.message));
      p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    };
    watch(page);
    const val=async i=>parseFloat(await $(' [data-attr="'+i+'"] strong').textContent());
    const tab=async i=>click('[data-ak-tab="'+i+'"]');
    const demo=async name=>$('#akDemo').selectOption(name);
    const flag=name=>click('[data-flag="'+name+'"]');
    await page.goto(base+'#gun=akm&mode=build&demo=control');
    assert.equal(await val(0),.25);
    assert.equal(await $('.ak-graph circle').count(),60);
    assert.equal(await $('#meters b').first().textContent(),'84');
    await click('#akCompare');assert.equal(await val(0),.35);assert.equal(await val(1),.5);
    await click('#akCompare');assert.equal(await val(0),.25);
    await $('#akShots').selectOption('10');assert.equal(await $('.ak-graph circle').count(),20);
    await click('[data-fire="1"]');assert.equal(await $('.ak-metric').first().getAttribute('data-attr'),'2');
    await tab(0);await $('#akAmmo').selectOption('5');await click('[data-band="1"]');
    assert.deepEqual(await $('.ak-hit b').allTextContents(),['64','34','30','13','13','13']);
    await $('#akAmmo').selectOption('6');assert.match(await $('.ak-info').textContent(),/39.9/);
    await demo('state');await flag('laser');await flag('pod');assert.equal(await val(0),.13);
    await tab(2);assert.equal(await val(5),321);assert.equal(await val(6),184.4);
    await tab(3);assert.equal(await val(12),.12);
    await tab(4);assert.equal(await val(18),2.01);await click('[data-walk="1"]');assert.equal(await val(18),2.51);
    await click('#saveSet');
    await click('#akJump');
    const dial=$('[data-dial="1"][data-index="1"]');
    assert.equal(await dial.inputValue(),'50');await dial.press('ArrowLeft');
    assert.equal(await dial.inputValue(),'49');assert.equal(await $('#saveSet').getAttribute('aria-pressed'),'false');
    assert.match(await $('.ak-source').textContent(),/组合估算/);
    await click('#saveSet');await click('#copy');
    await page.waitForFunction(()=>document.getElementById('toast').textContent.includes('已复制'));
    const list=await page.evaluate(()=>navigator.clipboard.readText());
    assert.match(list,/配重 49 g/);assert.match(list,/展开脚架、开镭指/);
    await click('#share');
    await page.waitForFunction(()=>document.getElementById('toast').textContent.includes('方案链接'));
    const link=await page.evaluate(()=>navigator.clipboard.readText());
    assert.equal(link,page.url());
    await page.reload();await click('#akJump');
    assert.equal(await dial.inputValue(),'49');
    assert.equal(await $('[data-flag="pod"]').getAttribute('aria-pressed'),'true');
    await click('#akDefault');assert.equal(await dial.inputValue(),'0');
    await click('#collection');assert.equal(await $('[data-load]').count(),2);
    await click('[data-load="0"]');assert.equal(page.url(),link);
    await click('[data-slot="2>10"]');await click('#takeOff');
    assert.equal(await $('[data-flag="pod"]').isDisabled(),true);
    assert.equal(await $('[data-flag="pod"]').getAttribute('aria-pressed'),'false');
    await click('#clearParts');await tab(0);assert.equal(await val(21),40);
    await click('[data-slot="2"]');await click('[data-install="13020000355"]');
    assert.deepEqual(await $('.ak-bands b').allTextContents(),['0 m','30 m','45 m']);
    assert.equal(await $('.ak-hit b').first().textContent(),'110');
    await click('#reset');await click('#akLimits summary');
    await $('#akValue').fill('0.5');await click('#akAdd');
    await tab(1);
    const n=await $('.proposal').count();assert.ok(n>0);
    for(let i=0;i<n;i++){
      await click('[data-pick="'+i+'"]');assert.ok(await val(0)<=.5);
    }
    await $('#akMetric').selectOption('20');assert.equal(await $('#akSign').inputValue(),'-1');
    await $('#akValue').fill('9999');await click('#akAdd');
    assert.equal(await $('.proposal').count(),0);assert.match(await $('#explain').textContent(),/细分属性限制/);
    assert.equal(await $('#copy').isDisabled(),true);
    await click('[data-limit="1"]');assert.ok(await $('.proposal').count()>0);
    await click('#reset');await demo('state');await click('#akJump');
    for(const width of [300,320,390,510,560,800,801,924,1120,1440]){
      await page.setViewportSize({width,height:900});
      const bad=await page.evaluate(()=>{
        const found=new Set();
        for(let t=0;t<5;t++){
          document.querySelector('[data-ak-tab="'+t+'"]').click();
          document.querySelectorAll('html,.workspace,.settings,#akPanel,#akPanel *,#akTuning,#akTuning *,#meters,.summary').forEach(el=>{
            if(el.offsetWidth&&el.scrollWidth>el.clientWidth+2)found.add(el.id||el.className||el.tagName);
          });
        }
        return [...found];
      });
      assert.deepEqual(bad,[],width+'px '+bad.join(','));
    }
    await click('[data-mode="code"]');assert.ok(await $('#akPanel').isHidden());
    await click('#akOpen');assert.equal(await val(0),.25);
    // Tune the installed set without changing costs, part IDs or device state.
    const param=k=>new URLSearchParams(new URL(page.url()).hash.slice(1)).get(k);
    const price=await $('#estimate').textContent(),pieces=param('parts'),oldTune=param('tune');
    await click('#akPanel [data-optimize]');
    assert.equal(param('parts'),pieces);assert.notEqual(param('tune'),oldTune);
    assert.equal(await $('#estimate').textContent(),price);
    await click('#akPanel [data-undo]');assert.equal(param('tune'),oldTune);
    await click('#reset');await tab(1);
    assert.ok(await $('#akAuto').isChecked());
    assert.match(await $('.ak-review strong').textContent(),/已自动精校/);
    const firstTune=param('tune');assert.ok(firstTune);
    const count=await $('.proposal').count();assert.ok(count>1);
    assert.ok(await $('.ak-result').count());
    await click('[data-pick="1"]');assert.ok(param('tune'));
    await click('[data-pick="0"]');assert.equal(param('tune'),firstTune);
    await click('#akAuto');assert.equal(param('tune'),null);
    await click('#akAuto');assert.equal(param('tune'),firstTune);
    await click('#akJump');
    for(const [k,arr] of Object.entries(JSON.parse(firstTune))){
      for(const [i,v] of arr.entries()){
        assert.equal(+await $('[data-dial="'+k+'"][data-index="'+i+'"]').inputValue(),v);
      }
    }
    await click('#akTuning [data-undo]');assert.equal(param('tune'),null);
    await click('#akTuning [data-optimize]');assert.equal(param('tune'),firstTune);
    await click('#akLimits summary');await $('#akMetric').selectOption('20');
    await $('#akValue').fill('820');await click('#akAdd');await tab(0);
    assert.ok(await val(20)>=820);assert.ok(param('tune'));
    await click('#akAuto');assert.ok(await $('#copy').isDisabled());
    await click('#akAuto');assert.ok(await val(20)>=820);
    await click('#reset');
    await click('#choose');await $('#findGun').fill('SMG-45');await click('#confirmGun');
    assert.ok(await $('#akPanel').isVisible());assert.ok(await $('#akLimits').isVisible());
    assert.ok(await $('#akAutoOption').isVisible());
    assert.equal(await $('[data-limit]').count(),0);
    assert.ok(param('tune'));
    const file=path.join(root,'dist','烽火改枪-离线版.html');
    if(!url&&fs.existsSync(file)){
      const offline=await browser.newContext({offline:true,viewport:{width:390,height:844},isMobile:true,hasTouch:true});
      const p=await offline.newPage();watch(p);
      p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
      await p.goto(pathToFileURL(file).href+'#gun=akm&mode=build&demo=state');
      await p.tap('[data-flag="pod"]');
      assert.equal(parseFloat(await p.locator('[data-attr="0"] strong').textContent()),.13);
      await p.tap('#akJump');assert.ok(await p.locator('#akLive').isVisible());
      await p.tap('#reset');
      assert.match(await p.locator('.ak-review strong').textContent(),/自动精校/);
      await p.tap('#akPanel [data-undo]');
      assert.ok(!p.url().includes('tune='));
      console.log('离线版触控通过。');
    }
    assert.deepEqual(errors,[]);
    console.log('AKM 五页、开关、伤害、精校、分享、恢复、限制、换枪、10 种宽度通过。');
  }finally{
    await browser.close();server?.server.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
