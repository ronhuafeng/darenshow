const el=s=>document.querySelector(s),els=s=>[...document.querySelectorAll(s)],esc=x=>String(x??'').replace(/[<>&"']/g,m=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[m]));
const money=n=>'¥'+Number(n||0).toLocaleString('zh-CN',{maximumFractionDigits:2}),nm=id=>talent[id]?.name||'暂缺',time=()=>new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}),pct=n=>Math.round(n*1000)/10+'%';
const ico=(k,n=18)=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]||''}</svg>`;
const btn=(a,txt,icon='',cs='',ds='')=>`<button type="button" class="${cs}" data-a="${a}" ${ds}>${icon?ico(icon,17):''}${txt}</button>`;
const ib=(a,label,icon,cs='')=>btn(a,'',icon,'ib '+cs,`aria-label="${esc(label)}" title="${esc(label)}"`);
const badge=(s,c='')=>`<span class="badge ${c}">${s}</span>`;
const face=(id,size=42)=>id>=12?`<span class="face guest g${id}" style="--s:${size}px">${nm(id)[0]}</span>`:`<span class="face" aria-hidden="true" style="--s:${size}px;background-position:${talent[id].face%4*100/3}% ${Math.floor(talent[id].face/4)*50}%"></span>`;
const shot=(id,lab='')=>`<span class="shot" role="img" aria-label="${esc(lab||'模拟作品画面')}"><span style="background-image:url(art/${id<12?'frames':'extra'}.webp);background-position:${id%3*50}% ${Math.floor(id%12/3)*100/3}%"></span></span>`;
const opt=(pairs,v)=>pairs.map(x=>{let [k,t]=Array.isArray(x)?x:[x,x];return `<option value="${esc(k)}" ${String(k)===String(v)?'selected':''}>${esc(t)}</option>`}).join('');
const wrap=(label,content,cl='')=>`<label class="field ${cl}"><span>${label}</span>${content}</label>`;
const field=(label,key,val,type='text',extra='required')=>wrap(label,`<input type="${type}" name="${key}" value="${esc(val)}" ${extra}>`);
const area=(label,key,val,n=3)=>wrap(label,`<textarea name="${key}" rows="${n}" required>${esc(val)}</textarea>`);
const pick=(label,key,opts,val)=>wrap(label,`<select name="${key}">${opt(opts,val)}</select>`);
const empty=(msg,action='')=>`<div class="empty">${ico('ScanSearch',28)}<p>${msg}</p>${action}</div>`;
const key='darenxiu-studio-2027-v3';
let state;try{state=JSON.parse(localStorage.getItem(key))}catch{}
if(!state?.projects?.length)state={projects:[demo()],focus:0};
let P=state.projects[state.focus],idx=0,page=({'#douyin':'connect','#discover':'hunt','#video':'film','#tasks':'hub'})[window.location?.hash]||'hub',sort='score',filter='all',query='',pair=[],sight=[],refpic='',tab='P',chat=[],pending=null,drawer='',off=false,autoOpen=false,undoStack=[],toastTimer,modalReturn=null;
const task=()=>P.tasks[idx]||P.tasks[0],editable=()=>P.stage==='draft';
const fee=(id)=>P.studio?.deals[id]?.quote||talent[id]?.fee||0,total=(arr=P.tasks)=>arr.reduce((v,t)=>v+fee(t.lead),0);
const ekey=(t,id)=>t.uid+'_'+t.version+'_'+id;
function save(){try{localStorage.setItem(key,JSON.stringify(state))}catch{say('浏览器存储受限，本次修改仅在当前页面生效。')}}
function say(s){let box=el('#toast');box.textContent=s;box.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.classList.remove('show'),3100)}
function record(what,who='Feng'){
 P.log.unshift({who,what,time:time()});P.log=P.log.slice(0,120);
}
function commit(what,change,who='Feng',refresh=true){
 undoStack.push(clone(P));if(undoStack.length>24)undoStack.shift();
 change();record(what,who);checkSupply();save();pending=null;closeLayer();if(refresh)render();say(what)
}
function undo(){
 if(!undoStack.length)return say('当前没有可撤销的操作');
 P=state.projects[state.focus]=undoStack.pop();record('撤销上次修改');save();chat=[];pending=null;idx=Math.min(P.tasks.length-1,idx);resetView();closeLayer();render();say('已恢复上一个版本')
}
function resetView(){ceiling=0;minfans=0;query='';filter='all';sort='score';sight=[];refpic='';pair=[]}
function go(name,i=idx){
 stopReel();if(name==='hub')jobFilter='all';
 if(name==='film'&&reel.job){const current=jfind(reel.job);if(current&&activeTask(current))i=taskIndex(current);else reel.job=0}
 if(name==='connect'){dyPage=0;dyFilter=''}
 page=name;idx=Math.max(0,Math.min(P.tasks.length-1,Number(i)||0));resetView();closeLayer();autoOpen=false;menu=false;render();el('#work').scrollTop=0;window.scrollTo(0,0)
}
function switchTo(i){clearWorkspace();state.focus=i;P=state.projects[i];undoStack=[];chat=[];pending=null;save();go('hub',0)}
function closeLayer(){
 dyStage=null;
 el('#layer').hidden=true;el('#layer').innerHTML='';document.body.classList.remove('withmodal');drawer='';
 if(modalReturn?.isConnected)modalReturn.focus({preventScroll:true});modalReturn=null
}
function overlay(title,content,foot='',cls='',back=''){
 if(!drawer)modalReturn=document.activeElement;
 drawer=title;let l=el('#layer');l.hidden=false;document.body.classList.add('withmodal');
 l.innerHTML=`<div class="shade" data-a="close"></div><section class="sheet ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sheetHead">${back?btn(back,'返回','','subtle'):''}<h2>${esc(title)}</h2>${ib('close','关闭','X')}</div><div class="sheetBody">${content}</div>${foot?`<div class="sheetFoot">${foot}</div>`:''}</section>`;
 l.querySelector('.sheetHead button:last-child')?.focus({preventScroll:true})
}
const submit=(form,name)=>`<button form="${form}" type="submit" class="primary">${name}</button>`;
const policyText=()=>'L'+level()+' · '+levelNames[level()-1];
function ev(t,id){
 const c=talent[id],a=t.codes[2],fit=c.skills.includes(a),exact=c.skills[0]===a,revision=P.review[ekey(t,id)],rights=P.risks[id];
 const dim=c.s.slice();dim[2]=exact?c.s[2]:fit?82:55;
 const eligibleReason=revision?.note||(exact?c.reason:fit?'具备相关题材记录，需核对两段「'+term(a)+'」证据。':'现有作品以'+c.cat+'为主，缺少「'+term(a)+'」的动作证据。');
 let status='ok',why='',reason=eligibleReason;
 if(P.studio?.deals[id]?.stage==='已婉拒'){status='ban';why='已婉拒本项目'}
 else if(P.studio?.deals[id]?.date>P.date){status='ban';why='可拍日期晚于首发日'}
 else if(P.studio?.blocks[ekey(t,id)]){status='need';why='视频复核待补证'}
 else if(c.issue==='veto'){status='ban';why='竞品排他期冲突'}
 else if(t.excluded[id]){status='out';why=t.excluded[id]}
 else if(t.provisional||!t.checks.every(Boolean)){status='pause';why=t.provisional?'待定义素材任务':'内容点三性尚未全部确认'}
 else if(!fit||(!revision&&(c.issue==='evidence'||!exact))){status='need';why='缺独立原作证据'}
 else if(c.issue==='rights'&&!rights){status='need';why='待确认商业授权'}
 const value=dim.reduce((s,n,i)=>s+n*weights[i],0)/100;
 if(status==='ok'&&value<70){status='out';why='未到 70 分入围线'}
 return {status,ok:status==='ok',value,score:status==='ok'?value:null,dim,why,reason,fit,exact,revision}
}
function rows(t){return talent.filter(c=>inPool(c.id)&&c.skills.includes(t.codes[2])).map(c=>({...c,fee:fee(c.id),...ev(t,c.id)})).sort((a,b)=>(b.score??(b.status==='need'?-1:-2))-(a.score??(a.status==='need'?-1:-2)))}
const checkGates=()=>{
 const err=[],seen=new Set();let n=0;
 P.tasks.forEach((t,i)=>{
  if(t.lead===null)err.push(t.title+' 缺主推');
  if(t.provisional)err.push(t.title+' 请先编辑任务并核实四个编码');if(!t.checks.every(Boolean))err.push(t.title+' 待确认三性');
  for(let id of [t.lead,t.alt])if(id!==null){
   if(seen.has(id))err.push(nm(id)+' 重复占位');seen.add(id);
   let r=ev(t,id);if(!r.ok)err.push(nm(id)+' '+r.why)
  }
  if(t.alt!==null)n++;
  if(t.kind==='搜索'&&P.tasks.some((q,j)=>q.kind==='种草'&&q.place===t.place&&j>i))err.push(t.title+' 的发布顺序早于同内容点种草稿');
 });
 const backups=Math.ceil(P.tasks.length*.3);
 if(n<backups)err.push('还缺 '+(backups-n)+' 位备选');
 if(total()>P.budget)err.push('超预算 '+money(total()-P.budget));
 return [...new Set(err)]
}
function assigned(id,t){return id===t.lead?'主推':id===t.alt?'备选':''}
function busy(id,t){return P.tasks.find(x=>x.uid!==t.uid&&assigned(id,x))}
function assign(id,pos,t=task()){
 if(!editable()||t.locked)return say('先解锁任务或退回草稿');
 if(id!==null&&(!ev(t,id).ok||!inPool(id)))return say('尚未满足入围条件');
 if(id!==null&&busy(id,t))return say('该账号已在其他任务中，先移出原席位');
 const other=pos==='lead'?'alt':'lead';
 if(t[pos]===id)return;
 commit(t.title+' · '+(pos==='lead'?'主推':'备选')+(id===null?'已移出':'改为'+nm(id)),()=>{
 if(id!==null&&t[other]===id)t[other]=t[pos];
 t[pos]=id
 })
}
const stages={draft:'选人草稿',review:'内部复核',approved:'提案已确认',done:'已复盘'};

const pageNames={hub:'任务中心',hunt:'主动寻人',film:'视频理解',brief:'需求诊断',match:'达人匹配',roster:'方案与提报',crm:'商务跟进',after:'交付复盘',library:'达人档案',ideas:'创意征集',memory:'组织记忆',tags:'标签与案例',connect:'抖音接入',ledger:'数据与权限'};
let menu=false;
const sideItems=[['hub','Panels'],['hunt','Radar'],['film','Film'],['brief','FileText'],['match','ScanFace'],['roster','ListChecks'],['crm','Messages'],['after','ChartNoAxesCombined'],['library','UsersRound'],['ideas','Lightbulb'],['memory','Bookmark'],['tags','Layers'],['connect','Copy'],['ledger','ShieldCheck']];
const fullWork=()=>['hub','hunt','film','crm','memory','ledger'].includes(page);
function sidebar(){
 const stats=work().jobs.filter(j=>jobStatus(j)==='wait').length;
 return `<aside class="nav"><button class="brand" data-a="go:hub"><img src="art/logo.svg" alt="" width="34"><b>${productName}</b></button>
 ${sideItems.map(([id,ic],i)=>`${[0,3,8].includes(i)?'<div class="sideSection">'+({0:'智能工作台',3:'项目协作',8:'资源与数据'})[i]+'</div>':''}<button class="navItem ${page===id?'on':''}" data-a="go:${id}" ${page===id?'aria-current="page"':''}>${ico(ic,18)}${pageNames[id]}${id==='hub'&&stats?'<small>'+stats+'</small>':id==='ideas'&&P.pitches.some(x=>!x.state)?'<small>'+P.pitches.filter(x=>!x.state).length+'</small>':''}</button>`).join('')}
 <div class="spacer"></div>
 <button class="user" data-a="settings"><span class="avatarF">F</span><span>Feng<small>负责人 · L${level()} 授权</small></span>${ico('Settings2',16)}</button></aside>`
}
function render(){
 let frame=el('#frame'),scroll=el('#work')?.scrollTop||0;
 stopReel();frame.className=[fullWork()?'wideStage':'',off?'hideagent':'',menu?'menu':'',autoOpen?'autoOpen':''].join(' ');
 frame.innerHTML=sidebar()+`<header class="top">${ib('menu','打开导航','Menu','menuBtn')}<span class="crumb">项目空间 ${ico('ChevronRight',15)}</span>${btn('projects','<span>'+esc(P.title)+'</span>'+ico('ChevronsUpDown',15),'','projectpick')}
 <span class="demo">交互原型</span><div class="spacer"></div>${btn("new","新建项目","Plus","subtle mkProj")}${btn("c:roles","切换视角","UsersRound","subtle mkRoles")}${ib('undo','撤销上一步 · Ctrl Z','Undo2',undoStack.length?'':'muted')}${ib('history','查看操作记录','History','topHist')}<i class="vsep"></i>${btn('toggleai','<span class="miniOrb"></span>'+assistantName,'','agentBtn')}</header>
 <main id="work"><div class="inner" id="canvas"></div></main><aside id="agent"></aside>
 <button class="veil" data-a="veil" aria-label="收起侧栏"></button>`;
 el('#canvas').innerHTML=({hub,hunt,film,ledger,crm,memory,brief,connect,match,ideas,roster,after,library,dict})[page==='tags'?'dict':page]();
 if(page==='match')refreshCards();
 if(page==='tags')paintTerms();if(page==='library')paintLib();
 agent();el('#work').scrollTop=scroll;if(page==='film')mountLocal();scheduleJobs()
}
const heading=(title,desc,actions='')=>`<div class="heading"><div><h1>${title}</h1>${desc?`<p>${desc}</p>`:''}</div><div class="actions">${actions}</div></div>`;

