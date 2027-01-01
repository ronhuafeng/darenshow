const fs=require("fs"),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf-8'),sources=Array.from(html.matchAll(/<script src="(.*?)"/g),m=>fs.readFileSync('dist/'+m[1],'utf-8')).join('\n');
const data={},listeners={},captures={},elements={};
function element(k){return elements[k]??=({classList:{add(){},remove(){},toggle(){}},style:{},hidden:false,innerHTML:'',value:'',closest(){},focus(){},scrollTop:0,querySelector(q){return element(q)}})}
const document={documentElement:{style:{setProperty(){}}},querySelector:q=>element(q),querySelectorAll:()=>[],body:element('body'),addEventListener:(k,fn)=>listeners[k]=fn};
const window={scrollTo(){},print(){}},localStorage={getItem:k=>data[k],setItem:(k,v)=>data[k]=v},mockForm=class extends Map{constructor(o){super(Object.entries(o.fd))}getAll(key){return this.get(key)||[]}};
const tests=()=>{
 const hit=k=>act(k,{textContent:k});
 const sub=(id,fd,dataset={})=>listeners.submit({preventDefault(){},target:{id,dataset,fd,elements:{}}});
 const capture=(where,part='#canvas')=>{let s=el(part).innerHTML;assert(!s.includes('undefined'),where);captures[where]=s;};
 {
 const reset5=()=>{hit('resetok');assert.equal(page,'hub');};
 const panel5=a=>{hit(a);capture('modal-'+a,'#layer');closeLayer()};
 assert.equal(page,'hub');assert.equal(work().jobs.length,3);assert.equal(jobStatus(jfind(1)),'wait');assert.equal(usedCost(),6);capture('home5');
 for(const a of ['w:job:1','w:job:2','w:job:3','c:diagnose','c:roles','c:creator','c:forms','c:client','c:response:0:1','c:inbox','c:message:0','c:deal:1','c:choose','c:note','c:plans','c:plans:2:9700','c:plans:0:5000','c:plans:0:12000:0','c:profile:0:0:0','c:profile:0:0:1','c:profile:0:0:2','c:profile:0:0:3','c:profile:12:0:3','c:reverse:0','settings'])panel5(a);
 for(const a of ['wait','hold','done','run','all']){hit('w:filter:'+a);capture('jobfilter-'+a)}
 assert(readDay('时间为2027年3月9日')==='2027-03-09');assert(diagnosis('预算 9000，亲子周末').includes('现场许可'));
 hit('w:video:1:0');assert.equal(reel.pos,3);assert.equal(filmCuts().length,6);
 for(let i=0;i<6;i++){hit('f:cut:'+i);assert.equal(reel.pos,i);captures['clip'+i]=el('#canvas .filmGrid').outerHTML}
 hit('f:part:1');assert.equal(filmCuts().length,1);capture('clipB');hit('f:part:0');panel5('f:review:yes');
 const doc5={from:'00:18',to:'00:34',source:'作品一',note:'孩子主动示范'};
 sub('fsEvidence',doc5,{kind:'yes'});assert.equal(jfind(1).checked[0],'已通过');assert.equal(work().proofs.length,1);capture('proofjob','#layer');hit('w:finish:1');assert.equal(jfind(1).status,'done');assert.equal(total(),10700);
 sub('fsEvidence',doc5,{kind:'no'});assert(!ev(task(),0).ok);assert(checkGates().length>0);assert.equal(P.asks[0].id,0);capture('rejectjob','#layer');hit('undo');assert(ev(task(),0).ok);
 hit('w:video:1:13');hit('f:join');assert(inPool(13));assert(!ev(task(),13).ok);
 sub('verify',{source:'证据一',source2:'证据二',note:'审核完毕',user:'项目负责人'},{id:'13',right:'false'});assert(ev(task(),13).ok);
 hit('f:open:12:0:0');assert.equal(filmCuts()[3][2],'借物追问');capture('street');go('memory');capture('memorywritten');
 assert.equal(parseCaptions('1\n00:00:02,030 --> 00:00:08,100\n开场\n\n2\n00:00:09,000 --> 00:00:10,200\n结束')[0].start,2.03);
 assert.equal(parseCaptions('WEBVTT\n\n00:03.200 --> 00:07.500\n<em>作品</em>')[0].text,'作品');
 assert.equal(frameDelta(new Uint8Array(32).fill(44),new Uint8Array(32).fill(89)),45);
 reset5();hit('w:toggle:2');assert.equal(jfind(2).status,'run');tickJob(jfind(2));assert.equal(jfind(2).reason,'cap');assert.equal(usedCost(),6);panel5('w:job:2');
 hit('w:raise:2');tickJob(jfind(2));tickJob(jfind(2));assert.equal(usedCost(),12);assert.equal(jfind(2).hits[0],14);assert.equal(jfind(2).reason,'review');
 reset5();go('hunt');const hun5={goal:'反过来教爸妈',index:'0',city:'',limit:'3',max:'6000',source:'mix',cap:'6'};
 sub('wsHunt',hun5);let j=jfind(4);assert(j);assert.equal(page,'hub');capture('queued');hit('w:toggle:4');tickJob(j);assert.equal(j.step,0);hit('w:toggle:4');hit('w:next:4');assert.equal(j.step,1);hit('w:next:4');assert(j.hits.includes(13));hit('w:next:4');assert.equal(j.reason,'review');
 hit('w:replace:4');let jj=jfind(5);tickJob(jj);tickJob(jj);assert(!jj.hits.some(id=>j.hits.includes(id)));hit('w:stopok:5');assert.equal(jj.status,'stop');P.tasks[0].version++;assert.equal(jobStatus(j),'old');
 reset5();sub('wsLedger',{cap:10,access:'off'});sub('wsHunt',hun5);j=jfind(4);tickJob(j);tickJob(j);assert.equal(j.reason,'scope');hit('w:free:4');tickJob(j);assert(!j.hits.includes(13));assert.equal(usedCost(),6);go('ledger');capture('ledgerUpdated');
 sub('wsHunt',{...hun5,city:'深圳',source:'own'});j=jfind(5);tickJob(j);tickJob(j);assert.equal(j.reason,'gap');panel5('w:job:5');
 reset5();hit('c:level:1');sub('wsHunt',hun5);tickJob(jfind(4));assert.equal(jfind(4).reason,'manual');hit('w:next:4');assert.equal(jfind(4).step,1);hit('c:level:2');hit('c:level:3');assert.equal(P.policy,'auto');hit('c:level:4');capture('monitor');assert(monitorBox().includes('巡检'));
 reset5();const cr5={person:'3',price:'3600',date:P.date,one:'作品 A',two:'',note:'作品 A',rights:'本项目',idea:'试试新玩法'};
 sub('csForm',cr5,{old:'-1'});assert.equal(work().forms[0].state,'待审核');panel5('c:forms');panel5('c:reject:0');sub('csReject',{reason:'补第二条'},{id:'0'});assert.equal(work().forms[0].state,'待补交');panel5('c:creator:3:0');
 sub('csForm',{...cr5,two:'作品 B'},{old:'0'});hit('c:approveok:0');assert.equal(work().forms[0].state,'已核实');assert.equal(P.pitches.length,4);assert(!ev(task(),3).ok);assert.deepEqual(matchSearch(newJob(9,task(),{source:'forms'})),[3]);
 sub('csNote',{title:'试记',body:'<script>test',task:'0'});assert(memoryRows().includes('&lt;script&gt;test'));
 sub('csReverse',{preset:'0',title:'互动任务',copy:'邀请游客参与'},{id:'0'});assert.equal(page,'ideas');assert.equal(P.pitches[0].title,'互动任务');
 reset5();sub('csFeedback',{verdict:'换人',note:'调整一下'},{id:'0'});assert.equal(task().lead,0);panel5('c:inbox');hit('c:apply:0:12000:0');assert.notEqual(task().lead,0);assert.equal(P.versions.length,1);hit('undo');assert.equal(task().lead,0);
 sub('csMsg',{body:'秘密草稿'},{id:'0'});assert.equal(work().deals[0].message,'秘密草稿');
 sub('csDeal',{stage:'洽谈中',proposal:'4700',date:P.date,note:'内部报价测试',apply:'on'},{id:'0'});assert.equal(fee(0),4700);assert.equal(total(),9600);go('crm');capture('deals5');
 hit('c:client');for(const hidden of ['秘密草稿','内部报价测试','报价','匹配分','粉丝画像','预算','¥'])assert(!el('#layer').innerHTML.includes(hidden),hidden);closeLayer();
 sub('csDeal',{stage:'已婉拒',proposal:'4700',date:P.date,note:'档期冲突'},{id:'0'});assert(!ev(task(),0).ok);assert.notEqual(strategy(0).best.ids[0],0);
 reset5();assert.equal(strategy(3).best.cost,7200);assert.equal(strategy(0,9000).best.cost,8400);assert.equal(strategy(2).best.ids[0],2);assert.equal(strategy(1).best.ids[0],0);
 console.log('PASS studio scenarios, sourcing, video, SRT, cap, autonomy, CRM, portals, memory, strategy');
 }
{
 const initial5=()=>hit('resetok');
 const cdata={goal:searchExamples[1],index:'probe4',city:'',limit:'3',max:'7000',source:'mix',cap:'6'};
 const e5={goal:{value:'在青岛找 2 位会接戏的达人，报价不超 4500 元'},index:{value:'0'},limit:{},city:{},max:{}};
 studioInput({name:'goal',form:{id:'wsHunt',elements:e5}});assert.equal(e5.index.value,'probe4');assert.equal(e5.max.value,4500);assert.equal(e5.city.value,'青岛');assert.equal(e5.limit.value,2);
 sub('wsHunt',cdata);let j=jfind(4);
 assert(j.probe);assert.equal(j.code,'A01-01');tickJob(j);tickJob(j);tickJob(j);assert.deepEqual(j.hits,[12,7]);hit('w:job:4');capture('exploration','#layer');
 hit('w:video:4:12');assert(el('#canvas').innerHTML.includes('独立试搜'));capture('npcVideo');
 sub('fsEvidence',{from:'00:16',to:'00:21',source:'街访',note:'接话'},{kind:'yes'});assert.equal(j.checked[12],'已记录');assert.equal(P.tasks.length,2);
 hit('w:video:4:7');sub('fsEvidence',{from:'00:14',to:'00:23',source:'角落',note:'没有回应对方'},{kind:'no'});assert.equal(P.asks.length,0);hit('w:collect:4');assert.equal(j.status,'done');assert.equal(total(),10700);
 assert.equal(cueHint('你看，应该这样放。','A02-04'),'纠正或示范');assert.equal(cueHint('排队用了10分钟','A08-03'),'用时或距离');
 initial5();hit('c:level:4');sub('csDeal',{stage:'已婉拒',proposal:'5800',date:P.date,note:'档期冲突'},{id:'0'});
 assert.equal(work().jobs.length,4);j=jfind(4);assert(j.title.includes('自动补位'));assert.equal(j.source,'own');assert.equal(task().lead,0);tickJob(j);tickJob(j);tickJob(j);assert(!j.hits.includes(0));assert.equal(usedCost(),6);checkSupply();assert.equal(work().jobs.length,4);go('hub');capture('autofind');initial5();
 hit('lock:0');hit('c:level:4');sub('csDeal',{stage:'已婉拒',proposal:'5800',date:P.date,note:'档期冲突'},{id:'0'});assert.equal(work().jobs.length,3);assert.equal(strategy(0).best,null);initial5();
 const inputs={project:P,serial:P.serial};
 sub('wsHunt',{...cdata,index:0,goal:searchExamples[0]});const old=getTimers();
 function getTimers(){return typeof window.setTimeout}
 go('hub');hit('w:next:4');hit('w:next:4');hit('w:next:4');assert.equal(jfind(4).reason,'review');
 hit('w:video:4:0');const localMock={name:'仅测试本地元数据.mp4',cues:parseCaptions('1\n00:00:02,030 --> 00:00:08,100\n应该这样'),url:'blob:example',time:0,frames:[],status:'已抽取 4 帧',duration:20};
 localMovie=localMock;hit('f:part:2');capture('localplayer');assert(el('#wxsubs').innerHTML.includes('纠正或示范'));
 el('#player').currentTime=4;el('#player').duration=20;el('#player').pause=()=>{};hit('f:review:yes');capture('localproof','#layer');closeLayer();
 localMovie=null;initial5();
 for(const a of ['c:mt:0','c:mt:1','c:mt:3','c:mt:5']){go('memory');hit(a);capture(a)}
 initial5();assert.equal(P.id,1);assert.equal(page,'hub');
 console.log('PASS cross-category sourcing, cue hints, L4 triggers, local media controls');
 }
{
 const savedTimeout=setTimeout;let q=[];
 window.setTimeout=setTimeout=(fn,d)=>{if(d===1900)q.push(fn);return 1};
 hit('w:toggle:2');assert(q.length);q.shift()();assert.equal(jfind(2).reason,'cap');hit('w:raise:2');q.shift()();assert.equal(jfind(2).step,2);q.shift()();assert.equal(jfind(2).status,'wait');assert.equal(q.length,0);
 setTimeout=savedTimeout;delete window.setTimeout;hit('resetok');
 hit('w:video:1:0');hit('f:decide');capture('decisionMenu','#layer');closeLayer();chatCommand('解释当前片段');assert(el('#agent').innerHTML.includes('复核此段'));hit('f:similar');assert.equal(page,'hunt');hit('resetok');chatCommand('查看待决策');assert(el('#agent').innerHTML.includes('处理第一项'));hit('resetok');
 console.log('PASS foreground scheduler and quick review');
 }

 assert.equal(P.title,'鲁源村 · 春日亲子游');assert.equal(total(),10700);assert.deepEqual(checkGates(),[]);console.log('data',tags.length,cases.length,presets.length,ICONS.Sparkles.length);
 console.log('ranks',rows(task()).map(c=>[c.name,c.score,c.why]));
 assert.equal(page,'hub');capture('start');go('match');capture('header','#frame');capture('initial');capture('cards','#grid');capture('agent','#agent');
 const oldReview=clone(P.review);
 P.notes.audit='内部评审代号';P.review[ekey(task(),0)]={note:'内部评审代号',proof:'人工凭证不外传'};client();for(const secret of ['内部评审代号','人工凭证不外传','匹配分','粉丝画像'])assert(!el('#layer').innerHTML.includes(secret));closeLayer();P.review=oldReview;
 assert.equal(tags.length,168);assert.equal(cases.length,32);assert.equal(talent.filter(c=>inPool(c.id)).length,12);assert.equal(new Set(talent.flatMap(t=>t.works.map(w=>w[0]))).size,24);
 chatCommand('保留青禾和小满，预算降到9000元');assert(!pending);assert(el('#agent').innerHTML.includes('9,500'));assert.equal(total(),10700);
 chatCommand('预算降到9000元');assert.equal(pending.cost,8400);assert.equal(total(),10700);hit('cancelplan');assert.equal(total(),10700);chat=[];
 
 for(const k of Object.keys(pageNames)){go(k);capture(k)}
 for(let i=0;i<2;i++){go('match',i);for(const r of rows(task())) {showDetail(r.id);capture('d'+i+r.id,'#layer');closeLayer()} }
 go('match');
 for(const c of ['term:A02-04','term:S01-04','term:C01','ideas','task:0','pair:0','pair:1','compare','settings','ask:3','history','projects','modify','new','pick:0','edit:0','newtask','deliver:0','filter','reference','trace','verify:3','verify:8','pitch','call','adopt:1','decline:0','snap','result:0','client','submitReview']){hit(c);capture(c,'#layer');closeLayer()}
 chatCommand('预算降到 9,000 元');capture('change','#agent');assert.equal(pending.cap,9000);assert.equal(total(),10700);hit('apply');assert(total()<=9000);console.log('autoplan',total(),P.tasks.map(t=>[nm(t.lead),nm(t.alt)]));assert.equal(checkGates().length,0);
 undo();assert.equal(total(),10700);hit('lock:0');chatCommand('预算降到 9,000 元');assert(!pending);assert.equal(P.tasks[0].lead,0);assert(el('#agent').innerHTML.includes('9,500'));
 hit('lock:0');hit('policy:auto');chatCommand('按均播优化组合');chatCommand('优先节省费用');assert.equal(total(),7200);assert.equal(P.budget,12000);undo();
 go('match');act('filter:need');capture('needs','#grid');assert(!ev(task(),3).ok);sub('verify',{source:'A',source2:'B',note:'独立实测',user:'复核人'},{id:'3',right:'false'});assert(ev(task(),3).ok);assert.equal(ev(task(),11).status,'ban');
 go('roster');sub('reviewform',{});assert.equal(P.stage,'review');sub('reviewform',{});assert.equal(P.stage,'approved');
 go('after');[0,1].forEach(i=>sub('generic',{source:'v',date:'2027-03-21',org:'52000',paid:'2400',ok:'通过',note:'通过'},{kind:'result',arg:i}));hit('complete');assert.equal(P.stage,'done');capture('done');
 showDetail(0);assert(el('#layer').innerHTML.includes('同一能力的已结案记录'));closeLayer();hit('return');assert.equal(P.stage,'draft');hit('restore:0');hit('load:0');assert.equal(P.stage,'draft');
 sub('project',{budget:'6400',title:'新项目',date:'2027-03-02',city:'曲阜',people:'亲子家庭',brief:'自测',goal:'兴趣',preset:['0','1']},{edit:'false'});assert.equal(P.title,'新项目');assert.equal(P.tasks.length,2);assert(checkGates().length>0);hit('switch:0');
 for(let i=0;i<4;i++){go('tags');hit('tab:'+'PMAS'[i]);assert(el('#words').innerHTML.length>240)}
 hit('tab:C');capture('dictionary','#words');go('match');console.log('Passed initial end-to-end flows');
 hit('resetok');go('match',0);assert.equal(total(),10700);
 chatCommand('不要青禾和小满');assert(pending);assert(!pending.ids.includes(0));assert(!pending.alts.includes(0));hit('cancelplan');assert.equal(total(),10700);
 chatCommand('两组人预算降到0.9万元');assert.equal(pending.cap,9000);assert.equal(pending.cost,8400);hit('cancelplan');
 chatCommand('锁定本条任务');assert(P.tasks[0].locked);chatCommand('预算降到 9,000 元');assert(!pending);assert.equal(total(),10700);assert(el('#agent').innerHTML.includes('500'));chatCommand('解锁本条任务');
 hit('task:1');assert(rows(task())[0].id===4);
 hit('task:0');assert(rows(task())[0].id===0);
 hit('filter:other');assert(el('#grid').innerHTML.includes('宁哥去旅行'));ceiling=500;refreshCards();assert(!el('#grid').innerHTML.includes('宁哥去旅行'));resetView();
 hit('go:roster');assert(el('#agent').innerHTML.includes('打开内部复核单'));hit('nextreview');assert(el('#layer').innerHTML.includes('内部复核单'));closeLayer();
 hit('adopt:1');let ai=editorData.initial;sub('taskform',{title:ai.title,place:ai.place,must:ai.must,no:ai.no,verify:ai.verify,kind:ai.kind,role:ai.role,P:ai.codes[0],M:ai.codes[1],A:ai.codes[2],S:ai.codes[3]});assert.equal(P.tasks.length,3);assert.equal(P.pitches[1].state,'已采纳');assert(P.tasks.some(t=>t.title===P.pitches[1].title&&t.lead===null&&!t.checks.every(Boolean)));assert(el('#agent').innerHTML.includes('条任务待确认'));
 console.log('Passed client content, mandate, split tasks, creator pitches, reuse & recovery tests');;
 hit('resetok');go('connect',0);
 capture('connect-main');capture('dyassistant','#agent');
 hit('dy:guide');capture('dyguide','#layer');closeLayer();
 hit('dy:import:star');capture('dyimport','#layer');closeLayer();
 hit('dy:sample');capture('dymap','#layer');capture('dypre','#dypre');
 assert(el('#dypre').innerHTML.includes('可导入 <b>2'));
 let sampleMap=dyStage.m;
 let firstList=dyClean(dyStage.all,sampleMap);console.log(firstList.map(x=>[x.n,x.issue||'pass']));
 assert.deepEqual(firstList.map(x=>x.issue),['','','重复行','平台非抖音或缺失','编号疑似失真，请按文本重导']);
 sub('dymap',sampleMap);assert.equal(dyPool().length,2);assert.equal(dyStage,null);
 assert.equal(dyPool()[0].id,'00087031');assert.equal(dyList().need.length,2);assert.equal(dyPool()[0].proof.fee,undefined);
 capture('dy-populated');capture('dy-needs','#agent');hit('dy:review:0');capture('dy-first-review','#layer');assert.equal(dyAssess(dyPool()[0]).score,null);
 hit('dy:fill:0');capture('dy-fill','#layer');capture('dylive','#dylive');assert(el('#dysummary').textContent.includes('可内审'));sub('dyproof',dySampleReview(0),{index:'0'});assert.equal(dyList().ready.length,1);capture('dy-ready');
 const reviewed=dyPool()[0],assess=proof=>dyAssess({...reviewed,proof:{...reviewed.proof,...proof}});
 console.log('Valid sample',dyAssess(reviewed));assert.equal(assess({plays:'100 200'}).score,null);assert.equal(assess({s0:''}).status,'待评分');assert.equal(assess({risk:'ban'}).status,'风险否决');assert.equal(assess({risk:'ban'}).score,null);assert.equal(assess({until:'2023-02-01'}).cpm,null);assert.equal(assess({rate:''}).score,null);assert(assess({rate:'0'}).score>70);assert.equal(assess({second:reviewed.proof.first}).score,null);assert.equal(assess({s0:'0',s1:'0'}).status,'未达 70 分');assert.equal(assess({span1:'00:35-00:09'}).score,null);assert.equal(assess({plays:Array(15).fill('0').join(' ')}).score,null);
 assert.throws(()=>dySave(1,dySampleReview(0)));assert.throws(()=>dySave(1,{first:'abc',second:'abc'}));
 const rep=dyReport();assert.equal(rep.length,2);assert.equal(rep[0].length,rep[1].length);assert.equal(dyRead(dyCSV(rep))[1][8],'00087031');
 hit('dy:filter:ready');assert(el('#canvas').innerHTML.includes('杉杉的假期'));assert(!el('#canvas').innerHTML.includes('周末地图册'));
 hit('dy:task:1');assert.equal(dyPool().length,0);hit('dy:task:0');assert.equal(dyPool().length,2);
 task().version++;assert.equal(dyPool().length,0);task().version--;
 const oldId=P.id;P.id=123;assert.equal(dyPool().length,0);P.id=oldId;
 assert.equal(total(),10700);save();assert(!JSON.stringify(state).includes('杉杉的假期'));client();assert(!el('#layer').innerHTML.includes('杉杉的假期'));closeLayer();
 hit('dy:remove:0');hit('dy:drop:0');assert.equal(dyPool().length,1);hit('dy:empty');assert.equal(dyPool().length,0);
 const risky='平台,抖音 ID,达人昵称,星图参考价\n抖音,00009873418967839139,"福,田",4500\n抖音,00ab123,=1+1,4300\n抖音,000001,老名,4700\n抖音,000001,新名,4900\n小红书,0033,小红书昵称,6000\n抖音,000123,<em>注入</em>,4300';
 sub('dyread',{src:'own',raw:risky,ok:'on',captured:dyToday()});
 assert.equal(dyStage.m.kind,'old');assert.equal(dyStage.all[1][2],'福,田');assert.equal(dyClean(dyStage.all,dyStage.m).filter(x=>!x.issue).length,3);assert.throws(()=>dyClean(dyStage.all,{...dyStage.m,platform:-1}));
 sub('dymap',dyStage.m);assert.equal(dyPool().length,3);assert.equal(dyPool()[0].id,'00009873418967839139');assert(!el('#canvas').innerHTML.includes('<em>注入'));assert(el('#canvas').innerHTML.includes('&lt;em&gt;注入'));
 assert.equal(dyReport().length,1);assert(dyCSV([['=1+1']]).includes("'=1+1"));assert.throws(()=>dyRead('昵称,星图ID,手机号\nAA,001,123'));assert.throws(()=>dyRead('abc'));
 hit('dy:review:0');assert(!el('#layer').innerHTML.includes('填入模拟凭证'));hit('dy:fill:0');assert(!el('#layer').innerHTML.includes('教学案例'));closeLayer();hit('dy:sample');assert.throws(()=>dyAccept(sampleMap));closeLayer();
 go('match');assert(el('#canvas').innerHTML.includes('3 条独立导入记录'));assert.equal(talent.filter(c=>inPool(c.id)).length,12);assert.equal(total(),10700);
 assert.equal(dyMetricCount(''),'未提供');assert.equal(dyMetricCount('0'),'0');assert.equal(dyReach('',150),'不可算');assert.equal(dyReach('0',150),'0%');
 go('roster');sub('reviewform',{});sub('reviewform',{});go('after');sub('generic',{source:'demo',full:'10000',org:'',paid:'',date:'2027-03-26',ok:'通过',note:'总量'},{kind:'result',arg:'0'});
 assert(el('#canvas').innerHTML.includes('不可算'));assert(el('#canvas').innerHTML.includes('未提供'));capture('dypost');console.log('Douyin, provenance, isolation, row validation, metric tests passed')
 assert.equal(dyGuess(['抖音 UID','达人昵称']).kind,'uid');assert.throws(()=>dyClean([['抖音号','昵称'],['abc','A']],{kind:'uid',key:0,name:1,platform:-1}));assert.throws(()=>dyClean([['Open_ID','昵称'],['abc','A']],{kind:'dy',key:0,name:1,platform:-1}));console.log('Identifier separation passed');


 const formerWho='\u7693\u6e56助手';
 const downloads=[];
 document.createElement=()=>({click(){downloads.push(this.download)}});
 hit('csv');hit('report');dyDownload(true);dyDownload(false);
 assert.equal(downloads.length,3);assert(downloads.every(n=>n.startsWith('达人绣-')));
 P.log.push({who:formerWho,time:'09:45',what:'变更预算'});historyView();
 assert(!el('#layer').innerHTML.includes(formerWho));assert(el('#layer').innerHTML.includes('达人绣助手'));
 for(const k of ['header','client','deliver:0','agent','dyassistant','history'])assert(captures[k].includes('达人绣'),k);
 assert(Object.values(captures).every(a=>!a.includes('\u7693\u6e56')));
 assert.equal(dyGuess(['\u7693\u6e56记录号','昵称']).kind,'hh');
 console.log('Brand verified in navigation, print, assistant, history and downloads',downloads);

 (function verifyRevocation(){
 const hit=a=>act(a,{textContent:a});
 hit('resetok');hit('dy:task:0');
 const seed=()=>{
   dyPrepare('平台,抖音ID,抖音昵称\n抖音,0000001,合成一\n抖音,0000002,合成二','own',dyToday());
   dyAccept(dyStage.m);
 };
 seed();
 const first={...dySampleReview(0),rights:'G-ALPHA001'};
 const second={...dySampleReview(1),rights:'G-BRAVO002'};
 const canRead=()=>dyReport().slice(1).map(r=>r[8]);
 assert.deepEqual(canRead(),[]);
 for (const patch of [{rights:''},{rights:'已撤回'},{rights:'已过期'},{rights:'待确认'},
   {grantUntil:''},{grantUntil:'2023-02-01'},{grantUntil:'2099-02-30'},
   {allowReview:''},{allowReview:'false'},{grantStatus:'pending'},{grantStatus:'revoked'},{checked:''}]) {
   dySave(0,{...first,...patch});
   const a=dyAssess(dyPool()[0]);
   assert.equal(a.score,null);assert.equal(a.cpm,null);assert.equal(a.avg,null);
   assert.deepEqual(canRead(),[]);
 }
 dySave(0,{...first});assert.deepEqual(canRead(),['0000001']);
 for(const patch of [{rights:'已撤回'},{rights:''},{grantUntil:'2020-03-16'},{grantStatus:'pending'}]){
   dySave(0,{...first,...patch});
   assert.deepEqual(canRead(),[]);assert.equal(dyAssess(dyPool()[0]).score,null);
   dySave(0,{...first});
 }
 dySave(1,{...second,allowExport:''});
 assert.equal(dyList().ready.length,2);
 assert.deepEqual(canRead(),['0000001']);assert(!dyCSV(dyReport()).includes('合成二'));
 dySave(1,{...second}); // Disallow upgrading the same grant by ticking a box.
 assert(!dyAssess(dyPool()[1]).canExport);
 dySave(1,{...second,rights:'G-DELTA004'});
 assert.deepEqual(canRead(),['0000001','0000002']);
 dySave(0,{...first,risk:'ban'});assert.deepEqual(canRead(),['0000002']);
 dySave(0,{...first});const old=dyPool()[0];
 task().version++;seed();dySave(0,{...first});dySave(1,{...second,rights:'G-DELTA004'});
 const stale=dyPool()[0];
 hit('dy:review:0');assert(el('#layer').innerHTML.includes('撤销这份授权'));
 hit('dy:withdraw:0');assert(el('#layer').innerHTML.includes('dy:revoke:G-ALPHA001'));
 hit('dy:revoke:G-ALPHA001');assert.deepEqual(canRead(),['0000002']);
 assert.equal(dyPool().length,1);assert.equal(dyAssess(stale).score,null);
 task().version--;assert.equal(dyPool().length,1);assert.deepEqual(canRead(),['0000002']);
 assert.equal(dyAssess(old).score,null);assert(!JSON.stringify([...dyStore.values()]).includes('合成一'));
 hit('dy:empty');seed();assert.throws(()=>dySave(0,{...first,rights:' g-alpha001 '}),/已撤权/);
 assert.equal(dyGrants.blockReason({...first},false,dyToday()),'已撤权');
 assert.deepEqual(canRead(),[]);
 dySave(1,{...second,rights:'G-DELTA004'});
 hit('dy:lookup');dyForm({id:'dywithdraw'},{grant:'G-DELTA004'});hit('dy:revoke:G-DELTA004');
 assert.deepEqual(canRead(),[]);assert.equal(dyGrants.register({...first},false,dyToday()),false);
 console.log('PASS authorization: unknown, invalid, expired, separate permissions, mixed exports, revocation, stale objects, versions, re-import');
})();
};
new Function('document','window','localStorage','matchMedia','FormData','assert','captures','listeners','setTimeout',sources+'\n;('+tests.toString()+')();')(document,window,localStorage,()=>({matches:false}),mockForm,assert,captures,listeners,()=>{});
