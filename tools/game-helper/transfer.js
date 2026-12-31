// Runs only on a hand-off link. All actions use the simulator's visible controls.
// The account, login, service response and clipboard stay with the simulator.
(() => {
  'use strict';
  const fragment=location.hash;
  if(!fragment.startsWith('#fh1&')||window.top!==window)return;
  let plan,run=0,ready=false;
  const host=document.createElement('aside');
  host.id='fh-transfer';
  const ui=host.attachShadow({mode:'open'});
  ui.innerHTML=`<style>
    :host{all:initial;position:fixed;z-index:2147483646;left:12px;bottom:14px;display:block;max-width:calc(100vw - 24px);width:338px;color:#ecf1f8;font:14px/1.6 system-ui,sans-serif}
    section{padding:14px;background:#171d25;border:1px solid #515e70;border-radius:10px;box-shadow:0 6px 22px #0008}
    strong{color:#ffae72;font-size:15px} p{margin:7px 0} small{font-size:12px;color:#adb6c3}
    button{cursor:pointer;border:0;background:#ff934d;border-radius:5px;color:#201109;font:600 14px system-ui;padding:8px 14px}
    #close{color:#c8d3df;float:right;background:none;padding:0 6px;font-size:19px}
    #actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px} [hidden]{display:none!important}
    #stop{background:#394657;color:#fff} details{font-size:12px;max-height:25vh;overflow:auto;color:#d4dfef}
    summary{cursor:pointer} #items{white-space:pre-line} #status{overflow-wrap:anywhere}
  </style>
  <section><button id="close" aria-label="关闭助手">×</button><strong>烽火码库 · 配装助手</strong>
    <details hidden><summary></summary><div id="items"></div></details>
    <p id="status" role="status"></p><small id="tip"></small>
    <div id="actions"><button id="start" hidden>确认带入</button><button id="issue" hidden>核对并生成改枪码</button><button id="stop" hidden>停止</button></div>
  </section>`;
  document.documentElement.append(host);
  const el=s=>ui.querySelector(s),status=s=>el('#status').textContent=s;
  const tip=s=>el('#tip').textContent=s;
  function controls(mode){
    el('#start').hidden=mode!=='start';
    el('#issue').hidden=mode!=='ready';
    el('#stop').hidden=mode!=='busy';
  }
  el('#close').onclick=()=>{
    ++run;host.remove();
    if(location.hash===fragment)history.replaceState(history.state,'',location.pathname+location.search);
  };
  el('#stop').onclick=()=>{
    ++run;status('已停止。请检查模拟器里已安装的配件。');tip('重新带入会从头装配。');controls('start');
  };
  try{plan=window.FhPlan.read(fragment);}
  catch(e){status(e.message);tip('请在烽火码库重新打开当前方案。');return;}
  const tuned=plan.cells.filter(c=>c.values);
  el('details').hidden=false;
  el('summary').textContent=`${plan.name} · ${plan.cells.length} 件配件 · ${tuned.length} 件精校`;
  el('#items').textContent=plan.cells.map(c=>c.slot+' · '+c.name+(c.values?'  '+c.values.join(' / '):'')).join('\n');
  status('请先在此页登录并关闭公告，再确认带入。');
  tip('会替换本页当前配装。先保存重要方案。不会自动登录或生成改枪码。');
  controls('start');

  const visible=b=>b&&b.isConnected&&b.getClientRects().length&&getComputedStyle(b).visibility!=='hidden';
  const buttons=()=>[...document.querySelectorAll('button')].filter(visible);
  const norm=s=>s.replace(/\s/g,'');
  const lines=b=>b.innerText.split('\n').map(s=>s.trim());
  const button=s=>buttons().find(b=>b.innerText.trim()===s||(s==='改装配件'&&/^改装配件\(\d+\)$/.test(b.innerText.trim())));
  const slots=()=>buttons().filter(b=>/^(基础|扩展)\n/.test(b.innerText)).map(b=>{
    const [,title,name]=lines(b);
    return {b,title,name,empty:/^\d+\s*个可选$/.test(name)};
  });
  const equipped=()=>slots().filter(x=>!x.empty).map(x=>norm(x.name)).sort();
  const currentGun=()=>[plan.name,plan.picker].some(name=>document.body.innerText.includes(name+'\n市场预算'));
  const mode=()=>button('烽火地带')?.getAttribute('aria-pressed')==='true';
  const release=()=>button('生成改枪码');
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const mark=c=>c.slot+'「'+c.name+'」';
  const fail=msg=>{throw Error(msg);};
  function check(id){
    if(id!==run||location.hash!==fragment||!host.isConnected)fail('配装链接已变化，请重新打开。');
  }
  async function wait(id,find,msg,ms=4200){
    const end=Date.now()+ms;
    do{
      check(id);const result=find();if(result)return result;
      await delay(80);
    }while(Date.now()<end);
    fail(msg);
  }
  async function press(id,b){
    check(id);
    if(!visible(b)||b.disabled)fail('页面选项发生变化，请检查后重试。');
    b.click();await delay(120);
  }
  async function click(id,name){
    const b=await wait(id,()=>{const b=button(name);return b&&!b.disabled&&b;},'找不到「'+name+'」，请关闭弹窗并切换到电脑界面。');
    await press(id,b);
  }
  function input(id,field,value){
    check(id);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,String(value));
    for(const type of ['input','change'])field.dispatchEvent(new Event(type,{bubbles:true}));
  }
  async function selectWeapon(id){
    const search=()=>[...document.querySelectorAll('input[placeholder="搜索武器名称"]')].find(visible);
    await wait(id,()=>search()||button('切换武器'),'请先进入电脑端改枪模拟器并关闭公告。',8500);
    if(!search()&&!mode())await click(id,'烽火地带');
    if(!search()&&!currentGun())await click(id,'切换武器');
    if(search()){
      const all=button('全部');
      if(all&&all.getAttribute('aria-pressed')!=='true')await press(id,all);
      input(id,search(),plan.picker);
      const card=await wait(id,()=>buttons().find(b=>b.matches('.gunsmith-weapon-card')&&lines(b).includes(plan.picker)),'找不到 '+plan.name+'，请核对版本。');
      await press(id,card);await click(id,'确定切换');
    }
    await wait(id,currentGun,'武器切换未完成，请检查弹窗。');
    if(!mode())await click(id,'烽火地带');
    await wait(id,()=>currentGun()&&mode(),'武器或模式不匹配，请选择烽火地带。');
    await click(id,'改装配件');
    await wait(id,()=>slots().length,'当前界面没有可识别的槽位。');
    if(equipped().length)await click(id,'清空配件');
    await wait(id,()=>slots().length&&!equipped().length,'未能清空旧配件，请检查锁定项。');
  }
  function choices(c){
    const all=slots(),primary=all.filter(x=>x.title===c.slot);
    const alt={'下导轨':'战术设备','枪托2':'枪托','握把':'后握把','增高座瞄具':'瞄准镜','独特':'特殊','隔热网':'护盾','战术设备':'瞄具战术设备'};
    const name=alt[c.slot]||'战术设备';
    const rows=primary.length?primary:all.filter(x=>x.title===name);
    // Multiple generic rail captions are exposed on some weapons. Use their
    // individual option lists and never replace an already filled slot.
    const order=['17','19','20'].indexOf(c.group);
    if(rows.length===3&&order>0)rows.unshift(...rows.splice(order,1));
    return rows.filter(x=>x.empty);
  }
  async function mount(id,c){
    const count=choices(c).length,prior=equipped().length;
    for(let j=0;j<count;j++){
      const row=choices(c)[j];if(!row)break;
      await press(id,row.b);
      const options=()=>buttons().filter(b=>b.innerText.includes('战备值 ')&&lines(b).length>1);
      await wait(id,()=>options().length,'未读取到 '+mark(c)+' 的配件选项。');
      const part=options().find(b=>norm(lines(b)[0])===norm(c.name)&&!b.disabled);
      if(part){
        await press(id,part);
        await click(id,'装配配件');
        await wait(id,()=>equipped().length===prior+1&&equipped().includes(norm(c.name)),'无法确认 '+mark(c)+'，可能有槽位冲突。');
        return;
      }
      await click(id,'取消');
    }
    fail('找不到可用的 '+mark(c)+'。');
  }
  async function calibrate(id,c,write){
    const row=()=>[...document.querySelectorAll('.gunsmith-tuning-list-row')].find(b=>visible(b)&&norm(lines(b)[1]||'')===norm(c.name));
    const group=await wait(id,row,'未找到 '+mark(c)+' 的精校面板。');
    // A single editor is shared by every attachment. Check which row owns it.
    const sliders=()=>row()?.classList.contains('is-active')?
      [...document.querySelectorAll('.gunsmith-tuning-section input[type=range]')].filter(visible):[];
    if(!sliders().length)await press(id,[...group.querySelectorAll('button')].find(b=>b.innerText.trim()==='修改精调'));
    await wait(id,()=>sliders().length===c.values.length,'精校项数不匹配，已停止。');
    for(const [j,v] of c.values.entries()){
      const field=sliders()[j];
      if(!field||lines(field.parentElement)[0]!==c.axes[j]||v<Number(field.min)||v>Number(field.max))fail(mark(c)+' 的精校范围已变化。');
      if(write){input(id,field,v);await delay(90);}
      if(Number(sliders()[j]?.value)!==v)fail(mark(c)+' 的精校值不一致。');
    }
  }
  async function verify(id){
    await click(id,'改装配件');
    const expected=plan.cells.map(c=>norm(c.name)).sort();
    if(!currentGun()||!mode()||JSON.stringify(equipped())!==JSON.stringify(expected))fail('当前武器、模式或已装配的配件与原方案不一致。');
    await click(id,'基础属性');
    const summary=document.body.innerText.split('改装属性').at(-1).replace(/\s+/g,' ');
    const scores=['后坐力控制','操控速度','武器稳定性','腰射精度','有效射程分'].map(n=>Number(summary.match(new RegExp(n+' (-?\\d+)'))?.[1]));
    if(scores.join()!==plan.stats.join())fail('五项属性与原方案不一致，请核对配件及游戏版本。');
  }
  async function transfer(id,issue){
    controls('busy');tip('操作期间请保持页面打开，暂时不要手动改动配装。');
    if(!issue){
      status('正在选择 '+plan.name+'…');
      await selectWeapon(id);
      for(const [i,c] of plan.cells.entries()){
        status(`装配 ${i+1}/${plan.cells.length} · ${c.name}`);
        await mount(id,c);
      }
    }
    status('核对模式、配件和五项分数…');
    await verify(id);
    if(tuned.length){
      await click(id,'配件精校');
      for(const [i,c] of tuned.entries()){
        status(`精校 ${i+1}/${tuned.length} · ${c.name}`);
        await calibrate(id,c,!issue);
      }
      await verify(id);
    }
    check(id);
    const target=release();
    if(!target)fail('页面上没有找到「生成改枪码」，请检查界面版本。');
    if(ready&&issue&&!target.disabled){
      controls('');ready=false;
      status('已点击 Moligod 的生成按钮。');
      tip('以模拟器返回结果为准。复制成功后，请及时在游戏内导入。');
      target.click();
      return;
    }
    ready=true;controls('ready');
    status('配件、精校和五项分数已核对。');
    tip(target.disabled?'生成按钮暂不可用，请在模拟器登录并检查使用条件。登录后若配装重置，请重新带入。':'请核对战术设备位置和使用条件。点击后由 Moligod 生成，结果显示在模拟器内。');
    el('#start').hidden=false;el('#start').textContent='重新带入';
  }
  const start=issue=>{
    const id=++run;
    if(!issue)ready=false;
    transfer(id,issue).catch(e=>{
      if(id!==run)return;
      ready=false;controls('start');status(e.message);
      tip('没有请求生成。请检查已装配内容，或返回原页复制清单手动设置。');
      el('#start').textContent='重新带入';
    });
  };
  // An edit to a previously untouched slider would not appear in the transfer link.
  document.addEventListener('input',e=>{
    if(!host.isConnected||!e.isTrusted||(!ready&&el('#stop').hidden)||
      !e.target.matches?.('.gunsmith-tuning-section input[type=range]'))return;
    ++run;ready=false;controls('start');
    el('#start').textContent='重新带入';
    status('检测到手动调整精校，已停止。');
    tip('要按原方案生成，请重新带入。要保留修改，请使用模拟器自己的生成按钮。');
  },true);
  el('#start').onclick=e=>{if(e.isTrusted)start(false);};
  el('#issue').onclick=e=>{if(e.isTrusted&&ready)start(true);};
})();
