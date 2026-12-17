(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const C = window.SensitivityCore;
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
  const patterns = { mixed:'综合定位', wide:'大幅转向', fine:'精细微调' };
  let scope = lens(preferences.scope) ? preferences.scope : 'hip';
  let meter = preferences.meter;
  if (!inRange(meter?.units,10,100000) || !['raw','standard'].includes(meter?.mode)) meter = null;
  const coarse = matchMedia('(pointer:coarse) and (hover:none)').matches;
  $('input').value = ['mouse','drag'].includes(preferences.input) ? preferences.input : coarse ? 'drag' : 'mouse';
  $('shots').value = [10,20,30].includes(preferences.shots) ? preferences.shots : 20;
  $('pattern').value = Object.hasOwn(patterns,preferences.pattern) ? preferences.pattern : 'mixed';
  $('dpi').value = choose(preferences.dpi,50,64000,800);
  $('tracking').checked = preferences.tracking === true;
  $('blind').checked = preferences.blind !== false;
  for(const [key,label,fov] of C.optics) {
    const v = preferences.profiles?.[key];
    profiles[key] = {
      base: choose(v?.base,0.001,10000,1), turn:[45,90,180,360].includes(v?.turn)?v.turn:360,
      cm: choose(v?.cm,0.5,2000,0), fov: choose(v?.fov,8,130,fov)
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
  function loadScope() {
    const v = profiles[scope];
    for (const id of ['base','turn','cm','fov']) $(id).value = v[id] || '';
    for (const button of $('scopes').children) button.setAttribute('aria-pressed', button.dataset.scope === scope);
    updateSetup();
  }
  function values() {
    const input = $('input').value;
    const dpi = +$('dpi').value;
    const measured = input === 'mouse' && meter?.dpi === dpi;
    return {
      scope, dpi, input, cm: input==='mouse' ? +$('cm').value : 0, turn: +$('turn').value, base: +$('base').value,
      fov: +$('fov').value, pattern: $('pattern').value, shots: +$('shots').value,
      blind: $('blind').checked, tracking: $('tracking').checked,
      unitsPerCm: measured ? meter.units : null, meterMode: measured ? meter.mode : null
    };
  }
  function savePreferences() {
    const v = values();
    if (!$('config').checkValidity()) return;
    const {dpi, input, shots, pattern, tracking, blind, base, turn, fov} = v;
    profiles[scope] = { base, turn, cm: +$('cm').value, fov };
    write(storage.settings, { scope, dpi, input, shots, pattern, tracking, blind, profiles, meter });
  }
  const range = new window.SensitivityRange($('board'));
  const run = new window.SensitivityRun(range, {finish: finishRound, leave: leaveRound});
  function preview() {
    if (run.phase !== 'idle' || $('setup').hidden || !$('board').clientWidth) return;
    range.preview(choose(+$('fov').value,8,130,90));
  }
  function updateSetup() {
    const v = values(), drag = v.input === 'drag', cm = C.distance360(v);
    $('baseLabel').textContent=lens(scope)[1]+'灵敏度（游戏内）';
    $('mouseFields').hidden = $('turnFields').hidden = $('calibrate').hidden = drag;
    for (const id of ['dpi','base','turn','cm']) $(id).disabled = drag;
    $('dragHint').hidden = !drag;
    $('controlTitle').textContent = drag ? '按住拖动，松手确认' : '移动鼠标，左键确认';
    $('controlHint').textContent = drag ? '从任意位置起拖，让白色准星对准圆靶。' : '开始后锁定指针，按 Esc 可暂停。';
    $('rangeMode').textContent = patterns[v.pattern];
    $('calibrationStatus').textContent = cm ? num(cm,1)+' cm / 360°' : '同比粗估';
    $('calibrationStatus').classList.toggle('measured',!!cm);
    $('calibrationHint').textContent = cm ?
      (v.unitsPerCm ? '使用 5 cm 实测输入量' : '使用 DPI 估算输入量')+'，请保持相同的鼠标设置。' :
      '请核对游戏当前值。填入实测距离可换算试填值，留空则按原值同比调整。';
    $('scopePreview').innerHTML = icon('crosshair') + lens(scope)[1]+' · '+v.fov+'°';
    $('shotPreview').textContent = v.shots+' 靶 / 轮' + (v.tracking ? ' · 跟枪 5 s' : '');
    preview();
  }
  $('config').addEventListener('input', () => { $('flash').hidden = true; updateSetup(); });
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
    run.start(session.config,1,1,event.submitter?.value === 'warm');
  };
  function nextRound(preference) {
    const { rounds,config } = session;
    if (rounds.length >= C.limit || run.phase !== 'idle') return;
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
    metrics(selected);
    roundTable(record, selected, final);
  }
  function reveal() {
    $($('gameResult').hidden?'reviewTitle':'gameTitle').focus({preventScroll:true});
    $('review').scrollIntoView({block:'start'});
  }
  function showReview() {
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
    $('refBase').value=ref.base;
    $('refTurn').value=ref.turn;
    $('refCm').value=ref.cm||'';
    $('refCm').required=!!config.cm;
    $('convertHint').textContent='保持 '+config.dpi+' DPI，填入游戏里的'+C.settingName(config.scope)+
      '。对准地标，水平转身后量出鼠标移动的厘米数。'+(config.cm?'':'留空仅同比粗估。')+
      '只更新这份报告，原测试成绩不变。';
    $('restoreBase').hidden=ref===config;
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
      apply({base:+$('refBase').value,turn:+$('refTurn').value,cm:+$('refCm').value});
    };
    $('restoreBase').onclick=()=>apply(null);
  }
  function summaryText(record) {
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
  function download(record) {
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
    const csv=rows.map(row=>row.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');
    a.href=url; a.download='灵敏度-'+lens(config.scope)[1]+'-'+record.date+'.csv';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function showReport(record) {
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
    addAction('重新测试',()=>reset(),'control primary','reset');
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
    return !!v && lens(v.scope) && Object.hasOwn(patterns,v.pattern) && ['mouse','drag'].includes(v.input) &&
      inRange(v.dpi,50,64000) && inRange(v.base,0.001,10000) && inRange(v.cm,0,2000) &&
      [45,90,180,360].includes(v.turn) && inRange(v.fov,8,130) && inRange(record.date,1,9e15) &&
      typeof record.confirmed==='boolean' && Array.isArray(nr) && nr.length && nr.length<=C.limit &&
      nr.every(r=>r && [10,20,30].includes(r.count) && inRange(r.gain,C.minGain,C.maxGain) &&
        ['valid','hits','direct','under','over','expired','score','corrections'].every(k=>inRange(r[k],0,1e6)) &&
        (r.tracking===null||inRange(r.tracking,0,1)) && (r.time===null||inRange(r.time,0,1e6)) &&
        typeof r.accurate==='boolean' && typeof r.usable==='boolean' && Array.isArray(r.errors) &&
        r.errors.length<=r.count && r.errors.every(p=>Array.isArray(p)&&inRange(p[0],-1000,2000)&&[-1,0,1].includes(p[1])));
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
      const {useful,r,setting}=recommendation(record);
      const button=document.createElement('button');
      button.className='saved-item';
      const date = new Date(record.date).toLocaleString('zh-CN',{hour12:false});
      button.innerHTML='<span><b>'+lens(config.scope)[1]+' · '+patterns[config.pattern]+'</b><small>'+date+
        ' · '+(config.input==='drag'?'拖动':config.dpi+' DPI')+'</small></span><span>'+
        (setting?'试填 '+settingText(setting.value):useful?gainText(r.gain):'样本不足')+
        '<small>'+(setting?method(setting)+' · ':'')+(record.confirmed?'已确认':'待复测')+'</small></span>'+icon('right');
      button.onclick=()=>{ $('historyDialog').close(); showReport(record); };
      $('savedRows').append(button);
    }
  }
  function drawParams() {
    const latest=new Map();
    for(const record of reports) {
      const {scope}=record.config;
      if(latest.has(scope)) continue;
      const {setting}=recommendation(record);
      if(setting) latest.set(scope,{record,setting});
    }
    $('paramsIntro').textContent=latest.size ?
      '每个镜别显示最近一次有效的 PC 鼠标试填值。点开可复制数字或补填转身距离。' :
      '这里还没有可用数值。选择镜别，填入游戏当前值，用 PC 鼠标完成正式测试后即可查看。';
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
        $('paramsDialog').close();
        if(record) return showReport(record);
        savePreferences();
        scope=key;
        $('input').value='mouse';
        loadScope();
        savePreferences();
        reset();
        $('base').focus();
        $('base').select();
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
  const paramsLink=()=>{ if(location.hash==='#parameters') openParams(); };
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
  $('backConfig').onclick=()=>{ $('calDialog').close(); $('cm').focus(); };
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
