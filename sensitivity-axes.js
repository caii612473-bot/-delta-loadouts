(() => {
  'use strict';
  const C=window.SensitivityCore;
  const keys=['x','y'];
  const directions={x:'水平',y:'垂直'};
  const angles={x:[360,180,90,45],y:[15,30,45,60,90]};
  const group=scope=>scope==='hip'?'hip':'ads';
  const name=(scope,axis)=>(scope==='hip'?'':'举枪瞄准')+directions[axis]+'灵敏度';
  const pair=fn=>({x:fn('x'),y:fn('y')});
  const shotCount=count=>Math.ceil(count/4)*4;
  // Without a distance, assume the range preset at 1.00. Scaling each axis by
  // its own baseline keeps a retest at the previous trial speed. A real
  // measurement already includes that baseline and overrides this approximation.
  const asConfig=(config,axis)=>({...config,...config.axes[axis],presetScale:config.axes[axis].base});

  // Give each direction the same number of shots and mirror each distance.
  // A target is on only one axis. Cross-axis deviation can invalidate the shot
  // but never votes for a speed change on the other axis.
  function targets(count,frame,pattern,random=Math.random) {
    const {width,height,focal,halfX,halfY}=frame;
    const size=pattern==='fine'?0.025:pattern==='wide'?0.039:0.032;
    const radius=Math.atan(Math.max(8,Math.min(width,height)*size)/focal);
    const [min,max]=pattern==='fine'?[0.20,0.44]:pattern==='wide'?[0.55,0.84]:[0.29,0.80];
    const list=[];
    const pairs=shotCount(count)/4;
    for(const axis of keys) {
      const half=axis==='x'?halfX:halfY;
      const pixels=axis==='x'?width/2:height/2;
      const inset=axis==='x'?14:Math.min(74,pixels*0.30);
      const limit=Math.atan((pixels-inset)/focal)-radius;
      for(let i=0;i<pairs;i++) {
        const t=(i+random())/pairs;
        const amplitude=Math.min(limit,Math.max(3.2*radius,half*(min+(max-min)*t)));
        for(const sign of [-1,1]) list.push({axis,radius,
          x:axis==='x'?amplitude*sign:0,y:axis==='y'?amplitude*sign:0});
      }
    }
    for(let i=list.length-1;i>0;i--) {
      const j=Math.floor(random()*(i+1));
      [list[i],list[j]]=[list[j],list[i]];
    }
    return list;
  }
  function summarize(shots,gains,tracking) {
    const result=pair(axis=>{
      const part=shots.filter(s=>s.axis===axis);
      const summary=C.summarize(part,gains[axis]);
      summary.errors=part.filter(s=>s.valid).map(s=>[Math.round(1000*s.error),s.bias]);
      return summary;
    });
    // Following a diagonal target measures both axes together. It must not
    // influence either axis' independent ranking.
    result.tracking=tracking;
    return result;
  }
  function decide(rounds) {
    const steps=pair(axis=>C.decide(rounds.map(r=>r[axis])));
    const next=pair(axis=>steps[axis].next);
    return {steps,next,last:rounds.length>=C.limit,stable:steps.x.stable && steps.y.stable};
  }
  function validReference(ref,original) {
    return keys.every(axis=>{
      const v=ref?.[axis];
      return v && Number.isFinite(v.base) && v.base>=0.001 && v.base<=10000 &&
        angles[axis].includes(v.turn) && Number.isFinite(v.cm) &&
        ((v.cm===0 && !original?.[axis].cm) || (v.cm>=0.1 && v.cm<=2000));
    });
  }
  function results(record) {
    const {config,rounds,confirmed}=record;
    const ref=validReference(record.reference,config.axes)?record.reference:config.axes;
    return pair(axis=>{
      const trials=rounds.map(row=>row[axis]);
      const adequate=r=>r.usable && r.hits>=r.count/2;
      const r=(confirmed?null:C.best(trials.filter(adequate))) || trials.at(-1);
      const setting=adequate(r)?C.gameSetting(asConfig(config,axis),r.gain,ref[axis]):null;
      const turn=ref[axis].turn;
      // Internally we use equivalent distance for one full turn. In the UI
      // report the actual measured angle, especially for limited vertical pitch.
      const target=setting?setting.target*turn/360:null;
      return {r,index:trials.indexOf(r),ref:ref[axis],setting,target,name:name(config.scope,axis)};
    });
  }

  window.SensitivityAxes={keys,directions,angles,group,name,pair,shotCount,asConfig,targets,summarize,decide,validReference,results};
})();
