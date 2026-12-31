'use strict';
const assert=require('node:assert/strict');
const {SmartBuilder:C}=require('../builder-core.js'),{SolAKM:A}=require('../akm-core.js');
global.window={};
require('../data/builder.js');
require('../data/akm.js');
const d=window.AKM_DATA,src=A.rules(window.BUILDER_DATA);
const kit=C.compile(src,'akm'),model=A.create(d,kit);
const opts={weights:Object.values(C.maps)[0],budget:300000,minimum:0,includeGun:true,optic:'自动',
  locks:new Set(),owned:new Set(),banned:new Set(),deduct:false,preset:'地图推荐'};
const analyze=(set,state={})=>model.analyze(set,kit.measure(set,opts).stats,model.clean(set,state));
assert.equal(A.metrics.length,d.base.length);
assert.equal(d.ammo.length,7);
for(const table of [d.ammo,d.short])for(const bands of table){
  assert.equal(bands.length,3);
  assert.ok(bands.every(row=>row.length===6&&row.every(n=>Number.isInteger(n)&&n>0)));
}
assert.deepEqual(Object.keys(kit.parts).sort(),Object.keys(d.parts).sort());
const reached=new Set();
for(const [id,nums] of Object.entries(d.parts)){
  assert.equal(nums.length,d.base.length);
  assert.ok(nums.every(n=>Number.isFinite(n)&&n>0));
  const p=kit.w.slots.find(r=>r[2].includes(id));
  const q=kit.w.adds.find(r=>r[3]&&r[4].includes(id)&&r[1]===d.parents[id]);
  const k=p?.[0]||q?.[2];
  if(!k)continue;
  const set=p?{[k]:id}:{[k]:id,[q[0]]:q[1]};
  assert.equal(kit.problem(set),'');
  reached.add(id);
  if(p)assert.deepEqual(analyze(set).v,nums,id);
  const profile=model.profile(id);if(!profile)continue;
  assert.deepEqual(model.clean(set,{[k]:A.initial(profile)}),{});
  for(const edge of [2,3]){
    const tune={[k]:profile.map(a=>a[edge])};
    assert.deepEqual(model.decode(set,model.encode(tune)),tune);
    assert.ok(analyze(set,tune).v.every(n=>Number.isFinite(n)&&n>0));
  }
}
assert.equal(reached.size,147);
assert.equal(Object.keys(d.tunes).length,93);
const ten=d.examples[3].set,twelve=d.examples[4].set;
assert.deepEqual(model.decode(ten,'{"1":[0,800],"3":[0,0.5],"8":[0,1.5],"pod":true}'),{});
assert.deepEqual(model.decode(ten,'bad'),{});
assert.deepEqual(model.clean({},A.control),{});
assert.deepEqual(model.clean({1:'13030000169'},A.control,ten),{});
assert.deepEqual(analyze(ten,A.control).v,d.control);
assert.deepEqual(analyze(twelve,{...A.control,pod:true,laser:true}).v.slice(0,8),[.13,.2,.13,.2,.4,321,184.4,2.009]);
assert.deepEqual(analyze(twelve,{laser:true}).v,d.verified.laser);
assert.deepEqual(analyze(twelve,{pod:true}).v,d.verified.pod);
assert.deepEqual(analyze(twelve,{pod:true,laser:true}).v,d.verified.both);
assert.deepEqual(analyze({2:'13020000355'}).thresholds,[0,30,45]);
assert.deepEqual(analyze({2:'13020000491','2>6':'13130000176'}).thresholds,[0,59.2,103.6]);
const grip={2:'13020000491',8:'13140000036'};
assert.ok(kit.problem({8:grip[8]}));
assert.ok(kit.replace(grip,'2','',new Set(['8'])).error);
assert.deepEqual(kit.replace(grip,'2','').set,{});
const testCases=require('./akm-samples.json');
assert.equal(new Set(testCases.map(row=>C.signature(row.set))).size,testCases.length);
const diffs=[];
for(const row of [...d.examples,...testCases]){
  assert.equal(kit.problem(row.set),'',row.name);
  const r=kit.measure(row.set,opts),a=analyze(row.set);
  assert.deepEqual(r.stats,row.stats,row.name);
  assert.deepEqual([r.price,r.gear],[row.price,row.gear]);
  assert.equal(a.reference,d.examples.includes(row));
  if(a.reference)assert.deepEqual(a.v,row.data);
  else diffs.push(a.v.map((n,i)=>Math.abs(n-row.data[i])));
}
const report=[0,1,5,6,12,18,20,21].map(i=>{
  const vals=diffs.map(x=>x[i]);
  return [A.metrics[i],+(vals.reduce((a,b)=>a+b)/vals.length).toFixed(4),+Math.max(...vals).toFixed(4),A.units[i]];
});
console.log('独立组合',diffs.length,'各项平均绝对误差和最大误差',report);
assert.ok(report[0][1]<=.06&&report[1][1]<=.06&&report[2][1]<=10);
const limits=[{i:0,sign:1,value:.5},{i:20,sign:-1,value:525}];
const filtered={...opts,assess:row=>model.gap(model.analyze(row.set,row.stats).v,limits)};
const good=kit.solve({},filtered);
assert.ok(good.rows.length);
for(const r of good.rows){
  assert.ok(r.cost<=opts.budget);
  assert.equal(model.gap(analyze(r.set).v,limits),0);
}
limits.push({i:5,sign:1,value:0});
const bad=kit.solve({},filtered);
assert.equal(bad.rows.length,0);assert.match(bad.reason,/细分属性/);
console.log('AKM 槽位、精校、弹药、状态、预算和多条件筛选通过。');
