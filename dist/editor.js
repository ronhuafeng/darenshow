function showDetail(id,part=0){
 const t=task(),c=talent[id],r=ev(t,id),w=c.works[part],pickable=r.ok&&editable()&&!t.locked;
 const papers=P.asks.find(x=>x.uid===t.uid&&x.id===id);
 const lessons=state.projects.flatMap(p=>p.stage==='done'?p.tasks.filter(q=>q.lead===id&&q.codes[2]===t.codes[2]&&p.results[q.uid]).map(q=>({project:p.title,title:q.title,a:p.results[q.uid]})):[]);
 const act=r.ok?btn('pick:'+id,assigned(id,t)?'调整人选':'加入名单','UserPlus','primary',pickable?'':'disabled'):
 r.status==='need'&&r.fit?(papers?'':btn('ask:'+id,'加入补证清单','ListPlus'))+btn('verify:'+id,'人工复核','ClipboardCheck','primary'):r.status==='out'&&t.excluded[id]?btn('include:'+id,'恢复候选'):btn('close','知道了');
 overlay('达人与作品核验',`<div class="actions">${btn('f:open:'+id+':'+part+':'+idx,'视频理解','Film','tint')}${btn('c:profile:'+id,'完整档案','UserRound')}${btn('c:deal:'+id,'商务跟进','Messages')}</div><div class="apart">${acct(id,52)}${chipScore(r)}</div>
 <div class="facts"><span><small>报价 / 条</small><b>${money(fee(c.id))}</b></span><span><small>近 15 条均播</small><b>${c.views}万</b></span><span><small>预估 CPM</small><b>${(fee(id)/(10*c.views)).toFixed(1)} 元</b></span><span><small>山东受众</small><b>${c.local}%</b></span></div>
 <h3>${esc(t.title)} · ${term(t.codes[2])}</h3>
 <div class="${r.ok?'notice':'warn'}">${r.ok?'':esc(r.why)+'。'}${esc(r.reason)}</div>
 <div class="tabs">${c.works.map((x,k)=>btn('work:'+id+':'+k,'原作 '+(k+1)+' · '+x[1],'',part===k?'sel':'')).join('')}</div>
 <div class="still">${shot(w[0],w[1])}<span>${ico('ScanLine',16)} 模拟片段 · ${w[2]}</span></div>
 <p class="meta">模拟记录 · DRX-${id+1}-${part+1}　${nm(id)}　2026 年 12 月</p><p><strong>观察到的动作</strong>　${w[3]}</p><p><strong>反例检查</strong>　${esc(t.no)}</p>
 ${r.revision?`<div class="notice">人工记录 · ${esc(r.revision.note)}　${esc(r.revision.proof)} · 复核人 ${esc(r.revision.user)}</div>`:''}
 <div class="apart"><h3>六维评分</h3><small>合格线 70 分 · 缺证不出总分</small></div>
 <div class="meters">${dims.map((x,i)=>`<div><span>${x} <small>${weights[i]}%</small></span><div class="track"><i style="width:${r.dim[i]}%"></i></div><b>${r.dim[i]}</b></div>`).join('')}</div>
 <div class="chips">${c.skills.map(a=>btn('term:'+a,term(a),'','tag')).join('')}</div>
 ${lessons.length?'<h3>同一能力的已结案记录</h3>'+lessons.slice(-3).map(({project,title,a})=>`<div class="block"><b>${esc(project)} · ${esc(title)}</b><p>${esc(a.note)}</p><small>自然播放 ${dyMetricCount(a.org)}　付费播放 ${dyMetricCount(a.paid)} · 仅供复核，不改评分</small></div>`).join(''):''}
 <div class="meta">商务资料 · 模拟核验<br>账号、画像及均播已核对。${c.issue==='veto'?'存在排他冲突。':c.issue==='rights'&&!P.risks[id]?'授权范围待确认。':'档期与授权可用。'}<br>样片为合成画面，时间段和指标均为演示数据。</div>`,
 btn('similar:'+id+':'+part,'相似画面','ScanSearch','subtle')+(r.ok&&pickable?btn('exclude:'+id,'本题排除','','subtle'):'')+act)
}
function chooseRole(id){
 let t=task(),assignedElse=busy(id,t);
 if(!editable()||t.locked||assignedElse)return say(assignedElse?'已占用其他任务席位，请先移出。':'请先退回草稿或解除任务锁定。');
 const d=total()-fee(t.lead)+fee(id);
 overlay('确定分工',`${acct(id,48)}<h3>${esc(t.title)}</h3><p>主推 · ${nm(t.lead)}　备选 · ${nm(t.alt)}</p><p>设为主推后，项目费用为 ${money(d)}，${d>P.budget?'超出预算 '+money(d-P.budget):'预算剩余 '+money(P.budget-d)}。</p><small>同一账号只占一个席位。将备选改为主推时，原主推转为备选。</small>`,(assigned(id,t)?btn('remove:'+id,'移出名单','Minus','danger'):'')+(t.alt!==id?btn('assign:'+id+':alt','设为备选'):'')+(t.lead!==id?btn('assign:'+id+':lead','设为主推','Check','primary'):''),'compact')
}
function comparison(){
 let r=pair.map(id=>({...talent[id],...ev(task(),id)}));
 const each=(l,f)=>`<tr><th>${l}</th>${r.map(c=>`<td>${f(c)}</td>`).join('')}</tr>`;
 overlay('候选对比 · '+task().title,`<div class="tablebox"><table>${each('达人',c=>face(c.id)+'<br>'+c.name)}${each('匹配',c=>chipScore(c))}${each('依据',c=>esc(c.reason))}${each('报价',c=>money(fee(c.id)))}${each('近 15 条均播',c=>c.views+' 万') }${each('山东受众',c=>c.local+'%')}${dims.map((d,i)=>each(d,c=>c.dim[i])).join('')}${each('分工',c=>c.ok?btn('pick:'+c.id,assigned(c.id,task())||'选用','','tint'):btn('detail:'+c.id,'复核'))}</table></div>`,btn('close','返回名单'),'wide')
}
function verify(id){
 const c=talent[id],t=task();
 if(!editable())return say('请先退回草稿。');
 const right=c.issue==='rights'&&!P.risks[id],key=ekey(t,id);
 overlay(right?'确认授权凭证':'补录关键动作证据',`<p>${nm(id)}　/　${term(t.codes[2])}</p><p class="meta">仅用于模拟复核，原作及审批须由负责人实际核实。</p>
 <form id="verify" data-id="${id}" data-right="${right}">${right?field('授权记录编号','source','')+area('授权范围和期限','note','',2):
 field('独立原作 A · 编号及起止秒','source','')+field('独立原作 B · 编号及起止秒','source2','')+area('谁做了什么动作，反例为何不成立','note','',3)}
 ${field('复核人','user','')}<label class="inline"><input name="confirm" type="checkbox" required>已核实原始记录和角色归属</label></form>`,btn('detail:'+id,'返回')+submit('verify','确认复核'),'compact')
}
function termView(code){
 const isCase=code[0]==='C',item=isCase?cases.find(c=>c[0]===code):by[code];
 if(isCase)return overlay(code+' · '+item[2],`<p>${esc(item[1])} · ${esc(item[3])} · ${esc(item[4])}</p>${codeLine({codes:item.slice(5,9)})}<p>拍前核实 · ${esc(item[9])}</p>`,btn('case:'+code,'转成新任务','Plus','primary'),'compact');
 const labels=code[0]==='S'?['结构说明','标题','开场','推进','收尾']:['定义','典型信号','反例或核验条件'];
 const used=cases.filter(c=>c.includes(code));overlay(code+' · '+item[3],`<div class="chips">${badge(item[1])}${badge(item[2],'gray')}</div><small>标注对象 · ${item[4]}</small>${item.slice(5).map((v,i)=>v?`<div><h3>${labels[i]}</h3><p>${esc(v)}</p></div>`:'').join('')}<h3>原始案例 · ${used.length}</h3><div class="chips">${used.map(c=>btn('term:'+c[0],c[2],'','soft')).join('')||'原示例中没有使用该主码。'}</div>`,btn('close','关闭'),'compact')
}
function projectSwitch(){
 overlay('切换项目',`<div class="pile">${state.projects.map((p,i)=>`<button class="apart projectrow" data-a="switch:${i}"><strong>${esc(p.title)}</strong>${badge(i===state.focus?'当前项目':stages[p.stage],'gray')}</button>`).join('')}</div>`,btn('new','新建项目','Plus','primary'),'compact')
}
function projectEditor(edit){
 if(edit&&!editable())return say('请先在名单页退回草稿。');
 let p=edit?P:{title:'',people:'亲子家庭',city:'曲阜',platform:'抖音',date:'2027-03-20',goal:'激发周末出游兴趣',budget:12000};
 overlay(edit?'编辑项目简报':'新建项目',`<form id="project" data-edit="${edit}"><div class="row"><label class="upFile">${ico("FileText",16)} 导入 TXT / MD<input type="file" id="wxbrief" accept=".txt,.md,text/plain"></label>${btn("c:briefcheck","检查缺项","ScanSearch","subtle")}</div>
 ${wrap('客户需求',`<textarea id="briefbox" name="brief" rows="4" placeholder="粘贴简报，例如：鲁源村春季亲子游，预算 1.2 万，拍迎宾礼和带娃路线。" required>${esc(p.brief||'')}</textarea>`)}
 <div class="apart">${btn('sample','填入示例','FileText','subtle')}${btn('extract','解析需求','Sparkles','tint')}</div>
 <div class="meta" id="extractmsg">本地按场景关键词、目标人群和预算识别，所有结果可改。</div>
 ${field('项目名','title',p.title,'text','required maxlength="45"')}
 <div class="two">${field('目的地','city',p.city)}${field('目标人群','people',p.people)}${field('首发日期','date',p.date,'date') }${field('达人预算（元）','budget',p.budget,'number','min="1" max="99999999" required')}</div>
 ${field('当前阶段的单一目标','goal',p.goal)}
 ${edit?'<p class="meta">仅改预算会重算余量。修改其他项目资料将清空本次人选和锁定，需重新确认任务及资质。</p>':`<h3>拍摄任务模板 · 可多选</h3><div class="templates">${presets.map((x,i)=>`<label class="inline"><input type="checkbox" name="preset" value="${i}">${x.title}　<small>${x.kind}</small></label>`).join('')}</div><small>无匹配模板时保留一条自定义草稿。新项目须先确认标签与三性。</small>`}
 </form>`,btn('close','取消')+submit('project',edit?'保存简报':'生成任务草稿'))
}
function extract(){
 const f=el('#project'),v=f.elements.brief.value.trim();
 if(!v)return say('先填入一段项目需求');
 const hints=[/迎宾|行礼|礼仪|鲁源村/,/攻略|少走|路线|推车|带娃|回头路/,/鼓|剧场|课文/,/造纸|手作/,/八仙|接戏|NPC|互动剧/i,/海岛|住一晚|住宿|轮船/,/穹顶|建筑|佛顶/,/接驳|长辈|父母/,/动物|观察/,/自驾|小火车/,/化石|科学讲解/,/身高|分流|分组/];
 const m=hints.map((r,i)=>r.test(v)?i:-1).filter(i=>i>=0);
 const b=v.replaceAll(',','').match(/(?:预算|费用|不超过|¥|￥)\s*(?:是|为|到|约|控制在|上限|[:：])?\s*([\d.]+)\s*(万|千|k|K)?/);
 if(b&&Number(b[1]))f.elements.budget.value=Math.round(+b[1]*(b[2]==='万'?10000:b[2]?1000:1));
 const dt=readDay(v);if(dt)f.elements.date.value=dt;
 const city=v.match(/曲阜|济宁|南京|徐州|常州|烟台|连云港|淮安|青岛|济南/);
 if(city)f.elements.city.value=city[0];
 const who=v.match(/亲子家庭|亲子|情侣|银发|大学生|年轻人|毕业生|长辈|朋友结伴/);
 if(who)f.elements.people.value=who[0]==='亲子'?'亲子家庭':who[0];
 const objective=v.match(/(?:目标|希望|主打|重点)[为是：:\s]*([^，。\n]{3,48})/);if(objective)f.elements.goal.value=objective[1];
 if(!f.elements.title.value)f.elements.title.value=v.split(/[，。；,\s]/)[0].slice(0,22);
 f.querySelectorAll('[name=preset]').forEach(x=>x.checked=m.includes(+x.value));
 el('#extractmsg').textContent=(f.dataset.edit==='true'?'保留已有任务':m.length?'命中 '+m.length+' 个任务模板':'未匹配模板，将生成自定义草稿')+'。'+(b?'已提取预算。':'未识别预算，保留表单值。')+'请确认人群和日期。'
}
let editorData;
function taskEditor(i=-1,initial=presets[0],pitch=-1){
 if(!editable())return say('请先退回草稿以调整任务。');
 if(i>=0&&P.tasks[i].locked)return say('请先在名单页解除锁定。');
 let t=i>=0?P.tasks[i]:initial;editorData={i,pitch,initial};
 overlay(i>=0?'修改拍摄任务':pitch>=0?'采纳为拍摄任务':'新建拍摄任务',`<form id="taskform">
 ${i===-1&&pitch<0?pick('载入示例','ex',[['-1','自定义任务'],...presets.map((x,j)=>[j,x.title])],presets.indexOf(t)):''}
 ${field('选题','title',t.title)}${field('体验与拍摄地','place',t.place)}
 <div class="two">${pick('传播类型','kind',['种草','搜索'],t.kind)}${pick('达人职能','role',['创意类','碎片类','攻略Vlog','城市KOC'],t.role)}</div>
 <h3>四库主标签</h3><div class="two">${['P','M','A','S'].map((k,j)=>pick(['产品体验','用户动机','必需能力','创意结构'][j],k,tags.filter(z=>z[0][0]===k).map(z=>[z[0],z[0]+' '+z[3]]),t.codes[j])).join('')}</div>
 ${area('必拍动作与验收标准','must',t.must,3)}${area('不足以证明能力的情形','no',t.no,2)}${area('拍摄前核实','verify',t.verify,2)}
 <small>按任务版本重新选人。修改后会清空本题旧席位，保留可撤销记录。</small>
 </form>`,(i>=0&&P.tasks.length>1?btn('deletetask:'+i,'移除此题','Trash2','danger'):'')+btn('close','取消')+submit('taskform','保存任务'))
}
function freeform(type,arg){
 let data={
 exclude:['本题排除',area('具体原因 · 只影响这条任务','note','',3),'确认排除'],
 decline:['给创作者的建议',area('退回原因 · 仅记入项目','note','',3),'记录反馈'],
 ask:['补证要求',area('交给运营核实的内容','note',nm(arg)+' · '+(type==='ask'?ev(task(),arg).why:''),3),'加入清单'],
 call:['新建创意征集',field('征集方向','title',task().place+' · '+term(task().codes[1]))+area('创作者需提交的想法和条件','text','围绕「'+task().title+'」提交一个拍法、两条类似原作及预计拍摄时间。'+task().verify,4)+field('单条最高预算（元）','max',Math.floor(P.budget/P.tasks.length),'number','min="1" required')+field('截止日期','due',P.date,'date'),'保存征集草稿'],
 pitch:['录入达人提案',field('提交人','author','')+field('选题','title','')+area('具体拍法','copy','')+field('报价（元）','price',3500,'number','min="1" required')+field('预计拍摄','date',P.date,'date')+pick('关联内容模板','preset',presets.map((p,i)=>[i,p.title]),0),'保存提案'],
 snap:['保存方案版本',field('版本名称','title','方案 '+(P.versions.length+1)),'保存版本'],
 result:['录入交付结果','<small>此处为模拟名单复盘，数据会保存在本机。仅填示例编号。真实项目请在获准系统中按客户、任务、订单和作品核验。</small>'+field('作品号或报告索引','source',P.results[arg]?.source||'')+field('星图任务号（选填）','xt',P.results[arg]?.xt||'','text','')+field('星图订单号（选填）','order',P.results[arg]?.order||'','text','')+field('统计截止日期','date',P.results[arg]?.date||P.date,'date')+'<small>照报表填写。只有总播放时，明细留空。系统不会推算未提供的分项。</small>'+field('总播放','full',P.results[arg]?.full??'','number','min="0"')+field('自然播放','org',P.results[arg]?.org??'','number','min="0"')+field('付费播放','paid',P.results[arg]?.paid??'','number','min="0"')+pick('关键动作验收','ok',['通过','须返工'],P.results[arg]?.ok||'通过')+area('履约情况与可复用经验','note',P.results[arg]?.note||'',3),'保存记录']
 }[type];overlay(data[0],`<form id="generic" data-kind="${type}" data-arg="${Number.isInteger(arg)?arg:''}">${data[1]}</form>`,btn('close','取消')+submit('generic',data[2]),'compact')
}
function historyView(){
 overlay('操作记录',`<p class="meta">当前项目 · 本机保存 · 最多可撤销本次会话的 24 次修改。</p>${P.log.map(x=>`<div class="historyitem"><small>${esc(x.time)}　${esc(x.who?.endsWith('助手')?assistantName:x.who)}</small><p>${esc(x.what)}</p></div>`).join('')||'暂无操作'}`,btn('undo','撤销上一步','Undo2','soft',undoStack.length?'':'disabled'))
}
function settings(){
 overlay('助手授权范围',`<h3>${esc(P.title)}</h3>${[['ask','修改前询问','助手提出人选与费用变化，确认后再改名单。'],['auto','授权调整草稿','收到指令后，在原预算内自动换人。保留锁定席位，可随时撤销。']].map(([k,l,s])=>`<button class="choice ${P.policy===k?'chosen':''}" data-a="policy:${k}"><b>${l}</b><span>${s}</span></button>`).join('')}
 <div class="notice">预算变动、补证确认、提案审批由人决定。任何模式均不会外发消息、付款或写入飞书。</div>
 <small>原型通过本地规则解析指令，以模拟数据演示。项目仅保存在当前浏览器。快捷键 Ctrl / ⌘ + K 唤起助手，Ctrl / ⌘ + Z 撤销修改。</small>`,btn('reset','重置示例','','danger')+btn('close','完成','','primary'),'compact')
}

