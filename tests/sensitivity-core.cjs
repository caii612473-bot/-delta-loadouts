'use strict';
const assert = require('node:assert/strict');
global.window = {};
require('../sensitivity-core.js');
const C = window.SensitivityCore;
const approx = (a,b) => assert.ok(Math.abs(a-b)<1e-9, a+' vs '+b);
const config = { input:'mouse', dpi:800, turn:180, cm:17, fov:90 };
approx(C.distance360(config),34);
for (const turn of [45,90,180,360]) {
  const c = { ...config, turn, cm:34*turn/360 };
  const gain = C.angularGain(c,1,1440);
  approx(gain*34*800/2.54,2*Math.PI);
  approx(C.angularGain(c,1.1,1440)/gain,1.1);
  approx(C.angularGain(c,1,800),gain);
  approx(C.angularGain({...c,unitsPerCm:200},1,800)*200*34,2*Math.PI);
}
assert.equal(C.distance360({...config,cm:0}),null);
const preset={ ...config,cm:0,base:1.2 };
const measured={ ...config,base:1.2 };
const result=C.gameSetting(measured,1.05);
approx(result.value,1.26);
approx(result.target,34/1.05);
approx(result.measured,34);
approx(C.gameSetting(measured,0.9).value,1.08);
approx(C.testDistance(preset),32);
approx(C.gameSetting(preset,1.1).value,1.32);
assert.equal(C.gameSetting(preset,1.1).measured,null);
// Later calibration changes the game's input, never the recorded range's speed.
for (const turn of [45,90,180,360]) {
  const reference={ base:1.2,turn,cm:40*turn/360 };
  const adjusted=C.gameSetting(preset,1.1,reference);
  approx(adjusted.value,1.65);
  approx(adjusted.measured,40);
  approx(adjusted.target,32/1.1);
  approx(C.gameSetting(measured,1.05,reference).value,1.2*40*1.05/34);
}
for(const [, , fov] of C.optics) {
  const test={...preset,fov};
  const target=C.gameSetting(test,0.95).target;
  approx(target*C.angularGain(test,0.95,920)*test.dpi/2.54,2*Math.PI);
}
for(const factor of [0,-1,null,Infinity,NaN]) assert.equal(C.gameSetting(measured,factor),null);
assert.equal(C.gameSetting({...measured,input:'drag'},1.05),null);
assert.equal(C.gameSetting({...measured,base:0},1.05),null);
assert.equal(new Set(C.optics.map(([scope])=>C.settingName(scope))).size,6);
approx(C.angularGain({...config,input:'drag'},1,450)*450,C.radians(90)*1.05);
assert.equal(C.optics.length,6);
let seed=16141;
const random=()=> (seed=seed*16807%2147483647)/2147483647;
for (const fov of [8, ...C.optics.map(l=>l[2]),130]) {
  for(const size of [[320,680],[390,844],[844,390],[1440,900],[2560,1080]]) {
    const view=C.view(...size,fov);
    for (const pattern of ['wide','mixed','fine']) {
      for(const n of [10,20,30]) {
        const targets=C.targets(n,view,pattern,random);
        assert.equal(targets.length,n);
        assert.equal(targets.filter(t=>t.x<0).length,n/2);
        for(const t of targets) {
          assert.ok(targets.some(q=>q.x===-t.x && q.y===-t.y));
          const x=Math.abs(Math.tan(t.x))*view.focal, y=Math.abs(Math.tan(t.y)/Math.cos(t.x))*view.focal;
          const r=Math.tan(t.radius)*view.focal;
          assert.ok(x+r<view.width*0.5 && y+r<view.height*0.5, JSON.stringify({x,y,r,size,fov}));
          assert.ok(Math.abs(t.x)>t.radius*2);
        }
      }
    }
  }
}
console.log('六镜别、视野和屏宽、镜像靶位、实测距离、DPI 与网页转速通过');
const target={x:0.4,y:0.1,radius:0.032};
const move=(t,f,time)=>({x:t.x*f,y:t.y*f,t:time});
const evalOne=(moves,expired=false)=>C.evaluate(target,moves,450,expired);
const short=evalOne([move(target,0.75,215),move(target,1,320)]);
const over=evalOne([move(target,1.22,220),move(target,1,245)]);
assert.equal(short.bias,-1);
assert.equal(over.bias,1);
assert.ok(short.hit && over.hit && !short.firstHit && !over.firstHit);
assert.ok(short.corrections && over.corrections);
assert.equal(evalOne([move(target,1,300)]).bias,0);
assert.equal(evalOne([]).valid,false);
assert.equal(evalOne([{x:-0.5,y:0.5,t:30}]).valid,false);
assert.equal(evalOne([move(target,1,220)],true).valid,false);
assert.equal(evalOne([move(target,0.02,33),move(target,1,220)]).firstHit,true);
const v=C.view(1366,768,90);
function sample(gain, fn, n=20, ms=385) {
  const shots=C.targets(n,v,'mixed',random).map((t,i)=>{
    const f=fn(t,i);
    if(f==null) return C.evaluate(t,[],ms);
    return C.evaluate(t,[move(t,f,ms-160),move(t,1,ms-35)],ms);
  });
  return C.summarize(shots,gain);
}
const r1=sample(1,()=>0.79), r2=sample(1.1,()=>1.20);
assert.equal(C.decide([r1]).next,1.1);
assert.equal(C.decide([r2]).next,0.99);
assert.equal(C.decide([r1,r2]).next,1.05);
const r3=sample(1.05,()=>1);
assert.equal(C.decide([r1,r2,r3]).reason,'verify');
assert.equal(C.decide([r1,r2,r3,r3]).stable,true);
assert.equal(C.best([r1,r2,r3]).gain,1.05);
assert.equal(C.decide([r3,sample(1.05,()=>1,20,940)]).stable,false);
assert.equal(C.decide([r3,sample(1.02,()=>1)]).stable,false);
assert.equal(C.decide([sample(1,t=>t.x>0?1:0.73)]).next,1);
assert.equal(C.decide([sample(1,t=>t.x>0?1.3:0.6)]).next,1);
assert.equal(C.decide([sample(1,(_,i)=>i>5?null:0.65)]).reason,'sample');
assert.equal(C.best([sample(1,()=>null)]),null);
assert.equal(C.decide(Array(C.limit).fill(r1)).reason,'limit');
assert.equal(C.decide(Array(C.limit).fill(r1)).last,true);
assert.equal(C.fineTune(1,1),1.02);
assert.equal(C.fineTune(1,-1),0.98);
assert.equal(C.fineTune(C.minGain,-1),C.minGain);
assert.equal(C.fineTune(C.maxGain,1),C.maxGain);
assert.equal(C.decide([sample(C.minGain,()=>1.32)]).reason,'bound');
assert.equal(C.decide([sample(C.maxGain,()=>0.69)]).reason,'bound');
console.log('首次停点、补拉与过冲、方向冲突、无效样本、稳定和轮次上限通过');

