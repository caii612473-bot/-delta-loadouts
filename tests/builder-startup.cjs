'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {serve}=require('./serve.cjs');

(async()=>{
  const remote=process.argv[2];
  const local=remote?null:await serve(path.resolve(__dirname,'..'));
  const base=remote||local.address;
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:390,height:840},hasTouch:true,isMobile:true});
    page.setDefaultTimeout(remote?20000:6000);
    const errors=[],oldFiles=[];
    let failOnce=true;
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      delete Object.hasOwn;
      delete Array.prototype.at;
    });
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(/\.(js|css)$/.test(url.pathname)&&!url.searchParams.has('v')){
        oldFiles.push(url.pathname);
        return route.abort();
      }
      // Simulate a lost response for the editor. All data scripts should still load.
      if(failOnce&&url.pathname===new URL('builder.js',base).pathname){
        failOnce=false;
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(base+'builder.html#gun=akm&mode=build&demo=control');
    assert.equal(failOnce,false);
    assert.deepEqual(oldFiles,[]);
    assert.ok(await page.locator('#loadError').isVisible());
    assert.ok(await page.locator('.workspace').isHidden());
    await page.tap('#retryLoad');
    await page.waitForSelector('#workbench [data-slot]');
    assert.ok(await page.locator('#loadError').isHidden());
    assert.match(await page.locator('#gunName').innerText(),/AKM/);
    const query=new URLSearchParams(new URL(page.url()).hash.slice(1));
    assert.equal(query.get('parts').split(',').length,10);
    assert.equal(Object.keys(JSON.parse(query.get('tune'))).length,3);
    await page.tap('#choose');
    await page.fill('#findGun','M4A1');
    await page.tap('#confirmGun');
    await page.tap('#generate');
    assert.match(await page.locator('#gunName').innerText(),/M4A1/);
    assert.ok(await page.locator('.proposal').count()>0);
    assert.ok(await page.locator('[data-slot]').count()>0);
    assert.ok(await page.locator('#copy').isEnabled());
    assert.deepEqual(oldFiles,[]);
    assert.deepEqual(errors,[]);
    console.log('独立资源版本、加载失败重试、保留分享配装、旧浏览器兼容和手机切枪配装通过。');
  }finally{await browser.close();local?.server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
