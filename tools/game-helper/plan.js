// Parse untrusted URL fragments using the same compatibility and slider rules as the editor.
// Only labels shipped in the extension are used for interacting with the other page.
(function(scope){
  'use strict';
  const titles={
    1:'后握把',2:'枪管',3:'枪托',4:'护木',5:'弹匣',6:'枪口',8:'前握把',10:'导轨脚架',
    11:'瞄准镜',12:'弹匣',14:'战术设备',17:'上导轨',18:'下导轨',19:'左导轨',20:'右导轨',22:'独特',
    28:'枪托垫',29:'托腮板',30:'后握贴片',31:'侧瞄具',32:'上贴片',34:'左贴片',35:'右贴片',36:'枪管脚架',
    37:'护木套件',38:'枪托套件',40:'上副瞄具',41:'增高座',43:'握把座',44:'弹匣座',45:'遮光罩',
    46:'上护木',47:'导气',48:'击锤',49:'扳机',50:'增高座瞄具',51:'隔热网',52:'枪机',53:'握把',
    54:'拉机柄',55:'弓弦',56:'握把片',57:'弓臂',58:'弓瞄具',59:'箭台',60:'稳定杆',62:'杠杆',67:'枪托2',76:'强化枪栓'
  };
  const aliases={'13020000628':'AN94长枪管','13020000629':'AN94短枪管'};
  function read(hash){
    if(!hash.startsWith('#fh1&')||hash.length>5000)throw Error('配装链接不完整');
    const p=new URLSearchParams(hash.slice(5)),key=p.get('gun'),parts=p.get('parts'),tune=p.get('tune')||'';
    if(!Object.hasOwn(scope.BUILDER_DATA.guns,key)||!parts||parts.length>2100||
      [...p.keys()].some(k=>!['gun','parts','tune'].includes(k)||p.getAll(k).length!==1))throw Error('未知武器或参数');
    const C=scope.SmartBuilder,P=scope.Precision;
    const kit=C.compile(P.rules(scope.BUILDER_DATA),key),set=C.restore(parts);
    if(!set||C.signature(set)!==parts||kit.problem(set))throw Error('配件缺失或不兼容，请更新助手后重试');
    const {model}=P.forGun(key,kit),state=model.decode(set,tune);
    if(model.encode(state)!==tune||state.pod||state.laser)throw Error('精校范围或格式不一致，请更新助手后重试');
    const cells=kit.order.filter(i=>set[i]).map(i=>{
      const id=set[i],group=i.split('>').at(-1),slot=titles[group];
      if(!slot)throw Error('暂无该槽位的映射');
      const spec=model.profile(id);
      return {i,slot,group,name:aliases[id]||kit.parts[id].name,values:state[i],axes:spec?.map(r=>r[0])};
    });
    // Some barrels replace the factory sight. Mount the barrel before its optic.
    const priority=c=>c.i.split('>').length*10+(['2','4','37','38'].includes(c.group)?0:c.group==='11'?2:1);
    cells.sort((a,b)=>priority(a)-priority(b));
    const stats=kit.measure(set,{weights:[1,1,1,1,1],owned:new Set(),includeGun:true}).stats;
    const name=scope.DELTA_CATALOG.guns[key].name;
    return {name,picker:key==='mdr'?'MDR战斗步枪':name,cells,stats};
  }
  scope.FhPlan={read};
})(window);
