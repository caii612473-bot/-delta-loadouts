'use strict';
const assert=require('node:assert/strict');
const {SmartBuilder:C}=require('../builder-core.js');
const {PartCodes:L}=require('../builder-links.js');
global.window={};
for(const f of ['data/catalog','data/builder','data/akm','data/precision','akm-core','precision-core','data/code-parts'])require('../'+f+'.js');
const {Precision:P,CODE_PARTS:{rows},DELTA_CATALOG:cat}=window;
const data=P.rules(window.BUILDER_DATA);
const base={weights:Object.values(C.maps)[0],budget:300000,minimum:0,includeGun:true,locks:new Set(),
  owned:new Set(),banned:new Set(),deduct:false,optic:'自动',preset:'地图推荐'};
const keys=Object.keys(data.guns),hot=L.popular(rows).slice(0,10);
const catalog=new Set(cat.entries.map(e=>e.code));
const counts={total:rows.length,shared:rows.filter(r=>catalog.has(r.code)).length,fit:0,under:0,
  defaultGuns:0,unlimitedGuns:0,hotUnder:0,hotAll:0,returned:0,exact:0,free:0,freeExact:0};
for(const k of keys){
  const kit=C.compile(data,k),{model}=P.forGun(k,kit);
  const opts=P.canTune(k)?{...base,refine:r=>model.optimize(r.set,r.stats,{weights:base.weights,limits:[]})}:base;
  const lists=rows.filter(r=>r.gun===k);
  const usable=lists.map(r=>L.arrange(kit,r.parts)).filter(Boolean);
  const costs=usable.map(set=>kit.measure(set,opts).cost);
  counts.fit+=costs.length;
  counts.under+=costs.filter(x=>x<=base.budget).length;
  assert.ok(costs.length,k);
  const free=kit.solve({},opts).rows[0];
  if(free){
    counts.free++;
    if(L.assess(rows,k,free.set,'')[0]?.ratio===1)counts.freeExact++;
  }
  for(const budget of [base.budget,Infinity]){
    const result=L.solve(rows,k,kit,{},{...opts,budget});
    if(!result.rows.length){
      assert.ok(Math.min(...costs)>budget,k);
      assert.equal(result.minimumCost,Math.min(...costs));
      const retry=L.solve(rows,k,kit,{},{...base,budget:result.minimumCost});
      assert.equal(retry.rows[0].cost,result.minimumCost);
      continue;
    }
    counts[budget===Infinity?'unlimitedGuns':'defaultGuns']++;
    if(hot.includes(k))counts[budget===Infinity?'hotAll':'hotUnder']++;
    for(const pick of result.rows){
      counts.returned++;
      assert.equal(kit.problem(pick.set),'',k);
      assert.ok(pick.cost<=budget);
      const [hit]=L.assess(rows,k,pick.set,pick.tune||'');
      assert.equal(hit.ratio,1,k);
      assert.deepEqual(Object.values(pick.set).sort(),hit.row.parts.slice().sort());
      assert.equal(hit.calibrated,null);
      assert.equal(hit.slots,null);
      assert.ok(L.checkCode(cat,k,hit.row.code));
      assert.ok(Number.isFinite(pick.balance));
      counts.exact++;
    }
  }
}
assert.equal(counts.unlimitedGuns,keys.length);
assert.equal(counts.hotAll,10);
assert.equal(counts.returned,counts.exact);
console.log('热门前十',hot.join(' '));
console.log(counts);

// Use one genuine list to isolate each constraint. No synthetic strings are published.
const kit=C.compile(data,'akm'),row=rows.find(r=>r.gun==='akm'&&r.slug),set=L.arrange(kit,row.parts);
const search=(changes={},current=set)=>L.solve([row],'akm',kit,current,{...base,budget:Infinity,...changes});
const cost=search().rows[0].cost;
assert.equal(search({budget:cost-1}).minimumCost,cost);
assert.equal(search({budget:cost}).rows[0].cost,cost);
assert.equal(search({includeGun:false}).rows[0].cost,cost-kit.w.price);
const repeated=row.parts.find((id,i)=>row.parts.indexOf(id)!==i);
assert.equal(search({owned:new Set([repeated]),deduct:true}).rows[0].cost,cost-kit.parts[repeated].price);
for(const options of [{banned:new Set([repeated])},{minimum:1e8},{optic:'不用'},
  {assess:()=>1},{refine:()=>({gap:1})}]){
  assert.equal(search(options).rows.length,0);
  assert.equal(search(options).minimumCost,undefined);
}
const locked=new Set(Object.keys(set));
assert.deepEqual(search({locks:locked}).rows[0].set,set);
const alt=kit.slotsFor(set,'11').find(id=>!row.parts.includes(id));
assert.equal(search({locks:new Set(['11'])},{11:alt}).rows.length,0);
assert.ok(!L.arrange(kit,row.parts.concat(row.parts)));
assert.equal(L.solve([],row.gun,kit,{},base).rows.length,0);
const sks=C.compile(data,'sks');
const sksSet=rows.filter(r=>r.gun==='sks').map(r=>L.arrange(sks,r.parts)).find(s=>s?.['37>5>44']);
assert.ok(sksSet);
assert.ok(sks.replace(sksSet,'37','',new Set(['37>5>44'])).error);
assert.equal(sks.replace(sksSet,'37','').set['37>5>44'],undefined);
assert.deepEqual(sks.pinned(sksSet,new Set(['37>5>44'])),Object.fromEntries(['37','37>5','37>5>44'].map(key=>[key,sksSet[key]])));

const {mergeRecommendations}=require('../tools/prepare-code-parts.cjs');
const sample={mode:'sol',code:row.code,weaponId:cat.guns.akm.item,weaponName:cat.guns.akm.name,
  partItemIds:row.parts,partsComplete:true,unmappedPartIds:[],applyNum:10,author:'private'};
const page={mode:'sol',kind:'recommendedLoadouts',schemaVersion:2,fetchedAt:'2026-12-28T00:00:00Z',
  solutions:[sample,sample,{...sample,mode:'mp'},{...sample,partsComplete:false},{...sample,weaponId:'123'},
    {...sample,unmappedPartIds:['1']},{...sample,partItemIds:['invalid']},{...sample,applyNum:-1}]};
const batch=mergeRecommendations({date:'2026-12-27',rows:[]},page,'2026-12-31');
assert.deepEqual(batch.counts,{added:1,duplicate:1,skipped:6});
assert.deepEqual(batch.index.rows[0].parts,row.parts);
assert.ok(!JSON.stringify(batch.index).includes('private'));
assert.throws(()=>mergeRecommendations(batch.index,{...page,solutions:[{...sample,partItemIds:row.parts.slice(1)}]},'2026-12-31'),/冲突/);
console.log('全枪原码、预算下界、锁定、禁用、抵扣、嵌套槽位、细分限制和资料导入通过。');
