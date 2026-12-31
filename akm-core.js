// AKM observations and shared game panel tuning. All values describe the game UI.
(function(scope) {
  'use strict';
  const performanceBarrel='13020000355', quiet='13130000169';
  const control={'1':[0,50],'3':[50,50],'8':[0,100]};
  const ammo=['LP · 1 级','T45M · 2 级','PS · 3 级','BP · 4 级','SUB · 4 级','AP · 5 级','SUB · 5 级'];
  const metrics=[
    '全自动垂直后坐','全自动水平后坐','单点垂直后坐','单点水平后坐','开火武器晃动',
    '举镜时间','跑射延迟','举镜移动速度','换弹时间','空仓换弹','收枪时间','切枪时间',
    '呼吸晃动范围','屏息时长','移动镜头晃动','开火镜头晃动','受击上抬','屏息后坐倍率',
    '站姿散布','最大开火散布','枪口初速','有效射程'
  ];
  const units=['×','×','×','×','×','ms','ms','m/s','s','s','s','s','°','s','×','×','×','×','°','°','m/s','m'];
  const larger=i=>[7,13,20,21].includes(i);
  const round=(n,i)=>+n.toFixed(i>=7&&i<=11?3:i===5?0:[6,20,21].includes(i)?1:2);
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  const initial=profile=>profile.map(a=>a[5]);
  const effects=(a,v)=>{
    const factor=(v-a[5])/(a[3]-a[5]),changes=[];
    for(let j=6;j<a.length;j+=2)changes.push([a[j],+(a[j+1]*factor).toFixed(3)]);
    return changes;
  };
  function rules(data) {
    const w=data.guns.akm, mods={...w.mods,[performanceBarrel]:[2,2,2,4,-10]};
    const more=Object.keys(mods).filter(id=>id.startsWith('1314')&&!w.slots.find(r=>r[0]==='8')[2].includes(id));
    const adds=w.adds.concat(w.slots.find(r=>r[0]==='2')[2].filter(id=>id!==performanceBarrel).map(id=>['2',id,'8','前握把',more]));
    return {...data,guns:{...data.guns,akm:{...w,mods,adds}}};
  }
  // Interpolate score-dependent measures separately from part-specific multipliers.
  const curves=[
    [1,[5,6,7],[
      [2,799,419,.769],[12,751,419,.769],[15,712,419,.769],[18,674,419,.769],[20,650,419,.769],
      [23,617,419,.769],[26,587,394,.951],[32,514,327,1.368],[33,502,317,1.421],
      [39,437,267,1.655],[41,417,253,1.705],[42,408,247,1.726],[43,399,242,1.745],
      [45,382,232,1.774],[46,375,227,1.786],
      [47,367,223,1.796],[48,361,220,1.804],[49,355,217,1.81],[50,349,215,1.815],[51,344,213,1.819],
      [52,339,211,1.822],[53,333,210,1.824],[54,327,209,1.825],[55,321,198,1.888],[56,314,187,1.949],
      [57,308,177,2.009],[58,302,168,2.067],[59,296,159,2.123],[60,289,150,2.178],[61,283,142,2.231],
      [62,277,134,2.283],[63,270,127,2.332],[66,250,108,2.47],[75,212,73,2.773],[83,184,63,2.88],[87,170,63,2.881]
    ]],
    [2,[12,13,14,15,17],[
      [20,.8,6,2.4,1.5,.95],[36,.64,10.6,1.9,1.32,.95],[43,.52,15,1.4,1.22,.95],[49,.43,18.38,1.11,1.11,.95],
      [52,.41,19.53,1.03,1.06,.95],[54,.4,19.93,1,1.02,.95],[55,.4,20,1,1,.95],
      [56,.37,21.3,.93,.91,.94],[58,.32,24.17,.8,.74,.91],[60,.27,27.4,.69,.56,.89],
      [61,.24,29.15,.64,.48,.88],[63,.2,32.88,.55,.3,.85],[68,.13,43,.39,.18,.8],[78,.12,50,.3,.12,.76]
    ]],
    [3,[18,19],[[10,3.85,9.52],[37,2.99,7.38],[41,2.84,7.02],[45,2.68,6.62],[49,2.51,6.2],
      [53,2.33,5.75],[57,2.16,5.32],[61,2.01,4.95],[65,1.87,4.6],[69,1.75,4.31],[85,1.4,3.45],[105,1.08,2.66],[130,.81,2]]]
  ];
  function interpolate(out,stats,tables=curves) {
    for(const [col,keys,table] of tables){
      const x=clamp(stats[col],table[0][0],table[table.length-1][0]);
      let k=1;
      while(table[k][0]<x)k++;
      const a=table[k-1],b=table[k],t=(x-a[0])/(b[0]-a[0]);
      keys.forEach((i,j)=>out[i]=a[j+1]+(b[j+1]-a[j+1])*t);
    }
    return out;
  }
  function create(d,kit,preview) {
    const profile=id=>d.profiles[d.tunes[id]];
    const idsFor=set=>Object.values(set);
    const supports=set=>({
      laser:idsFor(set).some(id=>/镭指/.test(kit.parts[id].name)),
      pod:idsFor(set).some(id=>/脚架/.test(kit.parts[id].name))
    });
    function clean(set,state={},old=set) {
      const allowed=supports(set),out={};
      for(const flag of ['laser','pod'])if(state[flag]===true&&allowed[flag])out[flag]=true;
      for(const k of Object.keys(set).sort()){
        const a=profile(set[k]),v=state[k];
        if(set[k]!==old[k]||!a||!Array.isArray(v)||v.length!==a.length)continue;
        if(a.every((r,i)=>Number.isFinite(v[i])&&v[i]>=r[2]&&v[i]<=r[3]&&Math.abs((v[i]-r[2])/r[4]-Math.round((v[i]-r[2])/r[4]))<1e-6)
           &&v.some((n,i)=>n!==a[i][5]))out[k]=v.slice();
      }
      return out;
    }
    function decode(set,text) {
      if(typeof text!=='string'||text.length>1400)return {};
      try{return clean(set,JSON.parse(text)||{});}catch{return {};}
    }
    function encode(state) {return Object.keys(state).length?JSON.stringify(state):'';}
    const residuals={},handlingOffsets={},movementOffsets={};
    for(const [id,p] of Object.entries(preview?{}:kit.parts)){
      const stats=p.mods.map((v,i)=>v+kit.w.base[i]);
      // Normalize dependent attachments against the parent used for the observation.
      const parent=d.parents[id],a=parent?kit.parts[parent].mods:[0,0,0,0,0];
      // Some stocks and grips change aim movement separately. Match their
      // observed sprint delay to the handling curve before combining scores.
      const knot=!parent&&curves[0][2].find(r=>r[2]===d.parts[id][6]);
      if(knot){
        handlingOffsets[id]=knot[0]-stats[1];stats[1]=knot[0];
        movementOffsets[id]=d.parts[id][7]-knot[3];
      }
      const ref=interpolate(d.base.slice(),a.map((v,i)=>v+kit.w.base[i]));
      const solo=interpolate(d.base.slice(),a.map((v,i)=>v+stats[i]));
      residuals[id]=d.parts[id].map((v,i)=>v/d.base[i]*ref[i]/solo[i]);
      if(knot)residuals[id][7]=1;
    }
    function tune(v,set,state,pod,walk=set[2]===performanceBarrel?4.2:3.52) {
      const totals={};
      for(const k of Object.keys(set)){
        if(!state[k])continue;
        profile(set[k]).forEach((a,j)=>{
          for(const [name,n] of effects(a,state[k][j]))totals[name]=(totals[name]||0)+n/100;
        });
      }
      const val=k=>totals[k]||0;
      const ads=1+val('举枪瞄准速度')+val('举镜瞄准速度')+val('开镜速度');
      for(let i=0;i<4;i++)if(v[i]>0)v[i]=Math.max(.05,v[i]-val('额外后坐力控制')*.61*(pod ? .5 : 1));
      v[4]/=1+val('开火时武器稳定性');
      v[5]/=ads;v[6]/=ads;
      v[7]=Math.max(.1,v[7]+walk*val('瞄准时移动速度'));
      v[12]/=Math.max(.2,1+val('瞄准时呼吸稳定性'));v[13]*=Math.max(.2,1+val('瞄准时呼吸稳定性'));
      v[14]/=1+val('移动时据枪稳定性');v[20]*=1+val('枪口初速');
    }
    function controlReading(sample,state) {
      const v=d.control.slice();
      if(sample===4)v.splice(5,3,...(state.laser?[321,184.4,2.009]:[434,263.5,1.705]));
      if(state.laser)v.splice(18,2,2.01,4.95);
      if(state.pod){v.splice(0,5,.13,.2,.13,.2,.4);v[12]=.12;}
      return v;
    }
    function analyze(set,stats,state={}) {
      if(preview){
        const result=preview(set,stats,state);
        if(Object.keys(set).some(k=>state[k])){
          tune(result.v,set,state,state.pod,result.walk);
          result.reference=false;
        }
        result.v=result.v.map((v,i)=>i>=20?+v.toFixed(2):round(v,i));
        return result;
      }
      const ids=idsFor(set),short=set[2]===performanceBarrel,silent=set['2>6']===quiet;
      const sample=d.examples.findIndex(row=>Object.keys(row.set).length===ids.length&&Object.keys(row.set).every(k=>row.set[k]===set[k]));
      const active=stats.slice();
      if(state.laser){active[1]+=16;active[3]+=12;}
      const tuned=Object.keys(state).filter(k=>set[k]);
      const preset=sample>=3&&tuned.length===3&&Object.keys(control).every(k=>state[k]?.join()===control[k].join());
      const status=state.laser?(state.pod?'both':'laser'):(state.pod?'pod':'');
      let reference=sample>=0||ids.length===1;
      let v;
      if(sample===4&&status)v=d.verified[status].slice();
      else if(sample>=0&&!status)v=d.examples[sample].data.slice();
      else {
        for(const id of ids)active[1]+=handlingOffsets[id]||0;
        v=interpolate(d.base.slice(),active);
        for(const id of ids){
          const ratios=residuals[id];
          for(let i=0;i<v.length;i++)v[i]*=ratios[i];
        }
        v[7]=Math.max(.1,ids.reduce((speed,id)=>speed+(movementOffsets[id]||0),v[7]));
        if(state.pod){for(let i=0;i<5;i++)v[i]*=.5;v[12]*=.2;}
        if(status)reference=false;
      }
      if(preset)v=controlReading(sample,state);
      // The score rounds to a whole point. Keep the unrounded falloff distance.
      v[20]=ids.reduce((speed,id)=>speed+d.parts[id][20]-525,525);
      const distance=v[20]*40/525-(short?10:0);
      v[21]=distance;
      if(!preset&&tuned.length){
        // Retain continuity around the measured three-slider calibration.
        if(sample>=3){
          const factor=Math.max(0,Math.min((state[1]?.[1]||0)/50,(state[3]?.[1]||0)/50,((state[8]?.[1]??50)-50)/50));
          const estimated=v.slice(),target=controlReading(sample,state);
          tune(estimated,set,control,state.pod);
          tune(v,set,state,state.pod);
          v=v.map((n,i)=>n+(target[i]-estimated[i])*factor);
        }else tune(v,set,state,state.pod);
        reference=false;
      }
      v=v.map(round);
      return {v,reference,sample,short,rpm:silent?522:600,walk:short?4.2:3.52,thresholds:[0,v[21],round(distance*(short?1.5:1.75),21)]};
    }
    function gap(values,limits){
      // A zero pair represents unavailable full-auto readings, not zero recoil.
      if((d.singleOnly||!values[0])&&limits.some(({i})=>i<2))return Infinity;
      if(d.noRecoil&&limits.some(({i})=>i<5))return Infinity;
      return limits.reduce((total,{i,sign,value})=>total+Math.max(0,sign*(values[i]-value))/d.base[i],0);
    }
    // Compare with the same parts at neutral settings. Normalize changes by
    // their useful range, with diminishing returns for very large changes.
    function gain(base,v,weights){
      const ratio=i=>(larger(i)?1:-1)*(v[i]-base[i])/Math.max(.1,base[i]);
      const recoil=d.noRecoil?0:(d.singleOnly||base[0]===0)
        ? .47*ratio(2)+.35*ratio(3)+.18*ratio(4)
        :.36*ratio(0)+.27*ratio(1)+.11*ratio(2)+.08*ratio(3)+.18*ratio(4);
      const handling=.48*ratio(5)+.3*ratio(6)+.22*ratio(7);
      const stability=.44*ratio(12)+.27*ratio(13)+.29*ratio(14);
      // Hip spread is independent of the available precision sliders.
      return (weights[0]*Math.tanh(recoil/.16)+weights[1]*Math.tanh(handling/.14)
        +weights[2]*Math.tanh(stability/.38)+weights[4]*Math.tanh(ratio(20)/.12))
        /Math.max(1,weights.reduce((a,b)=>a+b,0))
        -.35*Math.max(0,-ratio(12)-.25)**2;
    }
    function optimize(set,stats,{weights,limits=[],state={}}){
      const previous=clean(set,state),fixed={...previous},axes=[];
      for(const k of kit.order){
        const spec=profile(set[k]);
        // Eye relief and magnification are personal choices with no panel score.
        if(!spec||spec[0][0]==='瞳距')continue;
        delete fixed[k];
        spec.forEach((a,j)=>{
          const ticks=Math.round((a[3]-a[2])/a[4]);
          const index=n=>Math.round((n-a[2])/a[4]);
          axes.push({k,j,a,spec,ticks,mid:index(a[5]),start:index(previous[k]?.[j]??a[5])});
        });
      }
      const base=analyze(set,stats,fixed).v;
      const neutral=axes.map(x=>x.mid);
      const trial=point=>{
        const next={...fixed};
        let travel=0;
        for(let i=0;i<axes.length;i++){
          const {k,j,a,spec,mid,ticks}=axes[i],t=point[i];
          if(t===mid)continue;
          (next[k]??=initial(spec))[j]=+(a[2]+a[4]*t).toFixed(5);
          travel+=((t-mid)*2/ticks)**2;
        }
        const v=travel?analyze(set,stats,next).v:base;
        const merit=gain(base,v,weights)-.014*travel;
        return {point,next,merit,travel,gap:gap(v,limits)};
      };
      let best=trial(neutral);
      function consider(point) {
        const r=trial(point);
        if(r.gap<best.gap||r.gap===best.gap&&(r.merit>best.merit+1e-9||
          Math.abs(r.merit-best.merit)<1e-9&&r.travel<best.travel))best=r;
      }
      if(axes.some(x=>x.start!==x.mid))consider(axes.map(x=>x.start));
      // First span the full range of each slider, then search neighboring
      // legal ticks. Never round a proposed setting outside the game range.
      for(const step of [25,10,5,1]){
        for(let i=0;i<axes.length;i++){
          const current=best.point[i],max=axes[i].ticks;
          const ticks=step===25?[0,25,50,75,max]:[-2,-1,1,2].map(j=>current+step*j);
          for(const t of ticks){
            if(t<0||t>max||t===current)continue;
            const point=best.point.slice();point[i]=t;
            consider(point);
          }
        }
      }
      const tuned=clean(set,best.next);
      return {tune:encode(tuned),gap:gap(analyze(set,stats,tuned).v,limits),
        bonus:best.merit*12,adjustable:axes.length>0};
    }
    return {analyze,clean,encode,decode,profile,supports,gap,optimize};
  }
  scope.SolAKM={create,rules,ammo,metrics,units,larger,round,control,initial,effects,interpolate,curves};
})(typeof window==='undefined'?module.exports:window);
