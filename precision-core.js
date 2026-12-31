// Additional game panels. The AKM examples and their calibration stay local to AKM.
(function(scope){
  'use strict';
  const A=scope.SolAKM,src=scope.PRECISION_DATA,ak=scope.AKM_DATA;
  const has=k=>k==='akm'||Object.prototype.hasOwnProperty.call(src.guns,k);
  const profiles=ak.profiles.concat(src.profiles),tunes={...ak.tunes,...src.tunes};
  const tunable=new Set(['akm']);
  for(const [key,g] of Object.entries(src.guns)){
    if(Object.keys(g.sampled).some(id=>{
      const spec=profiles[tunes[id]];
      return spec&&spec[0][0]!=='瞳距';
    }))tunable.add(key);
  }
  const canTune=key=>tunable.has(key);
  // M4A1 readings with several attachments. Preserve the measured bend in
  // the high-handling range instead of drawing a straight line across it.
  const handlingSamples=[
    [69,233,114,2.491],[70,230,108,2.534],[71,226,103,2.575],[72,223,98,2.614],
    [73,219,93,2.651],[74,216,89,2.685],[75,212,85,2.718],[76,209,82,2.749],
    [78,202,76,2.803],[79,198,73,2.827],[81,191,69,2.868],[82,187,67,2.885],
    [83,184,66,2.899],[85,177,64,2.92],[87,170,63,2.931]
  ];
  const [handlingCurve,stabilityCurve,spreadCurve]=A.curves;
  const merge=(rows,points)=>[...rows.filter(r=>!points.some(p=>p[0]===r[0])),...points].sort((a,b)=>a[0]-b[0]);
  const adsCurve=[[1,[5],merge(handlingCurve[2],[[36,469],[37,458],[38,447],[40,427],[44,390],
    [64,263],[65,256],[67,244],[68,238],...handlingSamples])]];
  const curves=[
    [1,[6,7],handlingCurve[2].filter(r=>r[0]<65).map(([x,,delay,speed])=>[x,delay,speed])
      .concat(handlingSamples.map(([score,,delay,speed])=>[54+score-58,delay,1.825+(speed-1.908)*3.52/3.416]))],
    [2,stabilityCurve[1],merge(stabilityCurve[2],[
      [39,.64,12.28,1.67,1.3,.95],[40,.61,12.9,1.59,1.28,.95],[41,.57,13.53,1.52,1.26,.95],
      [44,.5,15.47,1.34,1.21,.95],[45,.48,16.1,1.28,1.19,.95],[51,.41,19.22,1.05,1.08,.95],
      [64,.18,34.83,.51,.28,.84],[66,.15,38.8,.44,.23,.82],[67,.14,40.75,.41,.21,.81],
      [69,.13,44.39,.36,.17,.78],[71,.12,47.36,.33,.12,.76],[73,.12,49.32,.31,.12,.76]
    ])],spreadCurve
  ];
  const adsTime=score=>A.interpolate([],[0,score],adsCurve)[5];
  // Slot availability also depends on the selected barrel or handguard.
  function slotsFor(k,gun){
    const blocks=gun.blocks.slice(),adds=gun.adds.slice();
    const panels=['13320000001','13320000005','13320000010','13320000015','13320000020'];
    const longGrips=['13140000039','13140000044','13140000034'];
    const exclude=(barrel,slot,ids)=>{
      for(const id of ids)blocks.push(['2',barrel,slot,id]);
    };
    if(k==='svch')return {slots:gun.slots.map(([slot,name,ids])=>
      [slot,name,slot==='3'?ids.filter(id=>id!=='13040000235'):ids])};
    if(k==='m14'||k==='m7'){
      for(const id of gun.slots.find(r=>r[0]==='2')[2])adds.push(['2',id,'2>6','枪口',['13130000229']]);
      if(k==='m14')return {adds:adds.filter(r=>r[1]!=='13050000233')};
      exclude('13020000518','17',panels);
    }
    if(k==='kc17')exclude('13020000554','2>6',['']);
    if(k==='aug')exclude('13020000365','20',panels);
    if(k==='p90')exclude('13020000473','2>19',['']);
    if(k==='uzi'){
      for(const slot of ['4>8','4>19','4>20'])blocks.push(['4','13050000280',slot,'']);
    }
    if(k==='mdr'){
      exclude('13020000615','8',['']);
      exclude('13020000615','17',['']);
      for(const slot of ['34','35'])exclude('13020000615',slot,['']);
    }
    if(k==='kc17'||k==='mk47')exclude(k==='kc17'?'13020000553':'13020000560','8',
      [...longGrips,'13140000024','13140000030','13140000028']);
    if(k==='scar-h')exclude('13020000392','8',longGrips);
    if(k==='ar57'){
      exclude('13020000592','2>6',['13130000172']);
      exclude('13020000593','2>6',['']);
    }
    if(k==='k437'){
      exclude('13020000546','2>6',['']);
      exclude('13020000541','20',['13160000018']);
      exclude('13020000543','19',['13160000018']);
      for(const id of ['13020000546','13020000543']){
        for(const slot of ['19','20'])exclude(id,slot,panels);
      }
    }
    if(k==='m700'){
      // The 3/7 optic is already mounted at stock. Equipping it again
      // would charge for it twice and change the displayed scores.
      const stock='13110000057';
      return {factoryOptic:stock,scoreOnly:true,slots:gun.slots.map(([slot,name,ids])=>[slot,name,slot==='11'?ids.filter(id=>id!==stock):ids]),
        adds:adds.filter(r=>r[1]!==stock)};
    }
    if(k==='pkm')return {adds:adds.filter(r=>r[1]!=='13020000625'),blocks:blocks.filter(r=>r[1]!=='13020000625')};
    if(k==='k416'){
      for(const id of ['13020000492','13020000362','13020000493']){
        for(const slot of ['19','20'])exclude(id,slot,panels);
      }
    }
    return {blocks,adds};
  }
  function rules(input){
    const data=A.rules(input);
    for(const [k,row] of Object.entries(src.guns)){
      const gun=data.guns[k];
      data.guns[k]={...gun,...slotsFor(k,gun),scoreOnly:!row.bands.length,base:row.stats,caliber:row.caliber,mods:{...gun.mods,...row.changes}};
    }
    return data;
  }
  function previewFor(d,kit,key){
    // ADS time depends on handling score. The other curves describe changes
    // relative to each weapon's own unmodified handling, stability and spread.
    const zero=[0,0,0,0,0],stock=kit.parts[kit.w.factoryOptic]?.mods||zero;
    const mainOptics=new Set(kit.slotsFor({},'11'));
    // Score changes on a replacement optic are relative to the empty slot.
    // The starting detail panel includes the factory optic's own modifiers.
    // On SV-98 and R93 the stock and barrel ADS times follow the curve
    // five points below the displayed score. Keep that score for ranking.
    const adsOffset=key==='sv-98'||key==='r93'?-5:stock[1];
    const anchor=[0,54+stock[1],55+stock[2],53,0],handling=d.stats[1]+adsOffset;
    const ref=A.interpolate([],anchor,curves),ads=adsTime(handling);
    const curveIndices=[6,12,13,14,15,17,18,19];
    function project(offset){
      const relative=A.interpolate([],anchor.map((v,i)=>v+offset[i]),curves);
      const v=d.base.slice();
      for(const i of curveIndices)v[i]*=relative[i]/ref[i];
      v[7]+=(relative[7]-ref[7])*d.walk/3.52;
      v[5]*=adsTime(handling+offset[1])/ads;
      return v;
    }
    const residuals={},offsets={},movement={};
    const delays=Array.from({length:81},(_,i)=>d.base[5]*adsTime(handling+i-40)/ads);
    for(const [id,pairs] of Object.entries(d.sampled)){
      const part=kit.parts[id],parent=kit.parts[d.parents[id]];
      const before=parent?.mods||zero,after=part.mods.map((n,i)=>n+before[i]);
      if(mainOptics.has(id)){
        after[1]-=stock[1];after[2]-=stock[2];offsets[id]=-stock[1];
      }
      const ratios=d.base.map(()=>1);
      for(let j=0;j<pairs.length;j+=2)ratios[pairs[j]]=pairs[j+1];
      // Some foregrips boost ADS alone. Keep that multiplier independent
      // of the movement and sprint curves when adding other attachments.
      if(ratios[6]===1&&ratios[7]===1){
        offsets[id]=-part.mods[1];after[1]=before[1];
      }else if(!parent){
        const observed=ratios[5]*d.base[5];
        const nearest=delays.reduce((best,n,i)=>Math.abs(n-observed)<Math.abs(delays[best]-observed)?i:best,40);
        if(Math.abs(delays[nearest]-observed)<3){
          offsets[id]=nearest-40-part.mods[1];
          after[1]=nearest-40;
        }
      }
      const prev=project(before),solo=project(after);
      residuals[id]=ratios.map((ratio,i)=>solo[i]?ratio*prev[i]/solo[i]:1);
      movement[id]=prev[7]*ratios[7]-solo[7];
      residuals[id][7]=1;
    }
    // Dependent grips were read with their chassis attached. When that
    // chassis penalizes control, normalize its contribution only once.
    for(const [id,parent] of Object.entries(d.parents)){
      const penalty=-kit.parts[parent].mods[0],gain=kit.parts[id].mods[0];
      if(penalty<=0||gain<=0)continue;
      for(let i=0;i<5;i++){
        const r=residuals[parent][i];
        if(r<=1||residuals[id][i]>=1)continue;
        const weight=Math.min(1,gain/penalty)*(i===4 ? .75 : .35);
        residuals[id][i]*=r/(r-(r-1)*weight);
      }
    }
    return (set,stats,state)=>{
      const ids=Object.values(set),offset=stats.map((n,i)=>n-d.stats[i]);
      if(state.laser){offset[1]+=16;offset[3]+=12;}
      if(set[11])offset[2]-=stock[2];
      for(const id of ids)offset[1]+=offsets[id]||0;
      const v=project(offset),variant=ids.map(id=>d.variants[id]).find(Boolean)||d;
      const thresholds=variant.bands.map(row=>row[0]);
      let rpm=d.rpm,walk=d.walk,sprint=d.sprint;
      const positiveControl=ids.reduce((sum,id)=>sum+Math.max(0,kit.parts[id].mods[0]),0);
      const positiveSway=ids.reduce((sum,id)=>sum+(residuals[id]?.[4]<1?Math.max(0,kit.parts[id].mods[0]):0),0);
      for(const id of ids){
        const ratios=residuals[id];
        if(ratios){
          // Penalties measured below the stock control score are steeper.
          // Blend back toward the positive side when other parts offset them.
          const control=kit.parts[id].mods[0];
          const balanced=control<0?Math.min(1,positiveControl/-control):0;
          const sway=control<0?Math.min(1,positiveSway/-control):0;
          for(let i=0;i<20;i++){
            const r=ratios[i];
            v[i]*=i<5&&r>1&&balanced?1+(r-1)*(1-(i===4?sway*.75:balanced*.35)):r;
          }
          v[7]+=movement[id];
        }
        const extra=d.extra[id];
        if(extra){
          rpm+=extra[0];walk+=extra[1];sprint+=extra[2];v[20]+=extra[3];
          // A variant's damage table already includes its own range change.
          if(d.variants[id]!==variant){
            for(let i=1;i<thresholds.length;i++)thresholds[i]+=extra[3+i]||0;
          }
        }
      }
      if(state.pod){for(let i=0;i<5;i++)v[i]*=.5;v[12]*=.2;}
      v[7]=Math.max(.1,v[7]);
      v[21]=thresholds[1]??stats[4];
      const reference=!state.laser&&!state.pod&&(!ids.length||
        ids.length===1&&!!d.sampled[ids[0]]&&!d.parents[ids[0]]);
      return {v,reference,sample:-1,rpm,noRecoil:d.noRecoil,singleOnly:d.singleOnly||v[0]===0,walk:+walk.toFixed(3),sprint:+sprint.toFixed(3),
        thresholds:thresholds.map(n=>+n.toFixed(2)),ammo:variant.ammo,bands:variant.bands,damage:variant.damage};
    };
  }
  function forGun(key,kit){
    if(key==='akm')return {d:ak,model:A.create(ak,kit)};
    if(!has(key))return {};
    const d={...src.guns[key],singleOnly:!kit.w.mode.includes('全自动'),profiles,tunes,
      examples:[{name:'裸枪',set:{}}]};
    return {d,model:A.create(d,kit,previewFor(d,kit,key))};
  }
  scope.Precision={has,canTune,rules,forGun};
})(window);
