// Pure local optimizer. A generated set never contains an import code.
(function (scope) {
  'use strict';
  const labels = ['后坐控制','操控速度','据枪稳定','腰射精度','有效射程'];
  const presets = {
    '综合均衡':[28,25,19,14,14], '极致压枪':[60,13,20,2,5],
    '近战突击':[25,32,10,30,3], '中远距离':[30,10,28,2,30],
    '性价比':[34,26,18,14,8], '满改毕业':[35,23,23,8,11], '卡战备':[30,30,20,10,10]
  };
  const maps = {
    '零号大坝 · 行政楼':[30,30,10,20,10], '零号大坝 · 外围':[32,14,20,4,30],
    '长弓溪谷':[25,12,30,3,30], '航天基地':[30,24,20,13,13],
    '巴克什':[28,29,20,13,10], '潮汐监狱':[22,36,10,30,2],
    'AZ3 核电站':[27,30,18,15,10]
  };
  const tidy = v=>String(v).normalize('NFKC').toLowerCase().replace(/[\s.·\-_/×]/g,'');
  const add=(a,b)=>a.map((n,i)=>n+b[i]);
  const sum=arr=>arr.reduce((a,b)=>a+b,0);
  const byName=(a,b)=>a.localeCompare(b,'zh-CN',{numeric:true});
  const signature=set=>Object.keys(set).sort().map(k=>k+'~'+set[k]).join(',');
  function restore(text) {
    if (!text) return {};
    const result={};
    const parts=text.split(',');
    if (parts.length>70) return null;
    for(const pair of parts) {
      const m=pair.match(/^(\d+(?:>\d+)*)~(\d{11})$/);
      if(!m || result[m[1]])return null;
      result[m[1]]=m[2];
    }
    return result;
  }
  function fit(stats, base, weights) {
    const scale = [32,28,28,32,Math.max(16,base[4]*.5)];
    return sum(stats.map((n,i)=>weights[i]*Math.tanh((n-base[i])/scale[i])))/Math.max(1,sum(weights))*50+50;
  }
  function compile(data,key) {
    const w=data.guns[key];
    const parts=Object.fromEntries(Object.entries(w.mods).map(([id,mods])=>{
      const [name,price,gear,icon]=data.parts[id];
      return [id,{id,name,price,gear,icon,mods}];
    }));
    const blocks=new Map(), extra=new Map();
    const names=new Map(), base=new Map();
    const order=[];
    function slot(k,name) {
      if(!names.has(k))order.push(k);
      names.set(k,name);
    }
    for(const [k,name,ids] of w.slots) {
      slot(k,name);
      base.set(k,ids);
    }
    const unlocks=w.adds.concat(w.mounts||[]);
    for(const [k,id,target,name,ids] of unlocks) {
      slot(target,name);
      if(!extra.has(target))extra.set(target,[]);
      extra.get(target).push([k,id,ids]);
    }
    const register=(from,id,to,other)=>{
      const key=from+'~'+id;
      if(!blocks.has(key))blocks.set(key,[]);
      blocks.get(key).push([to,other]);
    };
    for(const [k,id,target,other] of w.blocks) {
      register(k,id,target,other);
      register(target,other,k,id);
    }
    const depth=k=>k.split('>').length;
    const sight=k=>/瞄准镜|瞄具/.test(names.get(k));
    const mainSight=k=>sight(k)&&!/(副|侧|上|增高)/.test(names.get(k));
    const mainSlots=order.filter(mainSight);
    const priority=k=>k==='11'?0:k==='2'?1:k==='1'?2:3;
    order.sort((a,b)=>depth(a)-depth(b)||priority(a)-priority(b));
    function slotsFor(set,k) {
      const more=extra.get(k)?.filter(([src,id])=>set[src]===id);
      if(!more?.length) return base.get(k)||[];
      return [...new Set([...(base.get(k)||[]),...more.flatMap(r=>r[2])])];
    }
    function conflict(set,k,id) {
      for (const list of [blocks.get(k+'~'+id),blocks.get(k+'~')]) {
        if(list)for (const [other,oid] of list) {
          if(set[other] && (!oid || oid===set[other]))return other;
        }
      }
      return '';
    }
    function problem(set) {
      if(!set || typeof set!=='object')return '未识别的配装';
      for(const [k,id] of Object.entries(set)) {
        if(!parts[id] || !slotsFor(set,k).includes(id))return (names.get(k)||'槽位')+' 未解锁或不兼容';
        const other=conflict(set,k,id);
        if(other) return names.get(k)+' 与 '+(names.get(other)||'已选配件')+' 冲突';
      }
      return '';
    }
    function replace(set,k,id,locks=new Set()) {
      if(!names.has(k) || (id && !slotsFor(set,k).includes(id)))return {error:'此配件不适配当前槽位'};
      if(locks.has(k)&&set[k]!==id)return {error:'请先解锁'+names.get(k)};
      const next={...set}, removed=[];
      if(id)next[k]=id;else delete next[k];
      // An attachment may provide extra sockets. Removing the parent removes
      // children, unless a locked child would be lost.
      for(const s of order) {
        if(next[s]&&!slotsFor(next,s).includes(next[s])){
          if(locks.has(s))return {error:'请先解锁'+names.get(s)};
          removed.push(s);delete next[s];
        }
      }
      return {set:next,removed,error:problem(next)};
    }
    function measure(set,opts) {
      let stats=w.base.slice(),price=w.price,gear=w.gear,discount=opts.includeGun?0:w.price;
      const used=new Set();
      for(const id of Object.values(set)) {
        const p=parts[id];
        stats=add(stats,p.mods);price+=p.price;gear+=p.gear;
        if (opts.deduct && opts.owned.has(id) && !used.has(id))discount+=p.price;
        used.add(id);
      }
      return {set,stats,price,gear,cost:price-discount,score:fit(stats,w.base,opts.weights)};
    }
    function pinned(current,locks) {
      const fixed={};
      function requireSlot(k) {
        if (fixed[k])return;
        const id=current[k];
        if(!id) return;
        fixed[k]=id;
        if(base.get(k)?.includes(id))return;
        const rule=extra.get(k)?.find(([s,o,ids])=>current[s]===o&&ids.includes(id));
        if(rule)requireSlot(rule[0]);
      }
      for(const k of locks)requireSlot(k);
      return fixed;
    }
    function solve(current,opts,listedSets=null) {
      const {budget,minimum,weights,locks,banned,optic}=opts;
      const fixed=pinned(current,locks), start=measure(fixed,opts);
      if(optic==='不用'&&Object.keys(fixed).some(sight))return {reason:'已锁定瞄具。请先解锁，或更换瞄准镜偏好。',rows:[]};
      if(problem(fixed)||Object.values(fixed).some(id=>banned.has(id)))return {reason:'锁定项包含禁用或不兼容的配件，请先检查锁定项。',rows:[]};
      if(!listedSets&&start.cost>budget)return {reason:'裸枪和锁定项已超出预算，最低需要 '+start.cost.toLocaleString('zh-CN')+' 哈夫币。',rows:[]};
      const allowance=Number.isFinite(budget)?Math.max(1,budget-start.cost):400000;
      const priceWeight=opts.preset==='满改毕业'?0:opts.preset==='性价比'?9:opts.preset==='卡战备'?13:3;
      const lens=weights[4]>=20?'高倍':'低倍';
      const highPower=id=>/(?:^|[^\d.])[3-9](?:\.\d+)?倍|[三四五六七八九十]倍|可调|多倍率|变倍|测距|火控|望远|狙击镜/.test(parts[id].name);
      function utility(row) {
        let bonus=0;
        const opticSlot=mainSlots.find(k=>row.set[k]);
        if(optic!=='不用' && opticSlot){
          const target=optic==='自动'?lens:optic;
          const high=highPower(row.set[opticSlot]);
          bonus=high===(target==='高倍')?6:1;
        }
        return row.score+bonus;
      }
      function grade(row) {
        row.value=utility(row);
        if(opts.assess)row.gap=opts.assess(row);
        row.balance=row.value-priceWeight*(row.cost-start.cost)/allowance;
        return row;
      }
      // Keep inexpensive, high-scoring and high-readiness paths at each
      // step. This is a bounded search, not an exhaustive optimality claim.
      let pool=listedSets?[]:[grade(start)];
      function thin(rows) {
        if(rows.length<=48)return rows;
        const choices=new Set();
        const take=(fn,n)=>rows.sort(fn).slice(0,n).forEach(x=>choices.add(x));
        if(opts.assess){
          take((a,b)=>a.gap-b.gap||b.balance-a.balance,18);
          // Keep room for add-ons unlocked later, even for a lower score.
          if(opts.refine)take((a,b)=>a.gap-b.gap||a.cost-b.cost||b.balance-a.balance,5);
        }
        take((a,b)=>b.balance-a.balance||a.cost-b.cost,14);
        take((a,b)=>b.value-a.value||a.cost-b.cost,8);
        take((a,b)=>a.cost-b.cost||b.value-a.value,3);
        if(minimum>0)take((a,b)=>Math.min(minimum,b.gear)-Math.min(minimum,a.gear)||b.balance-a.balance,8);
        const bands=new Map();
        for(const row of rows) {
          const band=Math.min(14,Math.floor(14*(row.cost-start.cost)/allowance));
          if(!bands.has(band)||bands.get(band).value<row.value)bands.set(band,row);
        }
        for(const row of bands.values())choices.add(row);
        return [...choices];
      }
      if(listedSets){
        // Use the same cost, scores, gear and tuning constraints as the free search.
        // Keep over-budget rows until all other constraints have been checked.
        for(const set of listedSets){
          if(problem(set)||Object.entries(fixed).some(([k,id])=>set[k]!==id))continue;
          const ids=Object.values(set);
          if(ids.some(id=>banned.has(id)))continue;
          if(optic==='不用'&&Object.keys(set).some(sight))continue;
          if((optic==='低倍'||optic==='高倍')&&!ids.some(id=>id.startsWith('1311')&&highPower(id)===(optic==='高倍')))continue;
          pool.push(grade(measure(set,opts)));
        }
      }else for(const k of order) {
        if(fixed[k])continue;
        const isSight=sight(k);
        if(isSight&&(optic==='不用'||!mainSight(k)))continue;
        const candidates=pool.slice();
        for(const row of pool) {
          if(isSight&&mainSlots.some(s=>row.set[s]))continue;
          for(const id of slotsFor(row.set,k)) {
            const p=parts[id];
            if(banned.has(id) || conflict(row.set,k,id))continue;
            if(isSight&&/增高|转接/.test(p.name))continue;
            if(!opts.assess && !isSight && !minimum && !p.mods.some(n=>n>0) && !unlocks.some(r=>r[0]===k&&r[1]===id))continue;
            const discount=opts.deduct&&opts.owned.has(id)&&!Object.values(row.set).includes(id);
            const cost=row.cost+(discount?0:p.price);
            if(cost>budget)continue;
            const stats=add(row.stats,p.mods);
            candidates.push(grade({set:{...row.set,[k]:id},price:row.price+p.price,cost,gear:row.gear+p.gear,stats,score:fit(stats,w.base,weights)}));
          }
        }
        if(candidates.length>pool.length)pool=thin(candidates);
      }
      // Suppress cosmetic permutations and favor the cheaper equivalent.
      pool.sort((a,b)=>a.cost-b.cost);
      const usable=[];
      let minimumCost=Infinity;
      for(const row of pool){
        if(row.gear<minimum||problem(row.set)||!Object.keys(row.set).length)continue;
        // Defer the cost of precision tuning until the shortlist. A neutral
        // build outside a requested bound can still qualify after tuning.
        if(opts.refine){
          const result=opts.refine(row);
          if(result.gap!==0)continue;
          Object.assign(row,{gap:0,tune:result.tune,adjustable:result.adjustable,
            value:row.value+result.bonus,balance:row.balance+result.bonus});
        }else if(opts.assess&&row.gap!==0)continue;
        minimumCost=Math.min(minimumCost,row.cost);
        if(row.cost<=budget)usable.push(row);
      }
      if(!usable.length&&listedSets){
        if(Number.isFinite(minimumCost))return {rows:[],minimumCost,reason:'预算内没有完全匹配的原码。满足其他条件至少需要 '+minimumCost.toLocaleString('zh-CN')+' 哈夫币。'};
        return {rows:[],reason:'没有同时符合条件的原码。请检查锁定、禁用、瞄准镜、战备和细分限制。'};
      }
      if(!usable.length&&opts.assess)return {reason:'搜索范围内未找到同时满足预算、战备和细分属性限制的组合。请放宽条件后重试。',rows:[]};
      if(!usable.length)return {reason:minimum?'当前预算和战备下未找到合适组合，可降低战备要求或提高预算。':'未找到可用配件，请提高预算或减少禁用项。',rows:[]};
      const rows=[],seen=new Set();
      const variant=r=>r.stats.join(',');
      function choose(label,items,compare) {
        const pick=items.sort(compare).find(x=>!seen.has(variant(x)));
        if(!pick)return;
        seen.add(variant(pick));
        rows.push({...pick,label});
      }
      choose(listedSets?'原码推荐':'智能推荐',usable,(a,b)=>b.balance-a.balance||a.cost-b.cost);
      const best=rows[0];
      const cheap=usable.filter(r=>r.cost<best.cost);
      const near=cheap.filter(r=>r.value>=best.value-8);
      choose('经济方案',near.length?near:cheap,(a,b)=>a.cost-b.cost||b.value-a.value);
      choose('性能备选',usable,(a,b)=>b.value-a.value||a.cost-b.cost);
      if(rows.length<3)choose('均衡备选',usable,(a,b)=>b.balance-a.balance||a.cost-b.cost);
      return {rows,reason:''};
    }
    return {w,parts,order,names,slotsFor,problem,replace,measure,solve,unlocks,conflict,pinned};
  }
  function rankCodes(catalog,data,key,opt) {
    const gun=data.guns[key];
    return catalog.entries.filter(e=>e.gun===key).map(e=>{
      const id=e.code.split('-烽火地带-')[1],ref=e.refs[0],stats=data.codes[id];
      const score=stats?fit(stats,gun.base,opt.weights):null;
      const balance=score==null?null:score-(opt.preset==='性价比'?9:opt.preset==='满改毕业'?0:3)*ref.price/(Number.isFinite(opt.budget)?Math.max(1,opt.budget):400000);
      return {id,code:e.code,ref,stats,score,balance,source:e.refs.find(r=>r.url.startsWith('https://sjz.u79.cn/'))||ref};
    }).filter(e=>e.ref.price<=opt.budget)
      .sort((a,b)=>(a.balance==null)-(b.balance==null)||b.balance-a.balance||a.ref.price-b.ref.price||b.ref.date.localeCompare(a.ref.date));
  }
  scope.SmartBuilder={compile,rankCodes,fit,tidy,labels,presets,maps,signature,restore,byName};
})(typeof window==='undefined'?module.exports:window);
