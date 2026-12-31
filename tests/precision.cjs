'use strict';
const assert=require('node:assert/strict');
global.window={};
for(const name of ['data/builder','data/akm','data/precision','builder-core','akm-core','precision-core'])require('../'+name+'.js');
const {SmartBuilder:C,SolAKM:A,Precision:P,PRECISION_DATA:src,BUILDER_DATA:input}=window;
const original=JSON.stringify(input),data=P.rules(input);
const samples=require('./precision-samples.json');
const opts={weights:Object.values(C.maps)[0],minimum:0,includeGun:true,optic:'自动',preset:'地图推荐',
  owned:new Set(),banned:new Set(),locks:new Set(),deduct:false};
const errors=A.metrics.map(()=>[]);
let observed=0,sliders=0;
assert.equal(Object.keys(data.guns).filter(P.has).length,17);
assert.deepEqual(P.forGun('smg-45',C.compile(data,'smg-45')),{});
for(const [k,g] of Object.entries(src.guns)){
  const kit=C.compile(data,k),{model}=P.forGun(k,kit);
  const preview=(set,tune={})=>model.analyze(set,kit.measure(set,opts).stats,model.clean(set,tune));
  const valid=reading=>reading.v.every((x,i)=>Number.isFinite(x)&&(x>0||i<2&&reading.singleOnly&&x===0));
  const bare=preview({});
  assert.deepEqual(bare.v,g.base,k);
  assert.equal(bare.reference,true);
  assert.deepEqual(bare.thresholds,g.bands.map(row=>row[0]));
  for(const lookup of [g,...Object.values(g.variants)]){
    assert.equal(g.labels.length,lookup.ammo.length);
    for(const ammo of lookup.ammo){
      assert.equal(ammo.length,g.bands.length||1);
      for(const hits of ammo)assert.ok(hits.length===7&&hits.every(n=>n>0&&Number.isFinite(n)));
    }
  }
  const slots=kit.w.slots.concat(kit.w.adds);
  const ids=new Set(slots.flatMap(r=>r.at(-1)));
  assert.deepEqual(new Set(Object.keys(g.sampled)),ids,k);
  for(const id of ids){
    const parent=g.parents[id];
    const r=slots.find(row=>row.at(-1).includes(id)&&(parent?row.length===5&&row[1]===parent:row.length===3));
    assert.ok(r,k+' '+id);
    const slot=r.at(-3),set={[slot]:id};
    if(parent)set[r[0]]=parent;
    assert.equal(kit.problem(set),'',k+' '+id);
    const actual=preview(set),expected=preview(parent?{[r[0]]:parent}:{}).v.slice();
    const pairs=g.sampled[id];
    for(let i=0;i<pairs.length;i+=2)expected[pairs[i]]*=pairs[i+1];
    assert.ok(valid(actual),k+' '+id);
    if(!parent){
      for(let i=0;i<22;i++)assert.ok(Math.abs(actual.v[i]-expected[i])<.006,k+' '+id+' '+i);
      assert.equal(actual.reference,true);
    }
    observed++;
    const spec=model.profile(id);
    if(!spec)continue;
    assert.equal(spec.length,2);
    const values=spec.map(x=>x[3]),tune={[slot]:values};
    assert.deepEqual(model.decode(set,model.encode(tune)),tune);
    assert.deepEqual(model.decode(set,'{"laser":true,"pod":true,"bogus":[4,3]}'),model.clean(set,{laser:true,pod:true}));
    assert.deepEqual(model.clean(set,{[slot]:[1e6,-1e6]}),{});
    assert.ok(valid(preview(set,tune)));
    sliders+=2;
  }
  for(const budget of [300000,500000]){
    const options={...opts,budget,refine:row=>model.optimize(row.set,row.stats,opts)};
    const {rows}=kit.solve({},options);
    assert.ok(rows.length&&rows[0].tune,k);
    for(const row of rows){
      assert.equal(kit.problem(row.set),'');
      const state=model.decode(row.set,row.tune);
      assert.equal(model.encode(state),row.tune);
      assert.ok(row.cost<=budget);
      const score=preview(row.set,state);
      if(row.tune||Object.keys(row.set).length>1)assert.equal(score.reference,false);
      assert.ok(valid(score));
    }
    const row=rows[0],baseline=preview(row.set),i=baseline.singleOnly?2:0;
    const limits=[{i,sign:1,value:baseline.v[i]}];
    const candidate=model.optimize(row.set,row.stats,{...opts,limits});
    assert.equal(candidate.gap,0);
  }
  const comparisons=samples.filter(row=>row.k===k);
  assert.ok(comparisons.length>=2);
  for(const row of comparisons){
    assert.equal(kit.problem(row.set),'');
    assert.deepEqual(kit.measure(row.set,opts).stats,row.stats);
    assert.deepEqual(model.clean(row.set,row.tune),row.tune);
    for(const key of ['before','after']){
      const reading=preview(row.set,key==='after'?row.tune:{});
      for(let i=reading.singleOnly?2:0;i<22;i++)errors[i].push(Math.abs(reading.v[i]-row[key][i]));
    }
  }
  if(k==='m700'){
    assert.equal(bare.thresholds.length,0);
    assert.equal(bare.v[21],150);
    assert.ok(bare.singleOnly);
    assert.ok(!kit.slotsFor({},'11').includes(kit.w.factoryOptic));
    const hvk=preview({37:'13050000425','37>76':'13560000002'});
    assert.equal(hvk.rpm,420);
    assert.equal(hvk.ammo[0][0][2],33);
    assert.equal(bare.ammo[0][0][2],60);
  }
  if(k==='as'){
    const conversion={2:'13020000561'},result=preview(conversion,{2:[20,10]});
    assert.ok(result.singleOnly&&result.v[0]===0&&result.v[2]>0);
    assert.equal(result.damage,37);
    assert.equal(model.gap(result.v,[{i:0,value:.3,sign:1}]),Infinity);
    assert.deepEqual(result.thresholds,[0,40,60]);
  }
  if(k==='mk47'){
    assert.equal(preview({2:'13020000560'}).damage,46);
    assert.ok(kit.problem({2:'13020000560',8:'13140000024'}));
  }
  if(k==='k437'){
    assert.ok(kit.problem({2:'13020000543',19:'13320000010'}));
    assert.ok(kit.problem({2:'13020000546','2>6':kit.slotsFor({},'2>6')[0]}));
  }
  if(k==='ar57')assert.ok(kit.problem({2:'13020000592','2>6':'13130000172'}));
  if(k==='scar-h')assert.ok(kit.problem({2:'13020000392',8:'13140000039'}));
  if(k==='m7'){
    const long=preview({2:'13020000383'});
    assert.equal(long.damage,39);assert.equal(bare.damage,37);
    assert.notEqual(long.ammo[0][0][6],bare.ammo[0][0][6]);
    assert.deepEqual(long.thresholds,[0,65,91]);
    assert.ok(kit.problem({2:'13020000518',17:'13320000010'}));
  }
  if(k==='m14')assert.ok(!kit.slotsFor({4:'13050000233'},'4>8').length);
  if(k==='kc17'){
    assert.ok(kit.problem({2:'13020000553',8:'13140000024'}));
    assert.ok(kit.problem({2:'13020000554','2>6':kit.slotsFor({},'2>6')[0]}));
  }
  if(k==='k416')assert.ok(kit.problem({2:'13020000362',19:'13320000010'}));
}
assert.equal(JSON.stringify(input),original);
for(const [i,max] of [[0,.08],[1,.08],[4,.08],[5,2],[6,3],[7,.05],[12,.12],[18,.1],[20,.1],[21,.1]]){
  const values=errors[i],worst=Math.max(...values);
  console.log(A.metrics[i],+(values.reduce((a,b)=>a+b)/values.length).toFixed(4),+worst.toFixed(4),A.units[i]);
  assert.ok(worst<=max+1e-6,A.metrics[i]);
}
console.log('已核对',observed,'组枪械与配件、',sliders,'项滑块和',samples.length,'套精校前后面板。');
