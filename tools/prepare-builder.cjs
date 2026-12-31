// Normalize the public 烽火 weapon tables and exact code matches. No account data.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(name,'utf8');
const catalogue=JSON.parse(read(path.join(root,'data/catalog.js')).trim().split(' = ')[1].slice(0,-1));
const prefix='https://playerhub.df.qq.com/playerhub/60004/object/';
const source='https://www.yunmaku.com/gunsmith';
const cols=['recoil_control','handling_speed','ads_stability','hip_accuracy','effective_range'];
function stats(record) {
  const arr=cols.map(c=>record[c]);
  assert.ok(arr.every(n=>Number.isFinite(n)&&Math.abs(n)<5000));
  return arr;
}
function make(folder,date) {
  assert.match(date,/^20\d\d-\d\d-\d\d$/);
  const text=read(path.join(folder,'facts.txt')).trim();
  assert.ok(text.startsWith('window.__GW_DATA__='));
  const raw=JSON.parse(text.slice(text.indexOf('=')+1).replace(/;$/,''));
  const parts={}, guns={}, codes={};
  const all=[...new Set(Object.values(raw.attachments).flat().map(i=>i.icon_url))].sort();
  const icons=all.map(u=>{
    assert.ok(u.startsWith(prefix) && !u.includes('..'));
    const f=u.slice(prefix.length);
    assert.match(f,/^[a-zA-Z0-9_/+.\-]+\.png$/);
    return f;
  });
  for (const [key,g] of Object.entries(catalogue.guns)) {
    const w=raw.weapons.find(o=>o.oid===g.item);
    assert.equal(w.name,g.name);
    const mods={};
    for(const part of raw.attachments[w.name]) {
      const {oid:id,name,price,gear_score:gear,icon_url}=part;
      if(!price || !gear)continue;
      assert.match(id,/^\d{11}$/);
      assert.ok(!/[<>\n\r]/.test(name) && Number.isInteger(price) && price>0 && Number.isInteger(gear) && gear>0);
      const data=[name,price,gear,all.indexOf(icon_url)];
      if(parts[id])assert.deepEqual(parts[id],data);
      parts[id]=data;
      if(mods[id])assert.deepEqual(mods[id],stats(part));
      mods[id]=stats(part);
    }
    const list=a=>[...new Set((a||[]).filter(i=>!i.disabled && mods[i.oid]).map(i=>String(i.oid)))];
    const layout=raw.rules.base_layouts.find(l=>l.weapon_oid===g.item);
    const slots=layout.base_slots.map(s=>[s.slotID,s.name,list(s.parts)]).filter(s=>s[2].length);
    const adds=[],blocks=[];
    for(const r of raw.rules.rules) {
      if (r.weapon_oid!==g.item || !mods[r.source_oid]) continue;
      const start=[r.source_slot,String(r.source_oid),r.target_slot];
      if(r.type==='add') {
        const ids=list(r.target_parts);
        if(ids.length)adds.push([...start,r.target_slot_name,ids]);
      } else {
        assert.ok(['conflict_part','conflict_slot'].includes(r.type));
        blocks.push([...start,r.type==='conflict_part'?String(r.target_oid):'']);
      }
    }
    guns[key]={price:w.weapon_price,gear:w.weapon_gear_score,caliber:w.caliber,mode:w.fire_mode,
      base:stats(w.modes.fenghuo),slots,adds,blocks,mods};
    const valid=new Map(catalogue.entries.filter(e=>e.gun===key&&e.refs.some(r=>r.url.startsWith('https://sjz.u79.cn/'))).map(e=>[e.code,e]));
    if(!valid.size) continue;
    const file=read(path.join(folder,'cards',key+'.html'));
    for(const [block] of file.matchAll(/<article class="panel build-card" data-mode="gun"[^>]*>[\s\S]*?<\/article>/g)) {
      const code=block.match(/<code class="copy-code">([^<]+)<\/code>/)?.[1];
      if(!valid.has(code))continue;
      const pre=block.match(/<pre>([\s\S]*?)<\/pre>/)?.[1];
      if(!pre)continue;
      const props=Object.fromEntries(JSON.parse(pre.replaceAll('&quot;','"')).map(x=>[x.name,x.value]));
      const panel=['后座','操控','稳定性','腰射','射程'].map(n=>props[n]);
      if(panel.every(v=>Number.isFinite(v)&&Math.abs(v)<5000)&&panel.some(v=>v>0))codes[code.split('-烽火地带-')[1]]=panel;
    }
  }
  assert.ok(Object.keys(codes).length>600 && Object.keys(parts).length>500);
  return {date,source,icons,parts,guns,codes};
}
function encode(data) {
  const lines=obj=>Object.entries(obj).map(([k,v])=>JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n');
  const {parts,guns,codes,...head}=data;
  return 'window.BUILDER_DATA = '+JSON.stringify(head).slice(0,-1)+',\n"parts":{\n'+lines(parts)+'\n},\n"guns":{\n'+lines(guns)+'\n},\n"codes":{\n'+lines(codes)+'\n}};\n';
}
async function prepare(folder,date) {
  const data=make(folder,date);
  const target=path.join(root,'data/builder.js');
  const file=path.join(root,'assets/builder.webp');
  const old=fs.existsSync(target)?JSON.parse(read(target).trim().slice('window.BUILDER_DATA = '.length,-1)):null;
  assert.ok(!old || (old.date<=date && Object.keys(data.codes).length>=Object.keys(old.codes).length*.9));
  if(!fs.existsSync(file)||data.icons.join('|')!==old?.icons.join('|')){
    const browser=await require('playwright').chromium.launch();
    try {
      const buffer=await require('./update-crafting.cjs').packIcons(browser,data.icons,url=>{
        const f=path.join(folder,'art',createHash('sha256').update(url).digest('hex')+'.png');
        return fs.readFileSync(f);
      });
      fs.writeFileSync(file+'.new',buffer);
      fs.renameSync(file+'.new',file);
    } finally {await browser.close();}
  }
  fs.writeFileSync(target+'.new',encode(data));
  fs.renameSync(target+'.new',target);
  console.log(Object.keys(data.guns).length+' 款武器，'+Object.keys(data.parts).length+' 件有报价的配件，'+Object.keys(data.codes).length+' 份改枪码属性。');
}
if(require.main===module)prepare(...process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1});
module.exports={make,encode};
