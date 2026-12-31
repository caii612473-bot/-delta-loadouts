(function (scope) {
  'use strict';
  const stations = { workbench:'工作台', tech:'技术中心', pharmacy:'制药台', armory:'防具台' };
  const defaultFee = 130; // 千分数，按单批出售总额四舍五入
  const maxPrice = 100000000;
  const validPrice = (value, min=0) => Number.isSafeInteger(value) && value >= min && value <= maxPrice;
  const tidy = s => String(s).normalize('NFKC').toLowerCase().replace(/[×✕]/g, 'x')
    .replace(/[\s\-_.·/（）()，,、#\u200b-\u200d\ufeff]/g, '');
  const stationKeys = Object.keys(stations);
  function catalogue(data) {
    return data.recipes.map(r => {
      const output = data.items[r.out], stationName = stations[r.station];
      const unlock = 1 + r.levels.findIndex(Boolean);
      const materials = r.needs.map(([id,qty])=>({ id, qty, ...data.items[id] }));
      const codes = [...new Set(r.levels.filter(Boolean).map(l=>l[0]).filter(Boolean))];
      const keys = [output.name, r.out, ...codes, stationName, output.grade ? output.grade+'级' : '',
        ...materials.flatMap(m => [m.name,m.id])].map(tidy);
      return {...r, ...output, stationName, unlock, materials, codes, keys};
    });
  }
  function settings(input, data) {
    const level = [1,2,3].includes(input?.level) ? input.level : 3;
    const fee = Number.isInteger(input?.fee) && input.fee>=0 && input.fee<1000 ? input.fee : defaultFee;
    const prices = Object.create(null);
    const outputs = new Set(data.recipes.map(r=>r.out));
    for (const [id,price] of Object.entries(input?.prices || {})) {
      if (Object.hasOwn(data.items,id) &&
        validPrice(price, outputs.has(id) ? 1 : 0)) prices[id] = price;
    }
    const favorites = new Set(Array.isArray(input?.favorites) ? input.favorites.filter(id=>outputs.has(id)) : []);
    return {level,fee,prices,favorites};
  }
  function calculate(row, level, fee, prices={}) {
    const tier = row.levels[level-1];
    if (!tier) return null;
    const [formula, minutes] = tier;
    const price = prices[row.out] ?? row.price;
    const lines = row.materials.map(m => {
      const unit = prices[m.id] ?? m.price;
      return {...m, unit, amount: validPrice(unit) ? unit*m.qty : null};
    });
    const total = lines.length && lines.every(m=>m.amount!=null) ? lines.reduce((n,m)=>n+m.amount,0) : null;
    const sale = validPrice(price,1) ? price * row.qty : null;
    const tax = sale == null ? null : Math.round(sale * fee / 1000);
    const profit = total == null || sale == null ? null : sale - tax - total;
    const hourly = profit == null ? null : profit * 60 / minutes;
    // Lowest integer unit price with sale - rounded fee >= material cost.
    const floor = total == null ? null : total===0 ? 0 : Math.floor((total*1000-500)/((1000-fee)*row.qty))+1;
    const custom = Object.hasOwn(prices,row.out) || lines.some(m=>Object.hasOwn(prices,m.id));
    return { ...row, formula, minutes, lines, total, unit:price, sale, tax, profit, hourly, floor,
      today: row.high[0], week: row.high[1], custom };
  }
  function select(rows, filters, favorites) {
    const {station, query, complete, positive, saved, sort, desc} = filters;
    const words = query.trim().split(/\s+/).map(tidy).filter(Boolean);
    const result = rows.filter(r =>
      (!station || r.station===station) && (!complete || r.profit!=null) && (!positive || r.profit>0) &&
      (!saved || favorites.has(r.out)) && words.every(word=>r.keys.some(key=>key.includes(word))));
    return result.sort((a,b)=>{
      const left = a[sort], right = b[sort];
      return Number(favorites.has(b.out))-Number(favorites.has(a.out)) ||
        (left==null)-(right==null) ||
        (left!=null && right!=null && (desc ? right-left : left-right)) ||
        (b.profit ?? -Infinity) - (a.profit ?? -Infinity) || a.name.localeCompare(b.name,'zh-CN');
    });
  }
  function bestByStation(rows) {
    return stationKeys.map(station=>{
      const group = rows.filter(r=>r.station===station);
      const best = group.reduce((lead,r)=>r.hourly!=null && (!lead || lead.hourly<r.hourly) ? r : lead, null);
      return {station, best, count:group.length};
    });
  }
  function duration(minutes) {
    const h = Math.floor(minutes/60), m = minutes%60;
    return [h && h+'h', m && m+'m'].filter(Boolean).join(' ');
  }
  // Use exact same-hour observations. Do not replace gaps with today's quote.
  function historical(row,series) {
    const output=series[row.out] || [];
    const parts=row.materials.map(m=>series[m.id] || []);
    const costs=[], profits=[];
    if (parts.length && parts.every(a=>a.length)) {
      const maps=parts.map(a=>new Map(a.map(p=>[p.t,p.price])));
      const sales=new Map(output.map(p=>[p.t,p.price]));
      for (const {t} of parts[0]) {
        if (maps.some(m=>!m.has(t))) continue;
        const cost=maps.reduce((n,m,i)=>n+m.get(t)*row.materials[i].qty,0);
        costs.push({t,price:cost,kind:'cost'});
        if (!sales.has(t)) continue;
        const sale=sales.get(t)*row.qty;
        profits.push({t,price:sale-Math.round(sale*defaultFee/1000)-cost,kind:'profit'});
      }
    }
    return {output,costs,profits,parts};
  }
  function csv(rows, config, stamp) {
    const labels = ['制造台','产物','本级配方ID','解锁等级','计算台等级','每批产量','耗时(分钟)','材料明细(单价×数量)',
      '材料成本','成品单价','出售总额','费率(%)','手续费','预估净利润','每小时利润','快照当日最高净利润','快照7日最高净利润','自定单价','收藏','报价截至(北京时间)'];
    const entries = rows.map(r=>[r.stationName,r.name,r.formula,r.unlock,config.level,r.qty,r.minutes,
      r.lines.map(m=>m.name+' '+(m.unit ?? '—')+'×'+m.qty).join('、'),r.total,r.unit,r.sale,config.fee/10,
      r.tax,r.profit,r.hourly==null ? '' : Math.sign(r.hourly)*Math.round(Math.abs(r.hourly)),r.today,r.week,r.custom?'是':'否',
      config.favorites.has(r.out)?'是':'否',stamp]);
    const cell = v => {
      const value = typeof v==='string' && /^[=+@-]/.test(v) ? "'"+v : String(v ?? '');
      return '"'+value.replaceAll('"','""')+'"';
    };
    return '\ufeff'+[labels,...entries].map(line=>line.map(cell).join(',')).join('\r\n')+'\r\n';
  }
  scope.CraftCore = { stations, defaultFee, maxPrice, validPrice, catalogue, settings, calculate, select, bestByStation, duration, historical, csv };
})(typeof window === 'undefined' ? module.exports : window);
