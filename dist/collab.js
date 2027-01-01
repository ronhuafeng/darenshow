let memSearch='';
function memories(){
 return state.projects.flatMap(p=>[
 ...(p.studio?.notes||[]).map(x=>({...x,project:p.title})),
 ...p.tasks.filter(t=>p.results[t.uid]).map(t=>({kind:'交付复盘',title:nm(t.lead)+' · '+t.title,body:p.results[t.uid].ok+' · '+p.results[t.uid].note,id:t.lead,code:t.codes[2],project:p.title,at:p.results[t.uid].date})),
 ...Object.entries(p.review).map(([k,r])=>({kind:'原作证据',title:nm(+k.split('_').at(-1))+' · 原作复核',body:r.note,project:p.title,at:'人工核验',id:+k.split('_').at(-1)}))
 ])
}
const memNames=['全部','视频复核','原作证据','客户反馈','商务进展','交付复盘','项目经验'];
function memoryRows(){
 const list=memories().map((x,i)=>({...x,i})).filter(x=>(memTab==='全部'||memTab===x.kind)&&[x.project,x.title,x.body,x.code,x.code?term(x.code):''].join(' ').includes(memSearch));
 return list.map(x=>`<article class="block"><div class="apart"><div class="row">${badge(x.kind)}<b>${esc(x.title)}</b></div><small>${esc(x.project)} · ${esc(x.at)}</small></div><p>${esc(x.body)}</p><div class="actions">${x.code?btn('term:'+x.code,term(x.code),'Layers','text'):''}${x.id!=null&&talent[x.id]?btn('c:profile:'+x.id,'本项目档案','UserRound','text'):''}${btn('c:reuse:'+x.i,'复用到新简报','FileText','tint')}</div></article>`).join('')||empty('暂无匹配的项目记录。复核视频、处理反馈或提交验收后会在这里出现。',btn('c:note','记录第一条经验','Plus','primary'))
}
function memory(){
 return heading('组织记忆','汇总本浏览器内的项目经验。复用前请核对场景、权限和时效。',btn('c:note','添加经验','Plus','primary'))+
 `<div class="taskTabs">${memNames.map((x,i)=>btn('c:mt:'+i,x,'',memTab===x?'sel':'')).join('')}</div>
 <div class="tools"><div class="row searchcell">${ico('Search')}<input id="memQ" value="${esc(memSearch)}" placeholder="查项目、达人、能力或反馈"></div></div><div class="pile" id="memRows">${memoryRows()}</div>`
}
function reversePitch(id){
 const c=talent[id],i=presets.findIndex(p=>c.skills.includes(p.codes[2])),q=P.tasks.find(t=>c.skills.includes(t.codes[2]));
 overlay('从达人能力反推创意',`${acct(id,44)}<div class="notice">${esc(c.reason)}<br>参考原作 · ${c.works[0][1]} ${c.works[0][2]}</div><form id="csReverse" data-id="${id}">${field('创意标题','title',(q?.place||P.city)+' · '+(q?.title||presets[i]?.title||c.cat))+
 pick('参考模板','preset',presets.map((x,k)=>[k,x.title]),Math.max(0,i))+
 area('拍法草案 · 人工确认后再立项','copy','以「'+c.works[0][1]+'」里的动作开场。'+(q?.must||presets[i]?.must||c.reason)+' 最后让观众看到前后变化。',4)}</form>`,btn('close','取消')+submit('csReverse','存入创意征集'))
}
function collabAction(a,y,z,h){
 const id=+y,k=+z,d=work(),t=P.tasks[id],c=talent[id],x=d.forms[id];
 switch(a){
 case 'roles':return roleChooser();
 case 'level':return commit('授权已切换为 L'+id+' · '+levelNames[id-1],()=>{d.level=id;P.policy=id>=3?'auto':'ask'});
 case 'profile':return profile(id,z==null?idx:k,+h||0);
 case 'detail':idx=k;return showDetail(id);
 case 'join':return commit('线索已登记，待补证。',()=>{if(!inPool(id))d.joined.push(id)});
 case 'diagnose':return diagnose();
 case 'refresh':return refreshDiagnosis();
 case 'briefcheck':el('#extractmsg').innerHTML=diagnosis(el('#briefbox').value);return;
 case 'keepbrief':{const v=el('#diagText').value.trim();if(v)return commit('已保存需求原文。',()=>wMemo('项目经验','需求简报',v));return say('请先输入需求。')}
 case 'generate':{const v=el('#diagText').value.trim();if(!v)return say('请先输入需求。');projectEditor(false);el('#briefbox').value=v;return extract()}
 case 'plans':return plans(id||0,k||P.budget,h?+h:null);
 case 'apply':{
 const b=strategy(id,k,h?+h:null).best;if(!b||!editable())return say('条件已变，请重新试算。');
 return commit('已应用'+strategies[id][0]+'组合，原方案已存档。',()=>{snapshot('调整前 · '+time());P.budget=k;P.tasks.forEach((v,i)=>{if(!v.locked){v.lead=b.ids[i];v.alt=b.alts[i]}});page='roster'})}
 case 'crm':crmTab=['全部',...salesStages][id];return render();
 case 'choose':return overlay('选择跟进达人',talent.filter(c=>inPool(c.id)).map(c=>`<button class="choice" data-a="c:deal:${c.id}">${acct(c.id,34)}</button>`).join(''));
 case 'deal':return deal(id);
 case 'message':return messageDraft(id);
 case 'creator':return creatorForm(y==null?3:id,z==null?-1:k);
 case 'fill':{
 const f=el('#csForm'),c=talent[+f.elements.person.value];
 const vals={one:'DEMO-A · '+c.works[0][2],two:'DEMO-B · 00:11–00:40',note:c.works[0][3],rights:'示例 · 仅限本项目首发 30 天',report:'报告 DEMO-2027',idea:'让第一次来的游客亲自示范一个关键步骤'};
 for(const [key,v] of Object.entries(vals))f.elements[key].value=v;
 return}
 case 'forms':return formsView();
 case 'approve':
 if(!x.two||x.one.trim()===x.two.trim())return say('还缺第二件独立作品。');
 return changeConfirm('核实自荐资料','请确认身份、两件独立原作、报价与授权说明均已核实。确认后进入自荐来源，仍需判断任务能力。','c:approveok:'+id,'确认核实');
 case 'approveok':return commit('自荐资料已核实。',()=>{x.state='已核实';if(!inPool(x.id))d.joined.push(x.id);if(x.idea)P.pitches.unshift({author:nm(x.id),price:x.price,date:x.date,preset:Math.max(0,presets.findIndex(p=>talent[x.id].skills.includes(p.codes[2]))),title:x.idea,copy:x.note,img:talent[x.id].works[0][0]})});
 case 'reject':return overlay('要求补交',`<form id="csReject" data-id="${id}">${area('待补材料','reason',x.two?'请补充授权范围证明。':'请补交第二件独立原作及关键时间。')}</form>`,submit('csReject','记录补交要求'),'compact');
 case 'client':return clientReview();
 case 'response':return overlay('客户反馈',`<h3>${esc(t.title)}　·　${nm(t.lead)}</h3><form id="csFeedback" data-id="${id}">${pick('建议','verdict',['认可','换人','调整拍法'],['认可','换人','调整拍法'][k])+area('具体意见','note',k===0?'认可本条人选与拍法。':'',4)}</form>`,btn('c:client','返回')+submit('csFeedback','提交本地反馈'),'compact');
 case 'inbox':return inbox();
 case 'resolved':return commit('该条意见已处理。',()=>d.comments[id].resolved=true);
 case 'note':return overlay('新增项目经验',`<form id="csNote">${field('经验标题','title','')+pick('关联任务','task',P.tasks.map((t,i)=>[i,t.title]),idx)+area('适用场景、证据和例外','body','',5)}</form>`,submit('csNote','保存经验'),'compact');
 case 'mt':memTab=memNames[id];return render();
 case 'reuse':{const m=memories()[id];return diagnose(P.brief+'\n参考经验（需重新核验）　'+m.body)}
 case 'reverse':return reversePitch(id)
 }
}
function collabSubmit(f,d){
 const id=+f.dataset.id,s=work(),t=P.tasks[id],a=s.deals[id];
 switch(f.id){
 case 'csPlan':return plans(+f.dataset.k,+d.cap,f.dataset.omit?+f.dataset.omit:null);
 case 'csMsg':return commit('已保存邀约草稿，未发送。',()=>{s.deals[id]={id,stage:'待联系',...a,message:d.body}});
 case 'csDeal':{
 if(!editable()&&(d.stage==='已婉拒'||d.apply))return say('请先退回草稿。');
 const quote=d.apply?+d.proposal:a?.quote||talent[id].fee;
 return commit('已登记商务进展，当前计价 '+money(quote)+'。',()=>{
 s.deals[id]={...a,...d,id,quote,history:[{...d,quote:+d.proposal,at:stamp()},...(a?.history||[])]};wMemo('商务进展',nm(id)+' · '+d.stage,d.note+' · 本轮报价 '+money(d.proposal),id)})}
 case 'csForm':{
 if(!d.one.trim()||d.two&&d.one.trim()===d.two.trim())return say('两件原作不能重复。');
 const v={...d,id:+d.person,at:stamp(),state:'待审核'},old=+f.dataset.old;
 commit('已交给本机项目负责人审核。',()=>{if(old>=0)s.forms[old]=v;else s.forms.unshift(v)},'模拟达人');
 return overlay('已提交审核','<div class="notice">资料已存入当前项目，尚未对外发送。</div>',btn('close','完成')+btn('c:forms','切回负责人审核','Arrow','primary'),'compact')}
 case 'csReject':return commit('已记录补交要求。',()=>Object.assign(s.forms[id],{state:'待补交',reason:d.reason}));
 case 'csFeedback':{
 const v={...d,key:ekey(t,t.lead),title:t.title,id:t.lead,v:t.version,at:stamp()};
 commit('已保存反馈，当前名单保持不变。',()=>{s.comments.unshift(v);wMemo('客户反馈',nm(t.lead)+' · '+d.verdict,d.note,t.lead,t.codes[2])},'模拟客户');
 return clientReview()}
 case 'csNote':return commit('新增项目经验。',()=>{wMemo('项目经验',d.title,d.body,null,P.tasks[+d.task].codes[2]);memSearch='';memTab='全部'});
 case 'csReverse':return commit('已提交创意草案，待内部采纳。',()=>{P.pitches.unshift({...d,author:nm(id),price:fee(id),date:P.date,img:talent[id].works[0][0]});page='ideas'})
 }
}
function studioInput(f){
 if(f.id==='memQ'){memSearch=f.value;el('#memRows').innerHTML=memoryRows()}
 if(f.id==='diagText')refreshDiagnosis();
 if(f.form?.id==='wsHunt'&&['index','goal'].includes(f.name)){
 const e=f.form.elements;
 if(f.name==='index')e.goal.value=huntTarget(f.value).must;
 else{
  const v=e.goal.value,a=detectCode(v);
  if(a&&huntTarget(e.index.value).codes[2]!==a)e.index.value=searchIndex(a,idx);
  const city=v.match(/曲阜|济宁|济南|青岛|临沂|南京|泰安|烟台|上海|北京|深圳|广州|杭州/g);
  const price=v.replace(/[,，](?=\d{3})/g,'').match(/(?:单条|报价|不超|以内|上限|费用|预算|最多|限价)[^\d]{0,5}(\d+(?:\.\d+)?)\s*(万|千|k)?/i),count=v.match(/(\d+)\s*[位人个]/);
  if(city)e.city.value=[...new Set(city)].join('，');
  if(price)e.max.value=Math.round(+price[1]*(price[2]==='万'?10000:price[2]?1000:1));
  if(count)e.limit.value=+count[1]
 }
 el('#wxparse').innerHTML=huntCheck(e.goal.value,huntTarget(e.index.value))
 }
}
const readDay=v=>{const r=v.match(/(20\d\d)[年./-](\d{1,2})[月./-](\d{1,2})/);return r?r[1]+'-'+r[2].padStart(2,'0')+'-'+r[3].padStart(2,'0'):''};
function diagnosis(text){
 const a=detectCode(text);
 const req=[['受众',/亲子|家庭|情侣|银发|大学生|年轻人|毕业生|长辈|朋友|小孩|老人|儿童|青年|学生|白领|宝妈/,'谁最有可能为这趟旅行作决定？'],
 ['预算',/(预算|费用|不超|[¥￥]).{0,6}\d/,'单条或总预算是多少？是否含差旅和投流？'],
 ['档期',/20\d\d[./年-]\d{1,2}[./月-]\d{1,2}/,'首发日期和最迟可拍日期是什么时候？'],
 ['可拍动作',/引导|示范|纠正|教|实测|计时|接戏|采访|追问|演示|拍到|对比|讲解|接话/,'希望镜头拍到谁完成什么动作？'],
 ['现场许可',/授权|许可|可拍摄|场地允许|禁拍|肖像/,'场地、人物和二次使用分别有哪些许可？']];
 const misses=req.filter(r=>!r[1].test(text));
 return `<div class="apart"><h3>已识别 ${req.length-misses.length} / ${req.length} 个关键信息</h3>${a?badge(term(a)):''}</div><div class="chips">${req.map(([l,r])=>badge((r.test(text)?'✓ ':'待补 · ')+l,r.test(text)?'':'amber')).join('')}</div>
 ${misses.length?'<h3>建议向客户确认</h3>'+misses.map(([l,r,q])=>'<p>'+q+'</p>').join(''):'<p>已提及以上信息，仍须逐项核实。</p>'}
 <div class="notice">按本地关键词诊断。${a?'可参考「'+esc(presets.find(x=>x.codes[2]===a)?.title||term(a))+'」的动作定义。':'请从内容点定义拍摄任务。'}原项目保持不变。</div>`
}
function refreshDiagnosis(){el('#diagResult').innerHTML=diagnosis(el('#diagText').value)}
function diagnose(value=P.brief){
 overlay('需求诊断',`<div class="apart"><b>客户原始需求</b>${selectFile('wxdiag','.txt,.md,text/plain','导入简报')}</div><textarea rows="6" id="diagText" aria-label="客户原始需求">${esc(value)}</textarea><div id="diagResult" class="pile">${diagnosis(value)}</div>`,btn('c:refresh','重新诊断','ScanSearch')+btn('c:keepbrief','存为记忆','Bookmark')+btn('c:generate','生成新项目草稿','Sparkles','primary'))
}
function profile(id,i=idx,tab=0){
 const t=P.tasks[i]||task(),c=talent[id],d=work(),a=d.deals[id],r=ev(t,id),x=d.proofs.filter(x=>x.id===id);
 const history=state.projects.flatMap(p=>p.tasks.filter(q=>q.lead===id&&p.results[q.uid]).map(q=>({project:p.title,a:p.results[q.uid],title:q.title})));
 const forms=d.forms.filter(f=>f.id===id);
 const panes=[
 `<div class="facts"><span><small>合作报价</small><b>${money(fee(id))}</b></span><span><small>近 15 条均播</small><b>${c.views}万</b></span><span><small>山东受众</small><b>${c.local}%</b></span><span><small>合作进度</small><b>${a?.stage||'未接洽'}</b></span></div><div class="chips">${c.skills.map(x=>badge(term(x))).join('')}</div><h3>${esc(t.title)} · ${r.ok?'可入围':esc(r.why)}</h3><div class="notice">${esc(r.reason)}</div><div class="profileScores">${r.dim.map((v,k)=>`<div><div class="apart"><small>${dims[k]}</small><b>${v}</b></div><span class="jMeter"><i style="width:${v}%"></i></span></div>`).join('')}</div>
 <small>示例画像 · 未获取粉丝去重、年龄明细或真实成交数据。六维值仅用于验证流程。</small>`,
 `<div class="two">${c.works.map((w,k)=>`<button class="profileWork" data-a="f:open:${id}:${k}:${i}">${id===12&&k===0?sprite('interview',3):id===0&&k===0?sprite('lesson',3):shot(w[0])}<b>${w[1]} · ${w[2]}</b><small>${w[3]}</small></button>`).join('')}</div><h3>人工复核</h3>${x.map(v=>`<p>${badge(v.state)}　${esc(v.note)}<small>${esc(v.source)} · ${esc(v.range)} · ${v.at}</small></p>`).join('')||'<small>暂无新增片段记录。</small>'}${r.revision?'<p>'+esc(r.revision.note)+' · '+esc(r.revision.proof)+'</p>':''}`,
 `<h3>报价与履约</h3><p>初始参考价 ${money(c.fee)}　·　当前 ${money(fee(id))}</p>${(a?.history||[]).map(x=>`<div class="proofLine">${badge(x.stage)}<div>${money(x.quote)}　·　${esc(x.date)}<p>${esc(x.note)}</p><small>${x.at}</small></div></div>`).join('')||'<small>尚未记录商务沟通。</small>'}<h3>过往验收</h3>${history.map(v=>`<p>${esc(v.project)} · ${esc(v.title)} · ${esc(v.a.ok)}<small>${esc(v.a.note)}</small></p>`).join('')||'<small>暂无验收数据。</small>'}`,
 `<h3>合作风险</h3><div class="${r.ok?'notice':'warn'}">${r.ok?'当前任务通过基础筛选，仍须核对档期和授权凭证。':esc(r.why)}${a?.date>P.date?' 拟拍日期晚于首发日。':''}</div><p>授权记录　${P.risks[id]?esc(P.risks[id].note):'未登记额外授权凭证'}</p><p>来源　${id>=12?'模拟伙伴库':'内部达人库'}</p><h3>自荐资料</h3>${forms.map(v=>`<p>${esc(v.at)} · ${v.state} · ${esc(v.rights)}</p>`).join('')||'<small>暂无自荐。</small>'}${btn('c:forms','检查自荐资料','ListChecks')}`
 ];
 overlay('达人档案',`<div class="apart">${acct(id,52)}${!inPool(id)?badge('伙伴库线索','amber'):chipScore(r)}</div><div class="taskTabs">${['综合画像','作品与证据','合作历史','风险与来源'].map((l,k)=>btn('c:profile:'+id+':'+i+':'+k,l,'',k===tab?'sel':'')).join('')}</div>${panes[tab]}`,
 btn('f:open:'+id+':0:'+i,'视频理解','Film')+btn('c:deal:'+id,'商务跟进','Messages')+btn('c:reverse:'+id,'反向策划','Lightbulb','tint')+(inPool(id)?btn('c:detail:'+id+':'+i,'核验与入围','Check','primary'):btn('c:join:'+id,'登记线索','UserPlus','primary')),'wide')
}
const strategies=[['内容优先','按任务匹配分合计排序'],['触达优先','按历史均播合计排序'],['山东客源优先','按山东受众占比均值排序'],['成本优先','在可行名单中压低总费用']];
const strategy=(k,cap=P.budget,omit=null)=>proposals(cap,k===3,k===1?true:k===2?'local':false,null,omit);
function plans(selected=0,cap=P.budget,omit=null){
 const options=strategies.map((x,k)=>strategy(k,cap,omit)),a=options[selected].best;
 const altId=omit??'';
 overlay('组合推演',`<form id="csPlan" data-k="${selected}" data-omit="${altId}"><div class="apart"><div><small>现有主推费用</small><h2>${money(total())}</h2></div><div class="row"><input type="number" min="1" max="99999999" required name="cap" aria-label="试算预算" value="${cap}"><button>按新预算试算</button></div></div></form>
 ${omit!==null?'<div class="warn">此次推演排除 '+nm(omit)+'，保留其他锁定席位。</div>':''}
 <div class="two">${options.map(({best:b},k)=>`<button class="choice strat ${selected===k?'chosen':''}" data-a="c:plans:${k}:${cap}:${altId}"><div class="apart"><b>${strategies[k][0]}</b><span>${b?money(b.cost):'暂无组合'}</span></div><small>${strategies[k][1]}</small><p>${b?b.ids.map(nm).join(' / '):'请检查预算、锁定和入围资格。'}</p></button>`).join('')}</div>
 ${a?`<div class="notice"><b>主推 ${money(total())} → ${money(a.cost)}</b>　·　项目预算 ${money(P.budget)} → ${money(cap)}<br>近 15 条均播合计 ${a.ids.reduce((s,id)=>s+talent[id].views,0).toFixed(1)} 万　·　平均山东受众 ${(a.ids.reduce((s,id)=>s+talent[id].local,0)/a.ids.length).toFixed(1)}%</div>
 ${P.tasks.map((t,i)=>`<div class="apart sourceRow"><div><b>${esc(t.title)} ${t.locked?' · 已锁定':''}</b><p>${nm(t.lead)} → ${nm(a.ids[i])}</p><small>备选 ${nm(t.alt)} → ${nm(a.alts[i])}</small></div>${money(fee(a.ids[i]))}</div>`).join('')}`:`<div class="warn">${isFinite(options[selected].min)?'当前最低可行费用为 '+money(options[selected].min):'没有满足全部条件的组合。请补足人选或检查席位锁定。'}</div>`}
 <small>主推和备选去重，备选覆盖至少 30% 的任务。缺少受众重叠数据，均播合计不能代表独立触达。四个目标可能得到同一组合。确认后保留旧版。</small>`,btn('close','取消')+(a&&editable()?btn('c:apply:'+selected+':'+cap+':'+altId,'确认应用方案','Check','primary'):btn('go:roster','查看名单','ListChecks','primary')),'wide')
}
const salesStages=['待联系','已邀约','洽谈中','已确认','已婉拒'];
function crm(){
 const d=work(),ids=[...new Set([...P.tasks.flatMap(t=>[t.lead,t.alt]).filter(n=>n!==null),...Object.keys(d.deals).map(Number),...d.forms.filter(x=>x.state==='已核实').map(x=>x.id)])];
 const stage=id=>d.deals[id]?.stage||salesStages[0],items=ids.filter(id=>crmTab==='全部'||stage(id)===crmTab);
 return heading('商务跟进','主推、备选和已建立联系的达人。仅记录模拟沟通，不发送消息。',btn('c:inbox','协作收件箱','Messages')+btn('c:choose','新增跟进','Plus','primary'))+
 `<div class="taskTabs">${['全部',...salesStages].map((s,k)=>btn('c:crm:'+k,s+' <em>'+(k?ids.filter(id=>stage(id)===s).length:ids.length)+'</em>','',s===crmTab?'sel':'')).join('')}</div>
 <div class="paperBox inset">${items.map(id=>{
 const a=d.deals[id],q=P.tasks.find(t=>assigned(id,t)),i=P.tasks.indexOf(q);
 return `<div class="crmLine"><button class="plain" data-a="c:profile:${id}:${Math.max(i,0)}">${acct(id)}</button><div><b>${q?assigned(id,q)+' · '+esc(q.title):'储备人选'}</b><small>${esc(a?.note||'尚无沟通记录')}${a?.follow?' · 下次 '+esc(a.follow):''}</small></div><div><b>${money(fee(id))}</b><small>${esc(a?.date||'待定档')}${a?.date>P.date?' · 晚于首发':''}</small></div>${badge(stage(id),stage(id)==='已婉拒'?'amber':'gray')}<div class="actions">${a?.stage==='已婉拒'?btn('c:plans:0:'+P.budget+':'+id,'找替补','Radar','tint'):btn('c:message:'+id,'拟邀约','PencilLine','text')}${btn('c:deal:'+id,'跟进','Messages')}</div></div>`
 }).join('')||empty('暂无此阶段的人选',btn('c:choose','新增跟进','Plus'))}</div><div class="notice topgap">确认报价后，草稿会按成交价重算。婉拒会阻止此账号再次入围。替补方案需要你确认。</div>`
}
function deal(id){
 const v=work().deals[id];
 overlay('记录商务进展',`${acct(id,46)}<form id="csDeal" data-id="${id}">${pick('阶段','stage',salesStages,v?.stage||salesStages[0])}<div class="two">${field('本轮报价（元）','proposal',v?.proposal||fee(id),'number','min="1" max="9999999" required')+field('可拍日期','date',v?.date||P.date,'date')}</div>
 ${field('下次跟进日期（可选）','follow',v?.follow||'', 'date','')+area('沟通摘要或婉拒原因','note',v?.note||'',3)}<label class="inline"><input name="apply" type="checkbox" ${editable()?'':'disabled'}> 把本轮报价用于方案试算</label><small>当前计价 ${money(fee(id))}。已审核名单须退回草稿后才能改价或记入婉拒。</small></form>`,btn('c:message:'+id,'拟邀约','PencilLine')+submit('csDeal','保存跟进'),'compact')
}
function messageDraft(id){
 const t=P.tasks.find(x=>assigned(id,x))||task(),a=work().deals[id];
 overlay('邀约草稿',`<small>消息保存在当前项目，不对外发送。</small><form id="csMsg" data-id="${id}">${area('给 '+nm(id), 'body',a?.message||nm(id)+'，你好！我们在策划「'+P.title+'」，希望邀请你拍摄「'+t.title+'」。'+t.must+' 计划 '+P.date+' 首发。请确认拍摄档期、合作报价、可用授权及两条同类原作。',7)}</form>`,btn('close','取消')+submit('csMsg','保存草稿'),'compact')
}
function roleChooser(){
 overlay('切换视角',`<small>三种本机预览共用同一个示例项目。不会创建外部账号或发送链接。</small>${[['go:hub','项目负责人','发现、复核、审批与跟进'],['c:creator','达人工作台','提交作品、报价、档期和创意'],['c:client','客户评审','逐人反馈，确认或建议换人']].map(([a,l,s])=>`<button class="choice" data-a="${a}"><b>${l}</b><span>${s}</span></button>`).join('')}`,btn('close','关闭'),'compact')
}
function creatorForm(id=3,original=-1){
 const v=work().forms[original],c=talent[id],t=P.tasks.find(x=>c.skills.includes(x.codes[2]))||task();
 const ask=P.asks.find(x=>x.id===id);
 overlay('达人工作台 · 自荐与补证',`<div class="printhead"><small>达人绣　/　达人视角 · 仅本机模拟</small><h2>${esc(P.title)}</h2><p>${esc(t.must)}</p></div>
 ${v?.reason?'<div class="warn">请补充 '+esc(v.reason)+'</div>':ask?'<div class="notice">补证要求　'+esc(ask.label)+'</div>':''}
 <form id="csForm" data-old="${original}">${wrap('模拟身份 · 切换后重新填写',`<select id="creatorPick" name="person">${opt(talent.map(c=>[c.id,c.name]),id)}</select>`)}
 <div class="two">${field('单条报价（元）','price',v?.price||fee(id),'number','min="1" max="9999999" required')+field('可拍日期','date',v?.date||P.date,'date')}</div>
 ${field('作品 A · 编号或链接及关键时间','one',v?.one||'')+field('作品 B · 可稍后补交','two',v?.two||'','text','')+area('我在作品中做了什么','note',v?.note||'',2)+field('可授权范围和期限','rights',v?.rights||'')+field('补充数据或报告编号（可选）','report',v?.report||'','text','')+field('我的创意（可选）','idea',v?.idea||'','text','')}
 <label class="inline"><input type="checkbox" required> 仅使用演示资料，同意进入本机模拟审核流程。</label></form>`,btn('c:fill','填入示例','FileText')+submit('csForm','提交审核'),'wide')
}
function formsView(){
 overlay('自荐与补证审核',`<small>审核后可按自荐来源搜索。报价需商务确认。入围另需按任务核对动作和授权。</small>${work().forms.map((x,i)=>`<div class="block"><div class="apart">${acct(x.id,38)}${badge(x.state,x.state==='待审核'?'amber':'gray')}</div><p>${esc(x.note)}</p><small>作品 A　${esc(x.one)}<br>作品 B　${esc(x.two||'缺失')}<br>报价 ${money(x.price)}　·　档期 ${esc(x.date)}　·　${esc(x.rights)}<br>数据　${esc(x.report||'待补充')}　·　创意　${esc(x.idea||'未提交')}</small>${x.reason?'<p>'+esc(x.reason)+'</p>':''}
 <div class="actions">${x.state==='待审核'?btn('c:approve:'+i,'核实资料','Check','primary',x.two?'':'disabled')+btn('c:reject:'+i,'要求补交','ListPlus'):x.state==='待补交'?btn('c:creator:'+x.id+':'+i,'模拟达人补交','UserRound'):btn('c:profile:'+x.id,'查看档案','UserRound')+btn('c:deal:'+x.id,'跟进报价','Messages')}</div></div>`).join('')||empty('暂无自荐，切换到达人视角可提交样例。')}`,btn('c:creator','打开达人工作台','UserPlus','primary'))
}
function clientReview(){
 const d=work();
 overlay('客户评审 · 本地预览',`<div class="printhead"><small>达人绣　/　客户视角　·　${['approved','done'].includes(P.stage)?'确认版':'讨论稿'}</small><h1>${esc(P.title)}</h1><p>${esc(P.goal)}　·　${esc(P.people)}　·　${esc(P.date)} 首发</p></div>
 <p>逐条查看候选与拍法。反馈将交给项目负责人，不会自动换人。</p>
 ${P.tasks.map((t,i)=>{
 const id=t.lead,c=talent[id],x=d.comments.find(b=>b.key===ekey(t,id));
 return `<article class="block"><div class="apart"><h2>${esc(t.title)}</h2>${badge(t.kind,'gray')}</div><p>${esc(t.must)}</p>
 ${c?`<div class="clientCard"><div>${id===0?sprite('lesson',3):id===12?sprite('interview',3):shot(c.works[0][0])}</div><div>${acct(id)}<p>${esc(c.skills[0]===t.codes[2]?c.reason:'已提交相关作品，供本题复核。')}</p><small>备选　${nm(t.alt)}</small></div></div>
 ${x?'<div class="notice">已反馈　'+x.verdict+' · '+esc(x.note)+'</div>':''}
 <div class="actions">${['认可','换人','调整拍法'].map((v,k)=>btn('c:response:'+i+':'+k,v,k===0?'Check':k===1?'ArrowLeftRight':'PencilLine',k===0?'primary':'')).join('')}</div>`:'<small>正在寻找合适的人选。</small>'}</article>`}).join('')}
 <small>私有原型，仅演示评审流程。反馈不具备签约或审批效力。</small>`,btn('close','退出客户视角')+btn('print','打印当前页','Printer'),'wide')
}
function inbox(){
 const d=work();
 overlay('协作收件箱',`<div class="apart"><h3>达人自荐</h3>${btn('c:forms',d.forms.filter(x=>x.state==='待审核').length+' 份待审核','ListChecks','tint')}</div>
 <h3>补证清单</h3>${P.asks.map(a=>`<div class="block"><p>${esc(a.label)}</p><div class="row">${btn('c:creator:'+a.id,'预览补交','UserRound')+btn('resolve:'+a.uid+':'+a.id,'人工复核','Check','tint')}</div></div>`).join('')||'<small>暂无补证项。</small>'}
 <h3>客户意见</h3>${d.comments.map((x,i)=>`<div class="block"><div class="apart"><b>${nm(x.id)} · ${x.verdict}</b>${badge(x.resolved?'已处理':'待处理','gray')}</div><p>${esc(x.note)}</p><small>${esc(x.title)} · v${x.v} · ${x.at}</small><div class="actions">${!x.resolved?(x.verdict==='换人'&&P.tasks.some(t=>ekey(t,t.lead)===x.key)?btn('c:plans:0:'+P.budget+':'+x.id,'推演替补','Radar','tint'):'')+btn('c:resolved:'+i,'标记已处理','Check'):''}</div></div>`).join('')||'<small>暂无客户意见。</small>'}`,btn('c:client','预览客户评审','Presentation'))
}
