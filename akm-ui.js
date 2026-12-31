(function(scope) {
  'use strict';
  function init({onChange,onDemo,onSearch,onTune,say,getWeights}) {
    const A=scope.SolAKM;
    let kit,d,model,autoAvailable;
    const $=id=>document.getElementById(id);
    const panel=$('akPanel'),tuning=$('akTuning');
    const tabs=['基础属性','后坐力控制','操控速度','据枪稳定性','腰射精度'];
    const demos=['base','budget','middle','control','state'];
    const signed=n=>n>0?'+'+n:String(n);
    const buttons=(values,which,key)=>values.map((v,i)=>`<button type="button" data-${key}="${i}" aria-pressed="${i===which}">${v}</button>`).join('');
    const options=(values,which)=>values.map((v,i)=>`<option value="${i}" ${i===which?'selected':''}>${v}</option>`).join('');
    let tab=0,ammo=0,band=0,moving=0,single=0,shots=30,limits=[],state={},set={},stats,reading;
    let automatic=false,undo=null;
    const canTune=()=>Object.values(set).some(id=>{
      const spec=model.profile(id);
      return spec&&spec[0][0]!=='瞳距';
    });
    function updateHint(){
      const enabled=autoAvailable&&$('akAuto').checked;
      $('akLimitHint').textContent=`按${enabled?'自动精校后':'默认精校下'}的估算值筛选，脚架收起、镭指关闭。可添加多个条件。`;
    }
    function tuneSummary(){
      if(!canTune())return Object.keys(set).length?'<div class="ak-source">当前配件没有影响属性的精校项。</div>':'';
      const baseline=model.analyze(set,stats,{laser:state.laser,pod:state.pod}).v;
      const changed=[0,1,5,12,20,6,7,4,13,14,2,3].filter(i=>(!reading.singleOnly||i>=2)&&baseline[i]!==reading.v[i]);
      const count=Object.keys(set).filter(k=>state[k]&&model.profile(set[k])[0][0]!=='瞳距').length;
      const title=automatic?(count?'已自动精校 '+count+' 件':'自动精校 · 保留默认'):count?'已精校 '+count+' 件':'默认精校';
      const short={0:'垂直后坐',1:'水平后坐',5:'举镜',12:'呼吸晃动',20:'初速',7:'举镜移速',4:'武器晃动',14:'移动晃动'};
      const cell=i=>{
        const up=(reading.v[i]>baseline[i])===A.larger(i);
        return `<div><small>${short[i]||A.metrics[i]}</small><span>${baseline[i]} → <b class="${up?'up':'down'}">${reading.v[i]}${unit(i)}</b></span></div>`;
      };
      return `<section class="ak-review" aria-label="精校变化">
        <div><strong>${title}</strong>${changed.length?'<small>同套配件 · 默认 → 当前</small>':''}
        <button type="button" data-optimize>只精校当前配装</button>${undo?'<button type="button" data-undo>撤销精校</button>':''}</div>
        ${changed.length?`<div class="ak-diffs">${changed.slice(0,5).map(cell).join('')}</div>`:''}</section>`;
    }
    function optimize(){
      const weights=getWeights();
      if(!weights.some(Boolean))return say('请先设置至少一项属性权重');
      const result=model.optimize(set,stats,{weights,limits,state});
      if(result.gap)return say('当前配件未找到符合限制的精校，已保留原设置');
      if(result.tune===model.encode(state))return say('当前精校已符合这次推荐');
      undo={tune:model.encode(state),automatic};
      state=model.decode(set,result.tune);automatic=true;
      change();if(!tuning.hidden)showTuning(true);
      say('已按当前偏好精校，配件和价格保持不变');
    }
    function undoTuning(){
      if(!undo)return;
      const before=model.decode(set,undo.tune);
      state={...before,laser:state.laser,pod:state.pod};automatic=undo.automatic;undo=null;
      change();if(!tuning.hidden)showTuning(true);
    }
    const unit=i=>i===21&&d?.bands?.length===0?'分':A.units[i];
    const metricName=i=>i===21&&d?.bands?.length===0?'有效射程分':A.metrics[i];
    const vertical=v=>(d.singleOnly||!v[0])?'单点垂直 '+v[2]:'垂直 '+v[0];
    const metric=(i,v=reading.v[i],name=metricName(i),base=d.base[i])=>{
      const change=i>=20?+(v-base).toFixed(2):A.round(v-base,i),tone=change===0?'':(change>0)===A.larger(i)?'up':'down';
      return `<div class="ak-metric" data-attr="${i}"><span>${name}</span><strong>${v}<small>${unit(i)}</small></strong><em class="${tone}">${change?signed(change):'—'}</em></div>`;
    };
    const rows=indices=>indices.map(i=>metric(i)).join('');
    function damage(){
      const hits=(reading.ammo||(reading.short?d.short:d.ammo))[ammo];
      if(!hits[band])band=0;
      const values=hits[band];
      const names=['头部','上胸','下胸','双臂','大腿','小腿'];
      const paths=[
        'M45 11Q60 -1 75 11L74 29L68 37H52L46 29Z',
        'M51 39H69L87 46L84 69H36L33 46Z',
        'M36 71H84L79 99L83 109H37L41 99Z',
        'M30 47L34 71L25 94L16 126L7 121L13 86L18 57Z M90 47L86 71L95 94L104 126L113 121L107 86L102 57Z',
        'M37 111H83L86 151H67L60 123L53 151H34Z',
        'M34 153H53L49 192L46 205H26L32 193Z M67 153H86L88 193L94 205H74L71 192Z'
      ];
      return `<div class="ak-damage">
        <svg role="img" aria-label="分部位伤害" viewBox="0 0 120 211">${paths.map((p,i)=>`<path d="${p}" fill="${i===0?'#ff995a':i<=2?'#dd7545':'#93a2b5'}" opacity="${i===2?.77:.96}"/>`).join('')}</svg>
        <div><select id="akAmmo" aria-label="选择弹药">${options(d.labels||A.ammo,ammo)}</select>
        ${names.map((name,i)=>`<div class="ak-hit"><span>${name}</span><i style="width:${Math.min(100,values[i]/1.1)}%"></i><b>${values[i]}</b></div>`).join('')}</div>
      </div>
      <div class="ak-list"><div class="ak-info"><span>基础伤害<b>${reading.damage??40}</b></span><span>护甲伤害<b>${values[6]??(ammo===6?39.9:42)}</b></span><span>理论射速<b>${reading.rpm} <small>RPM</small></b></span></div>
      ${rows([20,21])}
      ${!reading.thresholds.length?'<div class="ak-caption">伤害衰减</div><small>暂无分段数据。射程分仅用于比较配装，上方为弹药的基础部位伤害。</small>':`<div class="ak-caption">伤害衰减 <span>选择距离查看部位伤害</span></div>
      <div class="ak-bands" style="--bands:${reading.thresholds.length}">${buttons(reading.thresholds.map((v,i)=>`<b>${v} m</b>×${reading.bands?.[i]?.[1]??[1,.85,.7][i]}`),band,'band')}</div>`}</div>`;
    }
    const legend='<div class="ak-legend"><span>裸枪</span><span>当前配装</span></div>';
    function path(v,base) {
      const i=single||reading.singleOnly?2:0;
      const pts=Array.from({length:shots},(_,n)=>{
        const x=125+(Math.sin(n*.38)*17+Math.sin(n*1.75)*7+Math.sin(n*.19)*10)*v[i+1];
        const y=163-(n*4.5+Math.sin(n*.32)*4)*v[i]/Math.max(1,reading.v[i]);
        return [x.toFixed(1),y.toFixed(1)];
      });
      return `<g fill="${base?'#8593a9':'#ff975a'}"><polyline points="${pts.join(' ')}" fill="none" opacity=".5" stroke="${base?'#8593a9':'#ff975a'}" />
      ${pts.map(([x,y],n)=>`<circle cx="${x}" cy="${y}" r="${n===shots-1?4:base?1.9:2.4}"/>`).join('')}</g>`;
    }
    function recoil() {
      if(d.noRecoil)return '<p class="hint">暂无可核对的后坐力读数。自动精校和细分限制会跳过这些指标。</p>';
      return `<div class="ak-graph"><svg viewBox="0 0 250 180" role="img" aria-label="后坐变化示意图">
        <path d="M125 8V175 M5 163H245" stroke="#596575" stroke-dasharray="4 4"/>
        ${path(d.base,true)}${path(reading.v,false)}</svg>${legend}</div>
        <div class="ak-list"><div class="ak-mode">${reading.singleOnly?'<small>仅对比单点后坐</small>':buttons(['全自动','单点 / 连发'],single,'fire')}<select id="akShots" aria-label="示意发数">${[10,20,30].map(n=>`<option value="${n}" ${n===shots?'selected':''}>${n} 发</option>`).join('')}</select></div>
        ${rows(reading.singleOnly?[2,3,4]:single?[2,3,0,1,4]:[0,1,2,3,4])}
        <small>倍率越低，晃动越小。点位用于对比趋势，未经游戏实测。</small></div>`;
    }
    function timing() {
      const v=reading.v;
      return `<div class="ak-timing">${[5,6,8,9].map(i=>{
        const time=n=>100*n/Math.max(i<7?700:4,d.base[i],v[i]);
        return `<div>${A.metrics[i]}<strong>${v[i]} ${unit(i)}</strong><i style="width:${time(d.base[i])}%"></i><i style="width:${time(v[i])}%"></i></div>`;
      }).join('')}${legend}</div>
      <div class="ak-list">${rows([5,6,7,8,9,10,11])}<small>行走 ${reading.walk} m/s　·　冲刺 ${reading.sprint??5.9} m/s</small></div>`;
    }
    function rings(hip) {
      const factor=hip&&moving?(d.hip||1.25):1,v=reading.v;
      const scale=hip?8:93;
      const circle=(r,col,dashed)=>`<circle cx="125" cy="90" r="${Math.min(87,scale*r*factor)}" fill="${col}0c" stroke="${col}" stroke-width="1.5" ${dashed?'stroke-dasharray="4 3"':''}/>`;
      const ring=(values,col)=>hip?circle(values[19],col,true)+circle(values[18],col):circle(values[12],col);
      return `<div class="ak-graph"><svg role="img" aria-label="${hip?'腰射散布':'呼吸晃动'}示意图" viewBox="0 0 250 180">
        <path d="M125 0V180 M15 90H235" stroke="#485362"/>
        ${ring(d.base,'#8593a9')}${ring(v,'#ff975a')}<circle cx="125" cy="90" r="2" fill="#fff"/></svg>${legend}</div>
        <div class="ak-list">${hip?`<div class="ak-mode">${buttons(['站姿','移动 ×'+(d.hip||1.25)],moving,'walk')}</div>
          ${[18,19].map(i=>metric(i,A.round(v[i]*factor,i),i===18?'初始散布':'最大开火散布',A.round(d.base[i]*factor,i))).join('')}
          <small>实线为初始散布，虚线为连续开火的最大范围。圆圈仅示意相对大小。</small>`:
          rows([12,13,14,15,16,17])+`<small>屏息时水平和垂直后坐均减少 ${Math.round((1-v[17])*100)}%。圆圈为呼吸晃动示意。</small>`}</div>`;
    }
    function showPanel(){
      reading=model.analyze(set,stats,state);
      const flags=model.supports(set);
      const isControl=Object.keys(A.control).every(k=>state[k]?.join()===A.control[k].join());
      const flag=(key,label,need)=>`<button type="button" data-flag="${key}" ${flags[key]?'':'disabled'} aria-pressed="${!!state[key]}" title="${flags[key]?label:'需安装'+need}"><i></i>${label}</button>`;
      const known=reading.reference,warning=limits.length&&model.gap(reading.v,limits)>0;
      const note=warning?'实际预览有未满足的限制。':
        reading.singleOnly&&!d.singleOnly?'当前枪管没有全自动后坐读数，按单点比较。':
        kit.w.factoryOptic&&!set[11]?'原厂 3/7 倍镜已计入裸枪。':
        !flags.laser&&!flags.pod?'安装镭指或脚架后可切换状态。':'开关只影响细分属性。';
      panel.innerHTML=`<div class="ak-tabs">${buttons(tabs,tab,'ak-tab')}</div>
        <div class="ak-bar">${d.examples.length===1?'<button type="button" id="akBare">恢复裸枪</button>':`<select id="akDemo" aria-label="载入 AKM 对照方案">
          <option value="">试用对照方案</option>${d.examples.map((x,i)=>`<option value="${demos[i]}">${x.name}${i>=3?' · 已精校':''}</option>`).join('')}</select>`}
          ${flag('laser','开镭指','镭指')}${flag('pod','展开脚架','脚架')}
          ${reading.sample>=3?`<button id="akCompare">${isControl?'查看精校前':'应用示例精校'}</button>`:''}
          <button id="akJump">配件精校 ↓</button></div>
        <div class="ak-body">${[damage,recoil,timing,()=>rings(false),()=>rings(true)][tab]()}</div>
        <div class="ak-source"><b class="${known?'up':''}">${known?'网页对照':'组合估算'}</b>${note}<span>${tab?'右列为相对裸枪变化':'不含护甲减伤'}</span></div>
        ${tuneSummary()}`;
    }
    function change(){
      state=model.clean(set,state);showPanel();onChange();
    }
    panel.onclick=e=>{
      const btn=e.target.closest('button');if(!btn||btn.disabled)return;
      const b=btn.dataset;
      if(btn.id==='akBare')return useDemo('base');
      if(b.optimize!=null)return optimize();
      if(b.undo!=null)return undoTuning();
      if(b.flag){state[b.flag]=!state[b.flag];change();updateLive();return;}
      if(btn.id==='akCompare'){
        automatic=false;undo=null;
        const reset=Object.keys(A.control).every(k=>state[k]?.join()===A.control[k].join());
        for(const k of Object.keys(A.control)){
          if(reset)delete state[k];else state[k]=A.control[k].slice();
        }
        change();if(!tuning.hidden)showTuning(true);return;
      }
      if(btn.id==='akJump')return onTune();
      if(b.akTab!=null)tab=Number(b.akTab);
      if(b.band!=null)band=Number(b.band);
      if(b.fire!=null)single=Number(b.fire);
      if(b.walk!=null)moving=Number(b.walk);
      const group=btn.parentNode.className;
      showPanel();
      panel.querySelector('.'+group+' button[aria-pressed=true]')?.focus({preventScroll:true});
    };
    function useDemo(name){
      const n=demos.indexOf(name);if(n<0)return false;
      const x=d.examples[n];
      if(!x||kit.problem(x.set))return false;
      tab=n>=3?1:0;
      automatic=false;undo=null;
      state=n>=3?model.clean(x.set,A.control):{};
      set={...x.set};onDemo(set,x.name);
      return true;
    }
    panel.onchange=e=>{
      if(e.target.id==='akDemo')return useDemo(e.target.value);
      if(e.target.id==='akAmmo')ammo=Number(e.target.value);
      if(e.target.id==='akShots')shots=Number(e.target.value);
      showPanel();$(e.target.id)?.focus({preventScroll:true});
    };
    const effectText=(a,val)=>A.effects(a,val).map(([n,v])=>n.replace('mm眼距','眼距').replace('倍放大倍率','放大倍率')+' '+signed(v)).join('　');
    function tuneValues(k){
      const profile=model.profile(set[k]);
      return profile.map((a,i)=>a[0]+' '+(state[k]||A.initial(profile))[i]+' '+a[1]).join('，');
    }
    const tuneLines=()=>[
      ...kit.order.filter(k=>state[k]).map(k=>kit.parts[set[k]].name+' · '+tuneValues(k)),
      ...(state.pod||state.laser?['预览状态 '+[state.pod?'展开脚架':'',state.laser?'开镭指':''].filter(Boolean).join('、')]:[])
    ];
    function showTuning(open){
      tuning.hidden=!open;
      if(!open)return;
      const slots=kit.order.filter(k=>model.profile(set[k]));
      tuning.innerHTML=slots.length?`<div class="ak-tune-top"><b>精校预览</b><span id="akLive"></span>
        ${canTune()?'<button data-optimize>只精校当前配装</button>':''}
        <button data-undo ${undo?'':'hidden'}>撤销精校</button><button id="akDefault">全部恢复默认</button></div>`+
        slots.map(k=>{
          const profile=model.profile(set[k]),values=state[k]||A.initial(profile);
          return `<div class="ak-slider"><div><b>${kit.parts[set[k]].name}</b><button data-default="${k}">恢复默认</button></div>
            ${profile.map((a,i)=>`<label><span>${a[0]}</span><input aria-label="${kit.parts[set[k]].name}${a[0]}" data-dial="${k}" data-index="${i}" type="range" min="${a[2]}" max="${a[3]}" step="${a[4]}" value="${values[i]}"><output>${values[i]} ${a[1]}</output>
            <small>${effectText(a,values[i])}</small></label>`).join('')}</div>`;
        }).join(''):'<p class="hint">当前配件无可用精校数据，可在下方记录实测值。</p>';
      updateLive();
    }
    function updateLive(){
      if(!$('akLive'))return;
      const v=reading.v;
      const control=d.noRecoil?'':`${vertical(v)}×　水平 ${v[reading.singleOnly?3:1]}×　`;
      $('akLive').textContent=control+`举镜 ${v[5]} ms　呼吸 ${v[12]}°`;
    }
    tuning.oninput=e=>{
      const el=e.target,k=el.dataset.dial,i=Number(el.dataset.index);
      if(!k)return;
      const profile=model.profile(set[k]),a=profile[i];
      automatic=false;undo=null;tuning.querySelector('[data-undo]').hidden=true;
      const arr=state[k]||A.initial(profile);arr[i]=el.valueAsNumber;
      state[k]=arr;
      el.nextElementSibling.textContent=arr[i]+' '+a[1];
      el.parentNode.querySelector('small').textContent=effectText(a,arr[i]);
      change();updateLive();
    };
    tuning.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.dataset.optimize!=null)return optimize();
      if(b.dataset.undo!=null)return undoTuning();
      automatic=false;undo=null;
      if(b.id==='akDefault')for(const k of Object.keys(set))delete state[k];
      else delete state[b.dataset.default];
      change();showTuning(true);
    };
    const fields=$('akFields');
    function showLimits(){
      $('akCount').textContent=limits.length?'· '+limits.length+' 项':'';
      fields.innerHTML=`<select id="akMetric" aria-label="限制属性">${A.metrics.map((_,i)=>(d?.noRecoil&&i<5||d?.singleOnly&&i<2)?'':`<option value="${i}">${metricName(i)} (${unit(i)})</option>`).join('')}</select>
        <div class="ak-add"><select id="akSign" aria-label="限制方向"><option value="1">≤</option><option value="-1">≥</option></select>
        <input id="akValue" aria-label="属性限值" inputmode="decimal" maxlength="10" placeholder="例如 0.5"><button type="button" id="akAdd">添加</button></div>`+
        limits.map(({i,sign,value},j)=>`<button type="button" data-limit="${j}" title="移除此限制">${metricName(i)} ${sign>0?'≤':'≥'} ${value} ${unit(i)}　×</button>`).join('');
    }
    fields.onchange=e=>{
      if(e.target.id==='akMetric'){
        const i=Number(e.target.value);
        $('akSign').value=A.larger(i)?'-1':'1';
        $('akValue').placeholder='裸枪 '+d.base[i];$('akValue').value='';
      }
    };
    fields.onkeydown=e=>{if(e.key==='Enter'&&e.target.id==='akValue'){e.preventDefault();$('akAdd').click();}};
    fields.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.id==='akAdd'){
        const i=Number($('akMetric').value),sign=Number($('akSign').value),raw=$('akValue').value.trim(),value=Number(raw);
        if(!/^(?:\d+\.?\d*|\.\d+)$/.test(raw)||value>10000)return say('请输入 0 到 10000 之间的数值');
        limits=limits.filter(x=>x.i!==i||x.sign!==sign);limits.push({i,sign,value});
      }else limits.splice(Number(b.dataset.limit),1);
      showLimits();onSearch();
    };
    return {
      select(key,next){
        kit=next;
        autoAvailable=scope.Precision.canTune(key);
        ({d,model}=scope.Precision.forGun(key,kit));
        panel.replaceChildren();tuning.replaceChildren();
        return !!model;
      },
      encode:()=>model.encode(state),lines:tuneLines,useDemo,showTuning,
      proposal(row,live=false){
        if(!row.adjustable)return '';
        const v=live?reading.v:model.analyze(row.set,row.stats,model.decode(row.set,row.tune)).v;
        const label=live?'当前':row.tune?'精校后':'默认';
        return `<div class="ak-result"><span>${label}${d.noRecoil?'':' · '+vertical(v)+'×'}</span><span>举镜 ${v[5]} ms</span></div>`;
      },
      reset(){tab=ammo=band=moving=single=0;shots=30;set={};state={};limits=[];automatic=false;undo=null;showLimits();$('akLimits').open=false;},
      load(parts,text,auto=false){
        set=parts;state=model.decode(parts,text);automatic=auto;
        undo=auto&&text?{tune:'',automatic:false}:null;
      },
      render(active,parts,scores){
        panel.hidden=$('akLimits').hidden=!active;
        $('akAutoOption').hidden=!active||!autoAvailable;
        document.body.classList.toggle('ak-active',active);
        if(!active){tuning.hidden=true;return;}
        updateHint();
        if(kit.order.some(k=>set[k]!==parts[k])){automatic=false;undo=null;}
        state=model.clean(parts,state,set);set=parts;stats=scores;showPanel();
      },
      updateHint,
      configure(opts){
        if(limits.length)opts.assess=row=>model.gap(model.analyze(row.set,row.stats).v,limits);
        if(autoAvailable&&$('akAuto').checked)opts.refine=row=>model.optimize(row.set,row.stats,{weights:opts.weights,limits});
      }
    };
  }
  scope.AkmUI={init};
})(window);
