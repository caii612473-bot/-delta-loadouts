'use strict';
const assert=require('node:assert/strict');
const C=require('../builder-core.js').SmartBuilder;
global.window={};
require('../data/catalog.js');
require('../data/builder.js');
const {BUILDER_DATA:d,DELTA_CATALOG:cat}=window;
const options={
  weights:Object.values(C.maps)[0],budget:300000,minimum:0,includeGun:true,
  locks:new Set(),owned:new Set(),banned:new Set(),deduct:false,optic:'自动',preset:'地图推荐'
};
const codes=new Set(cat.entries.map(e=>e.code));
let checked=0, matched=0;
for(const key of Object.keys(d.guns)){
  const kit=C.compile(d,key);
  const all=C.rankCodes(cat,d,key,{...options,budget:Infinity});
  assert.equal(all.length,cat.entries.filter(e=>e.gun===key).length);
  assert.equal(new Set(all.map(r=>r.id)).size,all.length);
  let missing=false;
  for(const row of all){
    assert.ok(codes.has(row.code));
    if(!row.stats){missing=true;assert.equal(row.score,null);continue;}
    assert.ok(!missing && Number.isFinite(row.score));
    assert.deepEqual(row.stats,d.codes[row.id]);
    matched++;
  }
  assert.ok(C.rankCodes(cat,d,key,options).every(row=>row.ref.price<=options.budget));
  for(const opts of [{...options,budget:Infinity},options,{...options,optic:'不用',includeGun:false,minimum:50000}]){
    const {rows,reason}=kit.solve({},opts);
    if(opts.budget===Infinity)assert.ok(rows.length,key+' '+reason);
    assert.ok(rows.length<=3 && (rows.length || reason));
    assert.equal(new Set(rows.map(r=>r.stats.join(','))).size,rows.length);
    for(const row of rows){
      assert.equal(kit.problem(row.set),'',key);
      assert.deepEqual(C.restore(C.signature(row.set)),row.set);
      assert.ok(row.cost<=opts.budget && row.gear>=opts.minimum);
      assert.ok(!('code' in row));
      if(opts.optic==='不用')assert.ok(!Object.keys(row.set).some(k=>/瞄准镜|瞄具/.test(kit.names.get(k))));
      const measured=kit.measure(row.set,opts);
      for(const prop of Object.keys(measured))assert.deepEqual(row[prop],measured[prop],key+' '+prop);
      checked++;
    }
  }
}
assert.equal(matched,Object.keys(d.codes).length);
const kit=C.compile(d,'akm');
const parent='13020000490',plate='13320000015';
const conflict={2:'13020000355',8:'13140000029'};
assert.match(kit.problem(conflict),/冲突/);
assert.match(kit.problem({8:conflict[8],2:conflict[2]}),/冲突/);
assert.match(kit.replace({8:conflict[8]},'2',conflict[2]).error,/冲突/);
const pair={2:parent,'2>34':plate,'2>35':plate};
assert.equal(kit.problem(pair),'');
assert.ok(kit.problem({'2>34':plate}));
assert.deepEqual(kit.replace(pair,'2','').set,{});
const locks=new Set(['2>35']);
assert.match(kit.replace(pair,'2','',locks).error,/解锁/);
const discounted=kit.measure(pair,{...options,deduct:true,includeGun:false,owned:new Set([plate])});
assert.equal(discounted.cost,kit.parts[parent].price+kit.parts[plate].price);
assert.equal(discounted.price,kit.measure(pair,options).price);
assert.equal(discounted.gear,kit.measure(pair,options).gear);
const banned=new Set(['13140000035']);
const result=kit.solve(pair,{...options,locks,banned,minimum:200000});
assert.ok(result.rows.length);
for(const r of result.rows){
  assert.equal(r.set['2'],parent);
  assert.equal(r.set['2>35'],plate);
  assert.ok(!Object.values(r.set).some(id=>banned.has(id)));
  assert.ok(r.gear>=200000 && r.cost<=300000);
}
assert.match(kit.solve(pair,{...options,locks,banned:new Set([parent])}).reason,/禁用/);
assert.match(kit.solve(pair,{...options,locks,budget:1}).reason,/预算/);
assert.match(kit.solve({},{...options,minimum:99999999}).reason,/战备/);
assert.match(kit.solve({'11':'13110000040'},{...options,locks:new Set(['11']),optic:'不用'}).reason,/已锁定瞄具/);
for(const x of ['__proto__~12345678901','1~123','2~'+parent+',2~'+parent,'a~'+plate]){
  assert.equal(C.restore(x),null);
}
assert.ok(kit.problem(C.restore('1~12345678901')));
console.log('智能改枪校验完成。'+Object.keys(d.guns).length+' 款武器，'+matched+' 条已匹配属性，'+checked+' 套组合。');
