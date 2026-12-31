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

// Test automatic tuning separately from the neutral panel model.
const byWeight=weights=>{
  const r=model.optimize(ten,d.examples[3].stats,{weights});
  assert.equal(r.gap,0);
  return analyze(ten,model.decode(ten,r.tune)).v;
};
const recoil=byWeight([100,0,0,0,0]),quick=byWeight([0,100,0,0,0]);
assert.ok(recoil[0]<quick[0]&&quick[5]<recoil[5]);
assert.deepEqual(byWeight([0,0,0,100,0]),d.examples[3].data);
const withSight={...twelve,11:'13110000069'},manual={laser:true,pod:true,11:[8,.15]};
assert.equal(kit.problem(withSight),'');
const keep=model.optimize(withSight,kit.measure(withSight,opts).stats,{weights:opts.weights,state:manual});
const restored=model.decode(withSight,keep.tune);
for(const key of Object.keys(manual))assert.deepEqual(restored[key],manual[key]);
const search=(preset,budget,limits,other={})=>{
  const weights=C.presets[preset]||opts.weights;
  return kit.solve(other.current||{},{...opts,...other,preset,budget,weights,
    assess:limits.length?r=>model.gap(analyze(r.set).v,limits):null,
    refine:r=>model.optimize(r.set,r.stats,{weights,limits})});
};
const speedLimits=[{i:20,sign:-1,value:820},{i:5,sign:1,value:470}];
const speed=search('地图推荐',300000,speedLimits);
assert.ok(speed.rows.length);
for(const r of speed.rows){
  assert.ok(analyze(r.set).v[20]<820);
  assert.equal(model.gap(analyze(r.set,model.decode(r.set,r.tune)).v,speedLimits),0);
}
assert.equal(search('地图推荐',300000,[{i:20,sign:-1,value:9999}]).rows.length,0);
const pinned=search('极致压枪',300000,[],{current:ten,locks:new Set(['1','8']),banned:new Set([ten['3']])});
assert.ok(pinned.rows.length);
for(const row of pinned.rows){
  assert.equal(row.set[1],ten[1]);assert.equal(row.set[8],ten[8]);
  assert.ok(!Object.values(row.set).includes(ten[3]));
}
const autoCases=require('./akm-auto-samples.json'),observed=[0,1,5,6,7,12,20],errors=[];
for(const item of autoCases){
  const filters=item.limit?[{i:0,sign:1,value:item.limit}]:[];
  const result=search(item.preset,item.budget,filters);
  assert.ok(result.rows.length);
  for(const r of result.rows){
    assert.equal(kit.problem(r.set),'');
    assert.ok(r.cost<=item.budget);
    const state=model.decode(r.set,r.tune);
    assert.equal(model.encode(state),r.tune);
    assert.equal(model.gap(analyze(r.set,state).v,filters),0);
    assert.ok(!state.laser&&!state.pod);
  }
  const r=result.rows[0];
  assert.deepEqual(r.set,item.set);
  assert.deepEqual(model.decode(r.set,r.tune),item.state);
  const v=analyze(item.set,item.state).v;
  errors.push(observed.map((index,j)=>Math.abs(v[index]-item.after[j])));
}
assert.equal(errors.length,6);
const maximum=observed.map((_,j)=>+Math.max(...errors.map(row=>row[j])).toFixed(4));
assert.ok(maximum[0]<=.08&&maximum[1]<=.08&&maximum[2]<=5);
console.log('自动精校六套对照通过。最大绝对误差',Object.fromEntries(observed.map((i,j)=>[A.metrics[i],maximum[j]])));