// Each virtual user repeats the same physical movement with small symmetric noise.
// Only the tested page gain changes. No target or preferred gain is available to decide().
let runs=0;
for (const intended of [0.72,0.8,0.87,0.95,1,1.04,1.13,1.23,1.35]) {
  for (const count of [10,20,30]) for(let trial=0;trial<40;trial++) {
    const history=[];
    let d={next:1};
    for(let i=0;i<C.limit;i++) {
      const gain=d.next;
      history.push(sample(gain,()=>gain/intended+(random()-0.5)*0.035,count));
      d=C.decide(history);
      assert.ok(d.next>=C.minGain && d.next<=C.maxGain);
      if(d.stable || d.last) break;
    }
    const best=C.best(history);
    assert.ok(best && Math.abs(best.gain/intended-1)<0.085, JSON.stringify([intended,count,history.map(r=>r.gain)]));
    assert.ok(d.stable || (d.last && best.accurate), '未取得可复测值 '+intended);
    runs++;
  }
}
console.log(runs+' 组有噪声的模拟用户逐轮测试通过');

require('../sensitivity-axes.js');
const A=window.SensitivityAxes;
assert.equal(A.name('hip','x'),'水平灵敏度');
assert.equal(A.name('hip','y'),'垂直灵敏度');
assert.equal(A.name('dot','x'),'举枪瞄准水平灵敏度');
assert.equal(A.name('x6','y'),'举枪瞄准垂直灵敏度');
for(const [scope,,fov] of [...C.optics,['wide','',130],['fine','',8]]) {
  assert.equal(A.group(scope),scope==='hip'?'hip':'ads');
  for(const [w,h] of [[320,680],[390,844],[844,390],[1440,900],[2560,1080],[2600,480]]) {
    const frame=C.view(w,h,fov);
    for(const pattern of ['mixed','wide','fine']) for(const count of [12,20,32]) {
      const list=A.targets(count,frame,pattern,random);
      assert.equal(list.length,count);
      for(const axis of A.keys) for(const sign of [-1,1]) {
        assert.equal(list.filter(t=>t.axis===axis && Math.sign(t[axis])===sign).length,count/4);
      }
      for(const t of list) {
        assert.equal(t[t.axis==='x'?'y':'x'],0);
        assert.ok(Math.abs(t[t.axis])>t.radius*2);
        assert.ok(list.some(q=>q.x===-t.x && q.y===-t.y));
        const radius=frame.focal*Math.tan(t.radius);
        assert.ok(Math.abs(Math.tan(t.x))*frame.focal+radius<w/2);
        assert.ok(Math.abs(Math.tan(t.y))*frame.focal+radius<h/2);
        const s=C.evaluate(t,[move(t,1,260)],310);
        assert.equal(s.side,Math.sign(t[t.axis]));
        assert.ok(s.firstHit && s.valid);
      }
    }
  }
}
const axes={x:{base:1.2,turn:180,cm:17},y:{base:0.8,turn:30,cm:5}};
const both={...config,scope:'hip',axes};
assert.ok(A.validReference(axes));
for(const value of [0,NaN,-1,Infinity,360]) {
  assert.ok(!A.validReference({...axes,y:{...axes.y,turn:value}}));
}
assert.ok(!A.validReference({x:axes.x}));
assert.ok(!A.validReference({...axes,x:{...axes.x,cm:0}},axes));
approx(C.angularGain(A.asConfig(both,'x'),1,1600)*34*800/2.54,Math.PI*2);
approx(C.angularGain(A.asConfig(both,'y'),1,1600)*5*800/2.54,Math.PI/6);
function pairedRound(gains,ratios,count=20) {
  const shots=A.targets(count,v,'mixed',random).map(target=>{
    const ratio=ratios[target.axis];
    const fraction=typeof ratio==='function'?ratio(target):ratio;
    const path=fraction==null?[]:[move(target,fraction,180),move(target,1,310)];
    return {...C.evaluate(target,path,380),axis:target.axis};
  });
  return A.summarize(shots,gains,null);
}
const initial={x:1,y:1};
for(const count of [12,20,32]) {
  const first=pairedRound(initial,{x:0.74,y:1.28},count);
  const second=pairedRound({x:1.1,y:0.9},initial,count);
  assert.deepEqual(A.decide([first]).next,{x:1.1,y:0.9});
  assert.equal(A.decide([first,second]).stable,false);
  assert.equal(A.decide([first,second,second]).stable,true);
  const single=pairedRound(initial,{x:0.73,y:null},count);
  assert.deepEqual(A.decide([single]).next,{x:1.1,y:1});
  const conflict=pairedRound(initial,{x:t=>t.x<0?0.7:1.35,y:1.28},count);
  assert.deepEqual(A.decide([conflict]).next,{x:1,y:0.9});
  const partial=A.results({config:both,confirmed:false,rounds:[single]});
  assert.equal(partial.y.setting,null);
  approx(partial.x.setting.value,1.2);
  const record={config:both,confirmed:true,rounds:[first,second,second]};
  const picked=A.results(record);
  approx(picked.x.setting.value,1.32);
  approx(picked.y.setting.value,0.72);
  approx(picked.x.target,17/1.1);
  approx(picked.y.target,5/0.9);
  const recalculated=A.results({...record,reference:{x:axes.x,y:{base:0.7,turn:15,cm:3}}});
  approx(recalculated.x.setting.value,1.32);
  approx(recalculated.y.setting.value,0.7*6*0.9/5);
  approx(recalculated.y.target,2.5/0.9);
  const rough=A.results({...record,config:{...both,axes:{x:axes.x,y:{...axes.y,cm:0}}}});
  approx(rough.x.setting.value,1.32);
  assert.equal(rough.y.setting.measured,null);
  approx(rough.y.setting.value,0.72);
  const fixed=A.results({...record,config:{...both,axes:{x:axes.x,y:{...axes.y,cm:0}}},
    reference:{x:axes.x,y:{base:0.8,turn:30,cm:3}}});
  approx(fixed.y.setting.value,0.8*36*0.9/(32/0.8));
  // The applied value should reproduce the previous range speed on a retest,
  // including on an unmeasured axis with a non-unit starting value.
  const presetAxis=base=>A.asConfig({...both,axes:{x:axes.x,y:{base,turn:30,cm:0}}},'y');
  approx(C.angularGain(presetAxis(0.8),0.9,1400),C.angularGain(presetAxis(0.72),1,1400));
  approx(C.angularGain(presetAxis(0.8),1,1400)/C.angularGain(presetAxis(1.2),1,1400),2/3);
}
console.log('水平、垂直镜像靶位、独立转速与决策、单轴样本不足、俯仰角和双向重算通过');
let pairs=0;
for(const count of [12,20,32]) for(const x of [0.8,0.97,1,1.13,1.25]) for(const y of [0.82,0.93,1,1.09,1.23]) {
  for(let n=0;n<8;n++) {
    const history=[];
    let next=initial;
    for(let i=0;i<C.limit;i++) {
      history.push(pairedRound(next,{x:()=>next.x/x+(random()-0.5)*0.04,y:()=>next.y/y+(random()-0.5)*0.04},count));
      const d=A.decide(history);
      if(d.stable || d.last) break;
      next=d.next;
    }
    const result=A.results({config:both,rounds:history,confirmed:false});
    assert.ok(Math.abs(result.x.r.gain/x-1)<0.09 && Math.abs(result.y.r.gain/y-1)<0.09,JSON.stringify({x,y,count,n}));
    pairs++;
  }
}
console.log(pairs+' 组双向灵敏度独立模拟通过');
