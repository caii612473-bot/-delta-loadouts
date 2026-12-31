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
    // The current SVCH stock socket includes the dedicated stock. It has
    // five base stats, but no separately measured detailed panel.
    if(k==='svch')return {unmeasured:['13040000235']};
    if(k==='m14'||k==='m7'){
      for(const id of gun.slots.find(r=>r[0]==='2')[2])adds.push(['2',id,'2>6','枪口',['13130000229']]);
      if(k==='m14')return {adds:adds.filter(r=>r[1]!=='13050000233')};
      exclude('13020000518','17',panels);
    }
    if(k==='kc17')exclude('13020000554','2>6',['']);
    if(k==='aug'){
      exclude('13020000365','20',panels);
      // The handguard determines the optic socket. Only the integral-optic
      // barrel replaces it, so a butt pad or a magazine cannot add a second one.
      // Previously saved builds can still use their original socket paths.
      const paths=['11','2>11','3>11','5>11'];
      for(const [i,a] of paths.entries())for(const b of paths.slice(i+1))blocks.push([a,'',b,'']);
      return {blocks:blocks.filter(r=>r[2]!=='11'||r[0]==='2')};
    }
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
  // Public DFTTK socket data, 2026-12-10. These parent/child rules are separate
  // from the single-part observations used to estimate the detailed panels.
  function mounts(key,gun){
    const rules=[];
    const add=(from,id,to,name,ids)=>{
      const allowed=ids.filter(x=>gun.mods[x]);
      if(allowed.length)rules.push([from,id,to,name,allowed]);
    };
    // A compact riser can sit on a multi-purpose riser. Only walk known
    // socket paths, and only expose parts that are in this gun's own list.
    const addMissing=(from,id,to,name,ids)=>{
      const existing=gun.adds.find(r=>r[0]===from&&r[1]===id&&r[2]===to);
      add(from,id,to,name,ids.filter(x=>!existing?.[4].includes(x)));
    };
    const sights=gun.slots.find(r=>r[0]==='11'||r[0]==='4>11')||
      (key==='qbz95-1'&&gun.adds.find(r=>r[2]==='37>11')?.slice(2));
    if(sights){
      const [root,,allowed]=sights;
      const micro=['13110000043','13110000044','13110000062','13110000063','13110000087','13110000102'];
      const adapters=[['13210000012','>41'],['13210000014','>11']];
      const mount='13210000013';
      for(const [id,suffix] of adapters){
        if(allowed.includes(id))addMissing(root,id,root+suffix,'增高座瞄准镜',micro);
      }
      if(allowed.includes(mount)){
        const top=root+'>50';
        const optics=micro.concat(['13110000040','13110000042','13110000046','13110000061','13110000064',
          '13110000065','13110000066','13110000098','13210000012','13210000014']);
        addMissing(root,mount,top,'增高架瞄准镜',optics);
        addMissing(root,mount,root+'>14','增高架镭指',['13160000005','13160000006','13160000009','13160000010']);
        for(const [id,suffix] of adapters)if(gun.mods[id])add(top,id,top+suffix,'增高座瞄准镜',micro);
      }
      for(const id of ['13110000090','13110000091','13110000092','13110000069','13110000070','13110000082','13110000052','13110000056','13110000057']){
        if(allowed.includes(id))addMissing(root,id,root+'>45','遮光罩',['13370000001']);
      }
    }
    const panels=['13320000001','13320000005','13320000010','13320000015','13320000020'];
    const top=['13160000005','13160000006','13160000007','13160000009','13160000010','13160000018'];
    const left=top.slice(0,-1).concat('13160000008','13160000014','13160000016');
    const right=left.concat('13160000018');
    const tactical=(from,id,target,ids)=>add(from,id,target,'战术配件('+({'17':'上','19':'左','20':'右'})[target.split('>').pop()]+')',ids);
    // These barrels force a replacement handguard with more grip/rail options.
    const barrels=gun.slots.find(r=>r[0]==='2')?.[2]||[];
    for(const id of barrels){
      if(['13020000425','13020000433','13020000419','13020000420','13020000421','13020000428','13020000427','13020000430',
          '13020000472','13020000473','13020000579'].includes(id))add('2',id,'2>6','枪口',['13130000229']);
      if(id==='13020000529'&&key==='qjb201')tactical('2',id,'19',panels);
      if((key==='m4a1'&&id==='13020000349')||['13020000493','13020000419','13020000421'].includes(id))tactical('2',id,'17',panels);
      if(['13020000506','13020000472','13020000529','13020000320'].includes(id)||
         (key==='car-15'&&['13020000347','13020000348','13020000349','13020000351'].includes(id))){
        tactical('2',id,'20',panels);
      }
      if((key==='m16a4'||key==='car-15')&&id==='13020000173'){
        add('2',id,'2>8','前握把',Object.keys(gun.mods).filter(x=>x.startsWith('1314')));
        add('2',id,'2>10','脚架',['13170000004']);
        tactical('2',id,'2>17',top);
        tactical('2',id,'2>19',left.concat(panels));
        tactical('2',id,key==='m16a4'?'2>20':'20',key==='m16a4'?right.concat(panels):panels);
        for(const [slot,side] of [['32','上'],['34','左'],['35','右']])add('2',id,'2>'+slot,'导轨('+side+')',panels);
      }
      if(id==='13020000512'&&key==='sr9'){
        for(const [slot,side] of [['34','左'],['35','右']])add('2',id,'2>'+slot,'导轨('+side+')',panels);
        tactical('2',id,'2>17',top);
        tactical('2',id,'2>19',left);
        add('2',id,'2>10','脚架',['13170000004']);
      }
      const full=['13020000369','13020000370','13020000532','13020000533','13020000428','13020000429',
        '13020000430','13020000472','13020000506','13020000507'];
      if(full.includes(id)||id==='13020000563'||id==='13020000564'){
        const excludes=id==='13020000564'?[24,28,34,39,42]:id==='13020000563'?[42]:[];
        const base=gun.slots.find(r=>r[0]==='8')?.[2]||[];
        const more=Object.keys(gun.mods).filter(x=>x.startsWith('1314')&&!base.includes(x)&&!excludes.includes(+x.slice(-2)));
        add('2',id,'8','前握把',more);
      }
    }
    if(key==='m249'){
      for(const id of ['13120000234','13120000333','13120000342','13120000036']){
        add('5',id,'5>44','弹匣底座',['13340000001','13340000005','13340000009']);
      }
      for(const id of ['13050000186','13050000338']){
        for(const slot of ['19','20'])tactical('4',id,'4>'+slot,panels);
      }
    }
    if(!['sks','mini-14','mdr','svch'].includes(key))return rules;
    if(key==='mdr'||key==='svch'){
      // The long MDR barrel forces its matching handguard. SVCH only gains
      // these panel positions on the two replacement handguards.
      const mdr=key==='mdr',from=mdr?'2':'4';
      for(const id of mdr?['13020000616']:['13050000402','13050000403']){
        for(const slot of ['17','19','20'])tactical(from,id,mdr?slot:'4>'+slot,panels);
        if(mdr)add(from,id,'2>10','脚架',['13170000004']);
      }
      return rules;
    }
    const sks=key==='sks',from=sks?'37':'4';
    const family=prefix=>Object.keys(gun.mods).filter(id=>id.startsWith(prefix));
    for(const id of sks?['13050000254']:['13050000180','13050000181','13050000182']){
      const advanced=sks||id==='13050000182',integral=id==='13050000181';
      const rail=advanced?panels:[];
      if(sks){
        add(from,id,'37>1','握把',family('1303'));
        add(from,id,'37>5','弹匣',['13120000239','13120000240']);
        tactical(from,id,'37>17',top.concat(rail));
      }
      if(!integral)add(from,id,from+'>3','枪托',family('1304'));
      const grips=sks||integral?family('1314'):[21,22,23,25,26,29,32,33,35,37,38,40,43].map(n=>'131400000'+n);
      add(from,id,from+'>8','前握把',grips);
      if(advanced)add(from,id,from+'>10','脚架',['13170000004']);
      tactical(from,id,from+'>19',left.concat(rail));
      tactical(from,id,from+'>20',right.concat(rail));
    }
    const mag=sks?'37>5':'5';
    for(const id of sks?['13120000239','13120000240']:['13120000035','13120000267']){
      add(mag,id,mag+'>44','弹匣底座',sks?['13340000003','13340000007','13340000011']:['13340000001','13340000005','13340000009']);
    }
    return rules;
  }
  function rules(input){
    const data=A.rules(input);
    for(const [k,row] of Object.entries(src.guns)){
      const gun=data.guns[k];
      data.guns[k]={...gun,...slotsFor(k,gun),scoreOnly:!row.bands.length,base:row.stats,caliber:row.caliber,mods:{...gun.mods,...row.changes}};
    }
    for(const [k,gun] of Object.entries(data.guns))gun.mounts=mounts(k,gun);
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
