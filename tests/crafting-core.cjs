'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { CraftCore: C } = require('../crafting-core.js');
const { build,encode } = require('../tools/update-crafting.cjs');
const data = JSON.parse(fs.readFileSync(require.resolve('../data/crafting.js'),'utf8').split(' = ')[1].trim().slice(0,-1));
const config = C.settings({},data);
const filters = {station:'',query:'',sort:'profit',desc:true};
const catalog = C.catalogue(data);
const inputs = {731:5000,881:400,882:301};
const example = {out:'731',name:'测试',price:5000,qty:3,high:[9999,15000],
  levels:[null,[22,360],[32,270]],materials:[{id:'881',price:400,qty:3},{id:'882',price:301,qty:2}]};
const sample = C.calculate(example,3,130);
assert.equal(C.calculate(example,1,130), null);
assert.equal(C.calculate(example,2,130).minutes,360);
assert.equal(sample.minutes,270);
assert.equal(C.duration(sample.minutes),'4h 30m');
assert.equal(sample.total,1802);
assert.equal(sample.sale,15000);
assert.equal(sample.tax,1950);
assert.equal(sample.profit,11248);
assert.equal(sample.hourly,11248/4.5);
assert.equal(C.calculate(example,3,130,{881:0}).total,602);
assert.equal(C.calculate(example,3,0,{...inputs,731:600}).profit,-2);
assert.equal(C.calculate({...example, price:null},3,130).hourly,null);
assert.equal(C.calculate({...example,materials:[]},3,130).profit,null);
assert.equal(C.calculate({...example,materials:[{id:'1',qty:1,price:null}]},3,130).profit,null);
const net = (r,fee,k) => k*r.qty - Math.round(k*r.qty*fee/1000) - r.total;
for (const fee of [0,1,95,130,200,500,999]) {
  for (const r of catalog.filter(r=>r.price!=null)) {
    const calc=C.calculate(r,3,fee);
    assert.equal(calc.profit,net(calc,fee,r.price));
    assert.ok(net(calc,fee,calc.floor)>=0 && net(calc,fee,calc.floor-1)<0,'最低保本价有误');
  }
}
const rows=catalog.map(r=>C.calculate(r,3,config.fee));
const first=rows.find(r=>r.name.includes('AP SX'));
const via=(opts,stars=new Set())=>C.select(rows,{...filters,...opts},stars);
assert.ok(via({query:'4.6×30 ap sx'}).includes(first));
assert.ok(via({query:first.lines[0].name}).includes(first));
for(const c of first.codes)assert.ok(via({query:String(c)}).includes(first));
assert.ok(via({station:'tech',complete:true}).every(r=>r.station==='tech'&& r.profit!=null));
assert.ok(via({positive:true}).every(r=>r.profit>0));
const unknown=rows.find(r=>r.name==='7.62x51mm M61');
assert.ok(unknown.lines.length===3 && unknown.lines.some(m=>m.unit==null));
assert.equal(unknown.total,null);
assert.equal(unknown.profit,null);
assert.equal(C.calculate(unknown,3,130,{[unknown.out]:10000}).profit,null);
const completeUserPrices=C.settings({prices:{[unknown.out]:10000,[unknown.lines.find(m=>m.price==null).id]:0}},data).prices;
const personal=C.calculate(unknown,3,130,completeUserPrices);
assert.ok(personal.custom && Number.isInteger(personal.profit) && personal.total>0);
assert.ok(via({query:'高级子弹生产零件'}).includes(unknown));
assert.ok(via({query:'5级'}).includes(first));
for (const key of ['profit','hourly','today','week','total']) {
  for (const desc of [true,false]) {
    const list=via({sort:key,desc});
    const values=list.map(r=>r[key]).filter(n=>n!=null);
    assert.ok(values.length && list.slice(values.length).every(r=>r[key]==null));
    assert.ok(values.slice(1).every((n,i)=>desc?n<=values[i]:n>=values[i]));
  }
}
assert.equal(via({},new Set([first.out]))[0].out,first.out);
assert.deepEqual(via({saved:true},new Set([first.out])),[first]);
const filtered=C.settings({level:4,fee:1000,prices:{invalid:44,[first.out]:-1,[first.lines[0].id]:'5'},favorites:[first.out,'bad']},data);
assert.equal(filtered.level,3);
assert.equal(filtered.fee,130);
assert.equal(Object.keys(filtered.prices).length,0);
assert.deepEqual([...filtered.favorites],[first.out]);
const csv=C.csv([first,unknown],config,data.to);
assert.ok(csv.startsWith('\ufeff') && csv.includes(first.name) && !csv.includes('null') && !csv.includes('NaN'));
assert.equal(csv.trim().split('\r\n').length,3);
assert.ok(C.csv([{...first,name:'=1+1'}],config,data.to).includes("'=1+1"));

const item = (id,name,price)=>({objectId:String(id),name,grade:3,currentPrice:price,pic:'https://playerhub.df.qq.com/playerhub/60004/object/'+id+'.png',lastUpdate:'2026-12-30 16:15'});
const testPage={page:1,total:4,totalPages:1,recipes:Object.keys(C.stations).map((place,i)=>({
  place,output:item(10000000100+i,'物品'+i,100),requiredLevel:3,perCount:1,
  materialsCount:1,materials:[{...item(10000000000,'共享材料',10),unitPrice:10,requiredCount:2,hasPrice:true}],
  durationsByLevel:{3:{formula_id:200+i,duration_seconds:3600}},
  estimatedMaterialCost:20,estimatedProfit:67,feeRate:0.13,todayMaxProfit:67,sevenDayMaxProfit:100
}))};
const record=build([testPage],{rows:[],checked:'2026-12-30'});
const ctx={window:{}};
vm.runInNewContext(encode(record),ctx,{timeout:500});
assert.equal(ctx.window.CRAFT_DATA.recipes.length,4);
assert.equal(Object.keys(record.items).length,5);
for(const tamper of [p=>p.stale=true,p=>p.total=3,p=>p.totalPages=2,p=>p.recipes[0].output.name='<script>',p=>p.recipes[1].output.pic='https://example.org/x',p=>p.recipes[1].materials[0].currentPrice=9,p=>p.recipes[0].estimatedProfit=999]) {
  const broken=structuredClone(testPage); tamper(broken);
  assert.throws(()=>build([broken]));
}
console.log('制造分级耗时、成本、扣费、保本价、缺价排名、查询、导出和数据更新校验通过。');

