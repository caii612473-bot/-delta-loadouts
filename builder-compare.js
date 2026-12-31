// Read-only snapshots. Neither comparison selection changes the live editor.
(function(scope){
  'use strict';
  function init({data,cat,ids,escape,price,gunURL,read,write,say,popup,options,snapshots}){
    const C=scope.SmartBuilder,A=scope.SolAKM,P=scope.Precision;
    const $=id=>document.getElementById(id),storeKey='builder.v1.comparison';
    const label=k=>escape(cat.guns[k].short);
    function restore(x){
      if(!x||typeof x!=='object')return null;
      if(x.code){
        const entry=ids.get(x.code);
        return entry?{key:entry.gun,code:x.code}:null;
      }
      if(!Object.prototype.hasOwnProperty.call(data.guns,x.key)||typeof x.parts!=='string'||x.parts.length>2100)return null;
      const set=C.restore(x.parts);
      if(!set||C.compile(data,x.key).problem(set))return null;
      return {key:x.key,parts:C.signature(set),tune:typeof x.tune==='string'&&x.tune.length<=1400?x.tune:''};
    }
    const identity=x=>x.code||x.key+'|'+x.parts+'|'+x.tune;
    let pin=restore(read(storeKey,null)),pool=[],left,right;
    function update(){
      const {current}=snapshots();
      $('cmpBar').hidden=!current&&!pin;
      $('cmpOpen').disabled=!current;
      $('cmpClear').hidden=!pin;
      const pinned=pin&&current&&identity(current)===identity(pin);
      $('cmpPin').textContent=pinned?'已固定':pin?'替换对照':'固定当前';
      $('cmpPin').disabled=!current||!!pinned;
      $('cmpStatus').textContent=pin?'A · '+cat.guns[pin.key].short+(pin.code?' 原码':pin.tune?' 含精校':' 已固定'):'可对比推荐和收藏';
    }
    function persist(value){
      pin=value;
      const saved=write(storeKey,pin);
      update();
      say(!saved?'本机存储不可用，本次调整仅在当前页生效':pin?'已固定 A，切换方案后可对比':'已取消固定');
    }
    function expand(s){
      if(s.code)return {...s,stats:data.codes[s.code],price:ids.get(s.code).refs[0].price};
      const kit=C.compile(data,s.key),set=C.restore(s.parts),row=kit.measure(set,options());
      const {model}=P.forGun(s.key,kit);
      const state=model?.decode(set,s.tune)||{},detail=model?.analyze(set,row.stats,state);
      const parts=new Map();
      for(const slot of kit.order){
        const id=set[slot];if(!id)continue;
        const spec=model?.profile(id);
        const values=spec&&(state[slot]||A.initial(spec));
        const settings=values?.map((n,i)=>spec[i][0]+' '+n+spec[i][1]).join(' · ');
        parts.set(slot,{title:kit.names.get(slot),id,name:kit.parts[id].name,settings});
      }
      return {...s,price:row.price,cost:row.cost,gear:row.gear,stats:row.stats,parts,detail,state};
    }
    const fmt=n=>n==null?'—':Number.isInteger(n)?price(n):String(n);
    function draw(){
      const a=expand(pool[left]),b=expand(pool[right]),only=$('cmpOnly').checked;
      const anyCode=a.code||b.code,same=a.key===b.key;
      const unitMismatch=!!data.guns[a.key].scoreOnly!==!!data.guns[b.key].scoreOnly;
      const result=[];
      let count=0;
      function metric(name,x,y,unit='',direction=1){
        if(x==null&&y==null||only&&x===y)return '';
        const delta=x==null||y==null?null:+(y-x).toFixed(3);
        const tone=delta*direction>0?'up':delta*direction<0?'down':'';
        if(delta)count++;
        return `<tr><th scope="row">${name}${unit?`<small>${unit}</small>`:''}</th>
          <td>${fmt(x)}</td><td>${fmt(y)}</td><td class="${tone}">${delta==null?'—':(delta>0?'+':'')+fmt(delta)}</td></tr>`;
      }
      function group(title,rows){
        if(!rows)return;
        result.push(`<tr class="cmp-group"><th colspan="4">${title}</th></tr>`+rows);
      }
      group('价格与战备',metric('整套参考价',a.price,b.price,'',-1)+
        (anyCode?'':metric('预计花费',a.cost,b.cost,'',-1)+metric('战备值',a.gear,b.gear,'',0)));
      group('五项属性',C.labels.map((name,i)=>metric(i===4?'有效射程分':name,a.stats?.[i],b.stats?.[i])).join(''));
      const note=[];
      if(anyCode)note.push('收录码仅对比整套参考价和已有面板分数，缺失数据用 — 标记。');
      else{
        if(a.detail&&b.detail){
          const value=(s,i)=>i<5&&s.detail.noRecoil||i<2&&s.detail.singleOnly?null:s.detail.v[i];
          group('基础属性',metric('基础伤害',a.detail.damage??40,b.detail.damage??40)+
            metric('理论射速',a.detail.rpm,b.detail.rpm,'RPM')+
            metric(A.metrics[20],value(a,20),value(b,20),A.units[20])+
            (unitMismatch||data.guns[a.key].scoreOnly?'':metric(A.metrics[21],value(a,21),value(b,21),A.units[21])));
          for(const [title,indices] of [['后坐力控制',[0,1,2,3,4]],['操控速度',[5,6,7,8,9,10,11]],
            ['据枪稳定性',[12,13,14,15,16,17]],['腰射精度',[18,19]]]){
            group(title,indices.map(i=>metric(A.metrics[i],value(a,i),value(b,i),A.units[i],A.larger(i)?1:-1)).join(''));
          }
          if(a.detail.noRecoil||b.detail.noRecoil)note.push('缺失的后坐读数用 — 标记。');
          if(!same)note.push('跨枪对比时，后坐倍率分别以各自裸枪为基准。');
          if(unitMismatch)note.push('其中一款只有射程分，无法比较实际距离。');
          note.push('细分属性为网页对照或组合估算，含各方案的精校和设备状态。');
        }else note.push('其中一款尚无完整细分数据，仅对比已知属性和配件。');
      }
      $('cmpDelta').textContent='B 相对 A · '+count+' 项数值不同';
      $('cmpNote').textContent=note.join('');
      $('cmpNumbers').innerHTML=result.length?`<table><thead><tr><th scope="col">指标</th><th scope="col">A</th><th scope="col">B</th><th scope="col">B − A</th></tr></thead><tbody>${result.join('')}</tbody></table>`:'<p class="hint">已知数值相同。</p>';
      const part=(x)=>x?escape(x.name)+(x.settings?`<small>${escape(x.settings)}</small>`:''):'—';
      const partRows=[];
      if(!anyCode){
        const slots=new Set([...a.parts.keys(),...b.parts.keys()]);
        for(const k of slots){
          const x=a.parts.get(k),y=b.parts.get(k);
          if(only&&x?.id===y?.id&&x?.settings===y?.settings)continue;
          partRows.push(`<tr><th scope="row">${escape((x||y).title)}</th><td>${part(x)}</td><td>${part(y)}</td></tr>`);
        }
        for(const [key,title] of [['laser','镭指'],['pod','脚架']]){
          if(!a.state[key]&&!b.state[key]||only&&!!a.state[key]===!!b.state[key])continue;
          partRows.push(`<tr><th scope="row">${title}</th><td>${a.state[key]?'开启':'关闭'}</td><td>${b.state[key]?'开启':'关闭'}</td></tr>`);
        }
      }
      $('cmpParts').innerHTML=partRows.length?`<table><thead><tr><th scope="col">配件与精校</th><th scope="col">A</th><th scope="col">B</th></tr></thead><tbody>${partRows.join('')}</tbody></table>`:'';
      for(const [side,index] of [['A',left],['B',right]]){
        const item=pool[index];
        $('cmp'+side).value=String(index);
        $('cmpImage'+side).src=gunURL(item.key);
      }
    }
    function open(){
      const {current,candidates,saved}=snapshots();
      if(!current)return;
      pool=[];
      const seen=new Map();
      function add(snapshot,title){
        if(!snapshot)return;
        const id=identity(snapshot);
        if(seen.has(id))return seen.get(id);
        const index=pool.length;seen.set(id,index);
        pool.push({...snapshot,title});return index;
      }
      const pinned=add(pin,'已固定'),live=add(current,'当前方案');
      for(const [i,x] of candidates.entries())add(x,x.label||'候选 '+(i+1));
      if(current.tune){
        const {laser,pod}=JSON.parse(current.tune);
        const flags={};if(laser)flags.laser=true;if(pod)flags.pod=true;
        add({...current,tune:Object.keys(flags).length?JSON.stringify(flags):''},'同配件 · 默认精校');
      }
      add({key:current.key,parts:'',tune:''},'裸枪');
      for(const [i,x] of saved.entries())add(restore(x),'收藏 '+(i+1));
      left=pinned??live;
      right=left!==live?live:pool.findIndex((_,i)=>i!==left);
      if(right<0)return say('先固定当前方案，再切换武器或调整配件');
      const choices=pool.map((x,i)=>{
        const cost=x.code?ids.get(x.code).refs[0].price:C.compile(data,x.key).measure(C.restore(x.parts),options()).price;
        return `<option value="${i}">${label(x.key)} · ${escape(x.title)} · ${price(cost)}${x.code?' · 原码':x.tune?' · 含精校':''}</option>`;
      }).join('');
      const selector=side=>`<label class="cmp-select"><b>${side}</b><img id="cmpImage${side}" alt=""><select aria-label="方案 ${side}" id="cmp${side}">${choices}</select></label>`;
      popup('compare','方案对比',`<section class="cmp-view">
        <div class="cmp-pair">${selector('A')}<button type="button" id="cmpSwap" aria-label="交换两个方案" title="交换两个方案"><svg class="ic" aria-hidden="true"><use href="#i-swap"/></svg></button>${selector('B')}</div>
        <div class="cmp-filter"><span id="cmpDelta" role="status"></span><label><input type="checkbox" id="cmpOnly" checked>只看差异</label></div>
        <p class="hint" id="cmpNote"></p><div id="cmpNumbers"></div><div id="cmpParts"></div>
        <div class="cmp-footer"><button type="button" class="ctrl" id="cmpKeep">固定 A</button><button type="button" class="ctrl primary" id="cmpBack">返回编辑</button></div></section>`);
      $('cmpA').onchange=e=>{left=+e.target.value;draw();};
      $('cmpB').onchange=e=>{right=+e.target.value;draw();};
      $('cmpSwap').onclick=()=>{[left,right]=[right,left];draw();};
      $('cmpOnly').onchange=draw;
      $('cmpKeep').onclick=()=>{$('pop').close();persist(restore(pool[left]));};
      $('cmpBack').onclick=()=>$('pop').close();
      draw();
    }
    $('cmpOpen').onclick=open;
    $('cmpPin').onclick=()=>persist(restore(snapshots().current));
    $('cmpClear').onclick=()=>persist(null);
    return {update};
  }
  scope.BuildCompare={init};
})(window);
