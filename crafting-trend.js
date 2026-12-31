/* One chart instance survives drawer reopenings. Series are decoded on demand. */
window.CraftingTrend = function () {
  'use strict';
  const M = window.DeltaPrices, C = window.CraftCore, source = window.CRAFT_HISTORY || {};
  const $ = id => document.getElementById(id);
  const pane = $('trendPane'), picker = $('metric');
  const formatter = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
  const fmt = p=>formatter.format(p);
  const labels = { public:'小时参考单价', cost:'当时的整批材料成本', profit:'按 13% 手续费估算' };
  const lines = new Map();
  const chart = window.PriceChart({fmt, allowNegative:true, sources:labels});
  let span=168;
  function load(row) {
    const series = Object.create(null);
    const ids=[row.out,...row.materials.map(x=>x.id)];
    for (const id of ids) if(source[id]) series[id]=M.unpack(source[id]);
    const {output,costs,profits,parts}=C.historical(row,series);
    picker.replaceChildren();
    lines.clear();
    const add=(key,name,values,items)=>{
      if (!values.length) return;
      picker.add(new Option(name,key));
      lines.set(key,{name,values,items});
    };
    add('output','成品单价',output,[row.out]);
    add('profit','单批净利润',profits,ids);
    add('cost','材料总成本',costs,ids.slice(1));
    row.materials.forEach((m,i)=>add(m.id,'材料 · '+m.name,parts[i],[m.id]));
    const gaps = [row,...row.materials].filter((m,i)=>!series[ids[i]]).map(m=>m.name);
    $('coverage').textContent = gaps.length ? '未收录'+gaps.join('、')+'的小时价，无法还原整批利润。' :
      profits.length ? '单批利润用同一小时的成品和全部材料报价，按 13% 手续费估算。缺失时段不连线。' :
      '成品与全部材料没有共同报价时刻，无法还原整批利润。';
    return lines.size>0;
  }
  function render() {
    const current=lines.get(picker.value);
    if(!current)return;
    const cloud = current.items.find(id=>source[id].source!=='aitags');
    const other = current.items.filter(id=>source[id].source==='aitags');
    $('cloudNote').hidden=!cloud;
    $('archiveNote').hidden=!other.length;
    $('archiveNames').textContent=other.map(id=>window.CRAFT_DATA.items[id].name).join('、');
    if (cloud) $('trendSource').href='https://www.yunmaku.com/market-detail?id='+encodeURIComponent(cloud)+'&source=trade';
    const points = M.selected(current.values,null,span)[0];
    const {high,low}=M.summarize(points);
    const last=points.at(-1);
    const stat=(name,p)=>`<div><small>${name}</small><b>${fmt(p.price)}</b><time>${M.asText(p.t).slice(5)}</time></div>`;
    $('stats').innerHTML=[stat('末次记录',last),stat('区间最高',high),stat('区间最低',low)].join('');
    $('rangeInfo').textContent= M.asText(points[0].t)+' 至 '+M.asText(last.t).slice(5)+' · 北京时间 · '+points.length+' 笔';
    for(const b of $('ranges').children) b.setAttribute('aria-pressed',String(+b.dataset.hours===span));
    const text=document.createElement('span');
    text.textContent=current.name;
    chart.render([{name:text.innerHTML}],[points.map(p=>({...p,y:p.price}))],'hour');
  }
  picker.onchange=render;
  $('ranges').onclick=e=>{
    if(!e.target.dataset.hours)return;
    span=Number(e.target.dataset.hours);
    render();
  };
  return {
    load,
    toggle(button) {
      const opening=pane.hidden;
      $('trial').hidden=opening;
      pane.hidden=!opening;
      button.setAttribute('aria-expanded',String(opening));
      button.querySelector('span').textContent=opening?'返回试算':'历史走势';
      if (opening)render();
    }
  };
};