function client(){
 const locked=['approved','done'].includes(P.stage),label=locked?'客户提案':'内部预览 · 待确认';
 const view=`<div class="paper"><div class="printhead"><small>${productName}　 /　${label}</small><h1>${esc(P.title)}</h1><p>${esc(P.goal)} · ${esc(P.people)} · 抖音</p></div><div class="apart"><b>${P.tasks.length} 条拍摄任务</b><span>主推费用 <b>${money(total())}</b>　预算 ${money(P.budget)}</span></div>
 ${P.tasks.map((t,i)=>`<div class="printblock"><small>第 ${i+1} 条　${t.kind} · ${esc(t.place)}</small><h2>${esc(t.title)}</h2><p>${esc(t.must)}</p>
 ${t.lead===null?'<b>人选待定</b>':`<div class="apart">${acct(t.lead)}<b>${money(fee(t.lead))}</b></div><p>推荐依据　${esc(talent[t.lead].skills[0]===t.codes[2]?talent[t.lead].reason:'本项目已复核其「'+term(t.codes[2])+'」作品。')}</p>`}<p>备选　${nm(t.alt)}　${t.alt!==null?money(fee(t.alt)):''}</p><p class="meta">现场配合　${esc(t.verify)}</p></div>`).join('')}
 <small>模拟提案 · 为演示使用虚构账号，无真实合作效力。报价不含投流。首发计划 ${esc(P.date)}。</small></div>`;
 overlay('客户版预览',view,btn('close','返回')+btn('print','打印 / 存为 PDF','Printer','primary'),'wide')
}
function deliver(i){
 const t=P.tasks[i];overlay('创作简报',`<div class="paper"><div class="printhead"><small>${productName} / 模拟创作要求</small><h2>${esc(t.title)}</h2><p>${esc(P.title)} · ${nm(t.lead)}</p></div><p>受众　${esc(P.people)}　/　${esc(t.kind)}　/　${esc(t.role)}</p>
 <h3>必拍动作</h3><p>${esc(t.must)}</p><h3>创作建议 · ${term(t.codes[3])}</h3>
 ${by[t.codes[3]].slice(7,10).map((x,j)=>`<p>${['开场','推进','收尾'][j]}　${esc(x)}</p>`).join('')}
 <h3>验收与边界</h3><p>以下内容不足以验收　${esc(t.no)}</p><p>拍前核实　${esc(t.verify)}</p><small>创作者可自主调整对白、镜头和节奏。该简报为本地演示草案，未对外发送。</small></div>`,btn('close','关闭')+btn('print','打印 / 存为 PDF','Printer','primary'))
}
function reference(){
 overlay('以图找人',`<p>从参考画面找相似作品，再检查达人是否能完成任务。</p><div class="refs">${[0,4,3,7,9,10].map(i=>`<button class="plain" data-a="ref:${i}" aria-label="用第 ${i+1} 张参考图检索">${shot(i)}</button>`).join('')}</div>
 <label class="upload">${ico('ImagePlus',24)} 上传一张参考图<input id="refinput" type="file" accept="image/png,image/webp,image/jpeg"></label><small>本地比较颜色分布和构图区域，不上传原图。相似结果仅供发现候选，不会修改资格与评分。</small>`,btn('close','返回'),'compact')
}
async function visualSearch(input){
 try{
 const frames=await Promise.all(['frames','extra'].map(src=>{let img=new Image();img.src='art/'+src+'.webp';return img.decode().then(()=>img)}));
 const c=document.createElement('canvas');c.width=12;c.height=12;const g=c.getContext('2d',{willReadFrequently:true});
 const vec=(img,col=0,row=0,n=1,m=1)=>{
  const w=img.width/n,h=img.height/m;
  g.drawImage(img,col*w+1,row*h+1,w-2,h-2,0,0,12,12);
  return Array.from(g.getImageData(0,0,12,12).data)
 };
 const read=id=>vec(frames[+(id>=12)],id%3,Math.floor(id%12/3),3,4);
 let v;if(typeof input==='number')v=read(input);else{let img=await createImageBitmap(input);v=vec(img);img.close()}
 const dist=id=>read(id).reduce((s,x,i)=>s+(x-v[i])**2,0);
 sight=talent.filter(c=>inPool(c.id)).map(c=>[c.id,Math.min(...c.works.map(w=>dist(w[0])))]).sort((a,b)=>a[1]-b[1]).map(a=>a[0]);
 filter='all';sort='score';query='';closeLayer();if(page!=='library'&&page!=='match')page='library';render();say('已按画面相似度重排，匹配分保持不变')
 }catch{say('暂时无法读取图片，请选择 JPG、PNG 或 WebP。')}
}
function changeConfirm(title,text,action,lab='确认'){
 overlay(title,`<p>${esc(text)}</p>`,btn('close','取消')+btn(action,lab,'Check','primary'),'compact')
}
function reviewSheet(){
 const ok=!checkGates().length;
 overlay(P.stage==='draft'?'内部复核单':'项目负责人确认',`${issues()}<p>项目　${esc(P.title)}<br>主推费用　${money(total())} / ${money(P.budget)}</p>
 ${P.tasks.map(t=>`<div class="block"><b>${esc(t.title)}　·　${nm(t.lead)}</b><p>${esc(t.verify)}</p></div>`).join('')}
 ${ok?`<form id="reviewform">${['已核实现场与许可、三性和排期','已核实原作、受众及近 15 条均播','已确认风险、报价、档期和授权凭证'].map(s=>`<label class="inline"><input type="checkbox" required>${s}</label>`).join('')}</form>`:''}<small>复核仅在此原型中模拟，不会提交至飞书或触发真实审批。负责人确认后冻结本名单的粉丝量。</small>`,btn('close','返回')+(ok?submit('reviewform',P.stage==='draft'?'进入复核':'确认并冻结名单'):''),'compact')
}
function exportRows(report=false){
 let rows=[report?['项目','任务','主推','星图任务号','星图订单号','作品或报告','统计截止','总播放','自然播放','付费播放','冻结粉丝量','达成率','动作验收','复盘意见']:['项目','任务','版本','状态','产品','动机','能力','结构','要求','角色','账号','报价','匹配分','推荐依据','核实项']];
 P.tasks.forEach(t=>{
  if(report){let a=P.results[t.uid];if(a)rows.push([P.title,t.title,nm(t.lead),a.xt??'',a.order??'',a.source,a.date,a.full??'',a.org??'',a.paid??'',P.frozen[t.uid],dyReach(a.org,P.frozen[t.uid]),a.ok,a.note])}
  else for(let [k,id]of [['主推',t.lead],['备选',t.alt]])rows.push([P.title,t.title,t.version,stages[P.stage],...t.codes.map(term),t.must,k,nm(id),fee(id),id!==null?ev(t,id).score??'待核':'',id!==null?ev(t,id).reason:'',t.verify])
 });
 if(rows.length===1)return say('还没有交付记录。');
 const d=rows.map(r=>r.map(x=>'"'+String(x).replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+d],{type:'text/csv;charset=utf-8'}));a.download=productName+'-'+(report?'复盘':'内部名单')+'-模拟数据.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
