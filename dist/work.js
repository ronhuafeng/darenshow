function jobPanel(id){
 const j=jfind(id);if(!j)return;
 const t=activeTask(j),d=work(),s=jobStatus(j),i=taskIndex(j),approved=j.hits.filter(k=>j.checked[k]==='已通过'&&t&&ev(t,k).ok);
 returnFocus=+id;
 const prefix='w:',wa=(action,label,icon='',cs='')=>btn(prefix+action+':'+id,label,icon,cs);
 const cta=j.probe&&s==='wait'&&j.hits.length&&j.hits.every(k=>!!j.checked[k])?wa('collect','完成试搜','Check','primary')
 :s==='old'?btn('go:hunt','按当前任务重找','Radar','primary')
 :s==='run'?wa('toggle','暂停','Pause')+wa('next','立即执行下一步','Arrow','primary')
 :s==='hold'?jobPrimary(j)
 :s==='done'&&j.probe?btn('w:task:'+j.code,'转为拍摄任务','Plus','primary')
 :s==='done'?btn('task:'+i,'打开匹配名单','ScanFace','primary')
 :s==='stop'?wa('again','重新发起','Radar','primary')
 :j.reason==='cap'||j.reason==='scope'?wa('free','只查内部库','Users')+(j.reason==='cap'?wa('raise','确认模拟额度 '+money(sourceCost(j)),'Check','primary'):btn('go:ledger','检查权限','ShieldCheck','primary'))
 :j.reason==='manual'?wa('next','手动执行一步','Arrow','primary')
 :j.reason==='limits'?btn('go:brief','确认任务','Check','primary')+wa('retry','重试')
 :j.reason==='gap'?wa('call','起草征集','Lightbulb')+wa('again','调整条件','Radar','primary')
 :approved.length?wa('finish','交付 '+approved.length+' 位已复核候选','Check','primary'):j.hits.every(k=>!!j.checked[k])?wa('replace','继续找替补','Radar','primary'):jobPrimary(j);
 overlay('任务详情 · '+String(id).padStart(3,'0'),`<div class="apart">${jobChip(j)}<small>${j.at} 更新　·　${j.probe?'独立试搜':'素材任务 v'+j.v}</small></div><h2>${esc(j.title)}</h2><p>${esc(j.goal)}</p>
 <div class="process">${steps.map((label,k)=>`<span class="${j.step>k||s==='done'?'past':j.step===k?'now':''}"><b>${j.step>k||s==='done'?ico('Check',14):k+1}</b>${label}</span>`).join('')}</div>
 <div class="${s==='wait'?'warn':'notice'}">${esc(gateMessage(j))}${s==='wait'&&j.reason==='cap'?'<small>单次额度 '+money(j.cap)+' · 项目剩余 '+money(d.cap-usedCost())+'。确认后仅提高不足的额度。</small>':''}</div>
 <div class="apart"><small>${scopes[j.source]}　/　${esc(j.area||'不限城市')}　/　单条 ≤ ${money(j.max)}　/　目标 ${j.limit} 人</small>${t?wa('again','修改条件重跑','PencilLine','text'):''}</div>
 ${j.probe?'<div class="notice apart">本次只探索线索，不占项目席位。'+btn('w:task:'+j.code,'转为拍摄任务','Plus','tint')+'</div>':''}
 ${t&&j.hits.length?`<h3>候选线索 · ${j.hits.length} 人</h3>${j.hits.map(k=>{
 const r=ev(t,k);return `<div class="block cand"><div class="apart">${acct(k,38)}<div class="row">${badge(j.checked[k]||(!inPool(k)?'伙伴库线索':r.ok?'待复核':esc(r.why)),j.checked[k]==='已通过'?'':'gray')}<b>${money(fee(k))}</b></div></div>
 <p>${esc(r.reason)}</p><div class="actions">${btn('w:video:'+id+':'+k,'看作品','Film','tint')+(!j.probe?btn('c:profile:'+k+':'+i,'完整档案'):'')+((s==='run'||s==='stop'||s==='hold'||s==='done'&&j.checked[k]!=='已通过')?'':!inPool(k)?btn('w:join:'+id+':'+k,'登记线索','UserPlus'):j.probe?btn('w:task:'+j.code,'转为拍摄任务','Plus'):!r.ok?btn('w:verify:'+id+':'+k,'补证复核','ListChecks'):j.checked[k]==='已通过'?btn('w:nominate:'+id+':'+k,'安排席位','UserPlus'):btn('w:pass:'+id+':'+k,'核准候选','Check'))}</div></div>`}).join('')}`:''}
 <details class="wDetails" open><summary>执行记录 · ${j.log.length} 步</summary>${j.log.map(l=>'<p>'+esc(l)+'</p>').join('')||'<p>已加入队列。</p>'}</details>
 ${s==='wait'&&j.hits.length?wa('replace','排除本批，另找一组','Radar','text'):''}`,
 (['run','hold','wait'].includes(s)?wa('stop','终止','','danger'):'')+cta,'wide')
}
const searchExamples=['找能引导孩子主动纠正爸妈手势的达人，不限亲子赛道。','找能接住 NPC 临时改词的人，也看看街头采访和即兴喜剧。','找会推着童车走完路线、分段计时的达人，优先实际体验。'];
const detectCode=v=>/npc|接戏|街访|改词|即兴/i.test(v)?'A01-01':/计时|路线|推车|等候|无障碍/.test(v)?'A08-03':/反过来|小老师|亲子|教爸妈|孩子.*纠正/.test(v)?'A02-04':'';
function hunt(){
 const old=jfind(selectedHunt),q=huntDraft||old?.goal||task().must,a=q===task().must?task().codes[2]:detectCode(q),ix=old?.probe?.uid||searchIndex(a,idx),t=huntTarget(ix);
 return heading('主动寻人','从镜头里的动作出发，跨领域找可验证的创作能力。',btn('go:hub','任务中心','Panels')+btn('go:ledger','数据与权限','ShieldCheck'))+
 `<div class="huntGrid"><div class="pile"><form class="paperBox searchForm" id="wsHunt"><div class="apart"><h2>这次想找谁？</h2>${badge('本地规则演示','gray')}</div>
 <textarea id="wxgoal" name="goal" rows="3" maxlength="400" required placeholder="描述必拍动作、希望看到的结果或反例">${esc(huntDraft||old?.goal||t.must)}</textarea>
 <div class="actions">${['亲子反向教学','NPC 即兴接话','推车路线实测'].map((l,k)=>btn('w:example:'+k,l,'Sparkles','tint')).join('')}</div>
 ${pick('寻人方向 · 可选项目任务或独立试搜', 'index',[...P.tasks.map((t,i)=>[i,t.title+' · '+term(t.codes[2])]),...[0,4,1].map(n=>['probe'+n,'独立试搜 · '+term(presets[n].codes[2])])],ix)}
 <div class="huntCheck" id="wxparse">${huntCheck(huntDraft||old?.goal||t.must,t)}</div>
 <div class="two">${field('城市 · 可用逗号分隔','city',old?.area||'','text','placeholder="不限城市" maxlength="80"')+field('目标人数','limit',old?.limit||3,'number','required min="1" max="15"')+field('单条最高价（元）','max',old?.max||Math.min(6000,P.budget),'number','min="1" max="9999999" required')+pick('搜索范围','source',Object.entries(scopes),old?.source||'mix')}</div>
 <div class="two">${field('本次模拟取数上限（元）','cap',old?.cap??6,'number','min="0" max="9999" required')}<div class="costPreview"><small>项目模拟取数余额</small><b>${money(work().cap-usedCost())}</b><small>伙伴库 6 元 / 次，内部库和自荐免费</small></div></div>
 <div class="apart">${btn('w:preview','检查搜索计划','ScanSearch','soft')}<button type="submit" class="primary">${ico('Radar')} 启动寻人任务</button></div>
 </form></div><aside class="pile"><div class="paperBox huntShot"><div class="coverH">${sprite('interview',3)}<span>跨领域找人 · 演示</span></div><div class="inset"><h3>街访主持人，能不能接住 NPC 的戏？</h3><p>先看对方临时改词后，她有没有顺势追问。只看“古风”标签会错过这条线索。</p>${btn('f:open:12:0:'+idx,'拆解街访样片','Play','tint')}</div></div>
 <section class="paperBox inset pile"><h3>可用来源</h3><small>内部库 ${talent.filter(c=>inPool(c.id)).length} 人　·　模拟伙伴库 ${work().partners?'已开启':'已关闭'}<br>已核实自荐 ${work().forms.filter(x=>x.state==='已核实').length} 份</small><p>抖音未联网。真实授权材料可在独立入口核验，不写入模拟搜索库。</p><div class="row">${btn('go:connect','抖音接入','Copy','text')+btn('c:forms','自荐审核','ListChecks','text')}</div></section>
 <div class="paperBox inset pile"><h3>最近的任务</h3>${work().jobs.slice(0,3).map(j=>btn('w:job:'+j.id,esc(j.title),'History','jumpLink')).join('')||'<small>还没有任务。</small>'}</div></aside></div>`
}
function searchIndex(a,fallback){
 if(!a)return fallback;
 const i=P.tasks.findIndex(t=>t.codes[2]===a),p=presets.findIndex(t=>t.codes[2]===a);
 return i>=0?i:[0,1,4].includes(p)?'probe'+p:fallback
}
function huntTarget(key){
 if(String(key).startsWith('probe'))return {...pickTask(+key.slice(5),key),probeMode:true};
 return P.tasks[+key]||task()
}
function huntCheck(q,t){
 const a=detectCode(q);
 if(t.probeMode)return `<small>独立试搜　·　${term(t.codes[2])}　·　不会改变项目名单</small><p>先核对作品，再决定是否建立正式拍摄任务。</p>`;
 if(q!==t.must&&a&&a!==t.codes[2])return `<p>识别到「${term(a)}」，与所选任务不同。请切换任务，或为此能力新增拍摄任务。</p>${btn('w:task:'+a,'新增「'+term(a)+'」任务','Plus','text')}`;
 return `<small>按 ${t.codes[2]} · ${term(t.codes[2])} 召回，报价和城市按下方字段筛选。</small><p>反例　${esc(t.no)}</p>`
}
function readHunt(d){
 const t=huntTarget(d.index),a=detectCode(d.goal);
 if(!t||!d.goal.trim()){say('请填写希望核对的动作');return}
 if(d.goal!==t.must&&a&&a!==t.codes[2]){el('#wxparse').innerHTML=huntCheck(d.goal,t);say('需要匹配的动作和拍摄任务不一致，请切换任务。');return}
 return newJob(work().next,t,{probe:t.probeMode?t:null,title:d.goal.split(/[，。；,]/)[0].slice(0,36)||t.title,goal:d.goal,source:d.source,area:d.city.trim(),max:+d.max,limit:+d.limit,cap:+d.cap})
}
function startJob(j){
 commit('已创建寻人任务，进度可随时暂停。',()=>{work().next++;work().jobs.unshift(j);idx=taskIndex(j);page='hub';jobFilter='all';selectedHunt=null;huntDraft='';menu=autoOpen=false;resetView()});el('#work').scrollTop=0
}
function workAction(action,y,z){
 const j=jfind(y),id=+z,d=work(),t=j&&activeTask(j);
 const modify=(message,fn)=>{commit(message,()=>{fn();logJob(j,message)});if((page==='hub'||page==='film')&&action!=='collect'&&action!=='stopok'&&action!=='finish'&&action!=='toggle')jobPanel(y)};
 switch(action){
 case 'filter':jobFilter=y;return render();
 case 'job':return jobPanel(y);
 case 'example':{
 const goal=searchExamples[+y],a=detectCode(goal),f=el('#wsHunt'),i=searchIndex(a,idx);
 f.elements.goal.value=goal;f.elements.index.value=i;
 el('#wxparse').innerHTML=huntCheck(goal,huntTarget(f.elements.index.value));return}
 case 'task':return taskEditor(-1,presets.find(p=>p.codes[2]===y)||presets[4]);
 case 'preview':{
 if(!el('#wsHunt').reportValidity())return;const p=readHunt(Object.fromEntries(new FormData(el('#wsHunt'))));if(!p)return;
 return overlay('检查搜索计划',`<h3>${term(p.code)} · ${esc(p.goal)}</h3><div class="notice">1　从 ${scopes[p.source]} 召回能力相近的账号。<br>2　筛选 ${esc(p.area||'所有城市')}、报价 ≤ ${money(p.max)} 的候选，取前 ${p.limit} 人。<br>3　核对每人两条原作，提交人工复核。</div><p>模拟取数 ${money(sourceCost(p))}，本次上限 ${money(p.cap)}。${sourceCost(p)>p.cap||usedCost()+sourceCost(p)>d.cap?'会在取数前暂停。':'不会发生真实支付。'}</p><small>跨领域新线索优先，其次按已有动作证据排序。最终入围仍需核查授权与作品。</small>`,btn('close','返回修改')+submit('wsHunt','确认启动'),'compact')}
 case 'video':return openFilm(id,0,taskIndex(j),j.id);
 case 'again':if(!t)return go('hunt');selectedHunt=j.id;huntDraft='';return go('hunt',taskIndex(j));
 case 'replace':return startJob(newJob(d.next,t,{probe:j.probe||null,title:'补位 · '+t.title,source:j.source,goal:j.goal,max:j.max,cap:j.cap,area:j.area,limit:j.limit,omit:[...new Set([...(j.omit||[]),...j.hits])]}));
 case 'collect':return modify('已完成独立试搜。',()=>{j.status='done';j.step=4});
 case 'call':if(j.probe)return taskEditor(-1,j.probe);idx=taskIndex(j);return freeform('call');
 case 'toggle':return modify(j.status==='run'?'已暂停，进度保留。':'已继续执行。',()=>j.status=j.status==='run'?'hold':'run');
 case 'next':commit('已手动推进一步。',()=>{j.status='run';tickJob(j,true)});return jobPanel(y);
 case 'retry':return modify('已重新检查条件。',()=>j.status='run');
 case 'stop':return changeConfirm('终止这次寻人','本次任务不再执行，保留已有取数和决策记录。','w:stopok:'+y,'终止任务');
 case 'stopok':return modify('任务已终止。',()=>j.status='stop');
 case 'free':return modify('已切换为内部库。',()=>{j.source='own';j.status='run'});
 case 'raise':return modify('已更新模拟额度。',()=>{j.cap=sourceCost(j);d.cap=Math.max(d.cap,usedCost()+j.cap);j.status='run'});
 case 'join':return modify('已登记为线索，仍须补证。',()=>{if(!inPool(id))d.joined.push(id)});
 case 'verify':idx=taskIndex(j);return verify(id);
 case 'pass':if(!t||!ev(t,id).ok||!inPool(id))return say('请先补齐证据。');return modify(nm(id)+' 已通过人工复核。',()=>{j.checked[id]='已通过'});
 case 'finish':if(!j.hits.some(k=>j.checked[k]==='已通过'&&ev(t,k).ok))return say('请先复核至少一位有效候选。');return modify('候选已交付，未改动主推和备选。',()=>{j.step=4;j.status='done'});
 case 'nominate':idx=taskIndex(j);return chooseRole(id)
 }
}
function workSubmit(f,d){
 if(f.id==='wsHunt'){const j=readHunt(d);if(j)startJob(j)}
 if(f.id==='wsLedger'){
  if(+d.cap<usedCost())return say('额度不能低于历史模拟费用。');
  commit('已更新项目数据权限和取数上限。',()=>{work().cap=+d.cap;work().partners=d.access==='on'})
 }
}
function ledger(){
 const d=work();
 return heading('数据与权限','按项目核算模拟取数成本，授权范围由你决定。',btn('settings','智能体授权','SlidersHorizontal')+btn('go:connect','抖音接入','Copy','primary'))+
 `<div class="two ledgerGrid"><div class="block"><h2>数据来源</h2>${[['内部达人库',talent.filter(c=>inPool(c.id)).length+' 位示例达人','本地'],['伙伴库','3 位跨领域线索 · 每次模拟 6 元',d.partners?'已开启':'已停用'],['达人自荐','人工核实后可用于本项目召回','待审核 '+d.forms.filter(x=>x.state==='待审核').length],['抖音 / 星图','仅核验手动导入的数据，刷新即清除','未联网']].map(([l,s,a])=>`<div class="apart sourceRow"><div><b>${l}</b><small>${s}</small></div>${badge(a,'gray')}</div>`).join('')}</div>
 <form class="block" id="wsLedger"><div class="apart"><h2>取数控制</h2>${badge('本地演示')}</div><div class="apart"><small>已使用 ${money(usedCost())}</small><small>可用 ${money(d.cap-usedCost())}</small></div><span class="jMeter"><i style="width:${Math.min(100,usedCost()/Math.max(1,d.cap)*100)}%"></i></span>${pick('允许访问模拟伙伴库','access',[['on','允许'],['off','仅内部库和自荐']],d.partners?'on':'off')+field('项目取数上限（元）','cap',d.cap,'number','min="'+usedCost()+'" max="100000" required')}<button class="primary">保存设置</button></form></div>
 <div class="sectionHead"><h2>取数明细</h2><small>独立于达人合作预算，金额均为示例</small></div>
 <div class="paperBox inset">${d.charges.map(c=>`<div class="apart sourceRow"><div><b>${esc(jfind(c.job)?.title)}</b><small>${c.at}　·　${scopes[c.source]}　·　${c.count} 人　·　${c.reason}</small></div><div class="actions">${money(c.amount)}${btn('w:job:'+c.job,'查看任务','ChevronRight','text')}</div></div>`).join('')||empty('还没有记录')}</div><small class="fineprint">授权仅在本机原型内生效。已登记的线索保留在项目中。不会抓取平台数据、向外部服务发送素材或实际结算。</small>`
}
function permissions(){
 overlay('智能体授权',`<small>当前项目 · ${esc(P.title)}</small>${['仅分析，不自动改名单。每一步寻人由你手动推进。','自动查找和归纳证据。你批准后才调整名单。','收到指令后，在原预算内调整未锁定的草稿。','包含 L3。项目变动时巡检空缺、超支和商务风险，自动在内部库补找，等你复核。'].map((desc,i)=>`<button class="choice ${level()===i+1?'chosen':''}" data-a="c:level:${i+1}"><b>L${i+1}　${levelNames[i]}</b><span>${desc}</span></button>`).join('')}<div class="notice">超额、证据核准、客户提案均由人决定。不会自动联络、付款或写回平台。</div><small>示例与操作记录只保存在本机浏览器。Ctrl / ⌘ + K 打开助手，Ctrl / ⌘ + Z 撤销上一步。</small>`,btn('reset','重置示例','','danger')+btn('close','完成','','primary'),'compact')
}
function monitorBox(){
 const checks=[...new Set([...checkGates(),...Object.values(work().deals).filter(x=>x.date>P.date).map(x=>nm(x.id)+' 档期晚于首发日'),...P.asks.map(a=>a.label)])];
 return `<section class="block watch"><div class="apart"><h3>L4 · 项目巡检</h3>${btn('go:roster','查看名单','Arrow','text')}</div>${checks.length?checks.map(x=>'<p>'+esc(x)+'</p>').join(''):'<small>当前预算、席位和已登记的档期未发现冲突。</small>'}</section>`
}
Object.assign(ICONS,{
 Panels:'<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/>',
 Radar:'<circle cx="12" cy="12" r="2"/><path d="M21.5 9A10 10 0 1 1 15 2.5M13.5 10.5 21 3M17.9 11a6 6 0 1 1-5-5"/>',
 Messages:'<path d="M14 14H8l-5 3V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6a3 3 0 0 1-3 3Z"/><path d="M8 17v1a1 1 0 0 0 1 1h8l4 2V9"/>',
 Play:'<path fill="currentColor" d="M6 4v16l13-8Z"/>',Pause:'<path stroke-width="4" d="M8 5v14m8-14v14"/>',
 Arrow:'<path d="M3 12h17M14 5l7 7-7 7"/>',Back:'<path d="M21 12H4m6-7-7 7 7 7"/>',
 X:'<path d="m6 6 12 12M18 6 6 18"/>',Upload:'<path d="M12 16V3M7 8l5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>'
});
// Partner accounts stay outside the internal roster until manually registered.
for(const [name,city,fans,quote,views,local,cat,code,x,y,reason] of [
 ['姜禾街访','青岛',19.2,4200,13.4,39,'街头采访','A01-01',[4,'书生不按词本来','00:12–00:27','书生突然反问，主持人用眼前的扇子接住话题。'],[22,'市集问答','00:07–00:15','有对话但缺少完整的突发改词镜头。'],'街访中临场追问，可迁移至景区角色互动。'],
 ['小棠实验室','济南',15.2,3300,8.2,47,'科学启蒙','A02-04',[1,'孩子来做助教','00:08–00:29','孩子发现大人漏了一步，主动演示操作顺序。'],[21,'小小讲解员','00:21–00:40','有讲解，未呈现大人跟学的过程。'],'科学课里的反向教学，可迁移至亲子研学。'],
 ['森野推车记','济宁',8.9,2600,5.9,61,'无障碍出行','A08-03',[20,'带推车过街','00:05–00:19','现场计时，分别标出坡道和直梯的耗时。'],[23,'从车站到公园','00:12–00:21','连续记录路口，未记录等候时间。'],'实测无障碍设施，可迁移至带娃路线。']
])talent.push({name,city,fans,fee:quote,views,local,cat,skills:[code],works:[x,y],s:[86,82,91,92,80,87],reason,id:talent.length,issue:'evidence'});
const jobLabels={run:'执行中',wait:'待决策',hold:'已暂停',done:'已完成',stop:'已终止',old:'已过期'};
const steps=['理解需求','多源寻人','核对作品','人工复核','交付候选'];
const scopes={mix:'内部库 + 模拟伙伴库',own:'内部达人库',outside:'模拟伙伴库',forms:'已审核自荐'};
const levelNames=['只读分析','先提议后执行','授权调整草稿','持续检查'];
let jobFilter='all',huntDraft='',selectedHunt=null,engineTimer=null,memTab='全部',crmTab='全部',returnFocus=null;
const inPool=id=>id<12||!!P.studio?.joined.includes(id);
const level=()=>P.studio?.level??(P.policy==='auto'?3:2);
const activeTask=j=>j.probe||P.tasks.find(t=>t.uid===j.uid&&t.version===j.v);
const jobStatus=j=>activeTask(j)?j.status:'old';
const jfind=id=>work().jobs.find(j=>j.id===+id);
const taskIndex=j=>Math.max(0,P.tasks.indexOf(activeTask(j)));
const stamp=()=>new Date().toLocaleDateString('zh-CN',{month:'2-digit',day:'2-digit'})+' '+time();
const sourceCost=j=>['mix','outside'].includes(j.source)?6:0;
const usedCost=()=>work().charges.reduce((sum,c)=>sum+c.amount,0);
const wMemo=(kind,title,body,id=null,code='')=>work().notes.unshift({kind,title,body,id,code,at:stamp()});
function clearWorkspace(){
 clearTimeout(engineTimer);stopReel();disposeLocal();reel={id:0,part:0,pos:3,job:0};jobFilter='all';selectedHunt=null;huntDraft='';memTab='全部';crmTab='全部';memSearch='';
}
function newJob(id,t,s={}){
 return {id,uid:t.uid,v:t.version,code:t.codes[2],goal:t.must,title:t.title,source:'mix',area:'',limit:3,max:P.budget,cap:6,status:'run',step:0,hits:[],checked:{},log:[],at:time(),...s}
}
function work(){
 if(P.studio)return P.studio;
 const d=P.studio={jobs:[],next:1,charges:[],cap:36,partners:true,joined:[],notes:[],blocks:{},forms:[],deals:{},comments:[],level:P.policy==='auto'?3:2,proofs:[]};
 const [a,b]=P.tasks;
 if(P.id===1&&a?.codes[2]==='A02-04'&&a.version===1){
  d.jobs.push(newJob(d.next++,a,{title:'寻找能让孩子反过来教爸妈的达人',max:6000,step:3,status:'wait',reason:'review',hits:[0,13,1],at:'10:26',log:['按「亲子引导」找真实的角色互换。','从亲子、科普和手作账号召回 3 人。','已定位青禾和小满的动作片段，等待复核。']}));
  d.charges.push({job:1,source:'mix',amount:6,at:'10:25',count:3,reason:'扩展至跨领域账号'});
  if(b?.codes[2]==='A08-03'&&b.version===1)d.jobs.push(newJob(d.next++,b,{title:'补充一位会实测推车路线的达人',step:1,status:'hold',max:4000,at:'10:18',limit:1,cap:3,log:['按推车、无障碍和等候时间扩展召回，已手动暂停。']}));
  d.jobs.push(newJob(d.next++,a,{title:'筛查曲阜本地亲子创作者',area:'曲阜',step:4,status:'done',source:'own',hits:[2],checked:{2:'已通过'},limit:1,at:'09:45',log:['内部库召回 1 人。','已核对两条独立原作，栗子周末游可进入候选。']}));
  d.charges.push({job:d.next-1,source:'own',amount:0,at:'09:44',count:1,reason:'内部库筛选'});
 }
 return d
}
function matchSearch(j){
 const t=activeTask(j);if(!t)return [];
 const forms=work().forms.filter(x=>x.state==='已核实').map(x=>x.id);
 return talent.filter(c=>(j.source==='forms'?forms.includes(c.id):j.source==='own'?inPool(c.id):j.source==='outside'?c.id>=12:true)
  &&c.skills.includes(j.code)&&!['out','ban'].includes(ev(t,c.id).status)&&fee(c.id)<=j.max&&(!j.area||j.area.split(/[，、, ]+/).includes(c.city))&&!(j.omit||[]).includes(c.id))
 .sort((a,b)=>{const s=c=>(c.id>=12&&!inPool(c.id)?120:ev(t,c.id).score??(c.skills[0]===j.code?65:45));return s(b)-s(a)||a.id-b.id})
 .slice(0,j.limit).map(c=>c.id)
}
function logJob(j,text){j.log.push(text);j.at=time()}
function gateMessage(j){
 if(!activeTask(j))return '原任务版本已变更，请用当前需求重新寻人。';
 if(j.status==='stop')return '已终止，保留执行记录。';
 if(j.status==='done')return j.probe?'已完成独立试搜，未修改拍摄任务。':Object.values(j.checked).filter(x=>x==='已通过').length+' 位候选已交付，名单由你决定。';
 if(j.status==='hold')return '已保存进度，可以随时继续。';
 if(j.status==='run')return steps[j.step]+'中，下一个节点为'+steps[Math.min(j.step+1,4)]+'。';
 return ({cap:'预计模拟取数 '+money(sourceCost(j))+'，超出本次或项目剩余额度。',scope:'模拟伙伴库已停用。可切换到内部库。',gap:'没有符合限制的人选，请修改条件或转为创意征集。',limits:'请先在项目中确认内容点和任务编码。',manual:'当前为只读模式。可手动推进或切换授权等级。',extra:'部分线索需要补证。可补录原作，或继续寻找替代人选。'})[j.reason]||(j.hits.length&&j.hits.every(id=>!!j.checked[id])?'本轮核对已结束，请在任务详情中处理结果。':'请核对关键片段，再决定哪些线索值得跟进。')
}
function tickJob(j,manual=false){
 const t=activeTask(j),d=work();
 if(!t||j.status!=='run')return;
 const waitFor=reason=>{j.reason=reason;j.status='wait';logJob(j,gateMessage(j))};
 if(j.step>0&&(t.provisional||!t.checks.every(Boolean)))return waitFor('limits');
 if(!manual&&level()===1)return waitFor('manual');
 if(j.step===0){
  if(t.provisional||!t.checks.every(Boolean))return waitFor('limits');
  logJob(j,'识别「'+term(j.code)+'」 · '+j.goal);j.step=1
 }else if(j.step===1){
  const n=sourceCost(j);
  if(n&&!d.partners)return waitFor('scope');
  if(n>j.cap||n+usedCost()>d.cap)return waitFor('cap');
  j.hits=matchSearch(j);
  d.charges.unshift({job:j.id,source:j.source,amount:n,at:stamp(),count:j.hits.length,reason:'按能力、报价和城市筛选'});
  logJob(j,scopes[j.source]+' · 找到 '+j.hits.length+' 人 · 模拟 '+money(n));
  if(!j.hits.length)return waitFor('gap');
  j.step=2
 }else if(j.step===2){
  j.step=3;j.reason='review';j.status='wait';
  const need=j.hits.filter(id=>!ev(t,id).ok).length;
  logJob(j,'检查 '+j.hits.length*2+' 条作品索引 · '+need+' 人存在证据或授权缺口。等待人工判断。')
 }
}
function scheduleJobs(){
 clearTimeout(engineTimer);
 if(!work().jobs.some(j=>jobStatus(j)==='run')||typeof window.setTimeout!=='function')return;
 const ref=P;
 engineTimer=setTimeout(()=>{
  if(P!==ref)return;
  if(document.hidden)return scheduleJobs();
  for(const j of work().jobs.filter(j=>jobStatus(j)==='run')){
   tickJob(j);record(j.title+' · '+j.log.at(-1),assistantName)
  }
  save();
  if(page==='hub'&&!autoOpen&&!menu){render();if(drawer.startsWith('任务详情')&&jfind(returnFocus))jobPanel(returnFocus)}
  else{const b=el('.navItem[data-a="go:hub"] small');if(b)b.textContent=work().jobs.filter(j=>jobStatus(j)==='wait').length;scheduleJobs()}
 },1900)
}
const jobChip=j=>`<span class="statePill ${jobStatus(j)}"><i></i>${jobLabels[jobStatus(j)]}</span>`;
function jobPrimary(j,hero=false){
 const s=jobStatus(j),extra=hero?'heroAct':'tint',id=j.hits.find(i=>!j.checked[i]);
 if(s==='wait'&&id!=null&&['review','extra'].includes(j.reason))return btn('w:video:'+j.id+':'+id,'复核视频','Play',extra);
 if(['run','hold'].includes(s))return btn('w:toggle:'+j.id,s==='run'?'暂停':'继续执行',s==='run'?'Pause':'Play',extra);
 return btn('w:job:'+j.id,s==='wait'?'处理缺口':'查看结果','Arrow',extra)
}
function jobRow(j){
 const status=jobStatus(j);
 return `<article class="jRow"><button class="jOpen" data-a="w:job:${j.id}"><span class="jGlyph ${status}">${ico(status==='wait'?'Film':status==='done'?'CheckCheck':'Radar',20)}</span><span class="jWords"><b>${esc(j.title)}</b><small>${esc(j.at)}　·　${esc(term(j.code))}　·　${j.hits.length?j.hits.length+' 位候选':steps[j.step]}</small></span></button><div class="jStep">${jobChip(j)}<span class="jMeter"><i style="width:${(j.step+1)*20}%"></i></span></div><div class="row">${jobPrimary(j)}${ib('w:job:'+j.id,'任务详情','ChevronRight')}</div></article>`
}
function featuredJob(j){
 const focus=j?.hits.find(id=>!j.checked[id])??j?.hits.find(id=>j.checked[id]==='已通过')??j?.hits[0],portrait=focus===12?'interview':'lesson';
 const art=focus==null||[0,12].includes(focus)?`<span class="heroArt"><i class="stillTile ${portrait}" style="background-position:${portrait==='lesson'?'0 100%':'100% 100%'}"></i></span>`:`<span class="heroArt">${shot(talent[focus].works[0][0])}</span>`;
 return `<section class="feature">${art}<div class="featureBody">
 <div class="featureEyebrow"><span class="miniOrb"></span> 达人绣智能体 <i></i> ${j?jobLabels[jobStatus(j)]+'　/　'+steps[j.step]:'准备就绪'}</div>
 <h2>${j?esc(j.title):'从一个拍摄动作，找到合适的达人'}</h2>
 <p>${j?.reason==='review'&&focus!=null&&!j.checked[focus]?'已找到 '+j.hits.length+' 位候选。请核对「'+nm(focus)+'」的关键动作。':j?esc(gateMessage(j)):'描述希望镜头拍到什么，我会根据能力、报价和作品寻找候选。'}</p>
 <div class="row">${j?jobPrimary(j,true)+((j.status==='wait'&&(!['review','extra'].includes(j.reason)||j.hits.every(id=>!!j.checked[id])))?(['cap','scope'].includes(j.reason)?btn('go:ledger','取数设置','ShieldCheck','heroMore'):btn('go:hunt','再次寻人','Radar','heroMore')):btn('w:job:'+j.id,'任务详情'+ico('Arrow',16),'','heroMore')):btn('go:hunt','开始寻人','Radar','heroAct')+btn('go:brief','检查需求','FileText','heroMore')}</div>
 </div>${focus!=null?`<button class="featureCap" data-a="w:video:${j.id}:${focus}">${ico('Film',15)} 演示片段　${talent[focus].works[0][2]}</button>`:''}</section>`
}
function hub(){
 const d=work(),jobs=d.jobs,queue=jobs.filter(j=>jobStatus(j)==='wait'),running=jobs.filter(j=>jobStatus(j)==='run');
 const feature=running[0]||queue[0]||jobs.find(j=>jobStatus(j)==='hold');
 const list=jobs.filter(j=>jobFilter==='all'||(jobFilter==='more'?['old','stop'].includes(jobStatus(j)):jobStatus(j)===jobFilter));
 const hits=[...new Set(jobs.filter(j=>['done','wait','run'].includes(jobStatus(j))).flatMap(j=>j.hits.filter(id=>j.checked[id]!=='已否决')))].slice(0,4);
 const extra=jobs.some(j=>['old','stop'].includes(jobStatus(j)));
 const forms=d.forms.filter(f=>f.state==='待审核').length;
 return heading('智能体任务中心','当前项目有 '+running.length+' 项正在执行，'+queue.length+' 项需要你决定。',btn('settings','L'+level()+' · '+levelNames[level()-1],'SlidersHorizontal','soft')+btn('go:hunt','发起寻人','Plus','primary'))+
 (level()===4?monitorBox():'')+featuredJob(feature)+
 `<div class="hubCols"><div class="pile hubLeft"><section class="paperBox queuePanel"><div class="apart inset"><h2>任务队列 <small>${jobs.length}</small></h2>${btn('history','执行记录','History','text')}</div>
 <div class="taskTabs queueTabs">${[['all','全部'],['run','执行中'],['wait','待决策'],['hold','已暂停'],['done','已完成'],...(extra?[['more','其他']]:[])].map(([id,title])=>btn('w:filter:'+id,title+(id==='wait'&&queue.length?' <em>'+queue.length+'</em>':''),'',jobFilter===id?'sel':'')).join('')}</div>
 ${list.map(jobRow).join('')||empty('此状态下暂无任务',btn('go:hunt','发起寻人','Radar'))}</section>
 <div class="deskTools">${[['c:diagnose','FileText','诊断简报','查缺项，拆任务'],['go:film','Film','分析新视频','导入本地素材'],['c:plans','Columns2','组合推演','比较四种方案']].map(([a,ic,l,b])=>`<button data-a="${a}">${ico(ic,22)}<span><b>${l}</b><small>${b}</small></span>${ico('ChevronRight',15)}</button>`).join('')}</div></div>
 <div class="pile hubSide"><section class="paperBox finds"><div class="apart"><h2>最新发现</h2>${btn('go:hunt','继续找人'+ico('Arrow',15),'','text')}</div>
 ${hits.map(id=>{const c=talent[id],j=jobs.find(x=>activeTask(x)&&x.hits.includes(id));return `<button data-a="w:video:${j.id}:${id}">${face(id,38)}<span><b>${c.name}</b>${!inPool(id)?'<em>新线索</em>':''}<small>${c.cat} · ${c.city}</small></span><i class="thumb">${id===0||id===12?sprite(id===12?'interview':'lesson',id===0?2:4):shot(c.works[0][0])}${ico('Play',13)}</i></button>`}).join('')||'<small>发起寻人后，这里会出现候选和代表作。</small>'}
 </section><section class="paperBox panelCost"><div class="apart"><h3>模拟取数费用</h3>${btn('go:ledger','看明细','','text')}</div><div class="apart"><b>${money(usedCost())} <small>/ ${money(d.cap)}</small></b><small>仅演示，无扣费</small></div><span class="jMeter"><i style="width:${Math.min(100,usedCost()/Math.max(1,d.cap)*100)}%"></i></span></section></div></div>
 <div class="notice apart"><div>协作收件箱　·　${P.asks.length} 项补证　·　${forms} 份自荐待审　·　${d.comments.filter(x=>!x.resolved).length} 条客户意见</div><div class="actions">${btn('c:inbox','处理协作事项','Messages','text')}${btn('c:roles','切换视角','Users','text')}</div></div>
 <small class="fineprint">本地交互演示 · 寻人和语义分析使用示例数据。任务在当前项目打开时推进，不会外发消息或产生费用。</small>`
}
// L4 runs only after a local change. One internal search per new gap.
function checkSupply(){
 if(level()!==4||!editable())return;
 const d=work();d.gaps??={};
 for(const t of P.tasks){
  const pos=t.uid+'v'+t.version,lead=t.lead;
  const why=lead===null?'缺少主推':!ev(t,lead).ok?ev(t,lead).why:total()>P.budget?'项目超预算':'';
  if(!why){delete d.gaps[pos];continue}
  if(t.locked||t.provisional||!t.checks.every(Boolean))continue;
  const remaining=P.budget-(total()-fee(lead));
  const signature=[why,lead,remaining].join('|');
  if(remaining<=0||d.gaps[pos]===signature)continue;
  d.gaps[pos]=signature;
  const omit=[...new Set(P.tasks.flatMap(a=>a===t?[a.lead]:[a.lead,a.alt]).filter(id=>id!==null))];
  const j=newJob(d.next++,t,{title:'自动补位 · '+t.title,source:'own',max:remaining,limit:3,cap:0,omit,log:['巡检发现'+why+'，仅在内部库查找，保留原席位。']});
  d.jobs.unshift(j);record(j.title+' · '+why+'，可用 '+money(remaining),assistantName)
 }
}
