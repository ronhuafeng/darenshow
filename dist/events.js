function act(a,node){
 const [x,y,z]=a.split(':'),i=+y,k=+z,t=task(),v=P.tasks[i];
 if(x==='w')return workAction(...a.split(':').slice(1));
 if(x==='f')return filmAction(...a.split(':').slice(1));
 if(x==='c')return collabAction(...a.split(':').slice(1));
 switch(x){
 case 'dy':return dyAction(y,z);
 case 'menu':menu=!menu;autoOpen=false;return render();
 case 'veil':menu=autoOpen=false;return render();
 case 'toggleai':
 if(page==='film'&&!autoOpen){if(reelTimer)paintSample();agent()}
 if(fullWork()||matchMedia('(max-width:1150px)').matches){if(autoOpen){autoOpen=false;el('#frame').classList.remove('autoOpen')}else openAgent()}
 else{off=!off;el('#frame').classList.toggle('hideagent',off)}
 return;
 case 'go':return go(y);
 case 'close':return closeLayer();
 case 'new':return projectEditor(false);
 case 'modify':return projectEditor(true);
 case 'projects':return projectSwitch();
 case 'switch':return switchTo(i);
 case 'sample':el('#briefbox').value='鲁源村春日亲子游，曲阜亲子家庭，预算 1.2 万元，想拍老师和孩子互动的迎宾礼和带娃路线攻略。';return extract();
 case 'extract':return extract();
 case 'task':return go('match',i);
 case 'edit':return taskEditor(i);
 case 'newtask':return taskEditor();
 case 'term':return termView(y);
 case 'case':{
 const c=cases.find(v=>v[0]===y);closeLayer();return taskEditor(-1,{...presets[0],title:c[2],place:c[3],must:by[c[7]][6],no:by[c[7]][7],codes:c.slice(5,9),verify:c[9]})}
 case 'deletetask':return changeConfirm('删除任务','同时移出本题入选者，其他任务保持不变。','del:'+i,'移除任务');
 case 'del':commit('移除拍摄任务',()=>{P.tasks.splice(i,1);P.asks=P.asks.filter(a=>a.uid!==v.uid);idx=0;resetView()});return;
 case 'filter':
 if(y){filter=y;refreshCards();return}
 return overlay('筛选候选',`<form id="filters">${field('昵称、关键词或城市','q',query,'search','') }${pick('入围进度','st',[['all','全部候选'],['ok','可入围'],['selected','已选'],['need','待补证'],['other','已拦截']],filter)}${field('单条最高价（元）','ceiling',ceiling||'','number','min="1"') }${field('最低粉丝量（万）','fans',minfans||'','number','min="0" step="0.1"')}</form>`,btn('clear','清除条件')+submit('filters','应用筛选'),'compact');
 case 'clear':case 'clearref':resetView();ceiling=0;minfans=0;closeLayer();return render();
 case 'detail':return showDetail(i);
 case 'viewseat':idx=i;resetView();render();return showDetail(k);
 case 'work':return showDetail(i,k);
 case 'pair':if(pair.includes(i))pair=pair.filter(x=>x!==i);else if(pair.length>=3)return say('最多选择三人进行对比。');else pair.push(i);return refreshCards();
 case 'unpair':pair=[];return refreshCards();
 case 'compare':return comparison();
 case 'pick':return chooseRole(i);
 case 'assign':return assign(i,z);
 case 'remove':return assign(null,t.lead===i?'lead':'alt');
 case 'swap':return assign(v.alt,'lead',v);
 case 'lock':
 if(!editable()||v.lead===null)return say('在草稿中选定主推后可锁定。');
 return commit(v.locked?'已解除锁定':'已锁定本题主推和备选',()=>v.locked=!v.locked);
 case 'exclude':case 'ask':case 'decline':case 'call':case 'pitch':case 'snap':case 'result':
 if(!editable()&&['exclude','ask','decline','pitch','call'].includes(x))return say('请先退回草稿。');
 return freeform(x,i);
 case 'verify':return verify(i);
 case 'resolve':idx=P.tasks.findIndex(t=>t.uid===i);if(idx<0)idx=0;return verify(k);
 case 'include':if(!editable())return say('请先退回草稿');return commit('已恢复本题候选',()=>delete t.excluded[i]);
 case 'client':return client();
 case 'print':return window.print();
 case 'csv':case 'report':return exportRows(x==='report');
 case 'submitReview':case 'approve':return reviewSheet();
 case 'backdraft':return changeConfirm('退回选人草稿','当前冻结记录和交付结果将归入旧版本。可以在操作记录中撤销。','return','确认退回');
 case 'return':return commit('已保存旧版，退回选人草稿',()=>{snapshot('历史 · '+time());P.stage='draft';P.frozen={};P.results={}});
 case 'restore':{
 const s=P.versions[i];if(!editable())return say('请先退回草稿以恢复版本。');
 return changeConfirm(s.title,s.tasks.map(t=>t.title+' · '+nm(t.lead)).join('，')+'。将恢复该版本的任务、预算及项目设定，现有锁定也会替换。','load:'+i,'恢复为草稿')}
 case 'load':return commit('已恢复方案版本',()=>{let b=clone(P.versions[i]);Object.assign(P,b.config);P.tasks=b.tasks;P.budget=b.budget;P.review=b.review;P.risks=b.risks;P.asks=b.asks;P.pitches=b.pitches;idx=0;chat=[];resetView()});
 case 'deliver':return deliver(i);
 case 'complete':
 if(!P.tasks.every(t=>P.results[t.uid]?.ok==='通过'))return say('所有成片通过动作验收后才能结案。');
 return commit('项目已结案，意见记入复盘。',()=>P.stage='done');
 case 'adopt':{
 const p=P.pitches[i];return taskEditor(-1,{...presets[p.preset],title:p.title,must:p.copy},i)}
 case 'recover':return commit('已恢复待审',()=>P.pitches[i].state='');
 case 'copycall':{
 let c=P.calls[i],s=[c.title,c.text,'单条预算 '+money(c.max),'截止日期 '+c.due].join('\n');
 return navigator.clipboard?.writeText(s).then(()=>say('邀约草稿已复制'),()=>overlay('邀约草稿',area('请复制文本','copy',s,6)))||overlay('邀约草稿',area('请复制文本','copy',s,6))}
 case 'reference':return reference();
 case 'ref':return visualSearch(i);
 case 'similar':if(page!=='library'&&!talent[i].skills.includes(task().codes[2]))page='library';return visualSearch(talent[i].works[k][0]);
 case 'tab':tab=y;return render();
 case 'trace':return trace();
 case 'cmd':return chatCommand(node.textContent);
 case 'previewcheap':openAgent();return suggest(P.budget,true,false,true);
 case 'plan':openAgent();return suggest(P.budget,false,false,true);
 case 'apply':return applyPlan();
 case 'cancelplan':pending=null;return reply('方案已放弃，原名单保持不变。');
 case 'needs':go('match');filter='need';return refreshCards();
 case 'history':return historyView();
 case 'undo':return undo();
 case 'settings':return permissions();
 case 'policy':return commit(y==='auto'?'允许在预算内调整未锁定的草稿。':'已改为修改前询问。',()=>{P.policy=y;work().level=y==='auto'?3:2});
 case 'nextreview':go('roster');if(!checkGates().length&&['draft','review'].includes(P.stage))reviewSheet();return;
 case 'reset':return changeConfirm('重置示例项目','仅替换鲁源村初始示例。你新建的其他项目会保留。','resetok');
 case 'resetok':for(const k of dyStore.keys())if(JSON.parse(k)[0]===state.projects[0].id)dyStore.delete(k);state.projects[0]=demo();return switchTo(0)
 }
}
function snapshot(title){
 const {city,title:name,goal,date,people,brief}=P;
 P.versions.unshift(clone({title,config:{city,title:name,goal,date,people,brief},budget:P.budget,tasks:P.tasks,asks:P.asks,review:P.review,risks:P.risks,pitches:P.pitches,results:P.results,frozen:P.frozen}));P.versions=P.versions.slice(0,20)
}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-a],.shade');if(b&&!b.disabled)act(b.dataset.a,b)});
document.addEventListener('input',e=>{
 let s=e.target;studioInput(s);
 if(s.form?.id==='dyproof')return dyLive(Object.fromEntries(new FormData(s.form)),dyPool()[+s.form.dataset.index]);
 if(s.id==='query'){query=s.value.trim();refreshCards()}
 if(s.id==='libquery')paintLib();if(s.id==='lex')paintTerms()
});
document.addEventListener('change',e=>{
 const f=e.target;
 if(f.id==='creatorPick')return creatorForm(+f.value);
 if(f.id?.startsWith('wx'))return workChange(f);
 if(f.id==='dyfile')return dyFile(f);
 if(f.form?.id==='dyread'&&f.name==='src'){el('#dyhint').textContent=dySourceTip(f.value);return}
 if(f.form?.id==='dymap')return dyPreview(Object.fromEntries(new FormData(f.form)));
 if(f.id==='sort'){sort=f.value;sight=[];refreshCards()}
 if(f.id==='refinput'&&f.files[0])visualSearch(f.files[0]);
 if(f.dataset.gate&&editable()){const [i,j]=f.dataset.gate.split(':');let t=P.tasks[i];
 if(t.locked){f.checked=!f.checked;return say('先解锁此任务。')}
 commit('已更新内容点三性确认',()=>{t.checks[j]=f.checked;if(!f.checked)t.lead=t.alt=null})}
 if(f.name==='ex'&&+f.value>=0)taskEditor(-1,presets[+f.value]);
 if(f.name==='A'&&f.form.id==='taskform'){f.form.elements.no.value=by[f.value][7];f.form.elements.must.value=by[f.value][6]}
 if(f.name==='kind'){f.form.elements.role.value=f.value==='搜索'?'攻略Vlog':'创意类'}
});
document.addEventListener('submit',e=>{
 e.preventDefault();const f=e.target,fd=new FormData(f),d=Object.fromEntries(fd),id=+f.dataset.id,t=task();
 for(let [k,v] of Object.entries(d)){if(typeof v==='string'&&!v.trim()&&f.elements[k]?.required)return say('请填写实际内容。')}
 if(f.id.startsWith('ws'))return workSubmit(f,d);
 if(f.id.startsWith('fs'))return filmSubmit(f,d);
 if(f.id.startsWith('cs'))return collabSubmit(f,d);
 if(['dyread','dymap','dyproof','dywithdraw'].includes(f.id))return dyForm(f,d);
 if(f.id==='talkbox'){f.reset();return chatCommand(d.say)}
 if(f.id==='filters'){query=d.q.trim();filter=d.st;ceiling=+d.ceiling;minfans=+d.fans;closeLayer();return render()}
 if(f.id==='project'){
 let edit=f.dataset.edit==='true',ids=fd.getAll('preset').map(Number);delete d.preset;d.budget=+d.budget;
 if(edit)return commit('项目简报已更新',()=>{if(['city','goal','date','people','title','brief'].some(k=>d[k]!==P[k])){P.tasks.forEach(t=>{t.checks=[false,false,false];t.lead=t.alt=null;t.locked=false;t.version++});P.asks=[];P.review={};P.risks={}}Object.assign(P,d)});
 let p=Object.assign(project(d.title,ids.length?ids:[0],+d.budget),d);
 p.tasks.forEach(t=>t.checks=[false,false,false]);
 if(!ids.length)Object.assign(p.tasks[0],{title:'待定义的素材任务',place:p.city,must:p.brief,no:'请按本次需求定义反例。',verify:'核对体验项目、时间及拍摄许可。',provisional:true});
 p.log.push({who:'Feng',what:'新建项目，需确认任务与能力编码。',time:time()});state.projects.push(p);switchTo(state.projects.length-1);go('brief');return
 }
 if(f.id==='taskform'){
 const {i,pitch,initial}=editorData;
 const nt={title:d.title,place:d.place,must:d.must,no:d.no,verify:d.verify,kind:d.kind,role:d.role,codes:[d.P,d.M,d.A,d.S],checks:[false,false,false],provisional:false};
 if((d.kind==='搜索')!==['城市KOC','攻略Vlog'].includes(d.role))return say('搜索用攻略或城市 KOC，种草用创意或碎片。');
 commit('已保存新任务版本，请确认三性。',()=>{
  if(i>=0){let a=P.tasks[i];Object.assign(a,nt,{version:a.version+1,lead:null,alt:null,excluded:{}});P.asks=P.asks.filter(x=>x.uid!==a.uid)}
  else{P.tasks.push(Object.assign(pickTask(0,++P.serial),nt));if(pitch>=0)P.pitches[pitch].state='已采纳'}
  P.tasks.sort((a,b)=>Number(a.kind==='搜索')-Number(b.kind==='搜索'));page='brief';idx=0;resetView()
 });return
 }
 if(f.id==='reviewform'){
 if(checkGates().length)return say('请先修复名单中的问题。');
 const first=editable();return commit(first?'内审草稿已锁定，等待负责人确认。':'已确认模拟方案，冻结粉丝量。',()=>{
 P.stage=first?'review':'approved';if(!first)P.tasks.forEach(t=>P.frozen[t.uid]=Math.round(talent[t.lead].fans*10000))
 })
 }
 if(f.id==='verify'){
 if(d.source2&&d.source.trim()===d.source2.trim())return say('两件原作不能重复。');
 return commit('已记录人工复核，重新判断资格。',()=>{
 if(f.dataset.right==='true')P.risks[id]=d;
 else {delete work().blocks[ekey(t,id)];P.review[ekey(t,id)]={note:d.note,proof:d.source+' / '+d.source2,user:d.user}}
 P.asks=P.asks.filter(a=>a.id!==id||a.uid!==t.uid);filter='all'
 })
 }
 if(f.id==='generic'){
 const i=+f.dataset.arg;
 switch(f.dataset.kind){
 case 'ask':return commit('已添加补证项',()=>P.asks.push({label:d.note,id:i,uid:t.uid}));
 case 'exclude':return commit('已按任务排除，其他任务不受影响。',()=>{t.excluded[i]=d.note;for(const a of ['lead','alt'])if(t[a]===i)t[a]=null});
 case 'call':return commit('已保存征集草稿。',()=>{P.calls.unshift(d);page='ideas'});
 case 'decline':return commit('已保留退回原因。',()=>Object.assign(P.pitches[i],{state:'已退回',feedback:d.note}));
 case 'pitch':return commit('提案已录入',()=>P.pitches.unshift({...d,img:[0,20,6,1,4,10,7,23,11,11,7,9][+d.preset]}));
 case 'result':if(![d.full,d.org,d.paid].some(dyNum))return say('请填入至少一项已核实的播放量。');
 if(dyNum(d.full)&&[d.org,d.paid].some(x=>dyNum(x)&&+x>+d.full))return say('分项超过总播放，请确认相同统计日期和范围。');
 if(d.date<P.date)return say('统计日期不能早于计划首发日。');return commit('已保存成片验收记录',()=>{P.results[P.tasks[i].uid]=d;if(P.stage==='done')P.stage='approved'});
 case 'snap':return commit('方案已保存为独立版本。',()=>snapshot(d.title))
 }
 }
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if(drawer)closeLayer();else{menu=autoOpen=false;el('#frame').classList.remove('menu','autoOpen')}return}
 if(drawer&&e.key==='Tab'){const xs=els('#layer button:not([disabled]),#layer input,#layer textarea,#layer select');if(!xs.length)return;const start=xs[0],last=xs.at(-1);if(e.shiftKey&&document.activeElement===start){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();start.focus()}}
 if(e.target.name==='say'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();e.target.form.requestSubmit()}
 if(drawer)return;
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openAgent();el('#talkbox textarea')?.focus()}
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&!['INPUT','TEXTAREA'].includes(e.target.tagName)){e.preventDefault();undo()}
});
let ceiling=0,minfans=0;
render();

