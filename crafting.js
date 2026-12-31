(() => {
  'use strict';
  const $ = id=>document.getElementById(id);
  const C = window.CraftCore, data = window.CRAFT_DATA;
  const catalog = C.catalogue(data), byId = new Map(catalog.map(r=>[r.out,r]));
  const market = new Set(window.DELTA_MARKET.items.map(m=>m.id));
  const trends = window.CraftingTrend();
  const storeKey = 'fenghuo.crafting.v1';
  const editor = $('editor'), body = $('dialogBody');
  const size = 20;
  const sortNames = {profit:'预估净利润',hourly:'每小时利润',total:'材料成本',minutes:'耗时',unlock:'解锁等级',today:'当日最高',week:'7 日最高'};
  const fmt = new Intl.NumberFormat('zh-CN', {maximumFractionDigits:0});
  const number = value=>value == null ? '—' : fmt.format(value);
  const signed = value=>value==null ? '—' : (value>0?'+':'')+number(value);
  const amount = (price,n) => price==null ? null : price*n;
  const tone = value=>value>0?'gain':value<0?'loss':'neutral';
  const compact = new Intl.NumberFormat('zh-CN',{notation:'compact',maximumFractionDigits:2});
  function displayAmount(value, sign=false) {
    const exact=sign?signed(value):number(value);
    if (value==null || Math.abs(value)<10000000) return exact;
    return `<span class="large-value" title="${exact}" aria-label="${exact}">${sign&&value>0?'+':''}${compact.format(value)}</span>`;
  }
  const earning = value=>`<strong class="${tone(value)}">${displayAmount(value,true)}</strong>`;
  const icon = name=>`<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const escape = text=>String(text).replace(/[&<>"']/g,t=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[t]));
  const side = Math.ceil(Math.sqrt(data.icons.length));
  document.documentElement.style.setProperty('--sheet',String(side));
  const thumb = (item,large=false)=>{
    const i = item.icon;
    const picture = i==null ? icon(item.station || 'price') : `<i style="background-position:${i%side*100/(side-1)}% ${Math.floor(i/side)*100/(side-1)}%"></i>`;
    return `<span class="art grade-${item.grade}${large?' big-art':''}" aria-hidden="true">${picture}</span>`;
  };
  function restore() {
    try { return C.settings(JSON.parse(localStorage.getItem(storeKey)),data); }
    catch { return C.settings({},data); }
  }
  const config = restore();
  const filters = {station:'workbench', query:'', complete:false, positive:false, saved:false, sort:'profit', desc:true};
  let page=1, period='today', active=null, working=[], visible=[], lastBench='', noticeTimer, draft, units=1;
  const stars = config.favorites;
  const countKnown = catalog.filter(r=>r.price!=null).length;
  const date = data.to.slice(0,10);
  const highTitle = () => period==='today' ? '当日最高' : '7 日最高';
  const highLabel = () => period==='today' ? date+' 当日最高净利润' : '截至 '+date+' 的 7 日最高净利润';
  function notify(text) {
    const el=editor.open ? $('dialogFeedback') : $('toast');
    clearTimeout(noticeTimer);
    el.hidden=false;
    el.textContent=text;
    noticeTimer=setTimeout(()=>{ el.hidden=true; },3100);
  }
  function save(message) {
    try {
      localStorage.setItem(storeKey,JSON.stringify({...config,favorites:[...stars]}));
      if (message) notify(message);
    } catch { notify('浏览器存储不可用，更改仅在本页生效'); }
  }
  function shareHash(id) {
    const p = new URLSearchParams();
    if (id) {
      p.set('recipe',id);
      p.set('level',config.level);
    } else {
      p.set('station',filters.station || 'all');
      p.set('level',config.level);
      if (filters.query) p.set('q',filters.query);
      if (filters.complete) p.set('complete','1');
      if (filters.positive) p.set('positive','1');
      if (filters.saved) p.set('saved','1');
      if (filters.sort!=='profit') p.set('sort',filters.sort);
      if (!filters.desc) p.set('asc','1');
      if (period==='week') p.set('peak',period);
      if (page!==1) p.set('page',page);
    }
    return '#'+p.toString();
  }
  function updateAddress() {
    try { history.replaceState(null,'',shareHash(active)); } catch { /* local files may restrict history */ }
  }
  function readAddress() {
    const p = new URLSearchParams(location.hash.slice(1));
    const row = byId.get(p.get('recipe'));
    const station = p.get('station');
    const level = Number(p.get('level'));
    if ([1,2,3].includes(level)) config.level=level;
    if (row) config.level=Math.max(config.level,row.unlock);
    filters.query = row ? '' : (p.get('q')||'').slice(0,72);
    filters.station = row?.station ?? (Object.hasOwn(C.stations,station) ? station : station==='all'||filters.query ? '' : 'workbench');
    filters.complete = !row && p.get('complete')==='1';
    filters.positive = !row && p.get('positive')==='1';
    filters.saved = !row && p.get('saved')==='1';
    filters.sort = Object.hasOwn(sortNames,p.get('sort')) ? p.get('sort') : 'profit';
    filters.desc = p.get('asc')!=='1';
    period = filters.sort==='week' || (filters.sort!=='today' && p.get('peak')==='week') ? 'week' : 'today';
    page = Math.max(1,parseInt(p.get('page'),10)||1);
    $('query').value=filters.query;
    recalculate();
    if (row) {
      page = Math.floor(visible.findIndex(r=>r.out===row.out)/size)+1;
      render();
      details(row.out);
    }
  }
  function renderBenches() {
    for (const {station,best,count} of C.bestByStation(working)) {
      let button = $('bench-'+station);
      if (!button) {
        button = document.createElement('button');
        button.dataset.station=station;
        button.id='bench-'+station;
        $('benches').append(button);
      }
      button.innerHTML=`<span class="bench-title">${icon(station)}${C.stations[station]} <small>${count}</small></span>
        <span class="bench-product">${best ? escape(best.name.replace('（全新）','')) : '暂无报价'}</span>
        <span class="bench-rate">${earning(best?.hourly)}<span>最高时薪</span></span>
        ${best ? thumb(best,true) : ''}`;
      button.title = C.stations[station]+' · Lv.'+config.level+' 可做 '+count+' 项'+(best ? '，每小时利润最高为 '+best.name : '');
    }
  }
  function recalculate() {
    working=catalog.map(r=>C.calculate(r,config.level,config.fee,config.prices)).filter(Boolean);
    renderBenches();
    $('feeLabel').textContent=config.fee/10 + '%';
    const changes = Object.keys(config.prices).length;
    const adjusted = config.fee!==C.defaultFee || changes>0;
    $('localBar').hidden=!adjusted;
    $('localBar').innerHTML=`${icon('price')}<span>本机估算 · 手续费 ${config.fee/10}%${changes ? ' · '+changes+' 个自订单价':''}。历史最高仍按来源报价显示。</span><button id="manage">管理</button>`;
    $('caption').textContent='按本机选择的 Lv.'+config.level+' 台耗时计算，每批从出售总额扣除 '+config.fee/10+'% 手续费。历史最高取自 '+date+' 的行情快照，缺价项不估算利润。';
    render();
  }
  function starButton(r) {
    const on=stars.has(r.out);
    return `<button class="star-btn" data-star="${r.out}" aria-pressed="${on}" aria-label="${on?'取消收藏':'收藏'} ${escape(r.name)}" title="${on?'取消收藏':'收藏并置顶'}">${icon('star')}</button>`;
  }
  function line(r) {
    const title=escape(r.name), missing=r.profit==null;
    return `<tr data-output="${r.out}" class="${stars.has(r.out)?'pinned':''}">
      <td class="name-cell"><button class="item-open" data-details="${r.out}" title="${title} · 查看制造配方">
        ${thumb(r)}<span class="item-text"><b>${title}${r.grade ? '<span class="grade-tag grade-'+r.grade+'">'+r.grade+'级</span>' : ''}</b>
        <small>${r.stationName}<i></i>产出 ×${r.qty}<span class="compact-spec">· Lv.${r.unlock} · ${C.duration(r.minutes)}</span>${missing?'<em class="unknown">缺价</em>':r.custom?'<em>自定</em>':''}</small></span>
      </button></td>
      <td class="level-cell"><span>Lv.${r.unlock}</span></td>
      <td class="time-cell">${C.duration(r.minutes)}</td>
      <td class="cost-cell"><small>材料成本</small>${displayAmount(r.total)}</td>
      <td class="net-cell"><small>净利润</small>${earning(r.profit)}</td>
      <td class="high-cell" title="${highLabel()}"><small>${highTitle()}</small>${signed(r[period])}</td>
      <td class="hour-cell"><small>每小时</small>${earning(r.hourly)}</td>
      <td class="action-cell"><button class="show-details" data-details="${r.out}" aria-label="${title} 详情">详情${icon('right')}</button></td>
      <td class="fav-cell">${starButton(r)}</td>
    </tr>`;
  }
  function pageBar(last) {
    if (last===1) return '';
    const step=(n,label,content,disabled=false)=>`<button data-page="${n}" aria-label="${label}"${n===page?' aria-current="page"':''}${disabled?' disabled':''}>${content}</button>`;
    let out=step(page-1,'上一页',icon('right'),page===1);
    const first=Math.max(1,Math.min(last-4,page-2));
    for(let i=first;i<=Math.min(last,first+4);i++)out+=step(i,'第 '+i+' 页',i);
    return out+step(page+1,'下一页',icon('right'),page===last);
  }
  function render() {
    visible=C.select(working,filters,stars);
    const last=Math.max(1,Math.ceil(visible.length/size));
    page=Math.min(last,Math.max(1,page));
    const start=(page-1)*size, range=visible.slice(start,start+size);
    for (const el of document.querySelectorAll('[data-station]')) el.setAttribute('aria-pressed',String(el.dataset.station===filters.station));
    for (const el of document.querySelectorAll('[data-level]')) el.setAttribute('aria-pressed',String(+el.dataset.level===config.level));
    $('station').value=filters.station;
    $('complete').checked=filters.complete;
    $('positive').checked=filters.positive;
    $('saved').setAttribute('aria-pressed',String(filters.saved));
    $('favCount').textContent=stars.size;
    $('peakSort').dataset.sort=period;
    $('period').title=highLabel();
    $('periods').querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.period===period)));
    for (const b of document.querySelectorAll('[data-sort]')) {
      const key=b.dataset.sort, on=filters.sort===key;
      b.innerHTML=escape(sortNames[key])+icon(on?'down':'order');
      b.closest('th').setAttribute('aria-sort', on ? filters.desc ? 'descending' : 'ascending' : 'none');
    }
    $('order').value=filters.sort;
    $('direction').textContent=filters.desc?'↓ 降序':'↑ 升序';
    $('count').textContent=visible.length;
    $('mobileCount').textContent=visible.length+' 项配方';
    $('list').innerHTML=range.map(line).join('');
    $('nothing').hidden=visible.length!==0;
    $('emptyReason').textContent=filters.saved && !stars.size ? '点配方旁的星标即可收藏并置顶。' : '可以切换制造台、调高等级或减少筛选条件。';
    $('clear').textContent=filters.station && filters.query ? '在全部制造台搜索' : '清除筛选';
    $('status').textContent=visible.length ? `第 ${start+1}–${start+range.length} 项，共 ${visible.length} 项` : '共 0 项';
    $('pager').innerHTML=pageBar(last);
    updateAddress();
  }
  function resetPage() { page=1;render(); }
  function sort(key,desc) {
    if (key==='today'||key==='week') period=key;
    filters.desc=desc ?? (filters.sort===key ? !filters.desc : !['minutes','total','unlock'].includes(key));
    filters.sort=key;
    resetPage();
  }
  function openDialog(kind,title,html) {
    $('toast').hidden=true;
    $('dialogFeedback').hidden=true;
    $('trendPane').hidden=true;
    editor.dataset.kind=kind;
    $('dialogTitle').textContent=title;
    body.innerHTML=html;
    editor.showModal();
    editor.scrollTop=0;
  }
  function marketLink(id) {
    if (!market.has(id)) return '';
    return `<a class="price-link" href="${escape(document.querySelector('.market-link').getAttribute('href'))}#item=${id}" title="查看历史物价" aria-label="查看${escape(data.items[id].name)}历史物价">${icon('trend')}</a>`;
  }
  function itemField(id,qty,output=false) {
    const item = data.items[id];
    return `<div class="item-line">
      ${thumb(item)}<div class="mat-text"><b>${escape(item.name)}</b>${marketLink(id)}
      <small>${output?'产出':'需要'} <span data-qty="${qty}">×${qty}</span> · 参考 ${number(item.price)}</small></div>
      <input data-unit="${id}" aria-label="${escape(item.name)}${output?'出售':'材料'}单价" type="number" inputmode="numeric" min="${output?'1':'0'}" max="${C.maxPrice}" step="1" ${item.price==null?'placeholder="待填"':'required'} value="${config.prices[id] ?? item.price ?? ''}">
      <b data-amount="${id}"></b>
    </div>`;
  }
  function details(id) {
    const r=working.find(v=>v.out===id);
    if (!r) return;
    active=id;
    units=1;
    updateAddress();
    const showChart=trends.load(r);
    const inner=`<form id="trial" novalidate>
      ${r.price==null?`<p class="no-price fineprint">这项<a href="${data.supplement}" target="_blank" rel="noopener noreferrer">补充配方 ${icon('ext')}</a>缺少公开报价。可直接复制用料清单，或填齐单价试算。请在游戏内确认能否交易。</p>`:''}
      <div class="calc-hero">
        <div><small>预估净利润</small><div id="net"></div></div>
        <div><small>每小时利润</small><div id="perHour"></div></div>
        <div><small>保本单价</small><strong id="breakEven"></strong></div>
      </div>
      <div class="batch-line">
        <label for="batches">制造批次</label>
        <div class="stepper">
          <button type="button" data-step="-1" aria-label="减少一批">${icon('minus')}</button>
          <input id="batches" type="number" value="1" min="1" max="99" required inputmode="numeric" autocomplete="off">
          <button type="button" data-step="1" aria-label="增加一批">${icon('add')}</button>
        </div>
        <span id="totalTime"></span>
      </div>
      <div class="matrix-labels"><b>产物与材料</b><span>单价可改</span><span>小计</span></div>
      <div class="bill-output">${itemField(id,r.qty,true)}</div>
      <div class="bill-needs">${r.lines.map(m=>itemField(m.id,m.qty)).join('')}</div>
      <div class="bill" id="bill"></div>
      <p id="error" role="alert" hidden></p>
      ${r.today==null && r.week==null?'':`<div class="peaks"><span>快照当日最高 <b>${signed(r.today)}</b></span><span>7 日最高 <b>${signed(r.week)}</b></span></div>`}
      <p class="fineprint">修改单价可即时试算，保存后同种材料在其他配方中也会更新。</p>
      <div class="bill-buttons">
        <button id="resetBill" class="text-btn" type="button">${icon('reset')}恢复参考价</button>
        <button id="copyList" class="ctl" type="button">${icon('copy')}复制清单</button>
        <button class="ctl orange" type="submit">保存单价</button>
      </div>
    </form>`;
    openDialog('details',r.name,`<div class="descriptor">${r.stationName} Lv.${config.level} · ${C.duration(r.minutes)} / 批${r.formula?' · ID '+r.formula:''}
      <button id="share" aria-label="复制配方链接" title="复制配方链接">${icon('link')}</button>
      ${showChart?'<button id="showTrend" aria-expanded="false" aria-controls="trendPane">'+icon('trend')+'<span>历史走势</span></button>':''}</div>${inner}`);
    updateBill();
  }
  function updateBill(showError=false) {
    const r=byId.get(active);
    const changes={...config.prices};
    const fields=[...body.querySelectorAll('[data-unit]')];
    const invalid=[$('batches'),...fields].find(input=>!input.validity.valid || (input.value!=='' && !Number.isSafeInteger(input.valueAsNumber)));
    draft=null;
    $('error').hidden=!invalid;
    if (invalid) {
      $('error').textContent=invalid.id==='batches' ? '请输入 1 到 99 的整数批次。' :
        '成品单价至少为 1，材料单价可以为 0。请填写不超过 1 亿的整数。';
      for (const id of ['net','perHour','breakEven','totalTime','bill']) $(id).textContent='—';
      for (const amount of body.querySelectorAll('[data-amount]')) amount.textContent='—';
      if (showError) invalid.focus();
      return false;
    }
    units=$('batches').valueAsNumber;
    for (const el of fields) {
      const id=el.dataset.unit;
      const value=el.valueAsNumber;
      if (!el.value || value===data.items[id].price) delete changes[id];
      else changes[id]=value;
    }
    const calc=C.calculate(r,config.level,config.fee,changes);
    draft={prices:changes,calc};
    $('net').innerHTML=earning(amount(calc.profit,units));
    $('perHour').innerHTML=earning(calc.hourly);
    $('breakEven').innerHTML=displayAmount(calc.floor);
    $('totalTime').textContent='共耗时 '+C.duration(calc.minutes*units);
    for (const step of body.querySelectorAll('[data-step]')) step.disabled=+step.dataset.step<0 ? units<=1 : units>=99;
    for (const q of body.querySelectorAll('[data-qty]')) q.textContent='×'+(+q.dataset.qty*units);
    const amounts=new Map(calc.lines.map(m=>[m.id,m.amount]));
    amounts.set(calc.out,calc.sale);
    for (const a of body.querySelectorAll('[data-amount]')) a.innerHTML=displayAmount(amount(amounts.get(a.dataset.amount),units));
    const debit = value=>value==null?'—':(value===0?'':'−')+displayAmount(value*units);
    $('bill').innerHTML=`<span>出售总额 <b>${displayAmount(amount(calc.sale,units))}</b></span><span>材料成本 <b>${debit(calc.total)}</b></span><span>手续费 ${config.fee/10}% <b>${debit(calc.tax)}</b></span>`;
    return true;
  }
  function settingsDialog() {
    const changes=Object.entries(config.prices);
    const prices=changes.length ? changes.map(([id,value])=>`<div class="override"><span>${escape(data.items[id].name)}</span><b>${number(value)}</b><button type="button" data-undo="${id}" aria-label="恢复${escape(data.items[id].name)}的参考价">恢复</button></div>`).join('') :
      '<p class="fineprint">暂无自定价。打开一条配方的详情，即可按交易行实际买卖价试算并保存。</p>';
    openDialog('settings','计价设置',`<form id="fees">
      <label for="fee">出售手续费率</label><div class="fee-input"><input id="fee" type="number" value="${config.fee/10}" min="0" max="99.9" step="0.1" required inputmode="decimal"><span>%</span><button type="submit" class="ctl orange">应用费率</button></div>
      <p class="fineprint">参考费率为 13%，可按实际情况填写。手续费按每批出售总额估算，四舍五入到整数。</p>
      <h3>自定报价 · ${changes.length}</h3><div id="overrides">${prices}</div>
      <div class="config-end"><button id="defaults" type="button" class="text-btn">${icon('reset')}恢复所有参考价与费率</button><button type="button" id="how">数据说明 ${icon('right')}</button></div>
    </form>`);
  }
  function help() {
    openDialog('help','数据与算法',`<div class="explain">
      <h3>报价快照 · 北京时间</h3>
      <p>${data.from} 至 ${data.from.slice(0,10)===date ? data.to.slice(-5):data.to}，共 ${catalog.length} 项，${countKnown} 项可估算利润。页面不会自动抓取新价格。</p>
      <h3>制造台等级</h3>
      <p>选择实际等级，即可查看该级及以下的配方。升级可能缩短生产时间。上方四个制造台按所选等级和当前计价，显示各台每小时利润最高的产物，不受列表筛选影响。</p>
      <h3>净利润与时薪</h3>
      <p>单批净利润 = 成品单价 × 产量 − 全部材料成本 − 出售手续费。每小时利润按该等级实际耗时折算，保本单价为扣费后不亏的最低整数单价。仓库已有材料也按参考价计入成本，可在详情中改价。</p>
      <h3>历史最高与缺价</h3>
      <p>当日最高和 7 日最高均为截至 ${date} 的来源单批净利润峰值，不随自定价或费率变动。缺少报价用「—」表示，点「价格完整」即可隐藏。补齐缺失单价并保存后，这项配方才会参与利润排行。</p>
      <h3>数据来源与保存</h3>
      <p><a href="${data.source}" target="_blank" rel="noopener noreferrer">云码库 ${icon('ext')}</a> 提供配方、用量、分级耗时、报价、小时走势和峰值。部分材料的整点报价来自 <a href="https://g.aitags.cn/price2" target="_blank" rel="noopener noreferrer">三角洲改枪码大全 ${icon('ext')}</a>，具体来源见曲线下方。参考 <a href="${data.supplement}" target="_blank" rel="noopener noreferrer">moligod ${icon('ext')}</a> 的制造清单补充缺价项和材料用量，核对日期为 ${data.checked}。物品图标来自《三角洲行动》公开物品图鉴，权利归原权利人所有。</p>
      <p>收藏会置顶。等级、费率、收藏和手动价格只保存在此浏览器。分享链接不含自定价。导出 CSV 包含当前筛选结果的全部页。</p>
    </div>`);
  }
  async function copy(text,message) {
    let ok=false;
    try { await navigator.clipboard.writeText(text);ok=true; }
    catch {
      const t=document.createElement('textarea');
      t.className='clip-helper';t.value=text;t.readOnly=true;
      (editor.open ? editor : document.body).append(t);
      t.select();
      try { ok=document.execCommand('copy'); } catch {}
      t.remove();
    }
    if (ok) notify(message);
    else {
      let box=$('manualCopy');
      if (!box) {
        box=document.createElement('textarea');
        box.id='manualCopy';box.readOnly=true;box.setAttribute('aria-label','手动复制');
        body.append(box);
      }
      box.value=text;
      box.focus();box.select();
      notify('浏览器未允许复制，请手动复制选中内容');
    }
  }
  function download() {
    if (!visible.length) return notify('当前没有可导出的配方');
    const csv=C.csv(visible,config,data.to);
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.download='特勤制造-'+(C.stations[filters.station]||'全部')+'-Lv'+config.level+'-'+date+'.csv';
    link.href=url;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function switchStation(station) {
    filters.station=station;
    lastBench=station;
    resetPage();
  }
  function closePeriods() {
    $('periods').hidden=true;
    $('period').setAttribute('aria-expanded','false');
  }
  function changeLevel(level) {
    config.level=level;
    page=1;
    save();
    recalculate();
  }
  function toggleStar(id) {
    if (stars.has(id)) stars.delete(id); else stars.add(id);
    save(stars.has(id)?'已收藏，配方会在列表置顶':'已取消收藏');
    render();
    const target=$('list').querySelector('[data-star="'+id+'"]') || $('saved');
    target.focus({preventScroll:true});
  }
  function init() {
    $('asOf').textContent=catalog.length+' 项配方 · 报价快照 '+date+' '+data.to.slice(-5)+'（北京时间）';
    for (const [key,name] of Object.entries(C.stations)) $('station').add(new Option(name,key));
    for (const [key,name] of Object.entries(sortNames)) $('order').add(new Option(name,key));
    $('station').onchange=e=>switchStation(e.target.value);
    $('query').oninput=e=>{ filters.query=e.target.value;resetPage(); };
    $('complete').onchange=e=>{filters.complete=e.target.checked;resetPage();};
    $('positive').onchange=e=>{filters.positive=e.target.checked;resetPage();};
    $('order').onchange=e=>sort(e.target.value,true);
    $('direction').onclick=()=>sort(filters.sort,!filters.desc);
    $('saved').onclick=()=>{
      filters.saved=!filters.saved;
      if (filters.saved) {lastBench=filters.station;filters.station='';}
      else filters.station=lastBench;
      resetPage();
    };
    $('clear').onclick=()=>{
      if (!filters.station || !filters.query) filters.query='';
      $('query').value=filters.query;
      Object.assign(filters,{station:'',complete:false,positive:false,saved:false});
      page=1;
      if (!filters.query && config.level!==3) changeLevel(3); else resetPage();
    };
    $('export').onclick=download;
    $('estimate').onclick=settingsDialog;
    $('help').onclick=help;
    $('close').onclick=()=>editor.close();
    editor.addEventListener('click',e=>{
      if (e.target!==editor) return;
      const b=editor.getBoundingClientRect();
      if (e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)editor.close();
    });
    editor.addEventListener('close',()=>{
      if (editor.open) return;
      if (active) {active=null;updateAddress();}
      draft=null;
      body.replaceChildren();
    });
    body.addEventListener('input',()=>{if(active && $('trial'))updateBill();});
    body.addEventListener('submit',e=>{
      e.preventDefault();
      if (e.target.id==='trial') {
        if (!updateBill(true))return;
        config.prices=draft.prices;
      } else if(e.target.id==='fees') {
        if (!$('fee').validity.valid)return;
        config.fee=Math.round($('fee').valueAsNumber*10);
      } else return;
      editor.close();
      active=null;
      save('已保存到本机，利润已重新计算');
      recalculate();
    });
    body.addEventListener('click',e=>{
      const el=e.target.closest('button');
      if (!el) return;
      const action=el.id;
      if (el.dataset.step) {
        $('batches').value=Math.max(1,Math.min(99,($('batches').valueAsNumber||1)+Number(el.dataset.step)));
        updateBill();
      } else if (el.dataset.undo) {
        const current=$('fee').value;
        delete config.prices[el.dataset.undo]; save(); recalculate();
        settingsDialog(); $('fee').value=current;
      } else if (action==='defaults') {
        config.prices=Object.create(null);config.fee=C.defaultFee;
        editor.close();save('已恢复参考价和 13% 费率');recalculate();
      } else if (action==='how') help();
      else if (action==='resetBill') {
        for(const field of body.querySelectorAll('[data-unit]')) field.value=data.items[field.dataset.unit].price ?? '';
        updateBill(); notify('已恢复本次试算，保存单价后应用到列表');
      } else if (action==='showTrend') {trends.toggle(el);
      } else if (action==='share') {
        copy(location.href.split('#')[0]+shareHash(active),'已复制配方链接，不含自定义价格');
      } else if (action==='copyList' && updateBill(true)) {
        const r=draft.calc;
        copy([`${r.stationName} Lv.${config.level} · ${r.name} ×${r.qty*units}（${units} 批）`,
          ...r.lines.map(m=>`${m.name} ×${m.qty*units}（单价 ${number(m.unit)}）`),
          '材料成本 '+number(amount(r.total,units))+' · 预计耗时 '+C.duration(r.minutes*units),
          '出售单价 '+number(r.unit)+' · 费率 '+config.fee/10+'% · 预估净利润 '+signed(amount(r.profit,units))].join('\n'),'已复制材料清单');
      }
    });
    document.addEventListener('click',e=>{
      const btn=e.target.closest('button');
      if(!e.target.closest('.peak'))closePeriods();
      if(!btn || editor.contains(btn))return;
      const d=btn.dataset;
      if(btn.id==='period') {
        $('periods').hidden=!$('periods').hidden;
        btn.setAttribute('aria-expanded',String(!$('periods').hidden));
      } else if (d.period) {
        const sorted=['week','today'].includes(filters.sort);
        period=d.period;
        if (sorted) filters.sort=period;
        closePeriods();if(sorted)page=1;render();$('period').focus();
      } else if (d.sort) {closePeriods();sort(d.sort);}
      else if (d.station) switchStation(filters.station===d.station ? '' : d.station);
      else if (d.level) changeLevel(+d.level);
      else if (d.details) details(d.details);
      else if (d.star) toggleStar(d.star);
      else if (d.page && !btn.disabled) {
        page=Number(d.page);render();
        const top=document.querySelector('.book');
        top.scrollIntoView({block:'start'});
        $('list').querySelector('.item-open')?.focus({preventScroll:true});
      } else if(btn.id==='manage')settingsDialog();
    });
    document.addEventListener('keydown',e=>{
      if (editor.open || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key==='Escape' && !$('periods').hidden) {closePeriods();$('period').focus();}
      if (e.key==='/' && !e.target.matches('input, textarea, select')) {
        e.preventDefault(); $('query').focus();$('query').select();
      }
    });
    window.addEventListener('hashchange',()=>{
      if (editor.open) editor.close();
      active=null;
      readAddress();
    });
    readAddress();
  }
  init();
})();
