'use strict';
// Load the actual ZIP. Fulfill every navigation locally, including the simulator.
// Never generate a live code or use a signed-in browser during this test.
const {chromium}=require('playwright');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const fixture=`<!doctype html><meta charset="utf-8">
<div>AKM突击步枪</div><div>市场预算</div>
<button aria-pressed="true" title="烽火地带">烽火地带</button><button>切换武器</button>
<button>基础属性</button>
<div id="stats">改装属性 后坐力控制 47 操控速度 54 武器稳定性 55 腰射精度 53 有效射程分 40</div>
<button>改装配件(1)</button>
<button id="slot" onclick="document.getElementById('choices').hidden=false">基础<br>后握把<br><span id="part">1 个可选</span></button>
<button id="clear" onclick="document.getElementById('part').textContent='1 个可选'">清空配件</button>
<div id="choices" hidden>
<button>天蝎座后握把<br>战备值 1234</button>
<button onclick="document.getElementById('part').textContent='天蝎座后握把';choices.hidden=true">装配配件</button>
</div>
<button>配件精校</button>
<section class="gunsmith-tuning-section">
<article class="gunsmith-tuning-list-row">当前已装配<br>天蝎座后握把<br>
<button onclick="this.parentNode.classList.add('is-active');controls.hidden=false">修改精调</button></article>
<div id="controls" hidden>
<div>厚度<br><input type="range" min="-10" max="10" value="0"></div>
<div>配重<br><input type="range" min="-50" max="50" value="0" id="weight"></div></div>
</section>
<button id="generate" onclick="counter.textContent=Number(counter.textContent)+1">生成改枪码</button>
<div id="counter">0</div>`;
(async()=>{
  const root=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fh-extension-'));
  let ctx;
  try{
    execFileSync('python3',['-m','zipfile','-e',path.join(root,'game-helper.zip'),tmp]);
    ctx=await chromium.launchPersistentContext('',{headless:true,channel:'chromium',serviceWorkers:'block',
      args:['--disable-extensions-except='+tmp,'--load-extension='+tmp]});
    await ctx.route('**/*',route=>route.fulfill({contentType:'text/html',body:fixture}));
    const page=await ctx.newPage();
    page.setDefaultTimeout(9000);
    const url='https://moligod.com/gunsmith/';
    const link=url+'#fh1&'+new URLSearchParams({gun:'akm',parts:'1~13030000170',tune:'{"1":[0,50]}'});
    const $=id=>page.locator('#fh-transfer #'+id);
    await page.goto('https://caii612473-bot.github.io/-delta-loadouts/builder.html');
    await page.waitForFunction(()=>document.documentElement.dataset.fhHelper==='1');
    await page.goto(url);
    assert.equal(await page.locator('#fh-transfer').count(),0);
    await page.goto('about:blank');await page.goto(link);
    await $('start').waitFor();
    assert.equal(await page.locator('#part').textContent(),'1 个可选');
    const count=async()=>Number(await page.locator('#counter').textContent());
    await $('start').click();await $('stop').waitFor({state:'hidden'});
    assert.ok(await $('issue').isVisible(),await $('status').textContent());
    assert.equal(await count(),0);
    assert.equal(await page.inputValue('#weight'),'50');
    await page.locator('#weight').press('Home');
    assert.ok(await $('issue').isHidden());
    assert.match(await $('status').textContent(),/手动调整/);
    await $('start').click();await $('stop').waitFor({state:'hidden'});
    await page.locator('#weight').evaluate(el=>el.value=0);
    await $('issue').click();await $('stop').waitFor({state:'hidden'});
    assert.match(await $('status').textContent(),/不一致/);
    assert.equal(await count(),0);
    await $('start').click();await $('stop').waitFor({state:'hidden'});
    assert.ok(await $('issue').isVisible(),await $('status').textContent());
    await page.locator('#generate').evaluate(el=>el.disabled=true);
    await $('issue').click();await $('stop').waitFor({state:'hidden'});
    assert.match(await $('tip').textContent(),/登录/);
    assert.equal(await count(),0);
    await page.locator('#generate').evaluate(el=>el.disabled=false);
    await $('issue').click();await $('stop').waitFor({state:'hidden'});
    assert.equal(await count(),1);
    assert.ok(await $('issue').isHidden());
    await page.reload();
    await $('start').click();await $('stop').click();
    await page.waitForTimeout(450);
    assert.equal(await count(),0);
    assert.match(await $('status').textContent(),/已停止/);
    console.log('助手安装识别、确认带入、精校复核、登录限制、手动提交及停止流程通过。模拟器使用本地测试页面。');
  }finally{
    if(ctx)await ctx.close();
    fs.rmSync(tmp,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
