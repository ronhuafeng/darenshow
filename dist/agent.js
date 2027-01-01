function proposals(cap,cheap=false,reach=false,keep=null,omit=null){
 if(P.tasks.some(t=>t.locked&&t.alt!==null&&(t.alt===omit||!ev(t,t.alt).ok)))return {best:null,min:Infinity};
 const order=P.tasks.map((t,i)=>({i,t,choices:t.locked||keep===t.lead&&keep!==null?[t.lead].filter(x=>x!==null&&ev(t,x).ok&&x!==omit):rows(t).filter(x=>x.ok&&x.id!==omit).map(x=>x.id)}));
 const used=new Set(P.tasks.filter(t=>t.locked&&t.alt!==null).map(t=>t.alt));
 let best=null,tryIds=[],min=Infinity,visits=0;
 order.sort((a,b)=>a.choices.length-b.choices.length);
 if(order.length+Math.ceil(order.length*.3)>talent.length||order.some(o=>o.choices.length===0))return {best,min};
 function loop(i,cost,value){
  if(++visits>60000)return;
  if(i===order.length){
   const taken=new Set(used),alt=P.tasks.map(t=>t.locked?t.alt:null);
   for(const {t,i:ti} of order){
    if(t.locked)continue;
    const r=rows(t).find(c=>c.ok&&c.id!==omit&&!taken.has(c.id));
    if(r){taken.add(r.id);alt[ti]=r.id}
   }
   if(alt.filter(x=>x!==null).length<Math.ceil(P.tasks.length*.3))return;
   min=Math.min(min,cost);
   if(cost>cap)return;
   if(!best||(cheap?(cost<best.cost||cost===best.cost&&value>best.value):value>best.value||value===best.value&&cost<best.cost)){
    best={ids:[...tryIds],alts:alt,cost,value}
   }
   return
  }
  const {t,i:ti,choices}=order[i];
  for(const id of choices){
   if(used.has(id))continue;
   tryIds[ti]=id;used.add(id);loop(i+1,cost+fee(id),value+(reach==='local'?talent[id].local:reach?talent[id].views:ev(t,id).value));used.delete(id)
  }
 }
 loop(0,0,0);return {best,min}
}
function openAgent(){
 off=false;autoOpen=true;menu=false;
 let f=el('#frame');f.classList.remove('hideagent','menu');f.classList.add('autoOpen')
}
function reply(text,action='',button=''){
 chat.push({text,action,button});agent(true)
}
function suggest(cap=P.budget,cheap=false,reach=false,confirm=false,keep=null,omit=null){
 if(!editable())return reply('名单已进入审核或执行。若要重排，请先退回草稿。','go:roster','查看复核状态');
 if(level()===1)return reply('只读模式下可查看方案对比。需要我起草变更时，可在授权中切换到 L2。','c:plans','查看四种策略');
 const {best,min}=proposals(cap,cheap,reach,keep,omit);
 if(!best)return reply(isFinite(min)?'目前满足锁定、去重与备选要求的最低主推费用为 '+money(min)+'，比目标上限多 '+money(min-cap)+'。我保留了原名单。':'当前授权下找不到完整组合。请检查锁定、三性、备选数量及证据缺口。原名单未修改。','go:roster','查找缺口');
 const diff=P.tasks.flatMap((t,i)=>t.lead===best.ids[i]&&t.alt===best.alts[i]?[]:[{title:t.title,a:nm(t.lead),b:nm(best.ids[i]),old:nm(t.alt),alt:nm(best.alts[i]),fee:fee(best.ids[i])-fee(t.lead),trade:t.lead===null?'':`匹配分 ${ev(t,t.lead).score?.toFixed(1)||'—'} → ${ev(t,best.ids[i]).score.toFixed(1)}`}]);
 if(!diff.length&&P.budget===cap){
   const cheapOption=proposals(P.budget,true,false,keep,omit).best;
   if(cheapOption&&cheapOption.cost<total()&&confirm)return reply('当前方案已是匹配分优先的组合。若改为费用优先，主推合计可从 '+money(total())+' 降到 '+money(cheapOption.cost)+'。','previewcheap','对比省钱方案');
   return reply('当前名单已满足这一目标。无需修改，费用共 '+money(total())+'。','go:roster','查看名单');
 }
 pending={...best,diff,cap,was:total(),oldCap:P.budget};
 if(P.policy==='auto'&&cap===P.budget&&!confirm)return applyPlan(true);
 agent(true)
}
function applyPlan(auto=false){
 if(!pending||!editable()||level()===1)return;
 const a=pending;const msg=(auto?'已按授权':'已按确认')+'更新 '+a.diff.length+' 条任务，主推合计 '+money(a.cost)+'。';
 chat.push({text:msg,action:'undo',button:'撤销变更'});
 commit(msg,()=>{P.tasks.forEach((t,i)=>{if(!t.locked){t.lead=a.ids[i];t.alt=a.alts[i]}});P.budget=a.cap},assistantName);
 agent(true)
}
function chatCommand(str){
 str=str.trim();if(!str)return;
 pending=null;chat.push({human:true,text:str});openAgent();
 const txt=str.replace(/[,，]/g,'');
 if(/主动寻人|找达人|帮我找|搜人|找人|找.*(?:达人|博主|街访|创作者)/.test(txt)){selectedHunt=null;huntDraft=txt==='主动寻人'?'':str;go('hunt');if(huntDraft&&el('#wxgoal').form)studioInput(el('#wxgoal'));return}
 if(/待决策|需我确认/.test(txt)){
 const jobs=work().jobs.filter(j=>jobStatus(j)==='wait');return jobs.length?reply('有 '+jobs.length+' 项待决策。'+jobs[0].title+' · '+gateMessage(jobs[0]),'w:job:'+jobs[0].id,'处理第一项'):reply('当前没有待决策的寻人任务。','go:hub','任务中心')}
 if(/取数费用|取数成本/.test(txt))return reply('项目已使用模拟取数费用 '+money(usedCost())+'，可用 '+money(work().cap-usedCost())+'。','go:ledger','费用明细');
 if(/相同能力|同类达人/.test(txt)&&page==='film')return filmAction('similar');
 if(/当前片段/.test(txt)&&page==='film'&&reel.part!==2)return reply(filmCuts()[reel.pos][6]+' 请核对原作与画面中的实际角色。','f:decide','复核此段');
 if(/视频理解|看视频|分析视频/.test(txt))return go('film');
 if(/任务中心|任务进度/.test(txt))return go('hub');
 if(/抖音接入|导入|接入数据|数据接入|星图名单|飞书表格|同步抖音/.test(txt))return go('connect');
 if(level()===1&&/锁定|换人|重排|预算|省钱|排除|替换/.test(txt))return reply('只读模式下不会改动名单。','settings','查看授权');
 const cap=txt.match(/(?:预算|费用|降低|节省|到|不超|压至|控在|少花|省下|减少)\D{0,6}?(\d+(?:\.\d+)?)\s*(万|千|[kK])?\s*(?:元|块)?/)||txt.match(/(\d+(?:\.\d+)?)\s*(万|千|[kK])?\s*(?:元|块)/)||txt.match(/(\d{3,})(?!\d)/);
 let ti=/路线|实测|攻略|搜索/.test(txt)?P.tasks.findIndex(t=>t.kind==='搜索'):/教谁|引导|种草/.test(txt)?P.tasks.findIndex(t=>t.kind==='种草'):idx;
 const named=talent.find(c=>inPool(c.id)&&txt.includes(c.name)), hold=/保留|不动|别动|锁定|不换|不变/.test(txt),drop=/换掉|不要|排除/.test(txt);
 if(drop||hold&&/预算|费用|省钱|重排|优化/.test(txt)){
    if(!named)return reply('请写明要保留或换掉的达人全名。也可以在名单中锁定整条任务。','go:roster','核对人选');
    if(hold&&drop||talent.filter(c=>txt.includes(c.name)).length>1)return reply('演示中一次仅调整一位指定达人。请先锁定要保留的席位，再提出替换要求。','go:roster','查看人选');
    if(hold&&!P.tasks.some(t=>t.lead===named.id))return reply('这位达人当前不是主推，请先在对应任务中调整分工。','go:roster','核对人选');
    if(drop&&P.tasks.some(t=>t.locked&&assigned(named.id,t)))return reply('锁定的席位不能自动替换。','go:roster','检查锁定');
    const lim=cap?Math.round(+cap[1]*(cap[2]==='万'?10000:cap[2]?1000:1)):P.budget;
    if(!lim||lim>99999999)return reply('请核对新的费用上限。');
    return suggest(lim,/省钱|节省/.test(txt),false,true,hold?named.id:null,drop?named.id:null)
 }
 if(/解锁|锁定/.test(txt)||hold&&named){
  if(level()===1)return reply('只读模式下不会改动席位。','settings','查看授权');
  if(named)ti=P.tasks.findIndex(t=>assigned(named.id,t));if(ti<0)return reply('没有找到这类任务，当前未改动。');
  if(!editable())return reply('先把名单退回草稿，才能调整锁定状态。');
  const t=P.tasks[ti],l=!txt.includes('解锁');if(t.lead===null&&l)return reply('请先选定主推，再锁定这条任务。');
  if(t.locked!==l)commit((l?'锁定':'解锁')+t.title,()=>t.locked=l,assistantName);
  return reply('「'+t.title+'」'+(l?'的主推和备选已锁定。自动调整会保留这些人选。':'已解除锁定。'),'go:roster','查看名单')
 }
 if(/预算|节省|少花|省钱|便宜|成本|降低|压到|控在|重排|组合|省一点|性价比|优化|均播|配齐|匹配名单|自动组|智能组单/.test(txt)){
  let n=cap?Math.round(Number(cap[1])*(cap[2]==='万'?1e4:cap[2]?1e3:1)):P.budget;
  if(/节省|省下|少花|降低|减少/.test(txt)&&cap&&!/到|以内|不超/.test(txt))n=total()-n;
  if(n<=0||n>99999999)return reply('目标预算需要在 1 至 99,999,999 元内。');
  return suggest(n,!cap&&/省|便宜|低成本|性价比/.test(txt),/均播|曝光/.test(txt))
 }
 if(/补证|缺口|风险|资料|不足/.test(txt)){
  const gaps=P.tasks.flatMap(t=>rows(t).filter(c=>c.status==='need').map(c=>c.name+' · '+c.why));
  return reply(gaps.length?'当前需核对 '+[...new Set(gaps)].join('，')+'。资料齐全前不纳入名单。':'可见人选暂无待补证记录。','needs','查看本题补证')
 }
 if(/提案|客户|复核|审批/.test(txt))return reply(checkGates().length?checkGates().join('。'):'名单基本条件已齐备，可预览客户版。不会自动发送。','client','查看客户版');
 if(/征集|拍法/.test(txt))return reply('可以邀请本地创作者提出另一种拍法，附上两条相似作品和可拍日期。','call','写征集草稿');
 const c=talent.find(c=>inPool(c.id)&&txt.includes(c.name)),t=ti>=0?P.tasks[ti]:task();
 if(c||/推荐|原因|证据|为什么|选谁|评估|谁适合|适合谁|人选/.test(txt)){
  let id=c?.id??t.lead??rows(t).find(x=>x.ok)?.id;
  if(id===undefined)return reply('没有证据齐备的人选。先检查可拍条件或发起创意征集。','go:ideas','查看征集');
  let r=ev(t,id);
  return reply('「'+t.title+'」需要'+term(t.codes[2])+'。'+nm(id)+' · '+(r.why?r.why+'。':'')+r.reason,'viewseat:'+P.tasks.indexOf(t)+':'+id,'核对原作')
 }
 if(/查找|找|搜索/.test(txt)){
  let s=txt.replace(/找一下|帮我|查找|找|搜索|达人|的|一下/g,'').trim();
  go('match',ti>=0?ti:idx);query=s;el('#query').value=s;refreshCards();openAgent();return reply('已在本题的候选作品中搜索「'+s+'」。')
 }
 reply('当前演示支持按金额重排、锁定任务、核对推荐依据、查看补证和预览客户提案。没有改动项目。','settings','查看授权范围')
}
function agent(end=false){
 if(page==='connect')return dyAssistant();
 const t=task(),all=rows(t),n=all.filter(x=>x.ok).length,need=all.filter(x=>x.status==='need').length;
 const active=t.lead!==null?ev(t,t.lead):null,a=pending;
 const incomplete=P.tasks.filter(q=>q.provisional||!q.checks.every(Boolean)).length;
 const open=P.tasks.filter(q=>q.lead===null).length;
 const blockers=checkGates();
 let step=null;
 if(P.stage==='done')step=['已经完成复盘','同能力的验收记录可在达人详情中复用。','go:after','查看复盘'];
 else if(P.stage==='approved')step=['名单已经确认',`已核对 ${Object.keys(P.results).length} / ${P.tasks.length} 条交付，请分别录入自然和付费播放。`,'go:after','去验收'];
 else if(P.stage==='review')step=['等待负责人确认','已锁定本轮人选，需人工核实拍摄许可、档期和授权。','nextreview','打开确认单'];
 else if(incomplete)step=['有 '+incomplete+' 条任务待确认','先核对内容点的差异化、历史延续和品牌沉淀，再按能力匹配。','go:brief','确认任务'];
 else if(!n)step=['本题暂无可入围人选',need?'还有 '+need+' 位待补证，核完原作和授权后才能入围。':'现有作品无法证明所需能力，可写一份征集草稿。',need?'needs':'call',need?'查看待补证':'起草征集'];
 else if(total()>P.budget)step=['主推费用超出 '+money(total()-P.budget),'优先保留已锁定席位，重新核算未锁定人选。','plan','预览预算内方案'];
 else if(open)step=['还缺 '+open+' 位主推','我会按入围条件、去重要求和预算检查所有任务。','plan','预览组单'];
 else if(page==='roster')step=blockers.length?['名单待调整',blockers[0],'plan','检查可行方案']:['名单满足提报条件','主推和备选均已通过资格检查，请确认现场条件、授权与档期。','nextreview','打开内部复核单'];
 
 if(page==='hub'){
 const wait=work().jobs.filter(j=>jobStatus(j)==='wait'),j=wait[0]||work().jobs.find(j=>jobStatus(j)==='run');
 step=j?[wait.length?wait.length+' 项任务等你确认':'正在主动寻人',j.title+'。'+gateMessage(j),'w:job:'+j.id,'打开任务']:['可以继续寻找创作者','描述镜头中想看到的动作，或拆解一件作品。','go:hunt','主动寻人']
 }
 if(page==='hunt')step=['先找动作，再看赛道','试试“在青岛找 2 位会接戏的达人，报价不超 4500 元”。搜索前可核对来源、单价和模拟费用。','go:ledger','查看取数权限'];
 if(page==='film')step=reel.part===2?['本地素材','视频仅在浏览器内处理。可导入同源字幕，查找含动作线索的语句。','f:mark','标记当前帧']:['正在核对 '+nm(reel.id),filmCuts()[reel.pos][6],'f:decide','复核此段'];
 const plan=a?`<div class="agentplan"><h3>方案变更预览</h3><div class="apart">主推费用 <b>${money(a.was)} → ${money(a.cost)}</b></div>${a.cap!==a.oldCap?`<p>预算上限由 ${money(a.oldCap)} 调整到 ${money(a.cap)}</p>`:''}
 ${a.diff.map(d=>`<div class="change"><b>${esc(d.title)}</b><p>${d.a} → ${d.b}</p><small>备选　${d.old} → ${d.alt}</small><small>${d.trade}</small></div>`).join('')}<div class="actions">${btn('apply','应用方案','Check','primary') }${btn('cancelplan','放弃','','subtle')}</div></div>`:'';
 let preset=!editable()?['预览客户提案','为什么推荐这位达人']:page==='roster'?['优先节省费用','按均播优化组合','预览客户提案']:['预算降到 9,000 元',t.locked?'解锁本条任务':'锁定本条任务','查看补证缺口'];
 if(page==='hub')preset=['查看待决策','主动寻人','取数费用'];
 if(page==='hunt')preset=['帮我找能接住 NPC 改词的街访达人','任务中心'];
 if(page==='film')preset=reel.part===2?['任务中心','主动寻人']:['解释当前片段','寻找同类达人','任务中心'];
 el('#agent').innerHTML=`<div class="aihead"><span class="orb"></span><h2>${assistantName}</h2><div class="spacer"></div>${ib('settings','授权设置','SlidersHorizontal') }${ib('toggleai','收起助手','PanelRightClose')}</div>
 <div class="aiscroll"><div class="minirow">${badge('本地模拟','gray')}${btn('history','操作记录','History','text')}</div>
 <div class="aiintro"><h3>${step?step[0]:active?'已为这条任务选好主推':'先确认这条任务的拍法'}</h3>
 <p>${step?esc(step[1]):active?`建议由 <b>${nm(t.lead)}</b> 拍摄「${esc(t.title)}」。${esc(active.reason)}`:`「${esc(t.title)}」要求<b>${term(t.codes[2])}</b>。当前有 ${n} 人具备可复核的样片证据。`}</p>
 ${step?'<div>'+btn(step[2],step[3],'','tint')+'</div>':''}
 <button class="trace" data-a="trace">${ico('ListChecks',16)}查看匹配依据 · ${all.length} 位候选${ico('ChevronRight',15)}</button></div>
 <div class="aibudget"><div class="apart"><b>项目名单</b>${btn('go:roster','查看','','text')}</div>
 ${P.tasks.slice(0,5).map((x,i)=>`<button class="miniassign" data-a="task:${i}">${x.lead!==null?face(x.lead,30):ico('UserRound')}<span>${nm(x.lead)}<small>${term(x.codes[2])} ${x.locked?'· 已锁定':''}</small></span><b>${x.lead!==null?money(fee(x.lead)):'—'}</b></button>`).join('')}
 <div class="divider"></div><div class="apart"><small>主推费用</small><span class="costs ${total()>P.budget?'bad':''}"><b>${money(total())}</b> / ${money(P.budget)}</span></div><div class="track"><i style="width:${Math.min(100,total()/P.budget*100)}%"></i></div></div>
 ${need&&editable()&&n?`<div class="aiwarn">${ico('CircleAlert',16)}<span>${need} 位达人还需补证，暂不参与自动组单。</span></div>`:''}
 ${chat.map(v=>`<div class="talk ${v.human?'human':''}">${esc(v.text)}${v.action?btn(v.action,v.button,'','text'):''}</div>`).join('')}${plan}
 </div><div class="compose"><div class="quick">${preset.map(s=>btn('cmd',s,'','quickbtn')).join('')}</div>
 <form id="talkbox"><textarea name="say" aria-label="给${assistantName}指令" rows="2" placeholder="输入要求，或让我调整名单…" maxlength="400"></textarea><div class="apart">${btn('settings',policyText(),P.policy==='auto'?'Zap':'Hand','text')}<button class="send" aria-label="提交指令">${ico('Send',16)}</button></div></form></div>`;
 let box=el('.aiscroll');if(end||chat.length||a)box.scrollTop=box.scrollHeight
}
function trace(){
 const t=task(),pool=rows(t);
 overlay('匹配依据',`<p>${esc(t.title)} · 第 ${t.version} 版</p>${codeLine(t)}<div class="block"><h3>需求拆解</h3><p>${esc(t.must)}</p><p>反例 · ${esc(t.no)}</p></div><div class="block"><h3>作品与资格检查</h3><p>模拟库 ${talent.filter(c=>inPool(c.id)).length} 人，按「${term(t.codes[2])}」找到 ${pool.length} 位候选。核对独立原作、风险与授权后，${pool.filter(c=>c.ok).length} 位可入围。</p></div>
 <p class="meta">评分采用画像 25%、真实性 25%、适配 20%、性价比 15%、配合 10%、安全 5%。任一否决、缺证或内容点未通过均不进入自动名单。</p>
 ${pool.map(c=>`<button class="apart compactRow" data-a="detail:${c.id}">${acct(c.id,34)}${c.ok?chipScore(c):esc(c.why)}</button>`).join('')}<small>示例素材与核验数据为模拟。授权调整只改草稿，预算和对外动作由人确认。</small>`,btn('close','完成'))
}

