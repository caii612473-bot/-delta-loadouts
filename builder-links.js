// Community codes list items and quantities. Only a user's own record has slot and tuning evidence.
(function(scope){
  'use strict';
  const C=typeof window==='undefined'?require('./builder-core.js').SmartBuilder:scope.SmartBuilder;
  const bag=items=>{
    const counts=new Map();
    for(const id of items)counts.set(id,(counts.get(id)||0)+1);
    return counts;
  };
  function difference(wanted,actual){
    const a=bag(wanted),b=bag(actual),common=[],onlyHere=[],onlyCode=[];
    for(const id of new Set([...a.keys(),...b.keys()])){
      const x=a.get(id)||0,y=b.get(id)||0;
      for(let i=0;i<Math.max(x,y);i++)(i>=x?onlyCode:i>=y?onlyHere:common).push(id);
    }
    const total=common.length+onlyHere.length+onlyCode.length;
    return {common,onlyHere,onlyCode,total,ratio:total?common.length/total:0};
  }
  function assess(rows,key,set,tune){
    const items=Object.values(set);
    if(!items.length)return [];
    const parts=C.signature(set);
    return rows.filter(r=>r.gun===key).map(row=>{
      const diff=difference(items,row.parts);
      const slots=row.signature?row.signature===parts:null;
      const calibrated=slots&&typeof row.tune==='string'?row.tune===tune:null;
      return {row,...diff,slots,calibrated};
    }).sort((a,b)=>b.ratio-a.ratio||Number(b.calibrated===true)-Number(a.calibrated===true)||
      Number(b.slots===true)-Number(a.slots===true)||b.common.length-a.common.length||
      (b.row.usage||0)-(a.row.usage||0)||a.row.code.localeCompare(b.row.code));
  }
  // A feasible arrangement is a preview, never evidence of the original slots.
  function arrange(kit,items,fixed={}){
    if(!items.length||kit.problem(fixed))return null;
    const left=bag(items),set={...fixed};
    for(const id of Object.values(fixed)){
      if(!left.get(id))return null;
      left.set(id,left.get(id)-1);
    }
    // Count possible remaining sockets for each part before exploring a branch.
    // A sight that needs a riser cannot be placed if its last socket is past.
    const slots=new Map(kit.order.filter(k=>!set[k]).map(k=>[k,new Set()]));
    function add(slot,ids){
      if(slots.has(slot))for(const id of ids)if(left.get(id))slots.get(slot).add(id);
    }
    for(const [slot,,ids] of kit.w.slots)add(slot,ids);
    for(const [parent,id,slot,,ids] of kit.unlocks){
      if(set[parent]?set[parent]===id:left.get(id))add(slot,ids);
    }
    const possible=new Map();
    const order=[...slots].filter(([,ids])=>ids.size);
    for(const [,ids] of order)for(const id of ids)possible.set(id,(possible.get(id)||0)+1);
    for(const [id,n] of left)if(n>(possible.get(id)||0))return null;
    let steps=0;
    function fill(i,remaining){
      if(!remaining)return !kit.problem(set);
      if(order.length-i<remaining||++steps>15000)return false;
      const [slot,ids]=order[i];
      let required;
      for(const id of ids){
        if(left.get(id)&&possible.get(id)===left.get(id)){
          if(required)return false;
          required=id;
        }
      }
      for(const id of ids)possible.set(id,possible.get(id)-1);
      const choices=kit.slotsFor(set,slot);
      for(const id of ids){
        if((required&&required!==id)||!left.get(id)||!choices.includes(id)||kit.conflict(set,slot,id))continue;
        set[slot]=id;left.set(id,left.get(id)-1);
        if(fill(i+1,remaining-1))return true;
        left.set(id,left.get(id)+1);delete set[slot];
      }
      if(!required&&fill(i+1,remaining))return true;
      for(const id of ids)possible.set(id,possible.get(id)+1);
      return false;
    }
    return fill(0,items.length-Object.keys(fixed).length)?set:null;
  }
  function popular(rows){
    const sums=new Map();
    for(const r of rows)if(r.snapshot)sums.set(r.gun,(sums.get(r.gun)||0)+r.usage);
    return [...sums.keys()].sort((a,b)=>sums.get(b)-sums.get(a)||a.localeCompare(b));
  }
  function solve(rows,key,kit,current,opts){
    const fixed=kit.pinned(current,opts.locks),sets=new Map();
    for(const r of rows){
      if(r.gun!==key||r.parts.some(id=>opts.banned.has(id)))continue;
      const set=r.signature?C.restore(r.signature):arrange(kit,r.parts,fixed);
      if(!set||kit.problem(set)||difference(r.parts,Object.values(set)).ratio!==1)continue;
      sets.set(C.signature(set),set);
    }
    return kit.solve(current,opts,[...sets.values()]);
  }
  function cleanTune(value){
    const state=JSON.parse(value||'{}');
    delete state.laser;delete state.pod;
    return Object.keys(state).length?JSON.stringify(state):'';
  }
  function checkCode(cat,gun,code){
    // The published revolver code omits the leading dot. Keep the source string intact.
    const name=gun==='357zuolun'&&cat.guns[gun]?.name==='.357左轮'&&code==='357左轮-烽火地带-6K0GJES00O7QKM36C04OA'?'357左轮':cat.guns[gun]?.name;
    if(!name||typeof code!=='string'||!code.startsWith(name+'-烽火地带-')||
      !/^6[0-9A-V]{20}$/.test(code.slice(name.length+'-烽火地带-'.length)))return false;
    return true;
  }
  function panels(entries,data,key,stats,exclude){
    if(!stats)return [];
    return entries.filter(e=>e.gun===key&&!exclude.has(e.code)&&data.codes[e.code.slice(-21)]).map(e=>{
      const values=data.codes[e.code.slice(-21)],delta=values.map((v,i)=>v-stats[i]);
      const gap=delta.reduce((sum,d)=>sum+Math.abs(d),0);
      return {code:e.code,ref:e.refs[0],gap,values,delta};
    }).sort((a,b)=>a.gap-b.gap||a.ref.price-b.ref.price).slice(0,3);
  }
  function init({cat,data,ids,read,write,popup,copy,say,escape,price,state,rematch}){
    const P=scope.Precision,db=scope.CODE_PARTS;
    const $=id=>document.getElementById(id),store='builder.v1.linkedCodes';
    const byCode=new Map(db.rows.map(r=>[r.code,r]));
    const tail=code=>code.slice(-21);
    const hasId=code=>ids.has(tail(code))||db.rows.some(r=>tail(r.code)===tail(code));
    function localRecord(x){
      if(!x||typeof x.gun!=='string'||!Object.prototype.hasOwnProperty.call(data.guns,x.gun)||
        !checkCode(cat,x.gun,x.code)||typeof x.signature!=='string'||x.signature.length>2100)return null;
      const set=C.restore(x.signature);
      if(!set||!Object.keys(set).length||C.signature(set)!==x.signature)return null;
      const kit=C.compile(data,x.gun);
      if(kit.problem(set))return null;
      const parts=Object.values(set),official=byCode.get(x.code);
      if(hasId(x.code)&&!official&&ids.get(tail(x.code))?.code!==x.code)return null;
      if(official&&difference(official.parts,parts).ratio!==1)return null;
      const {model}=P.forGun(x.gun,kit);
      const valid=typeof x.tune==='string'&&model.encode(model.decode(set,x.tune))===x.tune&&cleanTune(x.tune)===x.tune;
      return {gun:x.gun,code:x.code,signature:x.signature,parts,tune:valid?x.tune:null,slug:official?.slug,provider:official?.provider,usage:official?.usage,snapshot:official?.snapshot};
    }
    const saved=read(store,[]);
    let own=[];
    if(Array.isArray(saved))for(const x of saved){
      const row=localRecord(x);
      if(row&&!own.some(r=>tail(r.code)===tail(row.code)))own.push(row);
    }
    const rows=()=>own.concat(db.rows.filter(r=>!own.some(x=>x.code===r.code)));
    const lookup=term=>rows().find(r=>tail(r.code)===term||r.code.toUpperCase()===term);
    function save(next){
      if(!write(store,next.map(({gun,code,signature,tune})=>({gun,code,signature,tune})))){
        say('无法保存，请检查浏览器的本地存储权限。');return false;
      }
      own=next;return true;
    }
    const pct=x=>Math.round(x.ratio*100)+'%';
    function description(x){
      if(x.ratio===1)return x.slots===false?'配件相同 · 槽位不同':'配件及数量相同';
      return x.common.length?'相同 '+x.common.length+' 件 · 重合 '+pct(x):'同枪参考 · 无相同配件';
    }
    function precision(x){
      if(x.calibrated===true)return '槽位、精校与本机记录一致';
      if(x.calibrated===false)return '精校与本机记录不同';
      if(x.slots===true)return '槽位相同 · 精校未核对';
      return x.row.signature?'精校不可比':'槽位、精校未核对';
    }
    const references=s=>panels(cat.entries,data,s.key,s.current.stats,new Set(rows().map(r=>r.code)));
    function summary(){
      const s=state(),bar=$('partCodeBar');
      bar.hidden=!s.current;
      if(bar.hidden)return;
      const mode=s.mode==='code',row=mode&&lookup(s.current.id);
      const best=!mode&&assess(rows(),s.key,s.set,s.tune)[0];
      const more=!mode&&!best&&references(s).length>0;
      const title=mode?(row?'本码有 '+row.parts.length+' 件配件明细':'已有配装想找游戏码？'):
        best?description(best):'这款武器还没有关联清单';
      const hint=mode?(row?'查看原码配件及来源':'生成配装后，按相同配件和数量查找原码'):
        best?precision(best):more?'有同枪面板参考 · 配件未知':'可关联在游戏里核对过的原码';
      const exact=best&&best.ratio===1;
      $('partCodeText').textContent=(exact?'100% · ':'')+title;
      $('partCodeAction').hidden=mode;
      $('partCodeAction').textContent=exact?'复制原码':'按原码重配';
      $('partCodeAction').onclick=exact?()=>copyRow(best.row):rematch;
      $('partCodeHint').textContent=exact&&!best.row.signature?'槽位、精校未核对，请在游戏里确认':hint;
      $('partCodeOpen').textContent=mode?(row?'查看配件':'去配装'):best?'配件找码':more?'面板参考':'关联原码';
      bar.classList.toggle('matched',!!best&&best.ratio===1);
    }
    function copyRow(row){
      const id=tail(row.code);
      copy(row.code,'已复制原码，槽位和精校请在游戏中核对',ids.has(id)?id:null);
    }
    function chips(items){
      return [...bag(items)].map(([id,n])=>`<span>${escape(data.parts[id][0])}${n>1?' ×'+n:''}</span>`).join('');
    }
    function section(label,items,kind){
      return items.length?`<div class="pc-section ${kind}"><b>${label} · ${items.length}</b><div>${chips(items)}</div></div>`:'';
    }
    const fits=new Map();
    function tuningDifference(row){
      const kit=C.compile(data,row.gun),{model}=P.forGun(row.gun,kit),set=C.restore(row.signature);
      const here=model.decode(set,state().tune),there=model.decode(set,row.tune),diff=[];
      for(const [slot,id] of Object.entries(set)){
        for(const [j,axis] of (model.profile(id)||[]).entries()){
          const current=here[slot]?.[j]??axis[5],record=there[slot]?.[j]??axis[5];
          if(current!==record)diff.push(`<p>${escape(kit.parts[id].name)} · ${escape(axis[0])}　当前 ${current} ${escape(axis[1])} / 记录 ${record} ${escape(axis[1])}</p>`);
        }
      }
      return `<div class="pc-tune">${diff.join('')}</div>`;
    }
    function card(x,compare){
      const r=x.row,id=tail(r.code),known=ids.get(id),local=!!r.signature;
      if(!local&&!fits.has(id))fits.set(id,arrange(C.compile(data,r.gun),r.parts));
      const set=local?C.restore(r.signature):fits.get(id);
      const params=new URLSearchParams({gun:r.gun,mode:'build',parts:set?C.signature(set):''});
      if(r.tune)params.set('tune',r.tune);
      const link=location.href.split('#')[0]+'#'+params;
      const heading=compare?description(x):'原码配件 · '+r.parts.length+' 件';
      const hint=compare?precision(x):local?(r.tune===null?'本机标注 · 精校未核对':'本机标注 · 含精校'):'槽位、精校未核对';
      const ref=known?.refs[0];
      return `<article class="pc-card">
        <div class="pc-head"><strong>${heading}</strong><small>${hint}</small></div>
        ${compare?`<div class="pc-scale"><i style="width:${pct(x)}"></i></div>`:''}
        <div class="pc-parts">${compare?
          section('仅当前配装',x.onlyHere,'pc-here')+section('仅此原码',x.onlyCode,'pc-other')+section('两边都有',x.common,'pc-both'):
          section('配件清单',r.parts,'pc-both')}</div>
        ${x.calibrated===false?tuningDifference(r):''}
        <code>${escape(r.code)}</code>
        <div class="pc-meta">${local?'<span>本机记录</span>':''}
          ${r.slug?`<a target="_blank" rel="noopener noreferrer" href="https://deltagamehub.com/weapons/build-codes/${escape(r.slug)}">公开清单 ↗</a>`:''}
          ${r.provider==='orzice'?'<a target="_blank" rel="noopener noreferrer" href="https://work-api.apifox.cn/513185324e0">三角洲数据帝 V2 ↗</a>':''}
          ${r.snapshot?`<a target="_blank" rel="noopener noreferrer" href="https://dfttk.com/recommendations?mode=firefight">DFTTK ↗</a><span>使用 ${price(r.usage)} 次 · ${r.snapshot}</span>`:''}
          ${ref?`<span>参考价 ${price(ref.price)} · ${ref.date}</span>`:''}
        </div>
        <div class="pc-actions">
          <button class="primary ctrl" data-pc-copy="${id}">复制原码</button>
          ${set?`<a class="ctrl" data-pc-try href="${escape(link)}" target="_blank" rel="noopener">${local?'打开记录':'试装配件'} ↗</a>`:''}
          ${local?`<button data-pc-remove="${id}">解除关联</button>`:''}
        </div>
        <p class="hint">${!set?'当前规则无法完整试装，请在游戏中核对。':local&&r.tune!==null?'按你记录的槽位和精校打开。':local?'按记录的槽位和默认精校打开。':'试装由本站分配可用槽位，采用默认精校。'}</p>
      </article>`;
    }
    function standalone(row){
      return card({row},false);
    }
    function alternatives(list,expanded){
      if(!list.length)return '';
      return `<details class="pc-extras" ${expanded?'open':''}>
        <summary>仅按面板参考 · ${list.length} 条</summary>
        <p class="hint">以下同枪原码缺少配件清单，精校也未知。按五项面板数值与当前配装的绝对差之和升序排列，括号内为原码减当前值。</p>
        ${list.map(r=>`<article class="pc-card">
          <div class="pc-head"><strong>参考价 ${price(r.ref.price)}</strong><small>${r.ref.date} · 配件未知</small></div>
          <div class="pc-stats">${r.values.map((n,i)=>`<span>${C.labels[i]} <b>${n}</b> (${r.delta[i]>0?'+':''}${r.delta[i]})</span>`).join('')}</div>
          <code>${escape(r.code)}</code>
          <div class="pc-actions"><button data-copy-id="${tail(r.code)}" class="ctrl">复制原码</button>
          <a rel="noopener noreferrer" href="${escape(r.ref.url)}" target="_blank">查看来源 ↗</a></div>
        </article>`).join('')}
      </details>`;
    }
    function open(){
      const s=state();
      if(!s.current)return;
      if(s.mode==='code'){
        const row=lookup(s.current.id);
        if(row)popup('partCodes',cat.guns[row.gun].short+' · 原码明细',standalone(row));
        else document.querySelector('[data-mode="build"]').click();
        return;
      }
      const all=assess(rows(),s.key,s.set,s.tune);
      const onlyExact=s.exact&&all[0]?.ratio===1;
      const candidates=onlyExact?all.filter(x=>x.ratio===1):all;
      const more=onlyExact?[]:references(s);
      popup('partCodes',cat.guns[s.key].short+' · 配件找码',`
        ${onlyExact?`<p class="hint">共 ${candidates.length} 条原码的配件和数量完全相同。导入游戏后请核对槽位与精校。</p>`:`<p class="hint">当前 ${Object.keys(s.set).length} 件配件 · 同枪清单 ${candidates.length} 条。${candidates.length?'按相同件数占两边合并件数的比例排序，重复件分别计算。':''}原码不限预算，复制后请在游戏中核对。</p>`}
        <details class="pc-bind" ${candidates.length||more.length?'':'open'}>
          <summary>关联我的改枪码</summary>
          <form id="pcBind">
            <p class="hint">先在游戏内核对配装，再粘贴完整烽火地带原码。只存本机，本站无法验证有效期。</p>
            <input id="pcInput" required maxlength="120" autocomplete="off" aria-label="完整游戏原码" placeholder="${escape(cat.guns[s.key].name)}-烽火地带-…">
            <label><input type="checkbox" required id="pcConfirm">我已核对当前配件、数量和槽位</label>
            <label><input type="checkbox" id="pcTuned">精校滑块也完全一致</label>
            <button class="ctrl primary" type="submit">保存关联</button>
          </form>
        </details>
        ${candidates.map(x=>card(x,true)).join('')}
        ${alternatives(more,!candidates.length)}
        ${candidates.length||more.length?'':'<p class="hint">暂无可比较的同枪清单。仍可复制配件清单手动装配，或切换到「匹配改枪码」按预算选码。</p>'}`);
      $('pcBind').onsubmit=e=>{
        e.preventDefault();
        const code=$('pcInput').value.trim(),gun=s.key;
        if(!checkCode(cat,gun,code))return say('请粘贴当前武器的完整烽火地带改枪码，包含 21 位尾码。');
        if(own.some(x=>tail(x.code)===tail(code)))return say('本机已关联这条码，请先解除原关联。');
        const row=localRecord({gun,code,signature:C.signature(s.set),tune:$('pcTuned').checked?s.tune:null});
        if(!row)return say('武器或配件与这条码的已知记录不符，未保存。');
        if(save([row,...own])){summary();open();say('已在本机保存关联。');}
      };
    }
    $('partCodeOpen').onclick=open;
    $('popBody').addEventListener('click',event=>{
      const btn=event.target.closest('button');
      if(!btn)return;
      const {pcCopy,pcRemove}=btn.dataset;
      if(pcCopy){
        const row=lookup(pcCopy);
        if(row)copyRow(row);
      }else if(pcRemove){
        if(!btn.dataset.confirm){btn.dataset.confirm='1';btn.textContent='确认解除';return;}
        if(save(own.filter(x=>tail(x.code)!==pcRemove))){
          summary();
          if($('pop').dataset.type==='partCodes'&&state().mode==='build')open();
          else $('pop').close();
          say('已解除本机关联。');
        }
      }
    });
    return {summary,lookup,standalone,hot:popular(db.rows).slice(0,10),
      solve:(key,kit,current,opts)=>solve(rows(),key,kit,current,opts)};
  }
  scope.PartCodes={solve,popular,assess,panels,difference,arrange,cleanTune,checkCode,init};
})(typeof window==='undefined'?module.exports:window);
