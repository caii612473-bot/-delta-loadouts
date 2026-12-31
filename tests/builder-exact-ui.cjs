'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const {serve}=require('./serve.cjs');
const root=path.resolve(__dirname,'..');
const remote=process.argv[2];
global.window={};
require('../data/code-parts.js');
require('../data/builder.js');
const keys=Object.keys(window.BUILDER_DATA.guns);
const byCode=new Map(window.CODE_PARTS.rows.map(row=>[row.code,row]));

(async()=>{
  const site=remote?null:await serve(root);
  const base=(remote||site.address)+'builder.html';
  const browser=await chromium.launch();
  try{
    const p=await browser.newPage({viewport:{width:1280,height:840}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(remote?22000:6800);
    await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>{window.copied=v;}}}));
    const click=s=>p.locator(s).first().click();
    const open=async (hash,url=base)=>{
      await p.goto(url+'#'+hash);
      const gun=new URLSearchParams(hash).get('gun');
      await p.waitForFunction(key=>document.body.dataset.builderReady==='1'&&
        document.querySelector('#weapon').src.endsWith('/'+key+'.webp'),gun);
    };
    const copyAndCheck=async gun=>{
      assert.match(await p.innerText('#partCodeText'),/100% · 配件及数量相同/);
      assert.match(await p.innerText('#partCodeHint'),/精校未核对/);
      const {code,items}=await p.evaluate(()=>{
        window.copied='';
        document.getElementById('partCodeAction').click();
        const parts=new URLSearchParams(location.hash.slice(1)).get('parts');
        return {code:window.copied,items:parts.split(',').map(pair=>pair.split('~')[1])};
      });
      const row=byCode.get(code);
      assert.ok(row,code);
      assert.equal(row.gun,gun);
      assert.deepEqual(items.sort(),row.parts.slice().sort(),gun);
    };
    await open('gun=akm&mode=build&demo=control');
    assert.equal(await p.innerText('#partCodeAction'),'按原码重配');
    await click('#partCodeAction');
    assert.ok(await p.isChecked('#exactOnly'));
    await copyAndCheck('akm');
    await click('#partCodeOpen');
    assert.ok(await p.locator('.pc-card').count());
    assert.ok((await p.locator('.pc-head').allTextContents()).every(t=>t.includes('配件及数量相同')));
    await click('#dismiss');
    await click('#choose');
    await click('[data-category="热门"]');
    assert.equal(await p.locator('#gunList .gun').count(),10);
    assert.equal(await p.locator('#gunList .gun').first().getAttribute('data-weapon'),'m7');
    await click('[data-weapon="m7"]');
    await click('#confirmGun');
    assert.equal(await p.inputValue('#budget'),'30');
    assert.ok(await p.isHidden('#partCodeBar'));
    assert.match(await p.innerText('#explain'),/至少需要/);
    await click('#useMinimum');
    assert.ok(Number(await p.inputValue('#budget'))>30);
    await copyAndCheck('m7');
    const amount=await p.inputValue('#budget');
    await p.reload();
    assert.equal(await p.inputValue('#budget'),amount);
    await copyAndCheck('m7');
    await click('#lockAll');
    await click('#generate');
    await copyAndCheck('m7');
    await click('#lockAll');
    await click('[data-cash="30"]');
    await click('#restorePrevious');
    await copyAndCheck('m7');
    await click('#exactOnly');
    await click('#freeBuild');
    assert.equal(await p.isChecked('#exactOnly'),false);
    assert.ok(await p.locator('#choices .proposal').count());
    for(const width of [300,320,390,800,1024,1280]){
      await p.setViewportSize({width,height:820});
      assert.ok(await p.evaluate(()=>['html','#partCodeBar','#exactOption'].every(s=>{
        const el=document.querySelector(s);return el.scrollWidth<=el.clientWidth+1;
      })),String(width));
    }
    for(const gun of keys){
      await open('gun='+gun+'&mode=build&exact=1&budget=all');
      assert.ok(await p.isChecked('#exactOnly'));
      await copyAndCheck(gun);
    }
    console.log(keys.length+' 款武器在不限预算下逐枪复制原码，全部与实际配装数量一致。');
    if(!remote){
      await p.context().setOffline(true);
      const url=pathToFileURL(path.join(root,'dist','烽火改枪-离线版.html')).href;
      await p.goto(url+'#gun=rm277&mode=build&exact=1&budget=all');
      await p.waitForSelector('#partCodeAction');
      await copyAndCheck('rm277');
      await click('[data-pick="1"]');
      await copyAndCheck('rm277');
    }
    assert.deepEqual(errors,[]);
    console.log('切换热门武器、预算提示、锁定、自由配装和响应式布局通过。');
  }finally{await browser.close();site?.server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
