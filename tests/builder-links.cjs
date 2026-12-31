'use strict';
const path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {serve}=require('./serve.cjs');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const {SmartBuilder:C}=require('../builder-core.js');
const {PartCodes:L}=require('../builder-links.js');
global.window={};
for(const name of ['data/catalog','data/builder','data/akm','data/precision','akm-core','precision-core','data/code-parts'])require('../'+name+'.js');
const {Precision:P,CODE_PARTS:{rows},DELTA_CATALOG:cat}=window;
const data=P.rules(window.BUILDER_DATA);
let preview=0;
for(const r of rows){
  assert.ok(L.checkCode(cat,r.gun,r.code));
  const kit=C.compile(data,r.gun),set=L.arrange(kit,r.parts);
  if(!set)continue;
  assert.equal(kit.problem(set),'');
  assert.deepEqual(Object.values(set).sort(),r.parts.slice().sort());
  const [best]=L.assess(rows,r.gun,set,'');
  assert.equal(best.ratio,1);
  assert.equal(best.calibrated,null);
  preview++;
}
const diff=L.difference(['a','a','a','b'],['a','a','c']);
assert.deepEqual(diff.common,['a','a']);
assert.deepEqual(diff.onlyHere,['a','b']);
assert.deepEqual(diff.onlyCode,['c']);
assert.equal(diff.ratio,2/5);
assert.deepEqual(L.assess(rows,'akm',{},''),[]);
assert.deepEqual(L.assess(rows.filter(r=>r.gun!=='an94'),'an94',{1:'13030000170'},''),[]);
assert.ok(L.assess(rows,'an94',{1:'13030000170'},'').every(r=>r.row.gun==='an94'));
assert.equal(L.cleanTune('{"1":[0,49],"pod":true,"laser":true}'),'{"1":[0,49]}');
const demo=window.AKM_DATA.examples[3],control=JSON.stringify(window.SolAKM.control);
const fake={gun:'akm',code:'test',parts:Object.values(demo.set),signature:C.signature(demo.set),tune:control};
assert.equal(L.assess([...rows,fake],'akm',demo.set,control)[0].calibrated,true);
assert.equal(L.assess([fake],'akm',demo.set,'')[0].calibrated,false);
const gun='akm',akm=rows.find(r=>r.gun===gun);
const {mergeV2}=require('../tools/prepare-code-parts.cjs');
const sample={solutionCode:akm.code,solutionType:'gun',objectID:cat.guns.akm.item,pjID:akm.parts.join('|'),authorNickname:'discard'};
const page={code:0,data:[sample,sample,{...sample,pjID:'invalid'}, {...sample,solutionType:'operator'}, {...sample,objectID:0}]};
const batch=mergeV2({date:'2026-12-30',rows:[]},[page],'2026-12-31');
assert.deepEqual(batch.counts,{added:1,duplicate:1,skipped:3});
assert.deepEqual(batch.index.rows[0].parts,akm.parts);
assert.ok(!JSON.stringify(batch.index).includes('discard'));
assert.throws(()=>mergeV2(batch.index,[{code:0,data:[{...sample,pjID:akm.parts[0]}]}],'2026-12-31'),/冲突/);
const ref=L.panels(cat.entries,data,gun,demo.stats,new Set([akm.code]));
assert.ok(ref.length&&ref.every((r,i)=>r.code!==akm.code&&(!i||r.gap>=ref[i-1].gap)));
console.log(rows.length+' 条关联，'+preview+' 套完整试装通过。');

