// Additional game panels. The AKM examples and their calibration stay local to AKM.
(function(scope){
  'use strict';
  const A=scope.SolAKM,src=scope.PRECISION_DATA,ak=scope.AKM_DATA;
  const has=k=>k==='akm'||Object.hasOwn(src.guns,k);
  // Slot availability also depends on the selected barrel or handguard.
  function slotsFor(k,gun){
    const blocks=gun.blocks.slice(),adds=gun.adds.slice();
    const panels=['13320000001','13320000005','13320000010','13320000015','13320000020'];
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
    if(k==='kc17'){
      exclude('13020000554','2>6',['']);
      exclude('13020000553','8',['13140000039','13140000044','13140000024','13140000030','13140000034','13140000028']);
    }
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
      data.guns[k]={...gun,...slotsFor(k,gun),base:row.stats,caliber:row.caliber,mods:{...gun.mods,...row.changes}};
    }
    return data;
  }
  function previewFor(d,kit){
    // ADS time depends on handling score. The other curves describe changes
    // relative to each weapon's own unmodified handling, stability and spread.
    const zero=[0,0,0,0,0],anchor=[0,54,55,53,0];
    const ref=A.interpolate([],anchor),ads=A.interpolate([],d.stats)[5];
    const curveIndices=[6,12,13,14,15,17,18,19];
    function project(offset){
      const relative=A.interpolate([],anchor.map((v,i)=>v+offset[i]));
      const v=d.base.slice();
      for(const i of curveIndices)v[i]*=relative[i]/ref[i];
      v[7]+=(relative[7]-ref[7])*d.walk/3.52;
      v[5]*=A.interpolate([],[0,d.stats[1]+offset[1],55,53])[5]/ads;
      return v;
    }
    const residuals={},offsets={},movement={};
    const delays=Array.from({length:81},(_,i)=>project([0,i-40,0,0,0])[5]);
    for(const [id,pairs] of Object.entries(d.sampled)){
      const part=kit.parts[id],parent=kit.parts[d.parents[id]];
      const before=parent?.mods||zero,after=part.mods.map((n,i)=>n+before[i]);
      const ratios=d.base.map(()=>1);
      for(let j=0;j<pairs.length;j+=2)ratios[pairs[j]]=pairs[j+1];
      // Some foregrips boost ADS alone. Keep that multiplier independent
      // of the movement and sprint curves when adding other attachments.
      if(!parent&&ratios[6]===1&&ratios[7]===1){
        offsets[id]=-after[1];after[1]=0;
      }else if(!parent){
        const observed=ratios[5]*d.base[5];
        const nearest=delays.reduce((best,n,i)=>Math.abs(n-observed)<Math.abs(delays[best]-observed)?i:best,40);
        if(Math.abs(delays[nearest]-observed)<3){
          offsets[id]=nearest-40-after[1];
          after[1]=nearest-40;
        }
      }
      const prev=project(before),solo=project(after);
      residuals[id]=ratios.map((ratio,i)=>ratio*prev[i]/solo[i]);
      movement[id]=prev[7]*ratios[7]-solo[7];
      residuals[id][7]=1;
    }
    return (set,stats,state)=>{
      const ids=Object.values(set),offset=stats.map((n,i)=>n-d.stats[i]);
      if(state.laser){offset[1]+=16;offset[3]+=12;}
      for(const id of ids)offset[1]+=offsets[id]||0;
      const v=project(offset),variant=d.variants[set[2]]||d;
      const thresholds=d.bands.map(row=>row[0]);
      let rpm=d.rpm,walk=d.walk,sprint=d.sprint;
      const positiveControl=ids.reduce((sum,id)=>sum+Math.max(0,kit.parts[id].mods[0]),0);
      for(const id of ids){
        const ratios=residuals[id];
        if(ratios){
          // Penalties measured below the stock control score are steeper.
          // Blend back toward the positive side when other parts offset them.
          const control=kit.parts[id].mods[0];
          const balanced=control<0?Math.min(1,positiveControl/-control):0;
          for(let i=0;i<20;i++){
            const r=ratios[i];
            v[i]*=i<5&&r>1&&balanced?1+(r-1)*(1-balanced*(i===4?.75:.35)):r;
          }
          v[7]+=movement[id];
        }
        const extra=d.extra[id];
        if(extra){
          rpm+=extra[0];walk+=extra[1];sprint+=extra[2];v[20]+=extra[3];
          for(let i=1;i<thresholds.length;i++)thresholds[i]+=extra[3+i];
        }
      }
      if(state.pod){for(let i=0;i<5;i++)v[i]*=.5;v[12]*=.2;}
      v[7]=Math.max(.1,v[7]);
      v[21]=thresholds[1];
      const reference=!state.laser&&!state.pod&&(!ids.length||
        ids.length===1&&!!d.sampled[ids[0]]&&!d.parents[ids[0]]);
      return {v,reference,sample:-1,rpm,walk:+walk.toFixed(3),sprint:+sprint.toFixed(3),
        thresholds:thresholds.map(n=>+n.toFixed(2)),ammo:variant.ammo,bands:variant.bands,damage:variant.damage};
    };
  }
  function forGun(key,kit){
    if(key==='akm')return {d:ak,model:A.create(ak,kit)};
    if(!has(key))return {};
    const d={...src.guns[key],profiles:ak.profiles.concat(src.profiles),tunes:{...ak.tunes,...src.tunes},
      examples:[{name:'裸枪',set:{}}]};
    return {d,model:A.create(d,kit,previewFor(d,kit))};
  }
  scope.Precision={has,rules,forGun};
})(window);