const obs=(t,price)=>({t,price,kind:'public'});
const regular=C.historical(example,{
  '731':[obs(0,1000),obs(1,1050),obs(3,200)],
  '881':[obs(0,200),obs(2,225),obs(3,450)],
  '882':[obs(0,450),obs(1,405),obs(2,100),obs(3,340)]
});
assert.deepEqual(regular.profits,[{t:0,price:1110,kind:'profit'},{t:3,price:-1508,kind:'profit'}]);
assert.deepEqual(regular.costs.map(p=>[p.t,p.price]),[[0,1500],[2,875],[3,2030]]);
const incomplete=C.historical(example,{'731':[obs(0,1000)],'881':[obs(0,2)]});
assert.equal(incomplete.profits.length,0);
assert.equal(incomplete.costs.length,0);
assert.equal(incomplete.output[0].price,1000);
console.log('同小时原料合计、负收益、时刻交集和缺价断档通过。');

const M = require('../market-core.js');
const {hourly,pack,ensureAvailable}=require('../tools/update-crafting-history.cjs');
const chart={objectId:'37260500001',name:'4.6x30mm AP SX',days:7,granularity:'30m',klineCount:7,klines:[
  {time:'2026-12-30 23:30',close:3667,count:6},
  {time:'2026-12-31 00:00',close:3700,count:6},
  {time:'2026-12-31 00:30',close:3667,count:6},
  {time:'2026-12-31 01:30',close:null,count:0},
  {time:'2026-12-31 02:30',close:3899,count:4},
  {time:'2026-12-31 03:00',close:3500,count:4},
  {time:'2026-12-31 03:30',close:3600,count:2}
]};
const windowEnd=M.parseTime('2026-12-31 03:55');
const parse=d=>hourly(d, chart.objectId, chart.name,windowEnd);
const compressed=pack(parse(chart));
assert.equal(compressed.start,'2026-12-31T00:00+08:00');
assert.deepEqual(compressed.ticks,[[3667,2],null,3899]);
assert.deepEqual(M.unpack(compressed).map(p=>[M.asText(p.t),p.price]),
  [['2026-12-31 00:00',3667],['2026-12-31 01:00',3667],['2026-12-31 03:00',3899]]);
for(const alter of [d=>d.objectId='000',d=>d.name='别的物品',d=>d.stale=true,d=>d.granularity='1d',
  d=>d.klines[0].close=-1,d=>d.klines[1].time=d.klines[0].time,d=>d.klines.pop()]){
  const broken=structuredClone(chart);alter(broken);assert.throws(()=>parse(broken));
}
assert.throws(()=>pack(new Map()));
assert.throws(()=>ensureAvailable({status:()=>429,headers:()=>({'retry-after':'3600'})},'123'),/已停止.*3600/);
assert.throws(()=>ensureAvailable({status:()=>503,ok:()=>false},'123'),/暂不可用/);
assert.doesNotThrow(()=>ensureAvailable({status:()=>200,ok:()=>true},'123'));
console.log('制造历史收盘价、跨日对齐、不完整时段排除、压缩与数据源校验通过。');

const {readHourlyFile}=require('../tools/update-crafting-history.cjs');
const savedHourly={source:'aitags',id:'15040010017',item:'火药',
  labels:['2026-12-31 00:00','2026-12-31 01:00','2026-12-31 02:00'],values:[20430,null,20700]};
const parseSaved=d=>readHourlyFile(d, savedHourly.id, savedHourly.item, windowEnd);
assert.deepEqual([...parseSaved(savedHourly).values()],[20430,20700]);
assert.throws(()=>parseSaved({...savedHourly,id:'15040010021'}));
assert.throws(()=>parseSaved({...savedHourly,item:'枪械零件'}));
assert.throws(()=>parseSaved({...savedHourly,labels:['2026-12-31 01:30'],values:[12000]}));
const archive=JSON.parse(fs.readFileSync(require.resolve('../data/crafting-history.js'),'utf8')
  .slice('window.CRAFT_HISTORY = '.length).trim().slice(0,-1));
const decoded=Object.fromEntries(Object.entries(archive).map(([id,series])=>[id,M.unpack(series)]));
let jointCount=0;
for(const row of catalog){
  const {profits}=C.historical(row,decoded);
  if(!profits.length)continue;
  jointCount++;
  const maps=[row.out,...row.materials.map(m=>m.id)].map(id=>[id,new Map(decoded[id].map(p=>[p.t,p.price]))]);
  for(const t of [profits[0],profits.at(-1)]){
    const prices=Object.fromEntries(maps.map(([id,map])=>[id,map.get(t.t)]));
    assert.ok(Object.values(prices).every(x=>Number.isFinite(x)&&x>0));
    assert.equal(t.price,C.calculate(row,3,130,prices).profit);
  }
}
assert.ok(jointCount>0);
console.log('已验证两种整点报价格式，并对 '+jointCount+' 项配方的首尾利润逐项复算。');
