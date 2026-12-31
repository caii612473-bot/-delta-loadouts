(() => {
  'use strict';
  const $=id=>document.getElementById(id), C=window.SmartBuilder, data=window.Precision.rules(window.BUILDER_DATA), cat=window.DELTA_CATALOG;
  const owns=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
  const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon=n=>`<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const price=n=>n==null?'—':n.toLocaleString('zh-CN');
  const signed=n=>n>0?'+'+n:n===0?'±0':String(n);
  const pct=n=>Math.max(0,Math.min(100,n));
  const tone=n=>n>0?'up':n<0?'down':'';
  const gunURL=key=>`./assets/gear/${key}.webp`;
  const side=Math.ceil(Math.sqrt(data.icons.length));
  const thumb=p=>`<i class="pimg" style="background-size:${side*100}%;background-position:${p.icon%side*100/(side-1)}% ${Math.floor(p.icon/side)*100/(side-1)}%"></i>`;
  const ids=new Map(cat.entries.map(e=>[e.code.split('-烽火地带-')[1],e]));
  const index=Object.keys(data.guns).sort((a,b)=>C.byName(cat.guns[a].short,cat.guns[b].short));
  const prefix='delta-loadouts.v1.', extra='builder.v1.';
  function read(key,fallback) {
    try{return JSON.parse(localStorage.getItem(prefix+key))??fallback;}catch{return fallback;}
  }
  function list(key) {
    const items=read(key,[]);
    return Array.isArray(items)?items:[];
  }
  function write(key,value) {
    try{localStorage.setItem(prefix+key,JSON.stringify(value));return true;}catch{return false;}
  }
  const dialog=$('pop');
  let timer,focusGun,filterCat,searchText='',toolTab='parts',openSlot='',manual=false,resumeManual=false;
  let key,kit,detailed=false,mode,weights,preset,custom=false,allCodes=[],solutions=[],current=null,set={},locks=new Set();
  let owned=new Set(list(extra+'owned').filter(x=>owns(data.parts,x)));
  let banned=new Set(list(extra+'banned').filter(x=>owns(data.parts,x)));
  let favorites=list('saved').filter(id=>ids.has(id));
  const validBuild=x=>x && typeof x==='object' && owns(data.guns,x.key) && typeof x.parts==='string' && x.parts.length<2100;
  let library=list(extra+'library').filter(validBuild);
  const textNotes=read(extra+'notes',{});
  const notes=textNotes && typeof textNotes==='object'&&!Array.isArray(textNotes)?textNotes:{};
  const defaultMap=Object.keys(C.maps)[0];
  const ak=window.AkmUI.init({
    say,onSearch:()=>compute(),getWeights:()=>weights,
    onChange:()=>{
      drawSave();
      compare.update();
      linked.summary();
      if(!current)return;
      updateAddress();
      const card=$('choices').querySelector('[aria-pressed=true] .ak-result');
      if(card)card.outerHTML=ak.proposal(current,true);
    },
    onTune:()=>{toolTab='tuning';drawParts();$('workbench').scrollIntoView({block:'start'});},
    onDemo:(next,name)=>{
      mode='build';locks.clear();manualSet(next,name);
      if(Object.values(next).some(id=>banned.has(id)))say('对照方案含禁用项，自动配装时会排除。');
      else if(current?.cost>readOptions().budget)say('对照方案超出当前预算，可调整配件或重新生成。');
    }
  });
  const tuneKey=()=>detailed&&mode==='build'?ak.encode():'';
  const compare=window.BuildCompare.init({
    data,cat,ids,escape,price,gunURL,read,write,say,popup,options:readOptions,
    snapshots(){
      const snapshot=row=>mode==='code'?row&&{key,code:row.id}:
        {key,parts:C.signature(row===current?set:row.set),tune:row===current?tuneKey():row.tune||''};
      return {
        current:snapshot(current),
        candidates:solutions.filter(row=>row!==current).map(row=>({...snapshot(row),label:row.label})),
        saved:[...library,...favorites.map(code=>({code}))]
      };
    }
  });
  // Older cached pages may not include the optional parts index yet.
  const linked=$('partCodeBar')&&window.PartCodes&&window.CODE_PARTS?window.PartCodes.init({
    cat,data,ids,escape,read,write,popup,say,copy,price,
    rematch:()=>{$('exactOnly').checked=true;compute(true);},
    state:()=>({key,mode,current,set,exact:exactMode(),tune:window.PartCodes.cleanTune(tuneKey())})
  }):{summary(){},lookup(){return null;}};
  const exactMode=()=>mode==='build'&&!!linked.solve&&$('exactOnly').checked;
  const hot=linked.hot||[];
  const tab=(label,k,selected)=>`<button type="button" data-preset="${k}" aria-pressed="${selected}">${label}</button>`;
  function say(text) {
    clearTimeout(timer);
    $('toast').hidden=$('popStatus').hidden=true;
    const target=dialog.open?$('popStatus'):$('toast');
    target.textContent=text;target.hidden=false;
    timer=setTimeout(()=>{target.hidden=true;},3150);
  }
  function popup(type,title,html) {
    dialog.dataset.type=type;
    $('popTitle').textContent=title;
    $('popBody').innerHTML=html;
    $('popStatus').hidden=$('toast').hidden=true;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    $('popBody').querySelector('input[type=search]')?.focus();
  }
  function readOptions() {
    const cost=field=>Math.round(field.valueAsNumber*10000);
    return {
      budget:$('budget').value===''?Infinity:cost($('budget')),
      minimum:mode==='build'&&$('minimum').value!==''?cost($('minimum')):0,
      includeGun:$('includeGun').checked,deduct:$('deduct').checked,
      owned,banned,locks,optic:$('optic').value,preset,weights
    };
  }
  function useWeapon(k) {
    key=k;kit=C.compile(data,k);
    detailed=ak.select(k,kit);ak.reset();
    set={};locks.clear();manual=false;resumeManual=false;toolTab='parts';
    const g=cat.guns[k];
    $('weapon').src=gunURL(k);
    $('weapon').alt=g.name;
    $('gunName').textContent=g.name;
    $('gunMeta').textContent=[g.category,kit.w.caliber,kit.w.mode].filter(Boolean).join('  /  ');
    const stock=$('optic').querySelector('option[value="不用"]');
    stock.textContent=kit.w.factoryOptic?'保留原厂':'不用';
  }
  function selectPreset(name) {
    custom=false;preset=name;
    weights=(name==='地图推荐'?C.maps[$('scene').value]:C.presets[name]).slice();
    if(name==='满改毕业')$('budget').value='';
    if(name==='卡战备') {
      mode='build';
      if(!$('minimum').value)$('minimum').value='20';
    }
    drawWeights();
  }
  function drawWeights() {
    $('presets').innerHTML=['地图推荐',...Object.keys(C.presets)].map(name=>tab(name,name,!custom&&preset===name)).join('');
    $('adjust').setAttribute('aria-pressed',String(custom));
    $('adjust').innerHTML=custom?'使用预设 '+icon('reset'):'自定义 '+icon('tune');
    $('weights').innerHTML=C.labels.map((name,i)=>`<label><span>${name}</span><input type="range" data-weight="${i}" aria-label="${name}权重" min="0" max="100" value="${weights[i]}" style="--w:${weights[i]}%"><b>${weights[i]}</b></label>`).join('');
  }
  function modeUI() {
    const code=mode==='code';
    for(const b of $('modes').children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    for(const b of $('money').children)b.setAttribute('aria-pressed',String(b.dataset.cash===$('budget').value));
    $('extras').hidden=code;
    $('exactOption').hidden=!linked.solve;
    $('minimum').disabled=code;
    $('generate').innerHTML=icon('spark')+(code?'智能匹配改枪码':exactMode()?'按原码智能配装':'一键智能配装');
    $('manageParts').innerHTML=icon('ban')+`管理配件 · 禁用 ${banned.size} / 已有 ${owned.size}`+icon('right');
    $('modeHint').textContent=code?'按收录整套价格筛选，复制后在游戏内预览。':detailed?'重新生成会替换手调值，建议先收藏当前方案。':'按槽位和冲突规则组合，提供手动安装清单。';
    if(exactMode())$('modeHint').textContent='只推荐能完整试装的清单。自动精校仅用于本站预览，不会改写原码。';
    $('workbench').hidden=code;
  }
  function sampleCodes() {
    const measured=allCodes.filter(r=>r.stats),pool=measured.length?measured:allCodes;
    const picks=[];
    const choose=(label,items)=>{
      const item=items.find(x=>!picks.some(p=>p.id===x.id));
      if(item)picks.push({...item,label});
    };
    choose(measured.length?'智能推荐':'参考方案',pool);
    if(!picks.length)return [];
    const cheap=pool.filter(x=>x.ref.price<picks[0].ref.price).sort((a,b)=>a.ref.price-b.ref.price);
    choose('经济方案',cheap);
    choose('性能备选',measured.slice().sort((a,b)=>b.score-a.score));
    while(picks.length<Math.min(3,allCodes.length))choose('其他方案',allCodes);
    return picks;
  }
  function compute(focus=false) {
    modeUI();
    if(!$('conditions').checkValidity() || !weights.some(Boolean)){
      $('error').textContent=weights.some(Boolean)?'请输入 0 至 10000 万的有效金额，最多四位小数。':'请至少设置一项大于零的权重。';
      $('error').hidden=false;
      current=null;allCodes=[];solutions=[];
      render('请先检查配装设置。');
      return false;
    }
    $('error').hidden=true;
    let reason='',minimumCost;
    const opts=readOptions();
    if(mode==='code') {
      allCodes=C.rankCodes(cat,data,key,opts);
      solutions=sampleCodes();
      if(!solutions.length){
        const low=Math.min(...cat.entries.filter(e=>e.gun===key).map(e=>e.refs[0].price));
        reason='预算内暂无收录码，本枪最低参考价为 '+price(low)+'。可提高预算，或切换到「生成配装」。';
      }
    } else {
      if(detailed)ak.configure(opts);
      const result=exactMode()?linked.solve(key,kit,set,opts):kit.solve(set,opts);
      minimumCost=result.minimumCost;
      solutions=result.rows;
      reason=result.reason;
    }
    current=solutions[0]||null;
    manual=false;
    if(mode==='build'&&current){
      set={...current.set};
      if(detailed)ak.load(set,current.tune,current.adjustable);
    }
    render(reason,minimumCost);
    if(focus){
      if(innerWidth<=800)$('results').scrollIntoView({block:'start'});
      say(current?(mode==='code'?'已匹配 '+allCodes.length+' 条收录码':'已计算 '+solutions.length+' 套配装'):reason);
    }
    return true;
  }
  const rangeUnit=()=>data.guns[key].scoreOnly?' 分':' m';
  function drawStats(stats,baseOnly) {
    $('meters').innerHTML=C.labels.map((name,i)=>{
      const v=stats?.[i],base=kit.w.base[i],diff=v-base;
      const max=i===4?Math.max(75,base*1.5,v||0):100;
      const from=pct(Math.min(v??0,base)/max*100),to=pct((v??0)/max*100);
      return `<div><small>${name}</small><span><b>${v??'—'}${i===4&&v!=null?'<i>'+rangeUnit()+'</i>':''}</b>${v==null||baseOnly?'':`<em class="${tone(diff)}">${signed(diff)}</em>`}</span>
        <div class="rail"><i style="width:${from}%"></i>${v==null?'':`<i class="${tone(diff)}" style="width:${Math.abs(to-pct(base/max*100))}%"></i>`}</div></div>`;
    }).join('');
  }
  function isSaved() {
    return current && (mode==='code'?favorites.includes(current.id):library.some(x=>x.key===key&&x.parts===C.signature(set)&&(x.tune||'')===tuneKey()));
  }
  function drawSave(){
    $('savedNum').textContent=favorites.length+library.length;
    const saved=!!isSaved();
    $('saveSet').setAttribute('aria-pressed',String(saved));
    $('saveSet').title=saved?'取消收藏':'收藏这个方案';
    $('saveSet').setAttribute('aria-label',$('saveSet').title);
  }
  function render(reason='',minimumCost) {
    const code=mode==='code',r=current;
    const displayed=r||(code?null:kit.measure(set,readOptions()));
    const lockedPreview=!r&&!code&&Object.keys(set).length;
    const empty=!r&&!lockedPreview;
    const name=r?.label||(lockedPreview?'原配装保留':'裸枪参数');
    $('kind').textContent=name;
    $('priceText').textContent=empty?'裸枪参考价':code?'整套参考价':'预计花费';
    $('estimate').innerHTML=icon('coin')+price(empty?kit.w.price:code?r.ref.price:displayed.cost);
    $('subline').textContent=empty?'':code?'收录于 '+r.ref.date:'整套 '+price(displayed.price)+' · 战备 '+price(displayed.gear);
    $('akOpen').hidden=!detailed||!code;
    if(detailed&&code)$('akOpen').innerHTML=key==='akm'?'试用 AKM 压枪十件套 <span>查看属性与精校 →</span>':
      `${escape(cat.guns[key].short)} ${window.Precision.canTune(key)?'支持自动精校':'查看详细属性'} <span>生成配装 →</span>`;
    ak.render(!code&&detailed,set,displayed?.stats);
    compare.update();
    linked.summary();
    drawStats(empty?kit.w.base:displayed.stats,empty);
    $('copy').innerHTML=icon('copy')+(code?'复制改枪码':'复制配件清单');
    for (const btn of ['saveSet','share','copy'])$(btn).disabled=!r;
    drawSave();
    $('resultsTitle').textContent=code?'推荐改枪码':'配装对比';
    $('total').textContent=code?'匹配 '+allCodes.length+' 条':manual?'手动调整中':'共 '+solutions.length+' 套';
    $('more').hidden=!code||!allCodes.length;
    $('more').innerHTML='查看全部'+icon('right');
    $('choices').hidden=!solutions.length;
    $('choices').innerHTML=solutions.map((item,i)=>{
      const on=item===current,stats=item.stats;
      return `<button class="proposal" data-pick="${i}" aria-pressed="${on}">
        <span>${i===0?icon('spark'):''}${item.label}${on?icon('check'):''}</span>
        <strong>${price(code?item.ref.price:item.cost)} <small>哈夫币</small></strong>
        <div class="mini">${stats?stats.map((n,j)=>`<div>${['后坐','操控','稳定','腰射','射程'][j]}<b class="${tone(n-kit.w.base[j])}">${n}</b></div>`).join(''):'缺少面板数据'}</div>
        ${!code&&detailed?ak.proposal(item):''}</button>`;
    }).join('');
    $('explain').innerHTML=reason?`<p class="warning">${escape(reason)}</p>`:explanation(code);
    if(!r&&exactMode()&&!manual&&$('error').hidden){
      const panel=$('explain');
      if(minimumCost){
        const adjust=document.createElement('button');
        adjust.className='ctrl';adjust.id='useMinimum';adjust.textContent='预算调至 '+minimumCost/10000+' 万';
        adjust.onclick=()=>{$('budget').value=String(minimumCost/10000);compute();};
        panel.append(adjust);
      }
      if(lockedPreview){
        const restore=document.createElement('button');
        restore.className='ctrl';restore.id='restorePrevious';restore.textContent='继续编辑原配装';
        restore.onclick=()=>{$('exactOnly').checked=false;manualSet(set);};
        panel.append(restore);
      }
      const free=document.createElement('button');
      free.className='ctrl';free.id='freeBuild';free.textContent='改用自由配装';
      free.onclick=()=>{$('exactOnly').checked=false;compute();};
      panel.append(free);
    }
    if (!code)drawParts();
    $('notice').textContent=code?'码库参考价来自收录日。面板为社区记录，部分方案未收录属性，导入效果以游戏预览为准。':
      '配件资料整理于 '+data.date+'。属性和战备均为估算。可复制清单手动装配，或在「配装对比」下查找配件接近的游戏原码。';
    if(!code&&Object.values(set).some(id=>!window.PRECISION_DATA.guns[key]?.sampled[id])&&key!=='akm'){
      $('notice').textContent+=' 部分新增配件仅有基础属性，细分数据为估算。';
    }
    if(current)updateAddress();
    else replaceHash('gun='+key+'&mode='+mode+(exactMode()?'&exact=1':'')+(detailed&&!code&&manual&&!Object.keys(set).length?'&demo=base':''));
  }
  function explanation(code) {
    if(!current)return '';
    const r=current,top=r.stats?.map((n,i)=>({i,d:n-kit.w.base[i]})).sort((a,b)=>b.d*weights[b.i]-a.d*weights[a.i]);
    const gains=top?.filter(x=>x.d>0).slice(0,2).map(x=>C.labels[x.i]+' '+signed(x.d)+(x.i===4?rangeUnit():'')).join('、');
    const loss=top?.filter(x=>x.d<0).sort((a,b)=>a.d-b.d)[0];
    const trade=loss?'，代价是'+C.labels[loss.i]+' '+loss.d+(loss.i===4?rangeUnit():''):'';
    const paragraph=!r.stats?'此码缺少可核对的面板，仅按收录价格展示。':(gains?'相比裸枪，'+gains+trade+'。':'各项属性差值见上方面板。');
    if (code)return `<p>${paragraph}</p><div class="codebox"><code>${escape(r.code)}</code><a href="${escape(r.source.url)}" target="_blank" rel="noopener noreferrer">出处 ${icon('ext')}</a></div>`;
    const opts=readOptions();
    const warnings=[r.cost>opts.budget?'超出预算 '+price(r.cost-opts.budget):'',r.gear<opts.minimum?'未达到最低战备':''].filter(Boolean);
    return `<p>${paragraph}已装 ${Object.keys(set).length} 件。${r.price>r.cost?'本次已扣除 '+price(r.price-r.cost)+' 哈夫币。':''}</p>
      ${warnings.length?`<p class="warning">${warnings.join(' · ')}</p>`:''}`;
  }
  function drawParts(){
    const tuning=toolTab==='tuning',selected=kit.order.filter(k=>set[k]);
    $('editParts').setAttribute('aria-pressed',String(!tuning));
    $('calibrate').setAttribute('aria-pressed',String(tuning));
    $('lockAll').innerHTML=icon('lock')+(locks.size?'全部解锁':'锁定全部');
    $('lockAll').disabled=!selected.length;
    $('clearParts').disabled=!selected.length;
    $('slots').hidden=tuning;
    $('tuning').hidden=!tuning;
    ak.showTuning(tuning&&detailed);
    $('partHint').textContent=tuning?'按所选偏好给出调整方向，数值由你在游戏中试调后记录。笔记仅保存在本机。':'点击槽位更换或禁用配件。锁定后重新配装会保留该配件及其前置部件。';
    if(tuning&&window.Precision.canTune(key))$('partHint').textContent='可直接微调滑块，或按当前偏好重新精校。收藏和分享保留精校值，文字笔记仅存本机。';
    const active=kit.order.filter(k=>kit.slotsFor(set,k).length);
    $('slots').innerHTML=active.map(k=>{
      const p=kit.parts[set[k]],name=escape(kit.names.get(k));
      return `<div class="socket"><button data-slot="${k}" title="更换${name}">
        <span>${name}</span>${p?thumb(p):icon('add')}<b>${p?escape(p.name):k==='11'&&kit.w.factoryOptic?'原厂 3/7 倍镜':'未安装'}</b>
        <small>${p?price(p.price)+(owned.has(p.id)?' · 已有':''):kit.slotsFor(set,k).length+' 个可选'}</small></button>
        ${p?`<button class="pin" data-lock="${k}" aria-label="锁定${name}" aria-pressed="${locks.has(k)}">${icon('lock')}</button>`:''}</div>`;
    }).join('');
    if(!tuning)return;
    $('tuning').innerHTML=selected.map(k=>{
      const p=kit.parts[set[k]];
      const goal=p.mods.map((d,i)=>({d,i,n:Math.abs(d)*weights[i]})).sort((a,b)=>b.n-a.n)[0];
      const desc=goal.n?(goal.d<0?'优先补偿':'优先保留')+C.labels[goal.i]+'（面板 '+signed(goal.d)+'）':'按游戏内可调项目试用';
      const id=key+'.'+k+'.'+p.id;
      return `<label>${thumb(p)}<span>${escape(p.name)}<small>${desc}</small></span><input type="text" data-note="${id}" value="${escape(notes[id]||'')}" maxlength="80" placeholder="记录精校值"></label>`;
    }).join('')||'<p>先在「改装配件」中选装配件。</p>';
  }
  function shareString() {
    const p=new URLSearchParams({gun:key,mode});
    if(mode==='code')p.set('code',current.id);
    else p.set('parts',C.signature(set));
    if(exactMode()){
      p.set('exact','1');
      if($('budget').validity.valid)p.set('budget',$('budget').value||'all');
    }
    if(tuneKey())p.set('tune',tuneKey());
    return p.toString();
  }
  function replaceHash(value){
    try{history.replaceState(null,'','#'+value);}catch{}
  }
  function updateAddress(){replaceHash(shareString());}
  function manualSet(next,label='手动配装'){
    if(kit.problem(next))return say('该方案包含不兼容的配件');
    set=next;solutions=[];manual=true;
    current=Object.keys(set).length?{...kit.measure(set,readOptions()),label}:null;
    modeUI();render(current?'':'尚未安装配件，可从下方槽位选装，或点击「一键智能配装」。');
  }
  function viewCode(id) {
    if(!ids.has(id))return say('没有找到这条收录码');
    const entry=ids.get(id);
    if(key!==entry.gun)useWeapon(entry.gun);
    mode='code';
    if(!$('budget').validity.valid||readOptions().budget<entry.refs[0].price)$('budget').value='';
    if(!weights.some(Boolean))selectPreset('地图推荐');
    compute();
    const exact=allCodes.find(x=>x.id===id);
    if(!exact)return;
    current=solutions.find(x=>x.id===id);
    if(!current){
      current={...exact,label:'指定方案'};
      solutions=[current,...solutions.slice(0,2)];
    }
    render();
  }
  function loadBuild(gun,parts,tune) {
    if(!owns(data.guns,gun))return false;
    const saved=C.restore(parts);
    if(!saved||!Object.keys(saved).length||C.compile(data,gun).problem(saved))return false;
    useWeapon(gun);
    if(detailed)ak.load(saved,tune);
    mode='build';
    manualSet(saved,'已载入配装');
    if(Object.values(set).some(id=>banned.has(id)))say('此方案含本机禁用项，重新配装时将排除。');
    return true;
  }
  function fromURL() {
    const p=new URLSearchParams(location.hash.slice(1));
    mode=p.get('mode')==='build'?'build':'code';
    $('exactOnly').checked=mode==='build'&&p.get('exact')==='1';
    if(exactMode()&&p.has('budget')){
      const limit=p.get('budget');
      if(limit==='all')$('budget').value='';
      else if(/^\d{1,5}(?:\.\d{1,4})?$/.test(limit)&&Number(limit)<=10000)$('budget').value=limit;
    }
    useWeapon(owns(data.guns,p.get('gun'))?p.get('gun'):'akm');
    if(p.has('parts')) {
      if(loadBuild(key,p.get('parts'),p.get('tune')))return;
      say('配装链接不可用，已恢复默认推荐');
    } else if(detailed&&p.has('demo')&&ak.useDemo(p.get('demo'))) {
      return;
    } else if(p.has('code')&&ids.has(p.get('code')))return viewCode(p.get('code'));
    compute();
  }
  function save(){
    if(!current)return;
    const exists=isSaved();
    let ok;
    if(mode==='code'){
      favorites=exists?favorites.filter(id=>id!==current.id):[current.id,...favorites];
      ok=write('saved',favorites);
    }else{
      const parts=C.signature(set);
      const tune=tuneKey();
      library=exists?library.filter(x=>x.key!==key||x.parts!==parts||(x.tune||'')!==tune):[{key,parts,tune},...library];
      ok=write(extra+'library',library);
    }
    drawSave();
    say(!ok?'存储不可用，仅本页生效':exists?'已移出我的配装':'已加入我的配装');
  }
  function buildText(){
    const lines=kit.order.filter(k=>set[k]).map(k=>{
      const p=kit.parts[set[k]],n=notes[key+'.'+k+'.'+p.id];
      return kit.names.get(k)+' · '+p.name+'  '+price(p.price)+(n?'  精校记录 '+n:'');
    });
    return [cat.guns[key].name+' · 烽火地带 · 手动配件清单',...lines,...(tuneKey()?['精校与状态',...ak.lines()]:[]),
      '整套参考价 '+price(current.price)+' · 预计花费 '+price(current.cost)+' · 估算战备 '+price(current.gear),
      C.labels.map((n,i)=>n+' '+current.stats[i]).join(' / '),'资料整理于 '+data.date+'，实际属性与价格以游戏内为准。'].join('\n');
  }
  async function copy(text,notice,codeID) {
    let ok=false;
    try{await navigator.clipboard.writeText(text);ok=true;}catch{
      const el=document.createElement('textarea');el.value=text;el.className='clip-helper';
      (dialog.open?dialog:document.body).append(el);el.select();
      try{ok=document.execCommand('copy');}catch{}
      el.remove();
    }
    if(!ok){
      popup('copy','手动复制','<textarea id="manualCopy" readonly aria-label="待复制内容"></textarea>');
      $('manualCopy').value=text;$('manualCopy').select();return;
    }
    if(codeID)write('recent',[codeID,...list('recent').filter(id=>id!==codeID&&ids.has(id))].slice(0,50));
    say(notice);
  }
  function picker(){
    focusGun=key;filterCat=cat.guns[key].category;searchText='';
    popup('weapon','选择武器',`<label class="finder">${icon('search')}<input id="findGun" type="search" placeholder="输入枪名或简称" aria-label="搜索武器名称" maxlength="45"></label>
      <div id="types" class="chips"></div><p class="hint" id="hotHint" hidden>按 DFTTK 收录原码的累计使用次数排序，取前十款。价格为裸枪参考价。</p><div id="gunList"></div>
      <div class="confirm"><span id="selectedName"></span><button class="primary ctrl" id="confirmGun">确定切换</button></div>`);
    showGuns(true);
  }
  function showGuns(scroll) {
    const types=['全部',...(hot.length?['热门']:[]),'自动精校','步枪','冲锋枪','射手步枪','狙击枪','轻机枪','霰弹枪','手枪','特殊'];
    $('types').innerHTML=types.map(v=>`<button data-category="${v}" aria-pressed="${v===filterCat}">${v}${v==='自动精校'?' · '+index.filter(window.Precision.canTune).length:''}</button>`).join('');
    const trending=filterCat==='热门';
    $('hotHint').hidden=!trending;
    const matches=(trending?hot:index).filter(k=>{
      const g=cat.guns[k];
      return (trending||filterCat==='全部'||g.category===filterCat||filterCat==='自动精校'&&window.Precision.canTune(k))&&C.tidy([k,g.name,g.aliases,g.short].join(' ')).includes(C.tidy(searchText));
    });
    if(!trending)matches.sort((a,b)=>(b===key)-(a===key));
    if(!matches.includes(focusGun))focusGun=matches[0];
    $('gunList').innerHTML=matches.map(k=>{
      const g=cat.guns[k];
      return `<button class="gun" data-weapon="${k}" ${window.Precision.canTune(k)?'data-precision':''} aria-pressed="${k===focusGun}"><img alt="" src="${gunURL(k)}"><span>${escape(g.short)}</span><b>${price(data.guns[k].price)}</b></button>`;
    }).join('')||'<p class="hint">没有匹配的武器。</p>';
    $('confirmGun').disabled=!focusGun;
    $('selectedName').textContent=matches.length+' 款'+(focusGun?' · '+cat.guns[focusGun].name:'');
    if(scroll)$('gunList').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  }
  function codeCard(r,label=''){
    const score=r.stats?C.labels.map((n,i)=>n+' '+r.stats[i]).join(' · '):'未收录面板属性';
    return `<div class="saved-row"><button data-view="${r.id}"><strong>${escape(label||r.ref.tag||'烽火地带')} · ${price(r.ref.price)}</strong>
      <small>${score}</small><code>${r.id}</code></button><button class="ctrl" data-copy-id="${r.id}">${icon('copy')}复制</button></div>`;
  }
  function lookup(){
    popup('lookup','查询改枪码',`<label class="finder">${icon('search')}<input id="paste" type="search" placeholder="粘贴完整改枪码或 21 位尾码" maxlength="165" aria-label="已有改枪码"></label>
      <div id="found" class="rows"><p class="hint">在本地 ${cat.entries.length.toLocaleString('zh-CN')} 条烽火方案和关联清单中查找。可查看已收录的价格、属性或配件。</p></div>`);
  }
  function findCode(v){
    const term=v.trim().toUpperCase();
    const row=cat.entries.find(e=>e.code.toUpperCase()===term||e.code.split('-烽火地带-')[1]===term);
    const association=linked.lookup(term);
    if(!row){
      if(association)$('found').innerHTML=linked.standalone(association);
      else $('found').textContent='未匹配到完整收录码，请确认模式及尾码。';
      return;
    }
    const id=row.code.split('-烽火地带-')[1];
    $('found').innerHTML=codeCard({id,ref:row.refs[0],stats:data.codes[id]},cat.guns[row.gun].name)+(association?linked.standalone(association):"");
  }
  function collection() {
    const generated=library.map((x,i)=>{
      const cfg=C.compile(data,x.key),sel=C.restore(x.parts);
      if(!sel||cfg.problem(sel))return `<div class="saved-row"><div><strong>${escape(cat.guns[x.key].name)}</strong>
        <small>配件规则已更新，暂时无法载入。${sel?Object.values(sel).map(id=>escape(cfg.parts[id]?.name||'未知配件')).join(' · '):''}</small></div>
        <button class="ctrl" data-remove="${i}">移除</button></div>`;
      return `<div class="saved-row"><button data-load="${i}"><strong>${escape(cat.guns[x.key].name)} · ${price(cfg.measure(sel,readOptions()).price)}</strong>
        <small>${x.tune?'含精校或状态 · ':''}${Object.values(sel).map(id=>escape(cfg.parts[id].name)).join(' · ')}</small></button><button class="ctrl" data-remove="${i}">移除</button></div>`;
    }).join('');
    const codes=favorites.map(id=>{const e=ids.get(id);return codeCard({id,ref:e.refs[0],stats:data.codes[id]},cat.guns[e.gun].name);}).join('');
    popup('library','我的配装',`<div class="rows"><h3>手动配装 · ${library.length}</h3>${generated||'<p class="hint">点击预览区的星标保存自定义清单。</p>'}
      <h3>收藏的改枪码 · ${favorites.length}</h3>${codes||'<p class="hint">收藏改枪码后，可在这里快速打开。</p>'}</div>`);
  }
  function partLine(id,slot) {
    const p=kit.parts[id]||{id,name:data.parts[id][0],price:data.parts[id][1],icon:data.parts[id][3]};
    const locked=locks.has(slot);
    const conflict=slot?kit.replace(set,slot,id,locks).error:'';
    const effects=p.mods?.map((v,i)=>v?`<em class="${tone(v)}">${C.labels[i]} ${signed(v)}</em>`:'').join('')||'';
    const blocked=!!conflict||banned.has(id)||locked;
    const info=conflict|| (banned.has(id)?'已禁用':locked?'已锁定':'');
    const selected=slot&&set[slot]===id;
    return `<div class="part-row"><button class="part-pick" data-install="${id}" ${!slot||blocked?'disabled':''}>${thumb(p)}<span><b>${escape(p.name)}</b> <strong>${price(p.price)}</strong>
      <small>${effects||'无已知面板加成'}</small>${info?`<small>${escape(info)}</small>`:''}</span>${selected?icon('check'):''}</button>
      <div><button data-own="${id}" aria-pressed="${owned.has(id)}">已有</button>
      <button data-ban="${id}" aria-pressed="${banned.has(id)}">禁用</button></div></div>`;
  }
  function partsPopup(k){
    openSlot=k;searchText='';
    popup('part',k?kit.names.get(k):'管理配件',`<label class="finder">${icon('search')}<input id="findPart" type="search" placeholder="搜索配件名称" maxlength="55" aria-label="搜索配件"></label>
      <p class="hint">${k?'点击配件安装。锁定后可保留到下次自动配装。':'显示本枪可选配件和已标记的其他配件。每个「已有」标记抵扣一件。'}</p><div id="partRows"></div>`);
    showParts();
  }
  function showParts() {
    const k=openSlot;
    const items=k?kit.slotsFor(set,k):[...new Set([...banned,...owned,...Object.keys(kit.parts)])];
    const matches=items.filter(id=>C.tidy(data.parts[id][0]).includes(C.tidy(searchText)));
    if(k)matches.sort((a,b)=>(set[k]===b)-(set[k]===a)||data.parts[a][1]-data.parts[b][1]);
    $('partRows').innerHTML=(k&&set[k]?`<button id="takeOff" class="ctrl" ${locks.has(k)?'disabled':''}>卸下当前配件</button>`:'')+
      (matches.map(id=>partLine(id,k)).join('')||'<p class="hint">未找到该配件。</p>');
  }
  function mark(id,kind){
    const group=kind==='ban'?banned:owned;
    const removing=group.has(id);
    let next={...set};
    if(!removing&&kind==='ban'){
      for(const k of kit.order)if(next[k]===id){
        const changed=kit.replace(next,k,'',locks);
        if(changed.error)return say(changed.error);
        next=changed.set;
      }
    }
    if(removing)group.delete(id);else group.add(id);
    const ok=write(extra+(kind==='ban'?'banned':'owned'),[...group]);
    manualSet(next);
    if(openSlot&&!kit.slotsFor(set,openSlot).length)dialog.close();
    else showParts();
    if(!ok)say('未能保存，本次浏览有效');
  }
  function help() {
    popup('help','数据与推荐规则',`<div class="notes"><h3>匹配改枪码</h3><p>从本站 ${cat.entries.length} 条已收录的烽火地带原码中选取。整套参考价不得超过预算。${Object.keys(data.codes).length} 条按完整码匹配到社区面板。没有面板的方案排在后面，缺数据时只比较价格。收录不代表已在游戏内验证。</p>
      <h3>生成配装</h3><p>按可用槽位、前置配件和冲突规则搜索组合。每次保留多组高分、省钱、接近目标战备的候选，不能保证全局最优。属性为裸枪面板加配件变动，战备按武器与配件数值相加。自定义清单请手动装配，不能当作游戏导入码。</p>
      <h3>配件找码</h3><p>生成配装后，按同枪的配件种类和数量查找原码。选「只看 100% 匹配的原码」后，仅用能完整试装且满足条件的清单生成配装。公开清单来自 <a href="https://dfttk.com/recommendations?mode=firefight" target="_blank" rel="noopener noreferrer">DFTTK</a> 和 <a href="https://deltagamehub.com/weapons/build-codes" target="_blank" rel="noopener noreferrer">Delta Game Hub</a>，${window.CODE_PARTS?.date||data.date} 整理 ${window.CODE_PARTS?.rows.length||0} 条带清单的烽火方案。重复配件各算一件，同一配件取两边较少的数量计入相同件数，取较多的数量计入合并件数。重合率不代表精校、安装位置或价格相同。关联原码只保存在本机，不写入分享链接。</p>
      <h3>权重与取舍</h3><p>用五项面板相对裸枪的变化量评分，先按各项的数值范围换算，再按权重比例加总。高增益逐渐降权。普通模式略偏向低价，性价比模式增加价格影响。满改取消预算限制并侧重属性。瞄具按场景与倍数偏好加分，可手动更换并锁定。</p>
      <p>改枪码的面板按来源原值展示，可能出现负值或超过 100 的属性。每个「已有」标记最多抵扣一件，裸枪和已有配件仍计入整套参考价和战备。</p>
      <h3>方案对比</h3><p>点「固定当前」把方案记为 A，换枪、换配件或微调滑块，再点「方案对比」。也可直接从下拉框选择推荐、裸枪或收藏。差值按 B 减 A 计算。两套方案共用当前的裸枪计价和库存抵扣设置。固定方案保存在本机，比较不会改动正在编辑的配装。</p>
      <h3>详细属性</h3><p>全部 ${index.length} 款武器可查看详细属性。「切换武器 → 自动精校」可筛选有可调属性的武器。本地面板数据整理于 ${window.PRECISION_DATA.date}。标注「网页对照」的方案采用当时记录的读数。其他组合依据各枪的裸枪数据、配件效果和属性曲线估算，配件叠加与精校可能有偏差。未在游戏客户端核验。图形只示意相对变化。</p>
      <h3>自动精校</h3><p>先按预算和配件规则筛选，再尝试多组滑块值。按精校后的估算值检查限制，在后坐、举镜、移动、稳定性和初速间按权重取舍。精校不改变五项综合分。没有可测收益时保留默认值，瞳距和倍率由你决定。搜索范围有限，结果可能有误差。</p>
      <p>重新生成会替换手动精校、收起脚架并关闭镭指。锁定只保留配件和前置部件。「只精校当前配装」保留配件、瞄具设置与设备开关。分享链接含滑块值和开关，不含笔记。</p>
      <h3>数据与隐私</h3><p>按 ${data.date} 整理的 <a href="${data.source}" target="_blank" rel="noopener noreferrer">云码库改枪模拟器</a> 公开资料计算。原码取自本站码库，方案面板来自 <a href="https://sjz.u79.cn/" target="_blank" rel="noopener noreferrer">三角洲行动数据库</a>。报价为各来源快照，实际价格、战备和兼容性请在游戏内核实。</p>
      <p>收藏、禁用、已有和精校笔记仅存本机浏览器。分享链接只包含武器与方案，不包含个人记录。</p></div>`);
  }
  function reset(){
    ak.reset();
    $('conditions').reset();$('scene').value=defaultMap;locks.clear();set={};toolTab='parts';resumeManual=false;
    selectPreset('地图推荐');compute();
  }
  function showPicked(index) {
    const item=solutions[Number(index)];
    if(!item)return;
    current=item;manual=false;
    if(mode==='build'){set={...current.set};if(detailed)ak.load(set,current.tune,current.adjustable);}
    render();
  }
  function install(id) {
    const changed=kit.replace(set,openSlot,id,locks);
    if(changed.error)return say(changed.error);
    dialog.close();
    manualSet(changed.set);
    if(changed.removed.length)say('已卸下依赖原配件的 '+changed.removed.length+' 个配件');
  }
  function bind() {
    Object.keys(C.maps).forEach(n=>$('scene').add(new Option(n,n)));
    $('scene').onchange=()=>{selectPreset('地图推荐');compute();};
    $('conditions').onsubmit=e=>{e.preventDefault();compute(true);};
    $('exactOnly').onchange=()=>compute();
    $('akAuto').onchange=()=>{
      if(manual){ak.updateHint();say('将在下次生成配装时生效');}
      else compute();
    };
    for(const id of ['budget','minimum','optic'])$(id).onchange=()=>compute();
    for(const id of ['includeGun','deduct'])$(id).onchange=()=>{
      if(manual&&mode==='build'&&$('conditions').checkValidity())manualSet(set);
      else compute();
    };
    $('weights').oninput=e=>{
      const t=e.target,i=Number(t.dataset.weight);
      if(!Number.isInteger(i))return;
      custom=true;preset='自定义';weights[i]=t.valueAsNumber;
      $('presets').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed','false'));
      $('adjust').setAttribute('aria-pressed','true');
      $('adjust').innerHTML='使用预设 '+icon('reset');
      t.nextElementSibling.textContent=weights[i];t.style.setProperty('--w',weights[i]+'%');
    };
    $('weights').onchange=()=>compute();
    $('adjust').onclick=()=>{
      if(custom){selectPreset('地图推荐');compute();}
      else {custom=true;preset='自定义';drawWeights();$('weights').querySelector('input').focus();}
    };
    $('reset').onclick=reset;
    $('lookup').onclick=lookup;
    $('choose').onclick=picker;
    $('akOpen').onclick=()=>key==='akm'?ak.useDemo('control'):$('modes').querySelector('[data-mode="build"]').click();
    $('collection').onclick=collection;
    $('help').onclick=$('method').onclick=help;
    $('copy').onclick=()=>mode==='code'?copy(current.code,'已复制完整改枪码',current.id):copy(buildText(),'已复制手动配件清单');
    $('share').onclick=()=>copy(location.href.split('#')[0]+'#'+shareString(),'已复制方案链接');
    $('saveSet').onclick=save;
    $('lockAll').onclick=()=>{
      if(locks.size)locks.clear();
      else {
        if(Object.values(set).some(id=>banned.has(id)))return say('请先移除已禁用的配件');
        locks=new Set(Object.keys(set));
      }
      manualSet(set);
    };
    $('clearParts').onclick=()=>{locks.clear();manualSet({});};
    $('manageParts').onclick=()=>partsPopup('');
    $('editParts').onclick=()=>{toolTab='parts';drawParts();};
    $('calibrate').onclick=()=>{toolTab='tuning';drawParts();};
    $('tuning').oninput=e=>{
      const id=e.target.dataset.note;if(!id)return;
      const v=e.target.value.trim();
      if(v)notes[id]=v;else delete notes[id];
      if(!write(extra+'notes',notes))say('笔记仅在本次浏览有效');
    };
    $('more').onclick=()=>popup('codes',cat.guns[key].short+' · 预算内方案 '+allCodes.length,`<div class="rows">${allCodes.map(r=>codeCard(r)).join('')}</div>`);
    $('dismiss').onclick=()=>dialog.close();
    dialog.addEventListener('input',e=>{
      if(e.target.id==='findGun'){searchText=e.target.value;if(filterCat!=='自动精校'&&filterCat!=='热门')filterCat='全部';showGuns(false);$('gunList').scrollTop=0;}
      if(e.target.id==='findPart'){searchText=e.target.value;showParts();}
      if(e.target.id==='paste')findCode(e.target.value);
    });
    dialog.onclick=e=>{
      if(e.target===dialog) {
        const b=dialog.getBoundingClientRect();
        if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();
        return;
      }
      const btn=e.target.closest('button');
      if(!btn||btn.disabled)return;
      const d=btn.dataset;
      if(d.category){filterCat=d.category;showGuns(false);$('gunList').scrollTop=0;}
      else if(d.weapon) {
        focusGun=d.weapon;
        $('gunList').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
        $('selectedName').textContent=cat.guns[focusGun].name;
      }
      else if(btn.id==='confirmGun'){dialog.close();if(focusGun!==key){useWeapon(focusGun);compute();}}
      else if(d.copyId)copy(ids.get(d.copyId).code,'已复制完整改枪码',d.copyId);
      else if(d.view){dialog.close();viewCode(d.view);}
      else if(d.load!=null){
        const item=library[Number(d.load)];dialog.close();
        if(!loadBuild(item.key,item.parts,item.tune))say('配件清单已无法使用');
      }
      else if(d.remove!=null){library.splice(Number(d.remove),1);write(extra+'library',library);drawSave();collection();}
      else if(d.ban)mark(d.ban,'ban');
      else if(d.own)mark(d.own,'own');
      else if(d.install)install(d.install);
      else if(btn.id==='takeOff')install('');
    };
    document.querySelector('main').addEventListener('click',e=>{
      const btn=e.target.closest('button');if(!btn||btn.disabled)return;
      const d=btn.dataset;
      if(d.mode&&d.mode!==mode){
        if(mode==='build')resumeManual=manual||!!tuneKey();
        mode=d.mode;
        if(mode==='code'&&preset==='卡战备')selectPreset('地图推荐');
        if(mode==='build'&&resumeManual)manualSet(set);
        else compute();
      }else if(d.cash!=null){$('budget').value=d.cash;compute();}
      else if(d.preset){
        if(preset==='卡战备'&&d.preset!=='卡战备'&&$('minimum').value==='20')$('minimum').value='';
        selectPreset(d.preset);compute();
      }
      else if(d.pick!=null)showPicked(d.pick);
      else if(d.slot)partsPopup(d.slot);
      else if(d.lock){
        if(banned.has(set[d.lock]))return say('请先取消禁用');
        if(locks.has(d.lock))locks.delete(d.lock);else locks.add(d.lock);
        manualSet(set);
      }
    });
    document.addEventListener('keydown',e=>{
      if(e.isComposing||e.metaKey||e.ctrlKey||e.altKey)return;
      if(e.key==='/'&&!dialog.open&&!e.target.matches('input, textarea, select')){e.preventDefault();picker();}
      if(e.key==='Enter'&&dialog.open&&e.target.id==='findGun'&&focusGun){e.preventDefault();$('confirmGun').click();}
    });
    window.addEventListener('hashchange',()=>{dialog.close();fromURL();});
  }
  bind();selectPreset('地图推荐');fromURL();
  document.body.dataset.builderReady='1';
})();
