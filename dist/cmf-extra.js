(() => {
'use strict';
const KEY='cmf-terms-v1', fields=['部件','材质','颜色','工艺'];
// 新标注的宽度随图片画布尺寸变化，旧标注保留原始外观。
function sizeForAnnotation(state,ann){
  const visible=(state.images||[]).filter(im=>!im.hidden&&im.w>0&&im.h>0);
  const anchor=ann.anchor||{x:0,y:0};
  const inside=visible.filter(im=>anchor.x>=im.x&&anchor.x<=im.x+im.w&&anchor.y>=im.y&&anchor.y<=im.y+im.h);
  const selected=visible.find(im=>(state.selectedIds||[]).includes(im.id));
  const image=inside[inside.length-1]||selected||visible[0];
  const board=(state.artboards||[]).find(b=>(state.selectedBoardIds||[]).includes(b.id))||(state.artboards||[])[0];
  const width=image?.w||board?.w||1123;
  return Math.max(.25,Math.min(.8,(width*.22)/630));
}
window.__cmfxNewAnnotation=(state,ann)=>{
  const scale=sizeForAnnotation(state,ann), gap=Math.max(30,Math.min(110,scale*180));
  return {scale,label:{x:ann.anchor.x+gap,y:ann.anchor.y-50*scale}};
};

const prompt='请分析我上传的 CMF 文件，提取其中明确出现的部件、材质、颜色和表面处理工艺。不要猜测；合并重复词条，保留原始专业名称、型号及完整色号。仅按以下格式输出，无需解释：\nCMF-DATA-V1\n\n[部件]\n\n[材质]\n\n[颜色]\n\n[工艺]';
const empty=()=>({部件:[],材质:[],颜色:[],工艺:[],组件:[]});
let data; try { data=Object.assign(empty(),JSON.parse(localStorage.getItem(KEY)||'{}')); } catch { data=empty(); }
for(const f of [...fields,'组件']) if(!Array.isArray(data[f])) data[f]=[];
const save=()=>localStorage.setItem(KEY,JSON.stringify(data));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const el=(tag,attr={},text='')=>Object.assign(document.createElement(tag),attr,{textContent:text});
const notify=t=>{const v=document.querySelector('#cmfx-note');if(v)v.textContent=t;};
const parseTxt=text=>{let group='',all=[];for(const line of text.replace(/^\uFEFF/,'').split(/\r?\n/)){const s=line.trim();const m=s.match(/^\[(部件|材质|颜色(?:色号)?|工艺)\]$/);if(m){group=m[1].startsWith('颜色')?'颜色':m[1];continue}if(group&&s&&!s.startsWith('[')&&s!=='CMF-DATA-V1'){const name=s.replace(/^[-•]\s*/, '').trim();if(name&&!all.some(x=>x.group===group&&x.name===name))all.push({group,name,exists:data[group].includes(name)});}}return all;};
window.__cmfxParse=parseTxt;
const style=el('style'); style.textContent=`#cmfx-open{position:fixed;z-index:80;bottom:12px;left:12px;border:0;border-radius:9px;padding:9px 16px;background:#6755d8;color:white;font:600 14px sans-serif;box-shadow:0 4px 14px #0003;cursor:pointer}#cmfx-quick{position:fixed;z-index:80;bottom:55px;left:12px;border:1px solid #d8d5e3;border-radius:9px;padding:8px 15px;background:white;color:#352d68;font:600 14px sans-serif;box-shadow:0 4px 14px #0002;cursor:pointer}#cmfx-back{position:fixed;inset:0;background:#16132699;z-index:9998;display:flex;align-items:center;justify-content:center;padding:20px}#cmfx-panel{box-sizing:border-box;background:#fff;color:#242336;width:min(1160px,96vw);max-height:90vh;border-radius:14px;box-shadow:0 14px 50px #0004;font:14px/1.5 'Microsoft YaHei',sans-serif;display:flex;flex-direction:column}#cmfx-panel *{box-sizing:border-box}#cmfx-panel header{padding:18px 22px;border-bottom:1px solid #e9e7ef;display:flex;align-items:center;gap:12px}#cmfx-panel h2{font-size:20px;margin:0;flex:1}#cmfx-panel main{padding:18px 22px;overflow:auto}#cmfx-panel input,#cmfx-panel select{font:inherit;border:1px solid #d8d5e3;border-radius:6px;padding:7px;min-width:0}#cmfx-panel button{font:inherit;border:1px solid #d8d5e3;border-radius:6px;background:white;color:#292536;padding:7px 10px;cursor:pointer}#cmfx-panel button.primary{background:#6755d8;color:white;border-color:#6755d8}#cmfx-panel button:hover{filter:brightness(.96)}.cmfx-actions{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}.cmfx-columns{display:grid;grid-template-columns:repeat(4,minmax(150px,1fr));gap:12px}.cmfx-card{background:#f8f7fb;border:1px solid #ebe9f1;border-radius:8px;padding:12px;min-width:0}.cmfx-card h3{margin:0 0 10px;font-size:15px}.cmfx-row{display:flex;align-items:center;gap:5px;margin:5px 0}.cmfx-row input{width:100%}.cmfx-list{max-height:200px;overflow:auto}.cmfx-component{display:grid;grid-template-columns:repeat(5,minmax(90px,1fr));gap:7px}.cmfx-muted{color:#777;font-size:12px}#cmfx-note{min-height:22px;color:#5948bd;margin:5px 0}.cmfx-result{padding:6px;border-bottom:1px solid #eee}@media(max-width:800px){.cmfx-columns{grid-template-columns:repeat(2,minmax(0,1fr))}.cmfx-component{grid-template-columns:repeat(2,minmax(0,1fr))}}`;document.head.append(style);
const openBtn=el('button',{id:'cmfx-open',type:'button'},'CMF 词条库 / 组件');document.body.append(openBtn);
const quick=el('button',{id:'cmfx-quick',type:'button',title:'按图片尺寸缩小选中的标注框，并恢复较细的线条和锚点'},'调整选中标注');document.body.append(quick);
function refreshQuick(){const st=window.__cmfStore?.getState();quick.style.display=st?.annotations.some(a=>st.selectedIds.includes(a.id))?'block':'none';}
function adjustSelected(){const st=window.__cmfStore.getState();const list=st.annotations.filter(a=>st.selectedIds.includes(a.id));for(const a of list)st.updateAnnotation(a.id,{scale:sizeForAnnotation(st,a),lineWidth:2,anchorSize:7,boxStrokeWidth:2});return list.length;}
quick.onclick=adjustSelected;window.__cmfStore.subscribe(refreshQuick);refreshQuick();
let modal=null;
function render(){if(!modal)return;let lists=fields.map(f=>`<section class="cmfx-card"><h3>${f} <span class="cmfx-muted">${data[f].length}</span></h3><div class="cmfx-row"><input data-add-input="${f}" placeholder="添加${f}"><button data-add="${f}">添加</button></div><div class="cmfx-list">${data[f].map((v,i)=>`<div class="cmfx-row"><input data-term="${f}" data-index="${i}" value="${esc(v)}" title="修改后失焦保存"><button data-apply-term="${f}" data-index="${i}" title="应用到选中标注">应用</button><button data-delete="${f}" data-index="${i}" aria-label="删除${esc(v)}">×</button></div>`).join('')}</div></section>`).join('');
modal.innerHTML=`<div id="cmfx-panel" role="dialog" aria-modal="true" aria-label="CMF 数据管理"><header><h2>CMF 数据管理</h2><button data-close>关闭</button></header><main><div class="cmfx-actions"><button data-adjust>调整选中标注大小</button><button data-copy>复制 AI 提取指令</button><button data-txt>导入 TXT 词条</button><button data-backup>导出词条备份</button><button data-restore>导入词条备份</button><input type="file" id="cmfx-file" accept=".txt,text/plain" hidden><input type="file" id="cmfx-json" accept=".json,application/json" hidden></div><input id="cmfx-search" placeholder="搜索词条或组件" style="width:100%;margin-bottom:8px"><div id="cmfx-note" aria-live="polite"></div><div id="cmfx-import"></div><div class="cmfx-columns">${lists}</div><h3>组件 <span class="cmfx-muted">${data.组件.length}</span></h3><p class="cmfx-muted">把常用部件、材质、颜色和工艺组合保存。先在画布选中一条标注，再点“应用”。</p><div class="cmfx-component"><input id="cmfx-name" placeholder="组件名称">${fields.map(f=>`<input id="cmfx-${f}" list="cmfx-list-${f}" placeholder="${f}"><datalist id="cmfx-list-${f}">${data[f].map(v=>`<option value="${esc(v)}">`).join('')}</datalist>`).join('')}</div><p><button class="primary" data-component>保存组件</button></p><div>${data.组件.map((c,i)=>`<div class="cmfx-row"><strong>${esc(c.name)}</strong><span class="cmfx-muted">${fields.map(f=>esc(c[f]||'—')).join(' / ')}</span><button data-apply="${i}">应用到选中标注</button><button data-remove-component="${i}">删除</button></div>`).join('')||'<span class="cmfx-muted">暂无组件</span>'}</div><p class="cmfx-muted">词条和组件保存在当前浏览器。建议定期导出词条备份，清除浏览器数据或更换电脑前请先备份。</p></main></div>`;
}
function setRow(state, ann, field, value){if(field==='部件'){state.updateAnnotation(ann.id,{cmf:{...ann.cmf,name:value}});return true;}const rows=window.__cmfRows(ann.cmf); if(!Array.isArray(rows))return false;const row=rows.find(r=>(r.label||r.name||'').includes(field)||(field==='颜色'&&/color/i.test(r.key||''))||(field==='材质'&&/material/i.test(r.key||''))||(field==='工艺'&&/process/i.test(r.key||''))); if(!row)return false;state.patchAnnRow(ann.id,row.key,{value});return true;}
function apply(i){const state=window.__cmfStore?.getState();const a=state?.annotations.find(x=>state.selectedIds.includes(x.id));if(!a){notify('请先关闭词条库，在画布上选中一条标注。');return;}const c=data.组件[i];let missing=[];for(const f of fields)if(c[f]&&!setRow(state,a,f,c[f]))missing.push(f);notify(missing.length?'部分字段未找到：'+missing.join('、'):'已应用组件：'+c.name);}
function download(dataBlob,name){const a=document.createElement('a');a.href=URL.createObjectURL(dataBlob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000);}
 
openBtn.onclick=()=>{if(modal)return;modal=el('div',{id:'cmfx-back'});document.body.append(modal);render();};
document.addEventListener('click',async e=>{if(!modal||!modal.contains(e.target))return;const b=e.target.closest('button');if(!b)return;
if(b.hasAttribute('data-close')){modal.remove();modal=null;return;}
if(b.dataset.add){const f=b.dataset.add, input=modal.querySelector(`[data-add-input="${f}"]`),v=input.value.trim();if(!v)return;if(data[f].includes(v)){notify('该词条已存在');return;}data[f].push(v);save();render();notify('已添加 '+v);return;}
if(b.dataset.applyTerm){const st=window.__cmfStore?.getState(),a=st?.annotations.find(x=>st.selectedIds.includes(x.id));if(!a){notify('请先关闭词条库，在画布上选中一条标注。');return;}const f=b.dataset.applyTerm,v=data[f][+b.dataset.index];if(setRow(st,a,f,v))notify('已应用 '+v);else notify('未找到对应字段，请检查标注栏设置。');return;}
if(b.dataset.delete){data[b.dataset.delete].splice(+b.dataset.index,1);save();render();return;}
if(b.hasAttribute('data-adjust')){const count=adjustSelected();if(!count){notify('请先关闭词条库，在画布上选中需要调整的标注。');return;}notify(`已调整 ${count} 条标注的大小和线条`);return;}
if(b.hasAttribute('data-copy')){try{await navigator.clipboard.writeText(prompt);notify('提取指令已复制，可粘贴到 AI 工具。');}catch{notify('复制失败，请允许浏览器使用剪贴板。');}return;}
if(b.hasAttribute('data-txt')){modal.querySelector('#cmfx-file').click();return;}
if(b.hasAttribute('data-restore')){modal.querySelector('#cmfx-json').click();return;}
if(b.hasAttribute('data-backup')){download(new Blob([JSON.stringify({kind:'cmf-terms',version:1,data},null,2)],{type:'application/json'}),'CMF词条备份.json');notify('词条备份已导出');return;}
if(b.hasAttribute('data-component')){const name=modal.querySelector('#cmfx-name').value.trim();if(!name){notify('请填写组件名称');return;}if(data.组件.some(c=>c.name===name)){notify('组件名称已存在');return;}const c={name};for(const f of fields)c[f]=modal.querySelector('#cmfx-'+f).value.trim();data.组件.push(c);save();render();notify('组件已保存');return;}
if(b.dataset.apply!==undefined){apply(+b.dataset.apply);return;}
if(b.dataset.removeComponent!==undefined){data.组件.splice(+b.dataset.removeComponent,1);save();render();return;}
if(b.hasAttribute('data-import-selected')){const boxes=modal.querySelectorAll('#cmfx-import input[type=checkbox]:checked');let count=0;boxes.forEach(x=>{if(!data[x.dataset.group].includes(x.value)){data[x.dataset.group].push(x.value);count++;}});save();render();notify(`已导入 ${count} 个词条`);return;}
if(b.hasAttribute('data-select-all')){modal.querySelectorAll('#cmfx-import input:not(:disabled)').forEach(x=>x.checked=true);return;}
if(b.hasAttribute('data-cancel-import')){modal.querySelector('#cmfx-import').innerHTML='';return;}
});
document.addEventListener('input',e=>{if(e.target.id!=='cmfx-search'||!modal)return;const q=e.target.value.trim().toLowerCase();modal.querySelectorAll('[data-term]').forEach(input=>{input.parentElement.style.display=!q||input.value.toLowerCase().includes(q)?'':'none';});modal.querySelectorAll('[data-apply]').forEach(button=>{const row=button.parentElement;row.style.display=!q||row.textContent.toLowerCase().includes(q)?'':'none';});});
document.addEventListener('change',async e=>{if(!modal||!modal.contains(e.target))return;const t=e.target;
if(t.dataset.term){const f=t.dataset.term,i=+t.dataset.index,v=t.value.trim();if(!v||data[f].some((x,j)=>x===v&&j!==i)){render();notify('名称为空或已存在');return;}const old=data[f][i];data[f][i]=v;for(const c of data.组件)if(c[f]===old)c[f]=v;save();render();notify('词条已更新');return;}
if(t.id==='cmfx-file'&&t.files[0]){const entries=parseTxt(await t.files[0].text());const wrap=modal.querySelector('#cmfx-import');wrap.innerHTML=`<section class="cmfx-card"><h3>导入预览</h3><p>共 ${entries.length} 条，已存在的词条自动跳过。</p>${entries.map(x=>`<label class="cmfx-result" style="display:inline-block"><input type="checkbox" data-group="${x.group}" value="${esc(x.name)}" ${x.exists?'disabled':'checked'}> ${x.group} · ${esc(x.name)} ${x.exists?'（已存在）':''}</label>`).join('')}<div class="cmfx-actions"><button data-select-all>全选</button><button data-cancel-import>取消</button><button class="primary" data-import-selected>导入已选条目</button></div></section>`;notify(entries.length?'请勾选需要导入的词条':'未识别到词条，请检查 TXT 格式。');t.value='';return;}
if(t.id==='cmfx-json'&&t.files[0]){try{const obj=JSON.parse(await t.files[0].text());if(obj.kind!=='cmf-terms'||!obj.data)throw Error();if(!confirm('导入将替换当前词条库和组件，建议先导出备份。继续吗？'))return;for(const f of [...fields,'组件'])if(!Array.isArray(obj.data[f]))throw Error();data=obj.data;save();render();notify('词条备份已导入');}catch{notify('备份格式不正确，未导入。');}t.value='';}
});
})();
