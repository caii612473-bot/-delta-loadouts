(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const C = window.SensitivityCore;
  const A = window.SensitivityAxes;
  const pointer = window.SensitivityPointer;
  const lens = id => C.optics.find(optic => optic[0] === id);
  const num = (value, digits = 2) => Number(value.toFixed(digits)).toString();
  // Keep at least two decimals, and retain small game values without rounding to zero.
  const settingText = value => value.toFixed(Math.max(4,2-Math.floor(Math.log10(value))))
    .replace(/(\.\d{2}\d*?)0+$/,'$1');
  const method = setting => setting.measured ? '按距离换算' : '同比粗估';
  const gainText = value => '×' + value.toFixed(3);
  const percent = value => Math.round(100 * value) + '%';
  const delta = value => (value > 1 ? '+' : '') + num((value - 1) * 100, 1) + '%';
  const icon = name => '<svg class="ic" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
  const storage = { settings:'delta-sensitivity-settings-v1', reports:'delta-sensitivity-reports-v1' };
  let persistent = true, toastTimer;
  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); }
    catch { return null; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { persistent = false; }
  }
  function toast(text) {
    $('toast').textContent = text;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2700);
  }
  const inRange = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
  const choose = (v, min, max, fallback) => inRange(v,min,max) ? v : fallback;
  const preferences = read(storage.settings) || {};
  const profiles = {};
  const axisOriginals = {};
  for(const group of ['hip','ads']) {
    axisOriginals[group]=A.pair(axis=>choose(preferences.axisOriginals?.[group]?.[axis],0.001,10000,1));
  }
  for(const [id,axis] of [['angleX','x'],['angleY','y'],['refTurnY','y']]) {
    for(const angle of A.angles[axis]) $(id).add(new Option(angle+'°',angle));
  }
  const series=[10,20,30];
  const lengths=['快速','标准','加长'];
  const splitMode=()=>$('input').value==='mouse' && $('tuning').value==='axes';
  const readAxes=()=>A.pair(axis=>{
    const suffix=axis.toUpperCase();
    return {base:+$('axis'+suffix).value,cm:+$('cm'+suffix).value,turn:+$('angle'+suffix).value};
  });
  const patterns = { mixed:'综合定位', wide:'大幅转向', fine:'精细微调' };
  let scope = lens(preferences.scope) ? preferences.scope : 'hip';
  let adsLens=lens(preferences.adsLens) && preferences.adsLens!=='hip'?preferences.adsLens:'dot';
  let meter = preferences.meter;
  if (!inRange(meter?.units,10,100000) || !['raw','standard'].includes(meter?.mode)) meter = null;
  const coarse = matchMedia('(pointer:coarse) and (hover:none)').matches;
  $('input').value = ['mouse','drag'].includes(preferences.input) ? preferences.input : coarse ? 'drag' : 'mouse';
  $('tuning').value = preferences.tuning==='overall' ? 'overall' : 'axes';
  $('shots').value = [10,20,30].includes(preferences.shots) ? preferences.shots : 20;
  $('pattern').value = Object.hasOwn(patterns,preferences.pattern) ? preferences.pattern : 'mixed';
  $('dpi').value = choose(preferences.dpi,50,64000,800);
  $('tracking').checked = preferences.tracking === true;
  $('blind').checked = preferences.blind !== false;
  for(const [key,label,fov] of C.optics) {
    const v = preferences.profiles?.[key];
    profiles[key] = {
      base: choose(v?.base,0.001,10000,1), turn:[45,90,180,360].includes(v?.turn)?v.turn:360,
      cm: choose(v?.cm,0.5,2000,0), fov: choose(v?.fov,8,130,fov),
      measurements: A.pair(axis=>{
        const m=v?.measurements?.[axis];
        return {cm:choose(m?.cm,0.1,2000,0),turn:A.angles[axis].includes(m?.turn)?m.turn:axis==='x'?360:30,
          base:choose(m?.base,0.001,10000,axisOriginals[A.group(key)][axis]),dpi:choose(m?.dpi,50,64000,+$('dpi').value)};
      })
    };
    const button = document.createElement('button');
    button.type = 'button'; button.dataset.scope = key; button.textContent = label;
    button.onclick = () => {
      if (scope === key || !$('config').reportValidity()) return;
      savePreferences();
      scope = key;
      loadScope();
      savePreferences();
    };
    $('scopes').append(button);
  }
  function matchesMeasurement(axis) {
    const m=profiles[scope].measurements[axis];
    return m.dpi===+$('dpi').value && m.base===+$('axis'+axis.toUpperCase()).value;
  }
  function syncDistances() {
    for(const axis of A.keys) {
      const field=axis.toUpperCase(), m=profiles[scope].measurements[axis];
      if(!m.cm) continue;
      const same=matchesMeasurement(axis);
      $('cm'+field).value=same?m.cm:'';
      if(same) $('angle'+field).value=m.turn;
    }
  }
  function loadScope() {
    const v = profiles[scope];
    for (const id of ['base','turn','cm','fov']) $(id).value = v[id] || '';
    if(scope!=='hip') adsLens=scope;
    for(const axis of A.keys) {
      const suffix=axis.toUpperCase();
      $('axisLabel'+suffix).textContent=A.name(scope,axis);
      $('axis'+suffix).value=axisOriginals[A.group(scope)][axis];
      $('angle'+suffix).value=v.measurements[axis].turn;
      $('cm'+suffix).value=v.measurements[axis].cm || '';
    }
    syncDistances();
    for (const button of $('scopes').children) button.setAttribute('aria-pressed', button.dataset.scope === scope);
    updateSetup();
  }
  function values() {
    const input = $('input').value;
    const dpi = +$('dpi').value;
    const measured = input === 'mouse' && meter?.dpi === dpi;
    const split=splitMode(), shots=series[$('shots').selectedIndex];
    return {
      scope, dpi, input, cm: input==='mouse' && !split ? +$('cm').value : 0, turn: +$('turn').value,
      base:split || input==='drag'?1:+$('base').value, ...(split?{axes:readAxes()}:{}),
      fov: +$('fov').value, pattern: $('pattern').value, shots:split?A.shotCount(shots):shots,
      blind: $('blind').checked, tracking: $('tracking').checked,
      unitsPerCm: measured ? meter.units : null, meterMode: measured ? meter.mode : null
    };
  }
  function savePreferences(event) {
    const v = values();
    if (!$('config').checkValidity()) return;
    const {dpi, input, pattern, tracking, blind, base, turn, cm, fov, axes} = v;
    const current=profiles[scope];
    current.fov=fov;
    if(axes) {
      axisOriginals[A.group(scope)]=A.pair(axis=>axes[axis].base);
      for(const axis of A.keys) {
        const prev=current.measurements[axis];
        // Keep the old measurement available if the user restores the old DPI
        // or axis value, but never silently apply it to the new sensitivity.
        if(!prev.cm || axes[axis].cm || matchesMeasurement(axis) || event?.target.id==='cm'+axis.toUpperCase())
          current.measurements[axis]={...axes[axis],dpi};
      }
    } else if(input==='mouse') Object.assign(current,{base,turn,cm});
    write(storage.settings, { scope, dpi, input, shots:series[$('shots').selectedIndex], pattern, tracking, blind,
      profiles, meter, tuning:$('tuning').value, adsLens, axisOriginals });
  }
  const range = new window.SensitivityRange($('board'));
  const run = new window.SensitivityRun(range, {finish: finishRound, leave: leaveRound});
  function preview() {
    if (run.phase !== 'idle' || $('setup').hidden || !$('board').clientWidth) return;
    range.preview(choose(+$('fov').value,8,130,90));
  }
  function updateSetup() {
    const v = values(), drag = v.input === 'drag', cm = C.distance360(v);
    const split=!!v.axes;
    for(const [i,count] of series.entries()) {
      const option=$('shots').options[i];
      const n=split?A.shotCount(count):count;
      if(+option.value!==n) {
        option.value=n;
        option.textContent=n+' 靶 · '+lengths[i];
      }
    }
    $('baseLabel').textContent=lens(scope)[1]+'灵敏度（游戏内）';
    $('mouseFields').hidden = $('calibrate').hidden = drag;
    $('turnFields').hidden=$('singleBase').hidden=drag || split;
    $('axisFields').hidden=!split;
    $('dpi').disabled=$('tuning').disabled=drag;
    for (const id of ['base','turn','cm']) $(id).disabled = drag || split;
    for (const el of $('axisFields').querySelectorAll('input,select')) el.disabled=!split;
    if(split) {
      $('axisHint').textContent=scope==='hip'?'填游戏里的两个当前值，保持「鼠标灵敏度」不变。':
        '用'+lens(scope)[1]+'作开镜参考。填两项举枪瞄准原值，保持举枪加成和倍镜倍率不变。';
      const {x,y}=v.axes;
      const stale=A.keys.filter(k=>profiles[scope].measurements[k].cm && !v.axes[k].cm && !matchesMeasurement(k));
      $('axisDistanceStatus').textContent=stale.length?(stale.length===2?'两项':A.directions[stale[0]])+'需重新测量':
        x.cm && y.cm?'已填两项':x.cm?'已填水平':y.cm?'已填垂直':'选填 · 可分别校准';
      $('axisDistanceStatus').classList.toggle('recheck',stale.length>0);
    }
    $('explainText').textContent=split?'左右靶测水平，上下靶测垂直。每个方向单独判断快慢，逐轮复测。':
      '记录首次停点，也观察后续修正。左右方向趋势一致时才调整。';
    $('dragHint').hidden = !drag;
    $('controlTitle').textContent = drag ? '按住拖动，松手确认' : '移动鼠标，左键确认';
    $('controlHint').textContent = drag ? '从任意位置起拖，让白色准星对准圆靶。' : '开始后锁定指针，按 Esc 可暂停。';
    $('rangeMode').textContent = split?(scope==='hip'?'腰射分轴':'开镜分轴'):patterns[v.pattern];
    $('calibrationStatus').textContent = cm ? num(cm,1)+' cm / 360°' : '同比粗估';
    $('calibrationStatus').classList.toggle('measured',!!cm);
    $('calibrationHint').textContent = cm ?
      (v.unitsPerCm ? '使用 5 cm 实测输入量' : '使用 DPI 估算输入量')+'，请保持相同的鼠标设置。' :
      '请核对游戏当前值。填入实测距离可换算试填值，留空则按原值同比调整。';
    $('scopePreview').innerHTML = icon('crosshair') + lens(scope)[1]+' · '+v.fov+'°';
    $('shotPreview').textContent = (split?'水平、垂直各 '+v.shots/2+' 靶':v.shots+' 靶 / 轮') + (v.tracking ? ' · 跟枪 5 s' : '');
    preview();
  }
  $('config').addEventListener('input',event=>{
    $('flash').hidden=true;
    if(['dpi','axisX','axisY','tuning','input'].includes(event.target.id)) syncDistances();
    updateSetup();
  });
  $('config').addEventListener('change', savePreferences);
  new ResizeObserver(preview).observe($('board'));
  loadScope();

  let session = null;
  function screen(setup, report = false) {
    $('setup').hidden = $('explainer').hidden = !setup;
    $('review').hidden = $('roundsPanel').hidden = setup;
    $('gameResult').hidden = !report;
    $('gameParams').disabled = $('history').disabled = !setup && !report;
    $('gameParams').title = $('history').title = !setup && !report ? '结束当前测试后可查看游戏参数和报告' : '';
    $('review').classList.toggle('final',report);
    $('flash').hidden = true;
    if (setup) preview();
  }
  function reset(message) {
    session = null;
    screen(true);
    if (message) {
      $('flash').textContent = message;
      $('flash').hidden = false;
      toast(message);
    }
    $('start').focus({ preventScroll:true });
    $('setup').scrollIntoView({ block:'nearest' });
  }
  $('config').onsubmit = event => {
    event.preventDefault();
    if (run.phase !== 'idle') return;
    savePreferences();
    session = { config:values(), rounds:[], date:Date.now() };
    $('flash').hidden = true;
    run.start(session.config,session.config.axes?{x:1,y:1}:1,1,event.submitter?.value === 'warm');
  };
  function nextRound(preference) {
    const { rounds,config } = session;
    if (rounds.length >= C.limit || run.phase !== 'idle') return;
    if(config.axes) {
      const decision=A.decide(rounds);
      const next=decision.next;
      if(decision.stable && A.keys.includes(preference?.axis)) {
        next[preference.axis]=C.fineTune(next[preference.axis],preference.step);
      }
      screen(true);
      run.start(config,next,rounds.length+1);
      return;
    }
    const decision = C.decide(rounds);
    const next = decision.stable && [1,-1].includes(preference) ?
      C.fineTune(rounds.at(-1).gain,preference) : decision.next;
    screen(true);
    run.start(config,next,rounds.length + 1);
  }
  function finishRound(shots, tracking, warm) {
    if (warm) {
      reset('试练命中 ' + shots.filter(s=>s.hit).length + ' / 3。试练不生成参数，请点「开始测试」进行正式测试。');
      return;
    }
    if(session.config.axes) {
      session.rounds.push(A.summarize(shots,run.gain,tracking));
      showReview();
      return;
    }
    const round = C.summarize(shots, run.gain, tracking);
    // Only signed first-landing errors are kept for the plot. Do not save movement paths.
    round.errors = shots.filter(s=>s.valid).map(s=>[Math.round(1000*s.error),s.bias]);
    session.rounds.push(round);
    showReview();
  }
  function leaveRound() {
    if (session.rounds.length) showReview();
    else reset('本轮已退出，未写入测试记录。');
  }

  const hints = {
    up:['首次停点偏短','下一轮已上调','左右两侧都经常没拉到。下一轮用同样的动作，看看能否少补一段。'],
    down:['首次停点偏远','下一轮已下调','左右两侧都经常甩过头。下一轮保持平时的出手速度，观察回拉是否减少。'],
    sample:['有效样本不足','保持当前倍率','超时、直接点击或大幅偏离目标的样本不会调高灵敏度。请先移动准星再确认，左右两侧都要有足够样本。'],
    mixed:['偏差方向不一致','保持当前倍率','左右趋势或命中表现还不够一致。先用相同倍率复测，避免一次失误影响设置。'],
    verify:['首次停点接近目标','再验证一轮','本轮表现不错。将用同一倍率重新打乱靶位，比较命中、首次停点与用时。'],
    stable:['连续两轮表现稳定','现在手感合适吗？','同一倍率连续两轮表现接近。移动顺手就可以确认结果。'],
    return:['本轮表现回落','回到之前的较佳倍率','本轮没有一致的调整方向。下一轮将复测之前效果更好的倍率。'],
    fine:['调整幅度已很小','复测较佳倍率','两次相反偏差之间的差距很小，下一轮回到已测表现较佳的设置。'],
    bound:['已到调整边界','先检查校准','为避免持续偏移，将保持当前倍率。建议检查 DPI、镜别和转身距离后重新测试。'],
    limit:['已完成 8 轮','本次测试结束','已达到轮数上限。报告会保留已测表现较好的结果，建议休息后再验证。']
  };
  function scatter(r) {
    const bins = Array(31).fill(0);
    const colors = ['#ff9d67','#75e7bc','#96c8ff'];
    let svg = '<rect x="276" y="6" width="68" height="118" rx="5" fill="#6fe7bc0e"/>';
    for (const n of [-2,-1,0,1,2]) {
      const x = 310 + n*140;
      svg += `<path d="M${x} 7v118" stroke="${n===0?'#88dcbf':'#35414e'}" stroke-dasharray="${n===0?'0':'3 5'}"/>
        <text x="${x}" y="146" text-anchor="middle" fill="#b8c4d2" font-size="14">${n===0?'目标':(n>0?'+':'')+n*20+'%'}</text>`;
    }
    svg+='<path d="M15 124H605" stroke="#526171"/>';
    const points=r.errors.map(([value,bias])=>{
      const bin=C.clamp(15+Math.round(value*0.035),1,29);
      return {bin,n:bins[bin]++,bias};
    });
    const space=Math.min(15,108/Math.max(...bins));
    for(const point of points) {
      const {bin,n,bias}=point;
      svg+=`<circle cx="${310+(bin-15)*20}" cy="${114-n*space}" r="${Math.min(6,space*0.44)}" fill="${colors[bias+1]}"/>`;
    }
    if (!points.length) svg+='<text x="310" y="72" fill="#dce3eb" text-anchor="middle">没有有效停点</text>';
    $('scatter').innerHTML=svg;
    $('scatter').setAttribute('aria-label', '有效 '+r.valid+' 靶，没拉到 '+r.under+' 靶，甩过头 '+r.over+' 靶');
  }
  function metrics(r) {
    const values = [
      ['命中率',percent(r.hits / r.count)],['首次到位',percent(r.direct / r.count)],
      ['定位用时中位数',r.time==null?'—':Math.round(r.time)+'<small> ms</small>'],
      ['平均修正',r.valid?num(r.corrections/r.valid,1)+'<small> 次</small>':'—']
    ];
    $('metrics').innerHTML=values.map(([label,value])=>`<div><span>${label}</span><strong>${value}</strong></div>`).join('');
    $('validCount').textContent='有效 '+r.valid+' / '+r.count;
    $('under').textContent=r.under;
    $('near').textContent=r.valid-r.over-r.under;
    $('over').textContent=r.over;
    $('detailStats').textContent=[
      '命中 '+r.hits+' / '+r.count, '超时 '+r.expired+' 靶',
      r.tracking===null?'':'跟枪在靶 '+percent(r.tracking), '图中超过 ±40% 的偏差归入两端'
    ].filter(Boolean).join('　·　');
    scatter(r);
  }

  function addAction(label, fn, cls = 'control', glyph) {
    const button=document.createElement('button');
    button.className=cls;
    button.innerHTML=(glyph?icon(glyph):'')+label;
    button.onclick=fn;
    $('reviewActions').append(button);
  }
  // The first tap after a drag can arrive without a compatibility click. Handle
  // stationary taps once, leaving scrolls, mouse clicks and keyboard actions alone.
  let tap=null;
  const actions=$('reviewActions');
  actions.addEventListener('touchstart',event=>{
    const button=event.target.closest('button');
    const finger=event.touches[0];
    tap=button && event.touches.length===1 ? {button,x:finger.clientX,y:finger.clientY}:null;
  },{passive:true});
  actions.addEventListener('touchmove',event=>{
    const finger=event.touches[0];
    if (tap && (!finger || Math.hypot(finger.clientX-tap.x,finger.clientY-tap.y)>9)) tap=null;
  },{passive:true});
  actions.addEventListener('touchcancel',()=>{tap=null;});
  actions.addEventListener('touchend',event=>{
    const saved=tap;
    tap=null;
    if (!saved || event.touches.length || !event.cancelable) return;
    const finger=event.changedTouches[0];
    if(!saved.button.contains(document.elementFromPoint(finger.clientX,finger.clientY))) return;
    event.preventDefault();
    saved.button.click();
  },{passive:false});
  function roundTable(record, selected, final) {
    const {config,rounds}=record, hide=config.blind && !final;
    $('limitInfo').textContent=(hide?'盲测中 · ':'')+rounds.length+' / '+C.limit+' 轮';
    const header=['轮次','倍率','命中率','首次到位','用时','判定'];
    const line = (values,cls) => '<div class="round-line '+cls+'">'+values.map(v=>'<span>'+v+'</span>').join('')+'</div>';
    $('roundRows').innerHTML=line(header,'round-head')+rounds.map((r,i)=>{
      const label=!r.usable?'样本不足':r.accurate?'达标':r.direction===1?'偏短':r.direction===-1?'过冲':'需复测';
      return line([
        String(i+1).padStart(2,'0'),hide?'隐藏':gainText(r.gain),percent(r.hits/r.count),
        percent(r.direct/r.count),r.time===null?'—':Math.round(r.time)+' ms',label
      ], r===selected?'selected':'');
    }).join('');
  }
  function render(record, selected, final) {
    screen(false,final);
    const {config}=record;
    $('reviewActions').replaceChildren();
    $('nextValue').replaceChildren();
    $('reviewScope').textContent=lens(config.scope)[1]+' · '+patterns[config.pattern]+
      (config.input==='drag'?' · 拖动':' · '+config.dpi+' DPI');
    $('axisTabs').hidden=!config.axes;
    $('roundsTitle').textContent='逐轮对比';
    if(!config.axes) {
      metrics(selected);
      roundTable(record, selected, final);
      return;
    }
    const showAxis=axis=>{
      const rounds=record.rounds.map(row=>row[axis]);
      const r=selected[axis], index=rounds.indexOf(r);
      const tracking=record.rounds[index].tracking;
      $('reviewTitle').textContent=(final?'测试报告 · ':'')+A.directions[axis]+' · 第 '+(index+1)+' 轮';
      $('roundsTitle').textContent=A.directions[axis]+'逐轮对比';
      for(const key of A.keys) {
        const button=$('stats'+key.toUpperCase());
        button.setAttribute('aria-pressed',key===axis);
        button.textContent=A.directions[key]+'命中 '+selected[key].hits+' / '+selected[key].count;
        button.onclick=()=>showAxis(key);
      }
      metrics(r);
      if(tracking!=null) $('detailStats').textContent+='　·　双向跟枪在靶 '+percent(tracking);
      roundTable({config,rounds},r,final);
    };
    showAxis('x');
  }
  function reveal() {
    $($('gameResult').hidden?'reviewTitle':'gameTitle').focus({preventScroll:true});
    $('review').scrollIntoView({block:'start'});
  }
  function showReview() {
    if(session.config.axes) return showAxisReview();
    const {config,rounds}=session, r=rounds.at(-1), d=C.decide(rounds);
    render(session,r,false);
    $('reviewTitle').textContent='第 '+rounds.length+' 轮结果';
    const [label, title, copy]=hints[d.reason];
    const small = r.fine && ['up','down'].includes(d.reason);
    $('eyebrow').textContent=small ? (r.direction>0?'首次停点略偏短':'首次停点略偏远') : label;
    $('verdict').textContent=title;
    $('why').textContent=small?'虽然多数停点接近目标，两侧仍有一致的小偏差。下一轮会小幅调整。':copy;
    const next=$('nextValue');
    const pc=config.input==='mouse';
    if (!d.last) {
      if(config.blind) next.textContent=pc?'盲测中，结束后可查看游戏内试填值。':'盲测中，具体倍率将在报告中揭晓。';
      else if(pc && r.usable) {
        const current=C.gameSetting(config,r.gain);
        const nextTest=C.gameSetting(config,d.next);
        next.innerHTML='<span>本轮 → 下轮试测值 · '+method(current)+'</span><strong>'+
          settingText(current.value)+' → '+settingText(nextTest.value)+'</strong>';
      } else next.innerHTML='<span>本轮 → 下一轮</span><strong>'+gainText(r.gain)+' → '+gainText(d.next)+'</strong>';
    }
    if(d.stable) {
      addAction(pc?'确认手感并查看游戏参数':'手感合适，生成报告', () => finish(true), 'control primary','check');
      if(!d.last) {
        for(const [step,text] of [[1,'偏慢，调快一点'],[-1,'偏快，调慢一点']]) {
          if(C.fineTune(r.gain,step)!==r.gain) addAction(text,()=>nextRound(step),'control nudge');
        }
        addAction('原倍率再测一轮',nextRound,'text-btn','reset');
      }
      else addAction('尚不合适，结束测试', () => finish(false),'control');
    } else {
      if(!d.last) addAction('开始第 '+(rounds.length+1)+' 轮',nextRound,'control primary','play');
      addAction((d.last?'':'提前结束并')+(pc?'查看游戏参数':'查看报告'), () => finish(false),d.last?'control primary':'text-btn');
    }
    reveal();
  }
  function showAxisReview() {
    const {config,rounds}=session, current=rounds.at(-1), d=A.decide(rounds);
    render(session,current,false);
    $('eyebrow').textContent=(config.scope==='hip'?'腰射':'举枪瞄准')+' · 第 '+rounds.length+' 轮';
    $('verdict').textContent=d.stable?'两个方向都顺手吗？':d.last?'本次测试结束':'水平和垂直分别调节';
    $('why').textContent=d.stable?'两个方向都已连续两轮稳定。确认手感，或只微调其中一个方向。':
      d.last?'已达 8 轮，报告会标出各自表现较好的轮次。':
      '左右靶决定水平快慢，上下靶决定垂直快慢。两侧偏差一致时才调整。';
    const labels={up:'偏短，调快',down:'过冲，调慢',verify:'保持复测',stable:'已稳定，保持',
      sample:'样本不足，保持',mixed:'方向不一致，复测',return:'复测较佳值',fine:'复测较佳值',
      bound:'已达边界，请检查校准',limit:'达到轮数上限'};
    $('nextValue').innerHTML=A.keys.map(axis=>{
      const step=d.steps[axis], r=current[axis], base=config.axes[axis].base;
      const preview=config.blind || !r.usable?'':'<strong>'+settingText(base*r.gain)+
        (d.last?'':' → '+settingText(base*step.next))+'</strong>';
      return '<div class="axis-step"><span>'+A.directions[axis]+'　'+labels[step.reason]+'</span>'+preview+'</div>';
    }).join('')+'<span>'+(config.blind?'盲测中，结束后查看两项数值。':d.last?'本轮试测值':'本轮 → 下轮试测值')+'</span>';
    if(d.stable) {
      addAction('确认手感并查看两项参数',()=>finish(true),'control primary','check');
      if(!d.last) {
        for(const axis of A.keys) for(const step of [1,-1]) {
          const gain=current[axis].gain;
          if(C.fineTune(gain,step)!==gain) addAction(A.directions[axis]+(step>0?'调快':'调慢'),
            ()=>nextRound({axis,step}),'control nudge');
        }
        addAction('保持两项再试一轮',nextRound,'text-btn','reset');
      } else addAction('尚不合适，结束测试',()=>finish(false));
    } else {
      if(!d.last) addAction('开始第 '+(rounds.length+1)+' 轮',nextRound,'control primary','play');
      addAction(d.last?'查看游戏参数':'提前结束并查看游戏参数',()=>finish(false),d.last?'control primary':'text-btn');
    }
    reveal();
  }

  function gameReference(record) {
    const ref=record.reference;
    // Older reports only have config. Ignore incomplete edits without losing the run.
    return ref && inRange(ref.base,0.001,10000) && [45,90,180,360].includes(ref.turn) &&
      (inRange(ref.cm,0.5,2000) || (!record.config.cm && ref.cm===0)) ? ref : record.config;
  }
  function recommendation(record) {
    const {config,rounds,confirmed}=record;
    const best=confirmed?rounds.at(-1):C.best(rounds);
    const useful=!!best?.usable && best.hits >= best.count*0.5;
    const r=best || rounds.at(-1);
    const ref=gameReference(record);
    const setting=useful?C.gameSetting(config,r.gain,ref):null;
    const title=!useful?'暂不建议改动':confirmed?'网页倍率 · 已确认':'网页倍率 · 待复测';
    const reason=!useful?'有效样本或命中数不足。请核对输入设置，先试练再重测。':
      confirmed?'连续两轮稳定，已由你确认手感。':'尚未完成稳定性确认，建议休息后复测。';
    const instruction=config.input==='drag'?'拖动练习无法换算游戏参数，请用 PC 鼠标完成正式测试。':
      !setting?'样本不足，暂不生成试填值。请用 PC 鼠标重新测试。':
      (config.scope==='hip'?'在游戏的键鼠设置中修改鼠标灵敏度。':'在键鼠设置中只改该镜别的开镜灵敏度，保持全局设置不变。')+
      (setting.measured?'按线性比例估算，选最接近的可用值并在训练场复测。':
        '未测转身距离，仅按原值同比试调。补填实测距离可进一步换算。');
    return { r,useful,ref,setting,title,reason,instruction };
  }
  function renderGame(record, result) {
    const {config,confirmed}=record;
    const {ref,setting,instruction}=result;
    $('axisGame').hidden=true;
    $('gameMain').hidden=$('convert').hidden=!setting;
    $('gameUnavailable').hidden=!!setting;
    $('gameMethod').hidden=$('gameStatus').hidden=!setting;
    $('convert').open=false;
    $('gameValue').textContent='';
    $('copyValue').onclick=null;
    if(!setting) {
      $('gameUnavailable').textContent=instruction;
      return;
    }
    const value=settingText(setting.value);
    $('gameField').textContent=C.settingName(config.scope);
    $('gameValue').textContent=value;
    $('gameStatus').textContent=config.dpi+' DPI · '+(confirmed?'手感已确认':'待复测');
    $('gameMethod').textContent=method(setting);
    $('gameMethod').classList.toggle('rough',!setting.measured);
    $('gameChange').textContent='游戏原值 '+settingText(setting.base)+' → '+value+
      '　·　网页目标 '+num(setting.target,2)+' cm / 360°';
    $('gameNote').textContent=(ref===config && ref.base===1?'请核对默认原值 1.00。':'')+instruction;
    $('copyValue').onclick=()=>copyText(value,true);
    converter(record,ref);
  }
  function converter(record,ref) {
    const {config}=record, split=!!config.axes;
    $('convert').open=false;
    $('refVertical').hidden=!split;
    for(const el of $('refVertical').querySelectorAll('input,select')) el.disabled=!split;
    $('refCm').min=split?'0.1':'0.5';
    for(const axis of split?A.keys:['x']) {
      const suffix=axis==='x'?'':'Y';
      const v=split?ref[axis]:ref;
      $('refBaseLabel'+suffix).textContent=split?A.name(config.scope,axis):'游戏当前灵敏度';
      $('refBase'+suffix).value=v.base;
      $('refTurn'+suffix).value=v.turn;
      $('refCm'+suffix).value=v.cm||'';
      $('refCm'+suffix).required=!!(split?config.axes[axis]:config).cm;
    }
    $('convertHint').textContent='保持 '+config.dpi+' DPI。'+(split?
      '填入游戏里对应的水平、垂直原值，分别测量移动距离。无法确定俯仰角度时请勿用水平距离代替。':
      '填入游戏里的'+C.settingName(config.scope)+'。对准地标，水平转身后量出鼠标移动的厘米数。')+
      '距离留空仅同比粗估。只更新这份报告，原测试成绩不变。';
    $('restoreBase').hidden=!record.reference;
    const apply=reference=>{
      if(reference) record.reference=reference;
      else delete record.reference;
      // A report can be removed in another tab while this panel is still open.
      const index=reports.findIndex(item=>item.date===record.date);
      if(index>=0) {
        reports[index]=record;
        saveReports();
      }
      showReport(record);
      toast(index>=0 && persistent ? '已更新本机报告的游戏参数' : '已换算，未保存。请复制数值。');
    };
    $('converter').onsubmit=event=>{
      event.preventDefault();
      const field=suffix=>({base:+$('refBase'+suffix).value,turn:+$('refTurn'+suffix).value,cm:+$('refCm'+suffix).value});
      apply(split?{x:field(''),y:field('Y')}:field(''));
    };
    $('restoreBase').onclick=()=>apply(null);
  }
  const axisGroupLabel=scope=>scope==='hip'?'腰射':'开镜 · '+lens(scope)[1]+'参考';
  const axisAdvice=scope=>scope==='hip'?'只改水平和垂直，保持「鼠标灵敏度」不变。':'只改两项举枪瞄准灵敏度，保持举枪加成和各倍镜倍率不变。';
  const axisValue=result=>result.setting?settingText(result.setting.value):'样本不足';
  function axisSummary(record) {
    const {config,confirmed}=record;
    const result=A.results(record);
    return [
      '烽火码库 · '+axisGroupLabel(config.scope)+'分轴测试　'+new Date(record.date).toLocaleString('zh-CN'),
      config.dpi+' DPI · '+patterns[config.pattern]+' · '+(confirmed?'手感已确认':'待复测'),
      ...A.keys.map(axis=>{
        const item=result[axis], {setting,r,name,ref,target,index}=item;
        if(!setting) return name+'　样本不足，请复测';
        return name+'　试填值 '+axisValue(item)+'（'+method(setting)+'） · 原值 '+settingText(ref.base)+
          (ref.cm?' · 实测 '+num(ref.cm)+' cm / '+ref.turn+'°':'')+' · 网页目标 '+num(target,3)+' cm / '+ref.turn+
          '° · 第 '+(index+1)+' 轮 · 命中 '+r.hits+'/'+r.count+' · 网页 '+gainText(r.gain);
      }),
      axisAdvice(config.scope)+'按线性比例估算，回游戏训练场复测。'
    ].join('\n');
  }
  function renderAxisGame(record, result) {
    const {config,confirmed}=record;
    const any=A.keys.some(axis=>result[axis].setting);
    $('gameMain').hidden=$('gameUnavailable').hidden=$('gameMethod').hidden=true;
    $('axisGame').hidden=$('gameStatus').hidden=false;
    $('gameStatus').textContent=axisGroupLabel(config.scope)+' · '+config.dpi+' DPI · '+(confirmed?'手感已确认':'待复测');
    $('axisValues').replaceChildren();
    for(const axis of A.keys) {
      const item=result[axis], {name,setting,ref,index,target}=item;
      const box=document.createElement('div');
      box.className='axis-value';
      const suffix=axis.toUpperCase();
      box.innerHTML='<div class="axis-caption"><b>'+name+'</b>'+
        (setting?'<span class="'+(setting.measured?'':'rough')+'">'+method(setting)+'</span>':'')+'</div>';
      if(setting) {
        const value=axisValue(item);
        const row=document.createElement('div');
        row.className='axis-number';
        row.innerHTML='<strong id="gameValue'+suffix+'">'+value+'</strong>';
        const button=document.createElement('button');
        button.className='control primary';
        button.id='copy'+suffix;
        button.setAttribute('aria-label','复制数值 · '+name);
        button.innerHTML=icon('copy')+'复制数值';
        button.onclick=()=>copyText(value,true);
        row.append(button);
        const meta=document.createElement('p');
        meta.textContent='原值 '+settingText(ref.base)+' · 第 '+(index+1)+' 轮 · 网页目标 '+num(target,3)+' cm / '+ref.turn+'°';
        box.append(row,meta);
      } else {
        const empty=document.createElement('p');
        empty.textContent='有效样本或命中不足，请复测。';
        box.append(empty);
      }
      $('axisValues').append(box);
    }
    const rough=A.keys.some(axis=>result[axis].setting && !result[axis].setting.measured);
    $('axisNote').textContent=any?axisAdvice(config.scope)+(rough?'未测距离的方向仅同比粗估。':'')+
      '请核对原值，再到训练场复测。':'两项均未取得足够样本。请移动鼠标对准目标再点击。';
    $('convert').hidden=!any;
    if(any) converter(record,A.pair(axis=>result[axis].ref));
  }
  function summaryText(record) {
    if(record.config.axes) return axisSummary(record);
    const {config,rounds}=record;
    const {r,useful,setting,title,reason,instruction}=recommendation(record);
    return [
      '烽火码库 · 灵敏度实验室　'+new Date(record.date).toLocaleString('zh-CN'),
      lens(config.scope)[1]+' · '+patterns[config.pattern]+' · 水平视野 '+config.fov+'°',
      config.input==='drag'?'拖动体验':config.dpi+' DPI',
      setting?C.settingName(config.scope)+'　试填值 '+settingText(setting.value)+'（'+method(setting)+'）':'',
      setting?'游戏原值 '+settingText(setting.base)+(setting.measured?' · 原距离 '+num(setting.measured)+' cm / 360°':'')+
        ' · 网页目标 '+num(setting.target)+' cm / 360°':'',
      title+(useful?' '+gainText(r.gain)+'（'+delta(r.gain)+'）':''),
      reason,instruction,
      '共 '+rounds.length+' 轮，展示第 '+(rounds.indexOf(r)+1)+' 轮',
      '命中 '+r.hits+'/'+r.count+' · 首次到位 '+percent(r.direct/r.count)+
        (r.time==null?'':' · 用时中位数 '+Math.round(r.time)+' ms'),
      '有效停点 '+r.valid+' · 偏短 '+r.under+' · 过冲 '+r.over,
      r.tracking===null?'':'跟枪在靶 '+percent(r.tracking),
      '网页只调整练习倍率，游戏参数请在训练场手动验证。'
    ].filter(Boolean).join('\n');
  }
  async function copyText(text, numberOnly=false) {
    try { await navigator.clipboard.writeText(text); toast(numberOnly?'已复制数值 '+text:'已复制测试报告'); }
    catch {
      $('copyTitle').textContent=numberOnly?'复制游戏内试填值':'复制测试报告';
      $('copyText').value=text;
      $('copyText').classList.toggle('single-value',numberOnly);
      $('copyDialog').showModal();
      $('copyText').focus();
      $('copyText').select();
    }
  }
  function axisCsv(record) {
    const {config,rounds,confirmed}=record;
    const result=A.results(record);
    return [['参考镜别','DPI','游戏设置项','轮次','网页倍率','靶数','命中','首次到位','有效停点','偏短','过冲','超时','定位用时中位数 ms','双向跟枪在靶率',
      '游戏原值','测量角度','实测 cm','网页目标 cm','游戏内试填值','换算方式','手感确认'],
    ...rounds.flatMap((row,index)=>A.keys.map(axis=>{
      const r=row[axis], item=result[axis], {ref,setting}=item;
      return [lens(config.scope)[1],config.dpi,item.name,index+1,r.gain,r.count,r.hits,r.direct,r.valid,r.under,r.over,
        r.expired,r.time??'',row.tracking==null?'':percent(row.tracking),ref.base,ref.turn,ref.cm||'',
        ...(setting && item.index===index?[num(item.target,3),axisValue(item),method(setting),confirmed?'已确认':'待复测']:Array(4).fill(''))];
    }))];
  }
  function overallCsv(record) {
    const {config,rounds}=record;
    const {r:selected,setting}=recommendation(record);
    const rows=[['镜别','模式','输入','DPI','初始灵敏度','初始 cm/360°','视野','轮次','网页倍率','靶数','命中','首次到位','有效停点','偏短','过冲','修正次数','超时','用时中位数 ms','跟枪在靶率','本轮达标',
      '游戏设置项','换算原值','换算前 cm/360°','网页目标 cm/360°','游戏内试填值','换算方式','手感确认'],
      ...rounds.map((r,i)=>[
        lens(config.scope)[1],patterns[config.pattern],config.input==='mouse'?'PC 鼠标':'拖动',
        config.input==='mouse'?config.dpi:'',config.input==='mouse'?config.base:'',C.distance360(config)??'',config.fov,
        i+1,r.gain,r.count,r.hits,r.direct,r.valid,r.under,r.over,r.corrections,r.expired,
        r.time??'',r.tracking==null?'':percent(r.tracking),r.accurate?'是':'否',
        ...(r===selected && setting ? [C.settingName(config.scope),setting.base,setting.measured??'',num(setting.target),
          settingText(setting.value),method(setting),record.confirmed?'已确认':'待复测'] : Array(7).fill(''))
      ])];
    return rows;
  }
  function download(record) {
    const {config}=record;
    const rows=config.axes?axisCsv(record):overallCsv(record);
    const csv=rows.map(row=>row.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');
    a.href=url; a.download=(config.axes?'分轴灵敏度-':'灵敏度-')+lens(config.scope)[1]+'-'+record.date+'.csv';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function showOverallReport(record) {
    const {config,rounds}=record;
    const result=recommendation(record);
    const {r,useful,title,reason}=result;
    render(record,r,true);
    renderGame(record,result);
    $('reviewTitle').textContent='测试报告 · 第 '+(rounds.indexOf(r)+1)+' 轮';
    $('eyebrow').textContent=title;
    $('verdict').textContent=useful?gainText(r.gain)+'  '+(r.gain===1?'网页速度不变':delta(r.gain)):'需要重新测试';
    $('why').textContent=reason;
    const measured=config.unitsPerCm?'5 cm 实测':'DPI 估算';
    const source=config.capture==='raw'?'已请求原始输入':'浏览器标准输入';
    const values=rounds.map(row=>row.gain);
    const tested=Math.min(...values)===Math.max(...values)?gainText(values[0]):
      gainText(Math.min(...values))+' ～ '+gainText(Math.max(...values));
    $('nextValue').innerHTML='<span>已测倍率　'+tested+'</span>'+
      (config.input==='mouse'?'<span>网页起始距离 '+num(C.testDistance(config))+' cm / 360°'+
      (config.cm?'':'（预设）')+'</span><span>'+source+' · '+measured+'</span>':'');
  }
  function showReport(record) {
    const {config,confirmed}=record;
    if(config.axes) {
      const result=A.results(record);
      render(record,A.pair(axis=>result[axis].r),true);
      renderAxisGame(record,result);
      const both=A.keys.every(axis=>result[axis].setting);
      $('eyebrow').textContent=axisGroupLabel(config.scope)+' · 分轴报告';
      $('verdict').textContent=confirmed?'两项手感已确认':both?'建议再复测':'部分数据不足';
      $('why').textContent=confirmed?'两个方向都连续两轮稳定。请在游戏里核对这两项数值。':
        '只显示已测试且样本、命中足够的方向。每项标明采用的轮次，提前结束的结果仍需复测。';
      $('nextValue').innerHTML=A.keys.map(axis=>'<span>'+A.directions[axis]+'网页倍率　'+
        (result[axis].setting?gainText(result[axis].r.gain):'—')+'</span>').join('');
      const other=config.scope==='hip'?adsLens:'hip';
      const hasOther=reports.some(row=>row.config.axes && A.group(row.config.scope)===A.group(other) &&
        Object.values(A.results(row)).every(v=>v.setting));
      if(both && !hasOther) addAction(other==='hip'?'继续测腰射':'继续测开镜',()=>prepareTest(other,true),'control primary','right');
      addAction('查看四项参数',openParams,both && hasOther?'control primary':'control','tune');
      addAction('重新测试',()=>prepareTest(config.scope,true),both?'control':'control primary','reset');
    } else {
      showOverallReport(record);
      addAction('重新测试',()=>config.input==='mouse'?prepareTest(config.scope,false):reset(),'control primary','reset');
    }
    addAction('复制报告',()=>copyText(summaryText(record)),'control','copy');
    addAction('导出 CSV',()=>download(record),'control','download');
    reveal();
  }
  function finish(confirmed) {
    const record={...session,confirmed,date:Date.now()};
    session=null;
    reports.unshift(record);
    reports=reports.slice(0,20);
    saveReports();
    showReport(record);
    toast(persistent?'报告已保存到本机':'浏览器未允许存储，请复制或导出报告');
  }
  function validRecord(record) {
    const v=record?.config;
    const nr=record?.rounds;
    const validRound=(r,counts)=>r && counts.includes(r.count) && inRange(r.gain,C.minGain,C.maxGain) &&
      ['valid','hits','direct','under','over','expired','score','corrections'].every(k=>inRange(r[k],0,1e6)) &&
      (r.tracking===null||inRange(r.tracking,0,1)) && (r.time===null||inRange(r.time,0,1e6)) &&
      typeof r.accurate==='boolean' && typeof r.usable==='boolean' && Array.isArray(r.errors) &&
      r.errors.length<=r.count && r.errors.every(p=>Array.isArray(p)&&inRange(p[0],-1000,2000)&&[-1,0,1].includes(p[1]));
    const valid=!!v && lens(v.scope) && Object.hasOwn(patterns,v.pattern) && ['mouse','drag'].includes(v.input) &&
      inRange(v.dpi,50,64000) && inRange(v.base,0.001,10000) && inRange(v.cm,0,2000) &&
      [45,90,180,360].includes(v.turn) && inRange(v.fov,8,130) && inRange(record.date,1,9e15) &&
      typeof record.confirmed==='boolean' && Array.isArray(nr) && nr.length && nr.length<=C.limit;
    if(!valid) return false;
    if(!v.axes) return nr.every(r=>validRound(r,series));
    return v.input==='mouse' && A.validReference(v.axes) && [12,20,32].includes(v.shots) &&
      nr.every(row=>row && (row.tracking===null || inRange(row.tracking,0,1)) &&
        A.keys.every(axis=>validRound(row[axis],[v.shots/2])));
  }
  function getReports() {
    const saved=read(storage.reports);
    return Array.isArray(saved) ? saved.filter(validRecord).slice(0,20) : [];
  }
  let reports=getReports();
  $('historyCount').textContent=reports.length;
  function saveReports() {
    write(storage.reports,reports);
    $('historyCount').textContent=reports.length;
  }
  function drawHistory() {
    $('storedNote').textContent=reports.length ?
      '仅保留此浏览器最近 20 份报告。选择一条查看各轮结果。':'完成测试后，报告会保存在这里。';
    $('savedRows').replaceChildren();
    $('confirmClear').hidden=true;
    $('clearHistory').hidden=!reports.length;
    for(const record of reports) {
      const {config}=record;
      const button=document.createElement('button');
      button.className='saved-item';
      const date = new Date(record.date).toLocaleString('zh-CN',{hour12:false});
      let summary, note='';
      if(config.axes) {
        const result=A.results(record);
        summary=A.keys.map(axis=>A.directions[axis]+' '+axisValue(result[axis])).join(' · ');
      } else {
        const {useful,r,setting}=recommendation(record);
        summary=setting?'试填 '+settingText(setting.value):useful?gainText(r.gain):'样本不足';
        note=setting?method(setting)+' · ':'';
      }
      button.innerHTML='<span><b>'+lens(config.scope)[1]+' · '+(config.axes?'水平 + 垂直':patterns[config.pattern])+'</b><small>'+date+
        ' · '+(config.input==='drag'?'拖动':config.dpi+' DPI')+'</small></span><span>'+
        summary+'<small>'+note+(record.confirmed?'已确认':'待复测')+'</small></span>'+icon('right');
      button.onclick=()=>{ $('historyDialog').close(); showReport(record); };
      $('savedRows').append(button);
    }
  }
  function prepareTest(key,split) {
    if($('paramsDialog').open) $('paramsDialog').close();
    savePreferences();
    scope=key;
    $('input').value='mouse';
    $('tuning').value=split?'axes':'overall';
    loadScope();
    savePreferences();
    reset();
    const field=$(split?'axisX':'base');
    field.focus();
    field.select();
  }
  function drawAxisParams() {
    const list=$('axisParamRows');
    list.replaceChildren();
    const selected={};
    const lines=[];
    for(const group of ['hip','ads']) {
      const hip=group==='hip';
      const record=reports.find(row=>row.config.axes && A.group(row.config.scope)===group &&
        Object.values(A.results(row)).some(v=>v.setting));
      const result=record?A.results(record):null;
      const key=record?.config.scope || (hip?'hip':adsLens);
      selected[group]=record;
      const box=document.createElement('section');
      box.className='axis-group';
      const top=document.createElement('div');
      top.className='axis-group-head';
      top.innerHTML='<b>'+(hip?'腰射':'开镜')+'</b><span>'+(record?
        (hip?'':lens(key)[1]+' · ')+record.config.dpi+' DPI · '+(record.confirmed?'已确认':'待复测'):'未做分轴测试')+'</span>';
      const start=document.createElement('button');
      start.className='text-btn';
      start.id=hip?'testHip':'testAds';
      start.textContent=(record?'重测':'测')+(hip?'腰射':'开镜');
      start.onclick=()=>prepareTest(key,true);
      top.append(start);
      const pair=document.createElement('button');
      pair.className='axis-param-pair';
      pair.dataset.group=group;
      for(const axis of A.keys) {
        const field=document.createElement('span');
        const label=A.name(key,axis), item=result?.[axis];
        field.innerHTML='<span>'+label+'</span><strong>'+(item?.setting?axisValue(item):'—')+'</strong><small>'+
          (item?.setting?method(item.setting):item?'样本不足':'待测试')+'</small>';
        pair.append(field);
        if(item?.setting) lines.push(label+'　'+axisValue(item)+'（'+method(item.setting)+'）');
      }
      pair.onclick=()=>{
        if(!record) return prepareTest(key,true);
        $('paramsDialog').close();
        showReport(record);
      };
      box.append(top,pair);
      list.append(box);
    }
    const {hip,ads}=selected;
    const mismatch=hip && ads && hip.config.dpi!==ads.config.dpi;
    $('axisParamsHint').textContent=mismatch?'两次测试的 DPI 不同。请保持相同 DPI 重新测试后再一起使用。':
      hip && ads?'点数值查看报告并单独复制。若改过鼠标或腰射灵敏度，请重新测开镜。':
      '先测腰射，应用后再选常用瞄具测开镜。原有整体测试无法拆成两个方向。';
    $('copyAxes').hidden=!!mismatch || lines.length!==4;
    $('copyAxes').onclick=$('copyAxes').hidden?null:()=>{
      $('paramsDialog').close();
      copyText([hip.config.dpi+' DPI · 开镜参考 '+lens(ads.config.scope)[1],...lines,
        '腰射'+(hip.confirmed?'已确认':'待复测')+' · 开镜'+(ads.confirmed?'已确认':'待复测')].join('\n'));
    };
  }
  function drawParams() {
    drawAxisParams();
    const latest=new Map();
    for(const record of reports) {
      const {scope}=record.config;
      if(record.config.axes || latest.has(scope)) continue;
      const {setting}=recommendation(record);
      if(setting) latest.set(scope,{record,setting});
    }
    $('paramsIntro').textContent=latest.size ?
      '每个镜别显示最近一次整体试填值。分轴调节时请保留原来的整体设置。' :
      '需要调鼠标总灵敏度或单个倍率时单独测试。';
    $('paramRows').replaceChildren();
    for(const [key] of C.optics) {
      const {record,setting}=latest.get(key) || {};
      const button=document.createElement('button');
      button.className='saved-item param-row';
      button.dataset.lens=key;
      const info=record ? record.config.dpi+' DPI · '+(record.confirmed?'手感已确认':'待复测') : '未测试';
      button.innerHTML='<span><b>'+C.settingName(key)+'</b><small>'+info+'</small></span><span>'+
        (setting?'<strong>'+settingText(setting.value)+'</strong><small>'+method(setting)+'</small>':'去测试')+
        '</span>'+icon('right');
      button.onclick=()=>{
        if(!record) return prepareTest(key,false);
        $('paramsDialog').close();
        showReport(record);
      };
      $('paramRows').append(button);
    }
  }
  function openParams() {
    if($('gameParams').disabled || run.phase!=='idle' || document.querySelector('dialog[open]')) return;
    drawParams();
    $('paramsDialog').showModal();
  }
  window.addEventListener('storage',event=>{
    if ((!event.key || event.key===storage.reports) && persistent) {
      reports=getReports();
      $('historyCount').textContent=reports.length;
      if ($('historyDialog').open) drawHistory();
      if ($('paramsDialog').open) drawParams();
    }
  });
  $('history').onclick=()=>{ drawHistory(); $('historyDialog').showModal(); };
  $('gameParams').onclick=openParams;
  const paramsLink=()=>{
    if(location.hash==='#parameters') openParams();
    else if(['#hip-axes','#ads-axes'].includes(location.hash) && !$('gameParams').disabled &&
        run.phase==='idle' && !document.querySelector('dialog[open]')) {
      prepareTest(location.hash==='#hip-axes'?'hip':adsLens,true);
      history.replaceState(history.state,'',location.href.split('#')[0]);
    }
  };
  window.addEventListener('hashchange',paramsLink);
  $('paramsDialog').addEventListener('close',()=>{
    if(location.hash==='#parameters') history.replaceState(history.state,'',location.href.split('#')[0]);
  });
  paramsLink();
  $('clearHistory').onclick=()=>{ $('confirmClear').hidden=false; $('clearHistory').hidden=true; $('keepHistory').focus(); };
  $('keepHistory').onclick=drawHistory;
  $('eraseHistory').onclick=()=>{ reports=[];saveReports();drawHistory(); };
  $('help').onclick=()=>$('guide').showModal();
  for(const dialog of document.querySelectorAll('dialog:not(#pauseDialog)')) {
    dialog.querySelector('.close').onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  }

  // Two ruler passes catch accidental lifts and make unit conversion explicit.
  let metering=null;
  function meterNote(note) {
    const saved=meter && meter.dpi===+$('dpi').value;
    $('meterState').textContent=note || (saved?'已测得 '+num(meter.units,1)+' 个输入单位 / cm。':
      '当前根据 DPI 估算。按 Esc 可随时取消测量。');
    $('forgetMeter').hidden=!meter;
    $('measure').textContent=saved?'重新测量 5 cm':'开始测量 5 cm';
  }
  function endMeter(note) {
    metering=null;
    if(document.pointerLockElement===$('meter')) pointer.unlock();
    $('meter').classList.remove('measuring');
    $('meterActions').hidden=$('backConfig').hidden=false;
    meterNote(note);
  }
  $('calibrate').onclick=()=>{
    if (!$('dpi').reportValidity()) return;
    meterNote();
    $('calDialog').showModal();
  };
  $('backConfig').onclick=()=>{
    $('calDialog').close();
    if(splitMode()) $('axisDistances').open=true;
    $(splitMode()?'cmX':'cm').focus();
  };
  $('calDialog').addEventListener('close',()=>endMeter());
  $('forgetMeter').onclick=()=>{
    meter=null; savePreferences(); updateSetup(); meterNote();
  };
  $('measure').onclick=async()=>{
    if(metering) return;
    const m=metering={stage:'waiting',passes:[]};
    $('meter').classList.add('measuring');
    $('meterActions').hidden=$('backConfig').hidden=true;
    $('meterState').textContent='正在锁定鼠标…';
    try {
      m.mode=await pointer.capture($('meter'));
      if (m!==metering) { if (document.pointerLockElement===$('meter')) pointer.unlock(); return; }
      m.stage='ready';
      $('meterState').textContent='第 1 次。将鼠标放到尺子起点，按空格开始。Esc 取消。';
    } catch { endMeter('未获得指针锁定。仍可使用 DPI 估算。'); }
  };
  document.addEventListener('mousemove',event=>{
    if (metering?.stage==='moving' && document.pointerLockElement===$('meter')) {
      metering.x+=event.movementX;
      metering.y+=event.movementY;
      metering.path+=Math.abs(event.movementX);
    }
  });
  document.addEventListener('keydown',event=>{
    const m=metering;
    if(!m || event.repeat) return;
    if(event.key==='Escape') { event.preventDefault(); endMeter('已取消测量。'); return; }
    if(event.code!=='Space'||document.pointerLockElement!==$('meter')) return;
    event.preventDefault();
    if(m.stage==='ready') {
      m.stage='moving';
      m.x=m.y=m.path=0;
      $('meterState').textContent='以平常速度水平移动 5 cm，停稳后再按空格。Esc 取消。';
      return;
    }
    if(m.stage!=='moving') return;
    const distance=Math.abs(m.x);
    if(distance<50 || distance>500000 || Math.abs(m.y)>distance*0.2 || m.path>distance*1.16){
      endMeter('位移过小或方向变化过大，请沿直尺水平移动 5 cm。');
      return;
    }
    m.passes.push(distance/5);
    if(m.passes.length<2) {
      m.stage='ready';
      $('meterState').textContent='第 2 次。回到起点后按空格，再水平移动 5 cm。';
      return;
    }
    const [a,b]=m.passes;
    if(Math.max(a,b)/Math.min(a,b)>1.10) {
      endMeter('两次测量相差超过 10%，已保留原设置。请重新测量。');
      return;
    }
    meter={dpi:+$('dpi').value,mode:m.mode,units:(a+b)/2};
    savePreferences(); updateSetup(); endMeter();
  });
  document.addEventListener('pointerlockchange',()=>{
    if(metering && metering.stage!=='waiting' && document.pointerLockElement!==$('meter')) endMeter('已取消测量。');
  });
  window.addEventListener('blur',()=>{ if(metering) endMeter('切换窗口后已取消测量。'); });
})();