(async()=>{
  const remote=process.argv[2],local=remote?null:await serve(root);
  const base=(remote||local.address)+'builder.html';
  const browser=await chromium.launch();
  try{
    const errors=[];
    const p=await browser.newPage({viewport:{width:1280,height:850}});
    p.setDefaultTimeout(remote?18000:5500);
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>{window.copied=v;}}}));
    const click=s=>p.locator(s).first().click();
    const read=s=>p.locator(s).first().innerText();
    const open=()=>click('#partCodeOpen');
    const close=()=>click('#dismiss');
    await p.goto(base+'#gun=akm&mode=build&demo=control');
    assert.match(await read('#partCodeText'),/相同 4 件/);
    await open();
    assert.match(await read('.pc-both'),/游侠护木片 ×2/);
    assert.match(await read('.pc-here'),/游侠护木片/);
    assert.match(await read('.pc-head'),/精校未核对/);
    await click('[data-pc-copy]');
    assert.equal(await p.evaluate(()=>window.copied),akm.code);
    const link=await p.locator('[data-pc-try]').first().getAttribute('href');
    for(const width of [300,320,390,800,1280]){
      await p.setViewportSize({width,height:800});
      assert.ok(await p.evaluate(()=>['html','#partCodeBar','#pop','.pc-card'].every(s=>{
        const el=document.querySelector(s);return el.scrollWidth<=el.clientWidth+1;
      })),String(width));
    }
    const testTab=await browser.newPage();
    await testTab.goto(link);
    assert.match(await testTab.innerText('#partCodeText'),/配件及数量相同/);
    assert.match(await testTab.innerText('#partCodeHint'),/精校未核对/);
    await testTab.close();
    await click('.pc-bind summary');
    const input=code=>p.fill('#pcInput',code),save=()=>click('#pcBind button');
    await input(rows.find(r=>r.gun!==gun).code);
    await p.check('#pcConfirm');await save();
    assert.match(await read('#popStatus'),/当前武器/);
    await input(akm.code);await save();
    assert.match(await read('#popStatus'),/不符/);
    // Test user assertions only in this disposable browser context.
    const own=cat.entries.find(e=>e.gun===gun&&!rows.some(r=>r.code===e.code)).code;
    await input(own);await p.check('#pcTuned');await save();
    assert.match(await read('.pc-head'),/精校与本机记录一致/);
    assert.equal(await read('.pc-card code'),own);
    await close();await p.reload();
    assert.match(await read('#partCodeHint'),/本机记录一致/);
    await click('#akJump');
    await p.locator('[data-dial="1"][data-index="1"]').press('ArrowLeft');
    assert.match(await read('#partCodeHint'),/精校与本机记录不同/);
    assert.ok(!p.url().includes(own.slice(-21)));
    await open();assert.match(await read('.pc-tune'),/当前 49 g \/ 记录 50 g/);
    await click('[data-pc-remove]');await click('[data-pc-remove]');
    assert.equal(await p.locator('[data-pc-remove]').count(),0);
    await close();
    await click('#lookup');await p.fill('#paste',akm.code.slice(-21));
    assert.equal(await read('.pc-card code'),akm.code);
    await close();
    await p.goto(base+'#gun=mp7&mode=build');
    await open();
    assert.equal(await p.locator('.pc-scale').count(),rows.filter(r=>r.gun==='mp7').length);
    await close();
    await p.goto(base+'#gun=svch&mode=build');
    await open();assert.ok(await p.locator('.pc-extras .pc-stats').count()>0);
    await close();
    await p.goto(base+'#gun=an94&mode=build');
    await open();assert.match(await read('#popBody'),/AN94突击步枪-烽火地带-/);
    await close();
    if(!remote){
      await p.context().setOffline(true);
      await p.goto(pathToFileURL(path.join(root,'dist','烽火改枪-离线版.html')).href+'#gun=akm&mode=build&demo=control');
      await open();assert.equal(await read('.pc-card code'),akm.code);
      await click('[data-pc-copy]');assert.equal(await p.evaluate(()=>window.copied),akm.code);
    }
    assert.deepEqual(errors,[]);
    console.log('同枪对照、重复件、试装、原码复制和反查、本机确认、精校变化、解除、面板参考与空状态通过。');
  }finally{await browser.close();local?.server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
