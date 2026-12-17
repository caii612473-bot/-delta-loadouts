'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { existsSync,readFileSync } = require('node:fs');
const { resolve,join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { serve } = require('./serve.cjs');
const root = resolve(__dirname,'..');
const errors = [];
function observe(page) {
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400) errors.push([r.status(),r.url()]);});
  page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED') errors.push(r.url());});
}
// Observe generated target angles without changing the test's gain, clock, or scoring.
async function instrument(p) {
  await p.addInitScript(()=>{
    Object.defineProperty(window,'SensitivityRun',{configurable:true,set(Run){
      Object.defineProperty(window,'SensitivityRun',{value:class extends Run{
        constructor(...args){super(...args);window.training=this;}
      }});
    }});
  });
}
const aim = p => p.waitForFunction(()=>window.training?.phase==='aim');
const hit = async (p,ratio,correct=false) => {
  await aim(p);
  return p.evaluate(({ratio,correct})=>{
    const run=window.training,{x,y}=run.target,k=run.speed;
    const move=(dx,dy)=>run.board.dispatchEvent(new MouseEvent('mousemove',{
      bubbles:true,movementX:Math.round(dx/k),movementY:Math.round(dy/k)
    }));
    move(x*ratio,y*ratio);
    if(correct) move(x-run.x,y-run.y);
    run.board.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));
    return {gain:run.gain,rate:k,shot:run.shots.at(-1)};
  },{ratio,correct});
};
const fit = async (p, widths) => {
  for(const width of widths) {
    await p.setViewportSize({width,height:820});
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const failures=await p.evaluate(()=>[...document.querySelectorAll(
      'html,main,.tabs,.top-inner,.lab-name,.lab-actions,.sheet,#scopes button,#scopes,.control,.label-line,.range-foot,.toggles,.example,.round-line,#reviewActions,dialog[open],.param-row,.game-main,.convert-inputs,.axis-value,.axis-param-pair,.axis-group,#axisTabs,.axis-number,#axisFields'
    )].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.className||el.tagName));
    assert.deepEqual(failures,[],'灵敏度布局超出屏幕 '+width+' '+failures.join(','));
  }
};
async function test() {
  let browser,server;
  try {
    let base=process.argv[2];
    if(!base) ({server,address:base}=await serve(root));
    // Full Chromium uses the same pointer locking path as the desktop browser.
    browser=await chromium.launch({channel:'chromium'});
    const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1366,height:870},
      permissions:['clipboard-read','clipboard-write']});
    const p=await ctx.newPage();
    observe(p);
    await instrument(p);
    const $=s=>p.locator(s);
    const click=s=>$(s).first().click();
    const text=s=>$(s).innerText();
    const review=()=>$('#review:not([hidden])').waitFor();
    const next=()=>click('#reviewActions .primary');
    const widths=[1600,1250,1201,1160,1101,1070,1001,980,891,860,821,820,761,760,691,650,491,481,440,390,375,360,320,300,1366];
    await p.goto(base,{waitUntil:'domcontentloaded'});
    await click('.sensitivity-link');
    await $('#scopes button').first().waitFor();
    assert.equal(await $('#scopes button').count(),6);
    assert.equal(await $('#input').inputValue(),'mouse');
    assert.equal(await $('#shots').inputValue(),'20');
    assert.equal(await $('#blind').isChecked(),true);
    assert.ok(await $('#board').evaluate(canvas=>canvas.width>300));
    await fit(p,widths);
    await click('#gameParams');
    assert.equal(await $('.param-row').count(),6);
    assert.equal(await $('.param-row strong').count(),0);
    await click('[data-lens=x4]');
    assert.equal(await $('#tuning').inputValue(),'overall');
    assert.equal(await $('[data-scope=x4]').getAttribute('aria-pressed'),'true');
    assert.equal(await $('#base').evaluate(el=>el===document.activeElement),true);
    await click('#help');await $('#guide[open]').waitFor();await p.keyboard.press('Escape');
    await click('[data-scope=x6]');
    await $('#base').fill('0.63');
    await $('#turn').selectOption('90');
    await $('#cm').fill('28');
    await $('#fov').fill('20');
    await click('[data-scope=dot]');
    assert.equal(await $('#cm').inputValue(),'');
    await click('[data-scope=x6]');
    await p.reload();await $('[data-scope=x6]').waitFor();
    assert.equal(await $('#base').inputValue(),'0.63');
    assert.equal(await text('#calibrationStatus'),'112 cm / 360°');
    assert.equal(await $('#fov').inputValue(),'20');
    await click('[data-scope=hip]');
    await click('#calibrate');
    await click('#measure');
    await p.waitForFunction(()=>document.pointerLockElement?.id==='meter');
    const pass=async dx=>{
      await p.keyboard.press('Space');
      await p.evaluate(dx=>document.getElementById('meter').dispatchEvent(new MouseEvent('mousemove',
        {bubbles:true,movementX:dx,movementY:0})),dx);
      await p.keyboard.press('Space');
    };
    await pass(1600);await pass(-1590);
    assert.match(await text('#meterState'),/319 个输入单位/);
    await click('#measure');await p.waitForFunction(()=>document.pointerLockElement?.id==='meter');
    await pass(1000);await pass(1455);
    assert.match(await text('#meterState'),/保留原设置/);
    await click('#backConfig');
    await $('#cm').fill('34');await $('#base').fill('1.2');
    await $('#shots').selectOption('10');
    assert.match(await text('#calibrationHint'),/5 cm/);
    console.log('导航、25 档屏宽、镜别独立配置、转身距离与两次直尺测量通过');
    await click('#warm');
    await aim(p);
    assert.equal(await p.evaluate(()=>document.pointerLockElement?.id),'board');
    await p.mouse.move(550,515);
    await p.mouse.move(680,520,{steps:4});
    await p.mouse.down();await p.mouse.up();
    await p.waitForFunction(()=>window.training.shots.length===1);
    await p.keyboard.press('p');
    await $('#pauseDialog[open]').waitFor();
    await click('#resume');await aim(p);
    assert.equal(await p.evaluate(()=>window.training.shots.length),1);
    await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await $('#pauseDialog[open]').waitFor();
    await click('#retry');
    await hit(p,1);await hit(p,1);await hit(p,1);
    await $('#flash:not([hidden])').waitFor();
    assert.match(await text('#flash'),/3 \/ 3/);
    assert.equal(await text('#historyCount'),'0');
    console.log('鼠标锁定、真实位移、暂停恢复、窗口失焦与试练不留记录通过');
    await click('#start');
    const series=async (ratio,correct=false)=>{
      const stats=[];
      for(let i=0;i<10;i++) stats.push(await hit(p,ratio,correct));
      await review();
      assert.equal(await p.evaluate(()=>document.pointerLockElement),null);
      assert.ok(stats.every(s=>s.rate===stats[0].rate));
      return stats[0];
    };
    const a=await series(0.75);
    assert.match(await text('#verdict'),/上调/);
    assert.equal(await text('#under'),'10');
    assert.equal(await $('#gameResult').isVisible(),false);
    assert.equal(await $('#gameParams').isDisabled(),true);
    assert.ok(!(await text('#review')).includes('×1.'));
    assert.ok(Math.abs(a.rate*319*34-2*Math.PI)<1e-6);
    await next();
    const b=await series(1.25,true);
    assert.ok(Math.abs(b.rate/a.rate-1.1)<1e-9);
    assert.match(await text('#verdict'),/下调/);
    assert.equal(await text('#over'),'10');
    assert.ok(b.shot.hit && !b.shot.firstHit);
    await next();
    const c=await series(1);
    assert.equal(c.gain,1.05);
    assert.match(await text('#verdict'),/验证/);
    await next();await series(1);
    assert.match(await text('#verdict'),/手感合适/);
    assert.equal(await $('.nudge').count(),2);
    await next();
    await $('#review.final').waitFor();
    assert.match(await text('#verdict'),/×1.050/);
    assert.equal(await text('#gameValue'),'1.26');
    assert.match(await text('#gameField'),/腰射/);
    assert.match(await text('#gameMethod'),/按距离换算/);
    assert.match(await text('#gameChange'),/32\.38 cm/);
    await click('#copyValue');
    assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),'1.26');
    await click('#convert summary');
    assert.equal(await $('#refCm').evaluate(el=>el.required),true);
    await fit(p,[1100,950,820,650,480,375,320,300,1366]);
    await click('#convert summary');
    await click('#reviewActions button:has-text("复制报告")');
    await p.waitForFunction(()=>document.getElementById('toast').textContent.includes('已复制测试报告'));
    const summary=await p.evaluate(()=>navigator.clipboard.readText());
    assert.match(summary,/×1.050/);
    assert.match(summary,/试填值 1\.26（按距离换算）/);
    const [file]=await Promise.all([p.waitForEvent('download'),click('#reviewActions button:has-text("导出 CSV")')]);
    const data=readFileSync(await file.path(),'utf8');
    assert.equal(data.trim().split('\r\n').length,5);
    assert.ok(data.includes('"1.05"'));
    assert.ok(data.includes('"游戏内试填值"'));
    assert.ok(data.includes('"1.26","按距离换算","已确认"'));
    const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('delta-sensitivity-reports-v1'))[0]);
    await p.reload();await click('#history');await click('.saved-item');
    assert.equal(await text('#gameValue'),'1.26');
    await click('#history');await click('#clearHistory');await click('#keepHistory');
    assert.equal(await $('.saved-item').count(),1);
    await click('#clearHistory');await click('#eraseHistory');
    assert.equal(await text('#historyCount'),'0');
    await p.keyboard.press('Escape');
    console.log('盲测、实际转速变化、反向缩步、连续验证、手感确认、报告与 CSV 通过');

    await next();
    await click('#tracking');
    await click('#blind');
    await click('#start');
    for(let i=0;i<10;i++)await hit(p,1);
    await p.waitForFunction(()=>window.training.phase==='follow');
    await review();
    assert.match(await text('#detailStats'),/跟枪在靶/);
    assert.match(await text('#nextValue'),/1\.20 → 1\.20/);
    await click('#reviewActions .text-btn');
    assert.match(await text('#why'),/尚未/);
    await next();
    await p.evaluate(()=>{document.getElementById('board').requestPointerLock=()=>Promise.reject(new Error('Unavailable'));});
    await click('#start');await $('#pauseDialog[open]').waitFor();
    assert.match(await text('#pauseReason'),/锁定/);
    await click('#leave');
    assert.ok(await $('#setup').isVisible());
    console.log('跟枪、提前结束与指针锁定失败后的返回通过');

    // Simulate a previous version's uncalibrated report, and another optic.
    const old={...saved,config:{...saved.config,cm:0,base:1.2,fov:90,turn:360},
      rounds:saved.rounds.slice(-2).map(r=>({...r,gain:1.1}))};
    const dot={...saved,date:saved.date-100,config:{...saved.config,scope:'dot',base:0.8}};
    const failed={...saved,confirmed:false,date:saved.date+100,
      rounds:saved.rounds.map(r=>({...r,usable:false,hits:0}))};
    await p.evaluate(rows=>localStorage.setItem('delta-sensitivity-reports-v1',JSON.stringify(rows)),[failed,old,dot]);
    await p.reload();
    await click('#history');await click('.saved-item');
    assert.equal(await $('#copyValue').isVisible(),false);
    assert.match(await text('#gameUnavailable'),/样本不足/);
    await p.goto(base+'sensitivity.html#parameters');
    await $('#paramsDialog[open]').waitFor();
    assert.equal(await $('.param-row strong').count(),2);
    assert.equal(await text('[data-lens=hip] strong'),'1.32');
    assert.equal(await text('[data-lens=dot] strong'),'0.84');
    await fit(p,[1366,820,481,375,320,300,1366]);
    await click('[data-lens=hip]');
    assert.equal(await text('#gameMethod'),'同比粗估');
    await click('#convert summary');
    await $('#refBase').fill('0');
    await click('#saveConversion');
    assert.equal(await $('#converter').evaluate(el=>el.checkValidity()),false);
    await $('#refBase').fill('1.2');await $('#refTurn').selectOption('180');await $('#refCm').fill('20');
    await click('#saveConversion');
    assert.equal(await text('#gameValue'),'1.65');
    assert.match(await text('#gameChange'),/29\.09 cm/);
    await p.reload();await click('#gameParams');
    assert.equal(await text('[data-lens=hip] strong'),'1.65');
    await click('[data-lens=hip]');
    assert.equal(await text('#gameMethod'),'按距离换算');
    const updated=await p.evaluate(()=>JSON.parse(localStorage.getItem('delta-sensitivity-reports-v1'))[1]);
    assert.deepEqual(updated.config,old.config);
    assert.deepEqual(updated.rounds,old.rounds);
    assert.deepEqual(updated.reference,{base:1.2,turn:180,cm:20});
    await click('#convert summary');await click('#restoreBase');
    assert.equal(await text('#gameValue'),'1.32');
    await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
    await click('#copyValue');
    assert.equal(await $('#copyText').inputValue(),'1.32');
    await p.keyboard.press('Escape');
    await ctx.close();
    console.log('按镜别汇总、旧报告补算与恢复、无效输入、数值复制和样本不足保护通过');

    const mobile=await browser.newContext({viewport:{width:375,height:800},isMobile:true,hasTouch:true});
    const phone=await mobile.newPage();observe(phone);
    await instrument(phone);
    await phone.addInitScript(()=>{
      Object.defineProperty(window,'localStorage',{get(){throw Error('No storage');}});
      Object.defineProperty(navigator,'clipboard',{value:undefined});
    });
    await phone.goto(base+'sensitivity.html');
    assert.equal(await phone.locator('#input').inputValue(),'drag');
    assert.equal(await phone.locator('#dpi').isVisible(),false);
    await phone.selectOption('#shots','10');
    await phone.tap('#start');
    await aim(phone);
    await phone.tap('#pause');await phone.tap('#resume');
    const cdp=await mobile.newCDPSession(phone);
    const gesture=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
    for(let i=0;i<10;i++){
      await aim(phone);
      const [dx,dy]=await phone.evaluate(()=>[window.training.target.x/window.training.speed,window.training.target.y/window.training.speed]);
      await gesture('touchStart',186,390);
      await gesture('touchMove',186+dx,390+dy);
      await gesture('touchEnd');
    }
    await phone.locator('#review:not([hidden])').waitFor();
    assert.match(await phone.locator('#metrics').innerText(),/100%/);
    await phone.tap('#reviewActions .text-btn');
    assert.equal(await phone.locator('#copyValue').isVisible(),false);
    assert.match(await phone.locator('#gameUnavailable').innerText(),/拖动练习/);
    await phone.tap('#reviewActions button:has-text("复制报告")');
    await phone.locator('#copyDialog[open]').waitFor();
    assert.match(await phone.locator('#copyText').inputValue(),/拖动练习/);
    assert.ok(!(await phone.locator('#copyText').inputValue()).includes('cm / 360'));
    await mobile.close();
    console.log('手机触控拖动、暂停、禁用存储和剪贴板降级通过');

    const path=join(root,'dist','烽火灵敏度-离线版.html');
    if(existsSync(path)) {
      const offline=await browser.newContext({offline:true});
      const local=await offline.newPage();observe(local);await instrument(local);
      const remote=[];
      local.on('request',r=>{if(/^https?:/.test(r.url()))remote.push(r.url());});
      await local.goto(pathToFileURL(path).href);
      await local.locator('#warm').click();
      await hit(local,1);await hit(local,1);await hit(local,1);
      await local.locator('#flash:not([hidden])').waitFor();
      for(const link of ['.loot-link','.hearing-link','.market-link','.brand']) {
        await local.locator(link).first().click();
        await local.locator('.sensitivity-link').first().click();
        await local.locator('#scopes button').first().waitFor();
      }
      assert.deepEqual(remote,[]);
      await offline.close();
      console.log('独立离线文件、无网络试练和五个页面双向跳转通过');
    }
    assert.deepEqual(errors,[]);
    console.log('灵敏度实验室浏览器测试通过',base);
  } finally {
    if(browser) await browser.close();
    if(server) server.close();
  }
}
module.exports={observe,instrument,aim,fit,errors};
if(require.main===module) test().catch(e=>{console.error(e);process.exitCode=1;});
