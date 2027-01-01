const codeLine=t=>`<div class="codes">${t.codes.map((v,i)=>`<button data-a="term:${v}"><b>${v[0]}</b>${term(v)}</button>`).join('')}</div>`;
const chipScore=r=>r.ok?`<span class="score">${r.value.toFixed(1)}<small> 匹配分</small></span>`:badge(({out:'已排除',pause:'待确认',ban:'已否决',need:'待补证'})[r.status],r.status==='need'?'amber':'red');
const acct=(id,size=41)=>`<div class="person">${face(id,size)}<span><b>${nm(id)}</b><small>${talent[id].city} · ${talent[id].fans}万粉丝</small></span></div>`;
const refButton=()=>btn('reference','以图找人','ScanLine','soft');
function match(){
 const t=task();
 return `${heading('达人匹配','',btn('go:hunt','主动寻人','Radar','tint')+btn('go:connect','抖音接入'+(dyPool().length?' · '+dyPool().length:''),'Copy','subtle dyshot')+btn('newtask','添加任务','Plus','subtle')+btn('plan','智能组单','Sparkles','primary'))}
 <div class="taskTabs">${P.tasks.map((x,i)=>btn('task:'+i,`<em>${x.kind}</em>${esc(x.title)}${x.locked?ico('LockKeyhole',14):''}`,'',idx===i?'sel':'')).join('')}</div>
 <div class="scenic"><div><div class="row gap8"><span class="place">${ico('MapPin',15)}${esc(t.place)}</span><span class="sep">/</span><span>${esc(t.role)}</span>${ib('edit:'+idx,'编辑拍摄要求','PencilLine','mini')}</div>
 <h2>${esc(t.must)}</h2>${codeLine(t)}</div></div>
 ${t.provisional?'<div class="warn">编辑自定义任务，确认产品、动机、能力与结构后再匹配。</div>':''}
 <div class="tools"><div class="row searchcell">${ico('Search',18)}<input aria-label="搜索达人和作品" id="query" placeholder="搜达人、作品或城市" value="${esc(query)}">${ib('reference','上传参考图或找相似画面','ImagePlus')}</div>
 <div class="actions">${btn('filter',ceiling||minfans?'已筛选':'筛选','ListFilter','soft')}<select id="sort" aria-label="排序规则">${opt([['score','匹配优先'],['price','报价从低到高'],['reach','均播优先'],['local','山东受众优先']],sort)}</select></div></div>
 ${dyPool().length?`<div class="notice apart"><span>以下为模拟账号。本题另有 ${dyPool().length} 条独立导入记录。</span>${btn('go:connect','前往核验','','text')}</div>`:''}
 <div id="grid"></div><div id="comparebar"></div>`
}
function refreshCards(){
 const t=task(),all=rows(t);
 let r=all.filter(c=>(!ceiling||c.fee<=ceiling)&&c.fans>=minfans&&(filter==='all'||filter===c.status||(filter==='selected'&&assigned(c.id,t))||(filter==='other'&&['ban','out','pause'].includes(c.status)))&&(!query||[c.name,c.city,c.cat,c.reason,c.works.flat(),term(t.codes[2])].join().includes(query)));
 if(sort==='price')r.sort((a,b)=>a.fee-b.fee);if(sort==='reach')r.sort((a,b)=>b.views-a.views);if(sort==='local')r.sort((a,b)=>b.local-a.local);
 if(sight.length)r.sort((a,b)=>sight.indexOf(a.id)-sight.indexOf(b.id));
 el('#grid').innerHTML=`<div class="tabs">${[['all','全部候选'],['ok','可入围'],['need','待补证'],['selected','已选'],...(all.find(c=>['out','ban','pause'].includes(c.status))?[['other','已拦截']]:[])].map(([k,v])=>btn('filter:'+k,v+' <span>'+all.filter(c=>k==='all'||k==='selected'&&assigned(c.id,t)||c.status===k||k==='other'&&['ban','out','pause'].includes(c.status)).length+'</span>','',filter===k?'sel':'')).join('')}</div>
 ${sight.length?`<div class="notice row">按参考素材的色彩相似度排列，资格不变。${btn('clearref','清除参考','','text')}</div>`:''}
 ${!t.checks.every(Boolean)?'<div class="warn">请先在项目简报中确认内容点三性。</div>':''}
 <div class="cards">${r.map(c=>card(c,t)).join('')||empty(all.length?'当前筛选没有结果。':'模拟库暂无这项能力的样片，可发起创意征集。',all.length?btn('clear','清除条件'):btn('go:ideas','查看创意征集'))}</div>`;
 const b=el('#comparebar');b.innerHTML=pair.length?`<div class="comparestrip"><div class="stackfaces">${pair.map(id=>face(id,29)).join('')}</div>已选 ${pair.length} / 3 ${btn('unpair','清空','','text')}${btn('compare','对比候选','Columns2','primary',pair.length>=2?'':'disabled')}</div>`:''
}
function card(c,t){
 const pos=assigned(c.id,t),selected=pair.includes(c.id),place=c.status==='need'?'去补证':c.ok?'加入名单':'查原因';
 return `<article class="creator ${pos==='主推'?'picked':''}"><div class="apart">
 <button class="plain" data-a="detail:${c.id}">${acct(c.id,44)}</button>${chipScore(c)}</div>
 <div class="twoshots">${c.works.map((w,k)=>`<button data-a="work:${c.id}:${k}" aria-label="核验样片 · ${w[1]}">${shot(w[0],w[1])}<span class="cliptime">${ico('Film',13)}${w[2].split('–')[0]}</span></button>`).join('')}</div>
 <button class="reason plain" data-a="detail:${c.id}">${ico(c.ok?'Sparkles':c.status==='need'?'Clock3':'ShieldAlert',16)}<span>${esc(c.ok?c.reason:c.why+' · '+c.reason)}</span></button>
 <div class="stats"><span><small>合作报价</small><b>${money(fee(c.id))}</b></span><span><small>近 15 条均播</small><b>${c.views}万</b></span><span><small>山东受众</small><b>${c.local}%</b></span></div>
 <div class="cardbottom"><button class="compare plain ${selected?'marked':''}" data-a="pair:${c.id}" aria-pressed="${selected}">${ico(selected?'SquareCheck':'Square',16)}对比</button>
 <div class="actions">${btn('detail:'+c.id,'详情','','subtle')}${pos?btn('pick:'+c.id,pos,pos==='主推'?'CheckCheck':'Check',pos==='主推'?'tint':'soft'):btn((c.ok?'pick:':'detail:')+c.id,place,c.ok?'Plus':'','soft')}</div></div></article>`
}
function brief(){
 return heading('需求诊断','从客户简报提取目标、限制条件和可验收动作。',btn('c:diagnose','诊断简报','Sparkles','tint')+btn('modify','编辑简报','PencilLine')+btn('go:match','匹配达人','ScanFace','primary'))+`<div class="block briefHero"><div class="row">${badge(P.platform)}${badge(stages[P.stage],'gray')}</div><h2>${esc(P.title)}</h2><p>${esc(P.brief)}</p>
 <div class="facts">${[['主要目标',P.goal],['客源人群',P.people],['发布起始日',P.date],['达人预算',money(P.budget)]].map(d=>`<span><small>${d[0]}</small><b>${esc(d[1])}</b></span>`).join('')}</div></div>
 <div class="sectionHead"><h2>拍摄任务 · ${P.tasks.length}</h2>${btn('newtask','新增任务','Plus','soft')}</div>
 <div class="pile">${P.tasks.map((t,i)=>`<div class="block"><div class="apart"><small>${esc(t.place)} · 第 ${i+1} 条 · V${t.version}</small><div class="row">${badge(t.kind,t.kind==='搜索'?'blue':'') }${btn('edit:'+i,'编辑','Pencil','text')}</div></div>
 <h3>${esc(t.title)}</h3><p>${esc(t.must)}</p>${codeLine(t)}
 <div class="divider"></div>${t.provisional?'<div class="warn">请编辑任务，确认四库主标签与必拍动作。</div>':''}<p class="meta">拍前核实　${esc(t.verify)}</p>
 <div class="apart"><div class="row checks">${['差异化','历史延续','品牌沉淀'].map((l,k)=>`<label><input type="checkbox" data-gate="${i}:${k}" ${t.checks[k]?'checked':''} ${!editable()?'disabled':''}>${l}</label>`).join('')}</div>
 ${btn('task:'+i,'查看人选','Users','text')}</div></div>`).join('')}</div>`
}
function issues(){
 const list=checkGates();return list.length?`<div class="warn"><b>需要处理 ${list.length} 项</b>${list.map(s=>`<div>${esc(s)}</div>`).join('')}</div>`:`<div class="notice">${ico('ShieldCheck')} 主推覆盖所有任务，备选比例和总费用通过检查。模拟材料仅供内审演练。</div>`
}
function seat(t,i,k){
 const id=t[k];return `<div class="seat"><span class="slot ${k}">${k==='lead'?'主推':'备选'}</span>${id!==null?`<button class="plain" data-a="viewseat:${i}:${id}">${acct(id,36)}</button><strong>${money(fee(id))}</strong>`:'<span class="muted">暂缺</span>'}<div class="actions">${id!==null&&k==='lead'&&t.alt!==null?ib('swap:'+i,'主备互换','ArrowLeftRight'):''}${btn('task:'+i,id===null?'选人':'调整','','text')}</div></div>`
}
function roster(){
 const v=total(),d=P.budget-v;
 return heading('方案与提报',stages[P.stage]+' · 备选不计入主推费用',btn('c:plans','组合推演','Columns2','tint')+btn('csv','内部清单','Download')+btn('c:client','客户评审','Presentation','primary'))+
 `<div class="block"><div class="apart"><h3>达人费用</h3>${badge(d<0?'超支 '+money(-d):'剩余 '+money(d),d<0?'amber':'')}</div><div class="summaryNum">${money(v)} <span>/ ${money(P.budget)}</span></div><div class="track"><i style="width:${Math.min(v/P.budget*100,100)}%;${d<0?'background:#c57731':''}"></i></div><div class="apart"><small>共 ${P.tasks.length} 条素材 · 主推 ${P.tasks.filter(t=>t.lead!==null).length} 人 · 备选 ${P.tasks.filter(t=>t.alt!==null).length} 人</small>${btn('plan','优化组合','Sparkles','text')}</div></div>
 <div class="sectionHead"><h2>任务分工</h2>${btn('snap','保存方案版本','Bookmark','text')}</div>
 <div class="pile">${P.tasks.map((t,i)=>`<div class="block"><div class="apart"><h3>${esc(t.title)}　${badge(t.kind,'gray')}</h3>${btn('lock:'+i,t.locked?'已锁定':'锁定',t.locked?'LockKeyhole':'LockOpen','text')}</div><p class="meta">${esc(t.must)}</p>${seat(t,i,'lead')}${seat(t,i,'alt')}</div>`).join('')}
 ${issues()}<div class="actions right">${P.stage==='draft'?btn('submitReview','发起内部复核','ClipboardCheck','primary'):P.stage==='review'?btn('backdraft','退回调整')+btn('approve','模拟负责人确认','Check','primary'):btn('backdraft','重新编辑')+btn('go:after','交付复盘','ChartNoAxesCombined','primary')}</div>
 ${P.asks.length?`<div class="block"><h3>补证清单</h3>${P.asks.map(a=>`<div class="apart"><p>${esc(a.label)}</p>${btn('resolve:'+a.uid+':'+a.id,'复核','','text')}</div>`).join('')}</div>`:''}
 ${P.versions.length?`<div class="block"><h3>方案版本</h3>${P.versions.map((v,i)=>`<div class="apart"><p>${esc(v.title)} · ${money(total(v.tasks))}</p>${btn('restore:'+i,'查看并恢复','','text')}</div>`).join('')}</div>`:''}</div>`
}
function ideas(){
 return heading('创意征集','让熟悉目的地的创作者提交拍法。采纳后转成待确认任务。',btn('pitch','录入提案','Plus')+btn('call','新建征集','Megaphone','primary'))+
 (P.calls.length?`<div class="pile">${P.calls.map((c,i)=>`<div class="block"><div class="apart"><b>${esc(c.title)}</b>${badge('征集草稿')}</div><p>${esc(c.text)}</p><div class="apart"><small>单条上限 ${money(c.max)} · 截至 ${esc(c.due)}</small>${btn('copycall:'+i,'复制邀约','Copy','text')}</div></div>`).join('')}</div>`:'')+
 `<div class="sectionHead"><h2>创作者提案</h2><small>${P.pitches.filter(a=>!a.state).length} 份待审</small></div><div class="pile">${P.pitches.map((p,i)=>`<article class="block pitch">${shot(p.img)}<div><div class="apart"><b>${esc(p.author)} · ${money(p.price)}</b>${badge(p.state||'待审',p.state?'gray':'amber')}</div><h3>${esc(p.title)}</h3><p>${esc(p.copy)}</p><small>预计拍摄 ${esc(p.date)}</small>${p.feedback?`<p>反馈 · ${esc(p.feedback)}</p>`:''}<div class="actions">${p.state==='已采纳'?btn('go:brief','核对拍摄任务','ListChecks','text'):p.state?btn('recover:'+i,'重新评审','','text'):btn('adopt:'+i,'采纳为任务','Check','tint')+btn('decline:'+i,'退回建议','','subtle')}</div></div></article>`).join('')||empty('还没有创作提案。可以先写征集要求，再录入达人想法。',btn('pitch','录入提案','Plus'))}</div>`
}
function after(){
 const ready=['approved','done'].includes(P.stage),done=P.tasks.filter(t=>P.results[t.uid]).length;
 return heading('交付复盘','演示订单按同一日期核对，未提供的分项保留为空。',btn('dy:guide','投后数据来源','FileText')+btn('go:roster','查看名单','ListChecks'))+
 (!ready?`<div class="notice">请先在提报名单中完成内部复核，确认当期人选和粉丝快照。</div>`:`<div class="notice">已录入 ${done} / ${P.tasks.length} 条交付 · 粉丝量以本次名单确认时为准。</div>`)+
 `<div class="pile topgap">${P.tasks.map((t,i)=>{const a=P.results[t.uid];return `<div class="block"><div class="apart"><h3>${esc(t.title)}</h3>${badge(a?(a.ok==='通过'?'已验收':'须返工'):ready?'待录入':'待确认','gray')}</div><p>${esc(t.must)}</p>
 ${t.lead!==null?acct(t.lead,38):''}
 ${a?`<div class="facts"><span><small>总播放</small><b>${dyMetricCount(a.full)}</b></span><span><small>自然播放</small><b>${dyMetricCount(a.org)}</b></span><span><small>付费播放</small><b>${dyMetricCount(a.paid)}</b></span><span><small>冻结粉丝量</small><b>${P.frozen[t.uid]/10000} 万</b></span><span><small>自然播放达成率</small><b>${dyReach(a.org,P.frozen[t.uid])}</b></span></div><p>复盘 · ${esc(a.note)}</p><small>${esc(a.source)} · 截至 ${esc(a.date)}</small>`:''}
 <div class="actions">${btn('deliver:'+i,'拍摄简报','FileText')}${ready?btn('result:'+i,a?'更新验收':'录入交付','ClipboardCheck','primary'):''}</div></div>`}).join('')}</div>
 ${ready?`<div class="actions right topgap">${btn('report','导出复盘','Download') }${btn('complete','完成复盘','Check','primary',P.stage==='done'?'disabled':'')}</div>`:''}`
}
function library(){return heading('达人档案','打开档案，核对能力、受众、报价和合作记录。',btn('c:forms','自荐审核','ListChecks')+btn('c:creator','达人自荐','UserPlus','primary')+btn('go:connect','抖音接入','Copy')+refButton())+`<div class="tools"><div class="row searchcell">${ico('Search')}<input id="libquery" placeholder="搜昵称、城市、能力或作品"></div></div><div id="liblist" class="pile"></div>`}
function paintLib(){
 const q=el('#libquery').value;
 let list=talent.filter(c=>inPool(c.id)&&[c.name,c.city,c.cat,c.skills.map(term),c.works.flat()].join().includes(q));
 if(sight.length)list.sort((a,b)=>sight.indexOf(a.id)-sight.indexOf(b.id));
 el('#liblist').innerHTML=(sight.length?'<div class="notice">按参考图色彩相似度排序 · '+btn('clearref','重置','','text')+'</div>':'')+list.map(c=>`<button class="librow" data-a="c:profile:${c.id}">${acct(c.id,44)}<span class="minishots">${c.works.map(w=>shot(w[0],w[1])).join('')}</span><span class="libcat">${c.cat}<small>${c.skills.map(term).join(' / ')}</small></span><b>${money(fee(c.id))}</b>${ico('ChevronRight',16)}</button>`).join('')||empty('没有匹配的记录。')
}
function dict(){return heading('标签与案例','42 个维度 · 168 个标签 · 32 条策划示例')+`<div class="tabs dictionary">${['P','M','A','S','C'].map((k,i)=>btn('tab:'+k,['产品 40','动机 48','能力 40','结构 40','案例 32'][i],'',k===tab?'sel':'')).join('')}</div><div class="row searchcell"><input aria-label="搜索标签与案例" placeholder="按名称、编码、动作或场景搜索" id="lex"></div><div class="pile topgap" id="words"></div>`}
function paintTerms(){
 const q=el('#lex').value.toLowerCase(),a=tab==='C'?cases:tags;
 el('#words').innerHTML=a.filter(t=>t[0].startsWith(tab)&&t.join().toLowerCase().includes(q)).map(t=>`<button class="lexrow" data-a="term:${t[0]}"><span class="num">${t[0]}</span><span><b>${tab==='C'?t[2]:t[3]}</b>　<small>${tab==='C'?t[1]:t[2]}</small><span class="def">${tab==='C'?t.slice(5,9).map(term).join(' · '):t[5]}</span></span>${ico('ChevronRight')}</button>`).join('')||empty('未找到相关标签。')
}

