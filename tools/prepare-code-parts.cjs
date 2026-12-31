// Read saved public weapon pages. Only accept complete 烽火地带 lists with known part names.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {PartCodes}=require('../builder-links.js');
const readData=file=>JSON.parse(fs.readFileSync(path.join(__dirname,'../data/'+file+'.js'),'utf8').trim().split(' = ')[1].slice(0,-1));
const cat=readData('catalog'),data=readData('builder');
function collect(dir,date){
  assert.match(date,/^20\d\d-\d\d-\d\d$/);
  const rows=[],seen=new Set();
  for(const file of fs.readdirSync(dir).sort()){
    if(!/^[a-z0-9-]+\.html$/.test(file))continue;
    const html=fs.readFileSync(path.join(dir,file),'utf8');
    const slug=file.slice(0,-5);
    for(const [card] of html.matchAll(/<article [^>]*data-weapon-featured-code="true"[^>]*>[\s\S]*?<\/article>/g)){
      if(!card.includes('data-weapon-featured-accessory-list="true"'))continue;
      const code=card.match(/>([^<>]+-烽火地带-[A-Z0-9]{21})</)?.[1];
      if(!code)continue;
      const [title,id]=code.split('-烽火地带-');
      const gun=Object.keys(cat.guns).find(k=>cat.guns[k].name===title);
      assert.ok(gun&&!seen.has(id),code);
      assert.ok(html.includes('/weapons/build-codes/'+slug+'"'),file);
      const parts=[];
      const items=[...card.matchAll(/data-weapon-featured-accessory="true"[^>]*>[\s\S]*?<p [^>]*>[^<]*<\/p><p [^>]*>([^<]+?)(?:<!-- --> ×(\d+))?<\/p>/g)];
      assert.ok(items.length&&items.length===Number(card.match(/查看完整配件清单<\/span><span[^>]*>(\d+)/)?.[1]),code);
      for(const [,name,n='1'] of items){
        const ids=Object.keys(data.guns[gun].mods).filter(k=>data.parts[k][0]===name);
        assert.equal(ids.length,1,code+' '+name);
        assert.ok(Number(n)>=1&&Number(n)<=10);
        for(let i=0;i<Number(n);i++)parts.push(ids[0]);
      }
      seen.add(id);rows.push({gun,code,parts,slug});
    }
  }
  assert.ok(rows.length);
  return {date,rows};
}
// Merge previously obtained, authorized V2 responses without network access.
// Keep only public code and item IDs. Never write tokens, account data or response dumps.
function mergeV2(index,pages,date){
  assert.match(date,/^20\d\d-\d\d-\d\d$/);
  assert.ok(date>=index.date);
  const rows=index.rows.slice(),byId=new Map(rows.map(r=>[r.code.slice(-21),r]));
  const catalog=new Map(cat.entries.map(r=>[r.code.slice(-21),r.code]));
  const counts={added:0,duplicate:0,skipped:0};
  const byName=new Map(Object.entries(cat.guns).map(([key,g])=>[g.name,key]));
  for(const page of pages){
    assert.ok(page?.code===0&&Array.isArray(page.data),'需要成功的改枪码 V2 列表响应');
    for(const row of page.data){
      const code=row?.solutionCode;
      const gun=typeof code==='string'&&byName.get(code.split('-烽火地带-')[0]);
      const parts=typeof row?.pjID==='string'?row.pjID.split('|').map(s=>s.trim()):[];
      if(!gun||row.solutionType!=='gun'||!PartCodes.checkCode(cat,gun,code)||
        String(row.objectID)!==cat.guns[gun].item||!parts.length||parts.length>70||
        parts.some(id=>!/^\d{11}$/.test(id)||!Object.hasOwn(data.guns[gun].mods,id))){
        counts.skipped++;continue;
      }
      const id=code.slice(-21),found=byId.get(id);
      if(catalog.has(id))assert.equal(catalog.get(id),code,'与主码库中的武器冲突，请核实 '+id);
      if(found){
        assert.ok(found.code===code&&PartCodes.difference(found.parts,parts).ratio===1,'同码清单冲突，请核实 '+id);
        counts.duplicate++;continue;
      }
      const item={gun,code,parts,provider:'orzice',collected:date};
      rows.push(item);byId.set(id,item);counts.added++;
    }
  }
  return {index:{date:counts.added?date:index.date,rows},counts};
}
// Import only public game identifiers and aggregate usage. Discard names of players,
// URLs of screenshots and all unrelated fields. No network requests at build time.
function mergeRecommendations(index,page,date){
  assert.match(date,/^20\d\d-\d\d-\d\d$/);
  assert.ok(date>=index.date&&page?.schemaVersion===2&&page.kind==='recommendedLoadouts'&&
    page.mode==='sol'&&Array.isArray(page.solutions),'需要烽火地带公开推荐清单');
  const snapshot=page.fetchedAt.slice(0,10);
  assert.match(snapshot,/^20\d\d-\d\d-\d\d$/);
  assert.ok(snapshot<=date);
  const rows=index.rows.map(r=>({...r})),byId=new Map(rows.map(r=>[r.code.slice(-21),r]));
  const byItem=new Map(Object.entries(cat.guns).map(([k,g])=>[g.item,k]));
  const catalog=new Map(cat.entries.map(r=>[r.code.slice(-21),r.code]));
  const counts={added:0,duplicate:0,skipped:0};
  for(const source of page.solutions){
    const gun=byItem.get(source?.weaponId);
    const {code,partItemIds:parts,applyNum:usage}=source||{};
    if(!gun||source.mode!=='sol'||source.weaponName!==cat.guns[gun].name||!PartCodes.checkCode(cat,gun,code)||
       source.partsComplete!==true||!Array.isArray(source.unmappedPartIds)||source.unmappedPartIds.length||
       !Array.isArray(parts)||!parts.length||parts.length>70||!Number.isSafeInteger(usage)||usage<0||
       parts.some(id=>typeof id!=='string'||!/^\d{11}$/.test(id)||!Object.hasOwn(data.guns[gun].mods,id))){
      counts.skipped++;continue;
    }
    const id=code.slice(-21),existing=byId.get(id);
    if(catalog.has(id))assert.equal(catalog.get(id),code,'与主码库冲突 '+id);
    if(existing){
      assert.ok(existing.gun===gun&&existing.code===code&&PartCodes.difference(existing.parts,parts).ratio===1,'配件清单冲突 '+id);
      assert.ok(!existing.snapshot||existing.snapshot<=snapshot,'请使用较新的使用量快照');
      Object.assign(existing,{snapshot,usage});
      counts.duplicate++;
    }else{
      const row={gun,code,parts:parts.slice(),snapshot,usage};
      byId.set(id,row);rows.push(row);counts.added++;
    }
  }
  assert.ok(counts.added+counts.duplicate,'没有通过校验的清单');
  return {index:{date,rows},counts};
}
if(require.main===module){
  const [source,date,...files]=process.argv.slice(2);
  let data;
  if(source==='--recommendations'){
    const page=JSON.parse(fs.readFileSync(files[0],'utf8'));
    const result=mergeRecommendations(readData('code-parts'),page,date);
    console.log(result.counts);
    if(!files.includes('--write')&&!files.includes('--check')){console.log('预览完成，未写入文件。');process.exit(0);}
    data=result.index;
  }else if(source==='--add-v2'){
    const pages=files.filter(f=>!f.startsWith('--')).map(f=>JSON.parse(fs.readFileSync(f,'utf8')));
    assert.ok(pages.length,'请指定本地 V2 JSON 响应文件');
    const result=mergeV2(readData('code-parts'),pages,date);
    console.log(result.counts);
    if(!files.includes('--write')){console.log('预览完成，未写入文件。');process.exit(0);}
    data=result.index;
  }else{
    data=collect(source,date);
    const other=fs.existsSync(path.join(__dirname,'../data/code-parts.js'))?readData('code-parts').rows.filter(r=>r.provider==='orzice'||r.snapshot):[];
    for(const row of other){
      const match=data.rows.find(r=>r.code===row.code);
      if(!match)data.rows.push(row);
      else {
        assert.equal(PartCodes.difference(match.parts,row.parts).ratio,1,row.code);
        if(row.snapshot)Object.assign(match,{snapshot:row.snapshot,usage:row.usage});
      }
    }
  }
  const text='window.CODE_PARTS = {"date":'+JSON.stringify(data.date)+',"rows":[\n'+data.rows.map(row=>JSON.stringify(row)).join(',\n')+'\n]};\n';
  const target=path.join(__dirname,'../data/code-parts.js');
  if(process.argv.includes('--check'))assert.equal(fs.readFileSync(target,'utf8'),text);
  else fs.writeFileSync(target,text);
  console.log(data.rows.length+' 条公开原码，'+new Set(data.rows.map(r=>r.gun)).size+' 款武器。');
}
module.exports={collect,mergeV2,mergeRecommendations};
