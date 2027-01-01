// Project-scoped intake. Never put imported records in the demo database, chat or persistent history.
const dyStore=new Map();
const dyLabel={star:'星图导出表',own:'内部达人库',direct:'达人 / 商务提交',vendor:'许可数据服务商',demo:'教学样例'};
const dyIdLabel={star:'星图 ID',dy:'抖音号',uid:'抖音 UID',old:'旧表抖音 ID（待核）',hh:'内部记录号'};
function dyMetricCount(n){return dyNum(n)?Number(n).toLocaleString('zh-CN'):'未提供'}
function dyReach(n,base){return dyNum(n)&&+base>0?pct(+n/+base):'不可算'}
const dyClock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'});
const dyToday=()=>dyClock.format(new Date());
const dyScope=()=>JSON.stringify([P.id,task().uid,task().version,task().codes,task().must,task().title,P.date]);
const dyPool=()=>dyStore.get(dyScope())||[];
const dySample='平台\t星图 ID\t昵称\t星图参考价\tIP 驻地\n抖音\t00087031\t杉杉的假期\t4800\t山东\n抖音\t00087032\t周末地图册\t4500\t江苏\n抖音\t00087031\t杉杉的假期\t4800\t山东\n小红书\t00087033\t山间一日\t3200\t浙江\n抖音\t1.92E+18\t影子游记\t5800\t陕西';
let dyStage=null,dyFilter='',dyPage=0;
function dyRead(raw){
 if(raw.length>1500000)throw Error('单次请使用 1.5 MB 以内的表格。');
 raw=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 const sep=raw.split('\n')[0].includes('\t')?'\t':',';
 let all=[],line=[],s='',quoted=false;
 function push(){line.push(s.trim());s='';if(line.length>120)throw Error('请先选出需要的列。每次最多 120 列。')}
 for(let i=0;i<raw.length;i++){
  const c=raw[i];
  if(c==='"'&&quoted&&raw[i+1]==='"'){s+='"';i++;continue}
  if(c==='"'&&(quoted||!s)){quoted=!quoted;continue}
  if(quoted||c!==sep&&c!=='\n'){s+=c;continue}
  push();if(c==='\n'){if(line.some(Boolean))all.push(line);line=[]}
 }
 if(quoted)throw Error('有未闭合的引号，请检查 CSV。');
 push();if(line.some(Boolean))all.push(line);
 if(all.length<2||all[0].length<2)throw Error('请包含表头、标识和昵称，使用飞书复制的表格或 UTF-8 CSV。');
 if(all.length>1001)throw Error('请分批导入，每批最多 1,000 行。');
 if(all[0].some(k=>/手机|微信号|身份证|银行卡|cookie|secret|token|password|口令|密码|密钥/i.test(k)))throw Error('检测到敏感列，请删除后再导入。只需要平台、标识与昵称。');
 if(all[0].join('').includes('\uFFFD'))throw Error('文件编码不匹配。请另存为 UTF-8 CSV。');
 return all
}
function dyGuess(header){
 const h=header.map(x=>x.toLowerCase().replace(/[\s_()（）]/g,''));
 const col=(re)=>h.findIndex(x=>re.test(x));
 const which=[['star',col(/^(星图id|星图达人id|达人星图id|星图账号id|xingtu(id)?|starid)$/)],['uid',col(/^(抖音uid|awemeauthorid|douyinuid)$/)],['dy',col(/^(抖音号|抖音账号)$/)],['old',col(/^(抖音id|douyinid)$/)],['hh',col(/^(达人绣记录号|.{1,6}记录号|记录编号|记录id|内部编号|达人编号|recordid)$/)]].find(([,i])=>i>=0);
 return {kind:which?.[0]||'star',key:which?.[1]??-1,name:col(/^(昵称|达人|达人名称|达人昵称|达人名字|账号昵称|账号名称|抖音昵称|nickname|name)$/),platform:col(/^(平台|所属平台|发布平台|platform)$/)}
}
function dyClean(all,m,prior=[]){
 const starts=new Map(prior.map(c=>[c.key,c.nick])),ids=new Map(),res=[];
 if(+m.key<0||+m.name<0||new Set([+m.key,+m.name,+m.platform]).size!==3||!Object.hasOwn(dyIdLabel,m.kind))throw Error('请分别选择标识和昵称，不能复用同一列。');
 const head=all[0],auto=dyGuess(head);
 if(/^(openid|unionid|ip驻地|粉丝量|手机号|手机号码|星图参考价|报价)$/i.test((head[m.key]||'').replace(/[ _]/g,'')))throw Error('请选择本项目允许使用的账号标识，不能以开放平台 OpenID 或指标代替。');
 const known=dyGuess([head[m.key]||'']);
 if(known.key===0&&known.kind!==m.kind)throw Error('标识类型与表头不符。请选择「'+dyIdLabel[known.kind]+'」。');
 if(auto.platform>=0&&+m.platform!==auto.platform)throw Error('表内已有平台列，请保留平台校验。');
 for(const [i,row] of all.slice(1).entries()){
  const id=row[m.key]||'',nick=row[m.name]||'',key=m.kind+'|'+id;
  let issue='';
  if(row.length>head.length)issue='超出表头列数';
  else if(+m.platform>=0&&!/^(抖音|抖音短视频|douyin)$/i.test(row[m.platform]||''))issue='平台非抖音或缺失';
  else if(!id||!nick)issue='缺少标识或昵称';
  else if(/^[+-]?\d+(\.\d+)?e[+-]?\d+$/i.test(id)||/^\d+\.0+$/.test(id))issue='编号疑似失真，请按文本重导';
  else if(!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,89}$/.test(id)||nick.length>80||/[\r\n\t]/.test(nick))issue='标识或昵称格式异常';
  else if(starts.has(key))issue=starts.get(key)===nick?'已在本题，跳过':'同标识异名，未覆盖';
  else if(ids.has(key)){
    const first=ids.get(key);
    if(first.nick!==nick||first.issue){first.issue='同标识异名，暂缓';issue=first.issue}
    else issue='重复行'
  }
  const r={n:i+2,id,nick,key,kind:m.kind,issue};
  if(!issue)ids.set(key,r);res.push(r)
 }
 return res
}
function dySourceTip(src){return src==='star'?'星图客户达到 L3 并有导出权限时，可从「找达人」筛选后导出，在站内信中打开飞书表格。':'可以从已有授权的飞书达人表复制。标识列请用文本格式，避免长数字丢失精度。'}
function dyShowImport(src='own'){
 dyStage=null;
 overlay('导入抖音候选',`<p>${esc(task().title)} · V${task().version}　${badge('只在本页处理')}</p>
 <form id="dyread"><div class="two">${pick('来源','src',Object.entries(dyLabel).filter(x=>x[0]!=='demo'),src)}${field('原始快照日期','captured',dyToday(),'date','required max="'+dyToday()+'"')}</div>
 <small><span id="dyhint">${dySourceTip(src)}</span> 只取平台、标识和昵称。不要导入联系方式、登录信息、私有链接或凭证原件。</small>
 <label class="upload">${ico('FileText')} 选择 UTF-8 CSV / TSV 文件<input type="file" id="dyfile" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"></label>
 <label class="field"><span>或粘贴表格（含第一行表头）</span><textarea name="raw" id="dytext" rows="6" required placeholder="平台　星图 ID　昵称&#10;从飞书直接复制，或用英文逗号分列"></textarea></label>
 <div class="apart">${btn('dy:template','下载 CSV 模板','Download','text')}${btn('dy:sample','使用教学样例','Sparkles','text')}</div>
 <label class="inline"><input name="ok" type="checkbox" required>已确认数据来源允许本项目内部筛选，表内仅使用获准的抖音候选资料。</label></form>`,btn('close','取消')+submit('dyread','预览字段'))
}
function dyPrepare(raw,src,captured){
 if(!Object.hasOwn(dyLabel,src)||!/^\d{4}-\d{2}-\d{2}$/.test(captured)||captured>dyToday())throw Error('请确认来源和快照日期。');
 const all=dyRead(raw),m=dyGuess(all[0]);
 dyStage={src,captured,all,scope:dyScope(),m};dyMapping()
}
function dyMapping(){
 const {src,captured,all,m}=dyStage,cols=all[0].map((s,i)=>[i,(i+1)+' · '+s.slice(0,40)]);
 overlay('确认字段与去重结果',`<p>${badge(dyLabel[src])}　${captured}　${esc(task().title)} · V${task().version}</p>
 <form id="dymap"><div class="two">${pick('标识类型','kind',Object.entries(dyIdLabel),m.kind)}${pick('标识列','key',[[-1,'请选择'],...cols],m.key)}${pick('昵称列','name',[[-1,'请选择'],...cols],m.name)}${pick('平台列','platform',[[-1,'无此列 · 全表为抖音'],...cols],m.platform)}</div>
 <small>同类型标识做精确去重。昵称相同也不会跨标识合并。报价、IP 驻地和预估播放不自动带入审核。</small>
 <div id="dypre"></div></form>`,btn('dy:back','返回')+submit('dymap','导入可用行'),'wide');
 dyPreview(m)
}
function dyPreview(m){
 if(!dyStage)return;
 dyStage.m=m;const box=el('#dypre');
 try{
  const a=dyClean(dyStage.all,m,dyPool()),ok=a.filter(r=>!r.issue).length;
  box.innerHTML=`<div class="notice">共 ${a.length} 行　可导入 <b>${ok}</b> 行　跳过 ${a.length-ok} 行</div><div class="tablebox topgap"><table class="dytable"><thead><tr><th>表格行</th><th>${dyIdLabel[m.kind]}</th><th>昵称</th><th>处理</th></tr></thead><tbody>${a.map(r=>`<tr><td>${r.n}</td><td>${esc(r.id.slice(0,65))}</td><td>${esc(r.nick.slice(0,45))}</td><td>${badge(r.issue||'进入核验池',r.issue?'amber':'')}</td></tr>`).join('')}</tbody></table></div>`
 }catch(e){box.innerHTML=`<div class="warn">${esc(e.message)}</div>`}
}
function dyAccept(m){
 const s=dyStage;if(!s||s.scope!==dyScope())throw Error('当前任务发生变化，请重新导入。');
 const pool=dyPool(),incoming=dyClean(s.all,m,pool).filter(x=>!x.issue);
 if(pool.some(x=>(x.src==='demo')!==(s.src==='demo')))throw Error('教学样例和业务资料分开核验，请先清空本题核验池。');
 if(!incoming.length)throw Error('没有可导入的行。请检查字段、重复和平台。');
 if(pool.length+incoming.length>1000)throw Error('当前任务最多保留 1,000 条，请拆分任务。');
 const batch=dyLabel[s.src]+' · '+s.captured+' · '+time();
 dyStore.set(dyScope(),pool.concat(incoming.map(r=>({...r,src:s.src,captured:s.captured,batch,proof:{}}))));
 dyStage=null;dyPage=0;dyFilter='';go('connect');say('已导入 '+incoming.length+' 条，暂不参与模拟组单。')
}
function dyNum(s){return String(s??'').trim()!==''&&Number.isFinite(+s)}
function dyAssess(c,preview=false){
 const v=c.proof,t=task(),miss=[];
 const auth=dyGrants.blockReason(v,c.src==='demo',dyToday(),preview);
 if(auth)miss.push(auth);
 const raw=(v.plays||'').trim().split(/[\s,，、]+/).filter(Boolean);
 const vals=raw.length===15&&raw.every(n=>/^\d{1,11}$/.test(n))?raw.map(Number):[];
 const avg=vals.length?vals.reduce((s,n)=>s+n,0)/15:null;
 const rate=dyNum(v.rate)&&+v.rate>=0&&+v.rate<=100;
 const feeOk=dyNum(v.fee)&&+v.fee>0&&v.spec&&v.until>=dyToday();
 const cover=v.first&&v.second&&v.first!==v.second&&dySpan(v.span1||'')&&dySpan(v.span2||'')&&v.action&&v.observed;
 const role=v.region&&rate&&v.ref&&v.at&&v.at<=dyToday()&&v.metrics;
 const hold=v.risk==='ban';
 if(t.provisional||!t.checks.every(Boolean))miss.push('确认任务三性');
 if(!v.owner||!v.bound||!v.checked)miss.push('核对账号和资料用途');
 if(!cover)miss.push('两件独立作品和必拍动作');
 if(!(avg>0&&v.metrics&&v.ref&&v.at&&v.at<=dyToday()))miss.push('近 15 条有效播放及来源');
 if(!role||!dyNum(v.fans)||+v.fans<=0)miss.push('粉丝快照与目标客源地');
 if(!feeOk)miss.push('有效报价与规格');
 if(!v.available||!v.rights)miss.push('档期及商用授权');
 if(!v.risk)miss.push('账号与合作风险');
 const values=dims.map((_,i)=>v['s'+i]),complete=values.every(x=>dyNum(x)&&+x>=0&&+x<=100);
 if(!complete)miss.push('六项人工评分');
 const score=miss.length||hold?null:values.reduce((s,n,i)=>s+Number(n)*weights[i],0)/100;
 const status=hold?'风险否决':miss.length?(miss.length===1&&!complete?'待评分':'待核验'):score<70?'未达 70 分':'可内审';
 const cpm=feeOk&&avg>0&&v.metrics&&v.ref&&v.at&&v.at<=dyToday()?+v.fee*1000/avg:null;
 return {avg:auth?null:avg,miss,score,status,hold,cpm:auth?null:cpm,ready:status==='可内审',cover,feeOk,role,
  auth,canExport:!auth&&status==='可内审'&&dyGrants.isOn(v.allowExport)}
}
function dySampleReview(i){
 return {bound:'教学账号-'+(i+1),owner:'演示复核人',checked:'on',first:'DEMO-A-'+i,second:'DEMO-B-'+i,span1:'00:08–00:24',span2:'00:32–00:48',action:'教学演示，假设已在两件素材逐一核对以下动作。'+task().must,observed:'on',ref:'教学案例 · 统计表 07',at:dyToday(),fans:'120000',region:'济南',rate:'18',plays:'51000 78000 65000 90000 47000 52000 81000 43000 60800 79000 66000 75000 38200 60500 84000',metrics:'on',spec:'一条抖音短视频 / 含制作',fee:'4500',until:dyToday(),rights:'G-SAMPLE0'+i,grantStatus:'active',grantUntil:dyToday(),allowReview:'on',allowExport:'on',available:'on',risk:'ok',s0:'88',s1:'84',s2:'95',s3:'81',s4:'93',s5:'90'}
}

function dyReview(i,example=false){
 const c=dyPool()[i];if(!c)return;
 const v=example&&c.src==='demo'?dySampleReview(i):c.proof;
 const val=(lab,k,type='text',extra='')=>field(lab,k,v[k]??'',type,extra);
 const check=(k,l)=>`<label class="inline"><input name="${k}" type="checkbox" ${v[k]?'checked':''}>${l}</label>`;
 const duo=(a,b)=>'<div class="two">'+a+b+'</div>';
 const assessment=dyAssess({...c,proof:v},true);
 overlay('按任务核验资料',`<div class="apart"><h2>${esc(c.nick)}</h2>${dyBadge(assessment)}</div><p class="meta">${dyIdLabel[c.kind]}　${esc(c.id)} · ${esc(c.batch)} · 原表第 ${c.n} 行</p>
 <div class="notice"><b>${esc(task().title)} · ${term(task().codes[2])}</b><p>${esc(task().must)}</p></div>
 <div class="apart"><small>可分次填写。证据使用内部编号，浏览器会保留非教学授权的编号、期限、用途和撤权标记。</small>${c.src==='demo'?btn('dy:fill:'+i,'填入模拟凭证','Sparkles','tint'):''}</div>
 <form id="dyproof" data-index="${i}" autocomplete="off">
 <h3>账号归属与用途</h3>${duo(val('核对后的内部账号编号','bound'),val('复核人代号','owner'))}
 ${check('checked','已核实本次账号归属、资料有效期和用于筛选的许可。未使用受限的开放平台用户数据评定资格。')}
 <div class="divider"></div><h3>作品与动作</h3><small>须核对两件独立原作。无法观看时留空。时间段按分秒填写，例如 00:10–00:24。</small>
 ${duo(val('原作 A 编号','first'),val('A 起止时间','span1'))}${duo(val('原作 B 编号','second'),val('B 起止时间','span2'))}
 ${val('观察到的动作及反例核查','action')}${check('observed','已观看并核实两件独立作品，确认动作均由该达人完成或引导')}
 <div class="divider"></div><h3>可用于本次评估的指标</h3>
 ${duo(val('凭证索引与来源','ref'),val('统计截止日','at','date','max="'+dyToday()+'"'))}
 ${duo(val('粉丝快照（人）','fans','number','min="1"'),val('目标客源城市或省份','region'))}
 ${val('该地区粉丝占比（%）','rate','number','min="0" max="100" step="any"')}
 <label class="field"><span>最近 15 条有效作品播放次数，按空格或换行分隔，不加千分位</span><textarea rows="3" name="plays">${esc(v.plays)}</textarea></label>
 <div class="meta" id="dylive"></div>
 ${check('metrics','已核对后台来源、统计口径、样本顺序和剔除记录。未用播放中位数、预计播放或 IP 驻地代填。')}
 <div class="divider"></div><h3>核实本次合作</h3>
 ${val('规格与费用范围','spec')}${duo(val('本次报价（元）','fee','number','min="0" step="0.01"'),val('报价有效期至','until','date'))}
 ${check('available','已确认档期、拍摄条件及本次交付范围')}
 <div class="divider"></div><h3>授权与撤权</h3>
 <small>每份授权用唯一的非个人编号，例如 G-AB1234。有效期含截止日，按北京时间判断。每个任务须独立核对授权用途。变更权限请撤销旧编号后重新核验。</small>
 ${duo(val('授权编号','rights','text',dyGrants.valid(dyGrants.ref(c.proof.rights))&&!dyGrants.blockReason(c.proof,c.src==='demo',dyToday())?'readonly':''),val('授权有效至','grantUntil','date'))}
 ${pick('当前凭证状态','grantStatus',[['pending','待核实'],['active','已核实有效']],v.grantStatus||'pending')}
 ${check('allowReview','授权明确允许本任务的内部评估')}
 ${check('allowExport','另有许可导出内部核验清单（仅含可内审行）')}
 ${dyGrants.valid(dyGrants.ref(c.proof.rights))?btn('dy:withdraw:'+i,'撤销这份授权','','danger'):''}
 ${pick('账号与本次合作风险','risk',[['','尚未核实'],['ok','两项均已核实通过'],['ban','存在否决项']],v.risk||'')}
 <div class="divider"></div><h3>人工评分</h3><small>各项 0–100 分。资料不足时可先保存，缺项不计算综合分。风险否决优先。</small>
 <div class="dygrades">${dims.map((x,j)=>val(x+' · '+weights[j]+'%','s'+j,'number','min="0" max="100" step="any"')).join('')}</div>
 <div id="dysummary" class="notice"></div>
 </form>`,btn('dy:remove:'+i,'移除此条','','danger')+'<div class="spacer"></div>'+btn('close','取消')+submit('dyproof','保存核验'),'wide');
 dyLive(v,c)
}
function dyBadge(a){return badge(a.status,a.hold||a.status==='未达 70 分'?'red':a.ready?'':'amber')}
const dyMetric=x=>x==null?'待核':x.toLocaleString('zh-CN',{maximumFractionDigits:2});
function dyLive(v,c){
 const a=dyAssess({...c,proof:v},true);
 el('#dylive').textContent='近 15 条均播　'+dyMetric(a.avg)+'　　预估 CPM　'+(a.cpm==null?'不可算':money(a.cpm));
 el('#dysummary').textContent=a.status+'　'+(a.hold?'停止提报，需人工处理风险。':a.score!=null?'加权分 '+dyMetric(a.score)+'。仅用于内部复核，未变更演示名单。':a.miss.join('、'))
}
function dySave(i,v){
 const pool=dyPool();if(!pool[i])throw Error('原记录已变化，请重新打开。');
 for(const k in v)v[k]=v[k].trim();
 if(v.first&&v.first===v.second)throw Error('两条作品编号相同，请检查原作。');
 if(v.bound&&pool.some((x,j)=>j!==i&&x.proof.bound===v.bound))throw Error('此内部账号已绑定本题另一条记录，请先复核标识，避免重复计入。');
 for(const s of [v.span1,v.span2])if(s&&!dySpan(s))throw Error('请按 00:08–00:24 填写时间段，结束时间需晚于开始。');
 const demo=pool[i].src==='demo';
 const previous=pool[i].proof;
 v.rights=dyGrants.ref(v.rights);
 if(dyGrants.revoked(v,demo))throw Error('该编号已撤权，请核实新的授权。');
 if(dyGrants.revoked(previous,demo))return dySyncGrants();
 dyGrants.register(v,demo,dyToday());
 const r=dyAssess({...pool[i],proof:v});
 pool[i].proof=v;dyFilter='';dyPage=Math.floor(i/20);closeLayer();render();say(r.auth || ('已保存 · '+r.status))
}
function dySpan(x){let m=x.match(/^(\d{1,3}):([0-5]\d)\s*[-–—~至]\s*(\d{1,3}):([0-5]\d)$/);return !!m&&(+m[1]*60 + +m[2]< +m[3]*60 + +m[4])}
const dyGuide=[
 ['投前发现','巨量星图 · 达人广场','L3 及以上客户可查看导出权益。在「找达人」筛选后导出，从站内信获取飞书表格。实际字段、次数和额度以客户账号为准。系统只接收获准的列。','https://www.xingtu.cn/help-center/demander/120115'],
 ['历史与自荐','内部飞书表 / 达人提交','无导出权益时，可以用已有授权的内部记录或商务报名表启动。当前支持粘贴和 UTF-8 CSV。正式飞书连接需获表格访问及业务使用许可。历史价仅作询价线索。',''],
 ['标识核对','星图 ID、抖音 UID、抖音号分开存','官方权限清单列有 UID 与星图标识查询。申请相应权限后才能核验关联。旧表的抖音 ID 先当作历史标识，不能用昵称自动归并，也不能将抖音号直接当作 UID。','https://open.oceanengine.com/labels/34/docs/1699352157034496?origin=left_nav'],
 ['作品与商务','核验来源、样片与报价','星图中的播放中位数、预计播放不能替代近 15 条有效作品的平均播放量。按拍摄规格另核报价、授权及有效期。第三方数据仅在来源、使用目的、留存及对客展示权清楚时使用。','https://www.xingtu.cn/help-center/demander/114908'],
 ['用途限制','抖音开放平台 · 移动 / 网站应用','用户同意授权后，仍需遵守能力用途限制。本方案不将该渠道的用户数据用于资格评定，也不把授权视为允许跨客户复用。','https://developer.open-douyin.com/docs/resource/zh-cn/dop/operation-standard/platform-capabilities/usage-spec'],
 ['投后回收','巨量引擎商业开放平台 · 星图','按已获准的客户账号读取本账号的任务、订单、作品与投后报表。按客户、任务、订单和作品关联，保留时间窗和流量口径。本原型未调用 API。','https://open.oceanengine.com/docs/1696710606442496'],
 ['归因复核','营销报告与生活服务','任务报告可核对排除营销流量后的指标。缺少自然和付费拆分时留空。景区团购、核销需另核商户权限和归因凭证，避免将全店成交归给某位达人。','https://www.xingtu.cn/help-center/demander/115182']
];
function dyGuideSheet(){
 overlay('数据路径与使用范围',`<div class="notice">当前仅开放本地表格核验。平台接口、自动同步和客户授权均未连接。</div>
 ${dyGuide.map(([k,t,d,u])=>`<div class="block"><div class="apart">${badge(k,'gray')}${u?`<a href="${u}" rel="noreferrer noopener" target="_blank">官方说明</a>`:''}</div><h3>${t}</h3><p>${d}</p></div>`).join('')}
 <a href="https://developer.open-douyin.com/docs/resource/zh-CN/local-life/develop/capability/basic/order-query-introduce" rel="noreferrer noopener" target="_blank">抖音生活服务 · 订单查询说明</a>`,btn('close','完成','','primary'))
}
function dyList(){
 const q=dyPool().map((c,i)=>({c,i,a:dyAssess(c)}));
 return {q,ready:q.filter(x=>x.a.ready),need:q.filter(x=>x.a.miss.length&&!x.a.hold),stop:q.filter(x=>x.a.hold||x.a.status==='未达 70 分')}
}
function connect(){
 const {q,ready,need,stop}=dyList(),t=task();
 const filtered=({need,ready,stop})[dyFilter]||q;
 dyPage=Math.max(0,Math.min(dyPage,Math.ceil(filtered.length/20)-1));
 return heading('抖音数据接入','当前项目 · 每条拍摄任务独立核验',btn('dy:guide','接入说明','FileText')+btn('dy:lookup','按编号撤权','','soft')+btn('dy:import','导入候选','Plus','primary'))+
 `<div class="taskTabs">${P.tasks.map((x,i)=>btn('dy:task:'+i,`<em>${x.kind}</em>${esc(x.title)}`,'',idx===i?'sel':'')).join('')}</div>
 <div class="block dyhead"><div class="apart">${badge('抖音 · 本地核验')}<small>接口未连接　/　V${t.version}</small></div>
 <h2>${esc(t.must)}</h2>${codeLine(t)}
 <div class="dycounts">${[['','本题候选',q.length],['need','待核验 / 评分',need.length],['ready','可内审',ready.length],['stop','已拦截',stop.length]].map(([k,l,n])=>btn('dy:filter:'+k,'<strong>'+n+'</strong><span>'+l+'</span>','',dyFilter===k?'isactive':'')).join('')}</div></div>
 <div class="sectionHead"><h2>候选核验池</h2><div class="actions">${q.length?btn('dy:clear','清空本题','','text')+btn('dy:export','导出核验清单','Download','soft'):btn('dy:sample','试用 5 行样例','Sparkles','tint')}</div></div>
 <div class="dyprivacy">${ico('ShieldCheck',18)}<span>候选仅在本页。非教学授权编号、期限、用途及撤权标记保留在本浏览器。仅可内审且已获导出许可的行可导出。清空本题不会跨任务撤权。</span></div>
 ${q.length?`<div class="pile topgap">${filtered.slice(dyPage*20,dyPage*20+20).map(({c,i,a})=>`<div class="block dyslot"><div class="apart"><div><b>${esc(c.nick)}</b>　${dyBadge(a)}<small>${dyLabel[c.src]} · ${dyIdLabel[c.kind]} ${esc(c.id)} · ${esc(c.captured)}</small></div>
 ${btn('dy:review:'+i,a.hold?'核对风险':a.ready?'查看依据':'核验资料','ClipboardCheck','soft')}</div>
 <p class="meta">${a.hold?'风险否决，停止提报。':a.score!=null?'内部加权分 '+dyMetric(a.score)+'　·　近 15 条均播 '+dyMetric(a.avg)+'　·　报价 '+money(c.proof.fee)+'　·　预估 CPM '+money(a.cpm):'待补　'+a.miss.join('、')}</p></div>`).join('')||empty('该分组暂时没有记录。',btn('dy:filter:','查看全部'))}</div>
 ${filtered.length>20?`<div class="apart topgap">${btn('dy:prev','上一页','','',dyPage?'':'disabled')}第 ${dyPage+1} / ${Math.ceil(filtered.length/20)} 页${btn('dy:next','下一页','','',(dyPage+1)*20<filtered.length?'':'disabled')}</div>`:''}`:
 `<div class="dychoices topgap">${[['star','ListChecks','星图导出名单','有达人广场导出权益时，从飞书表格复制星图 ID 和昵称。'],['own','Layers','内部达人库','复制飞书中的平台、记录编号和昵称，从已知账号开始。'],['direct','Hand','自主报名与商务','用已获许可的达人自荐或商务登记记录补充候选。'],['vendor','ShieldCheck','许可数据服务商','先确认合同允许本项目筛选、处理和保留的范围。']].map(([k,ic,h,s])=>`<button class="block dysource" data-a="dy:import:${k}">${ico(ic,22)}<b>${h}</b><span>${s}</span></button>`).join('')}</div>`}
 <details class="block topgap"><summary>投后数据如何回来</summary><p>用客户账号、星图任务号、订单号和作品号关联投后报告。确认统计日期与指标口径后，再录入自然播放和付费播放。只有总播放时，保持未拆分。</p><div class="actions">${btn('dy:guide','查看接入说明','','text')}${btn('go:after','演示交付复盘','','text')}</div></details>`
}
function dyAssistant(){
 const {q,need,ready,stop}=dyList(),groups={};
 for(const {a} of need)for(const k of a.miss)groups[k]=(groups[k]||0)+1;
 const order=Object.entries(groups).sort((a,b)=>b[1]-a[1]);
 el('#agent').innerHTML=`<div class="aihead"><span class="orb"></span><h2>${assistantName}</h2><div class="spacer"></div>${ib('toggleai','收起助手','PanelRightClose')}</div>
 <div class="aiscroll"><div class="minirow">${badge('本地检查','gray')}${btn('dy:guide','数据边界','ShieldCheck','text')}</div>
 <div class="aiintro"><h3>${q.length?need.length?'还有 '+need.length+' 人待核验':'已完成本题检查':'先看你能取得哪份名单'}</h3>
 <p>${q.length?`${ready.length} 人可交人工复核，${stop.length} 人已拦截。通过且单独获准导出的记录可生成内审清单，原型不会向客户发送。`:'有 L3 及以上导出权益，可从星图达人广场筛选。不具备时，直接用已有的历史记录或商务报名表。'}</p>
 ${q.length?need.length?btn('dy:review:'+need[0].i,'核验下一位','ScanSearch','tint'):btn('dy:export','导出核验清单','Download','tint'):btn('dy:template','下载导入模板','Download','tint')}</div>
 <div class="aibudget"><h3>${need.length?'缺失项分布':'采集顺序'}</h3>
 ${need.length?order.map(([k,n])=>`<div class="apart dyline"><span>${k}</span><b>${n} 人</b></div>`).join(''):`<p>先核对账号与用途，再看两件独立原作。仅为确有拍摄能力的候选补目标客源地、播放和当期报价。</p>`}</div>
 <div class="aiwarn">${ico('CircleAlert',16)}<span>达人 IP 驻地不代表客源地。星图预计播放和播放中位数均不能替代近期均播。</span></div>
 <div class="divider topgap"></div><p class="meta topgap">抖音开放平台的移动或网站应用授权受用途限制。本页不接收该渠道用户数据用于评定资格。</p></div>
 <div class="compose">${btn('dy:guide','查看平台接口与适用范围','FileText','soft')}</div>`
}
function dyCSV(rows){
 return '\ufeff'+rows.map(row=>row.map(x=>'"'+String(x??'').replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')
}
function dyReport(){
 const t=task();
 return [['项目','任务','任务版本','所需能力','来源','原表行','原始快照日','标识类型','标识（文本）','昵称','内部账号编号','状态','待补项','凭证索引','指标日期','粉丝快照','目标客源地','粉丝占比%','近15条均播','报价（元）','规格','报价有效至','预估CPM','原作A','时间A','原作B','时间B','动作核查','授权索引','档期确认','风险','复核人',...dims,'内部综合分','批次','归属与用途核实','动作已核实','统计口径已核实','授权有效至','内部导出许可'],
 ...dyPool().filter(c=>dyAssess(c).canExport).map(c=>{const a=dyAssess(c),v=c.proof;
 return [P.title,t.title,t.version,t.codes[2]+' '+term(t.codes[2]),dyLabel[c.src],c.n,c.captured,dyIdLabel[c.kind],c.id,c.nick,v.bound,a.status,a.miss.join('、'),v.ref,v.at,v.fans,v.region,v.rate,v.metrics&&v.ref&&v.at?a.avg?.toFixed(2):'',v.fee,v.spec,v.until,a.cpm?.toFixed(2),v.first,v.span1,v.second,v.span2,v.action,v.rights,v.available?'已确认':'待核',v.risk==='ban'?'否决':v.risk==='ok'?'已核':'待核',v.owner,...dims.map((_,j)=>v['s'+j]),a.score?.toFixed(2),c.batch,v.checked?'已核实':'待核',v.observed?'已核实':'待核',v.metrics?'已核实':'待核',v.grantUntil,'已核实']})]
}
function dyDownload(example=false){
 const rows=example?[['平台','星图 ID','昵称']]:dyReport();
 if(!example&&rows.length<2)return say('没有同时满足内审和导出授权的记录。');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([dyCSV(rows)],{type:'text/csv;charset=utf-8'}));a.download=example?productName+'-抖音导入模板.csv':productName+'-抖音内部核验-'+task().uid+'-v'+task().version+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 say('请将标识列以文本格式打开，避免长数字失真。')
}
function dyAction(op,arg){
 const i=+arg,pool=dyPool();
 try{
  switch(op){
  case 'lookup':return overlay('按编号撤销授权',`<form id="dywithdraw">${field('非教学授权编号','grant','')}<p>撤销会清除本浏览器内所有任务及版本中使用该编号的核验记录，并阻止编号复用。无法召回已下载的文件，也不会修改飞书。</p></form>`,btn('close','取消')+submit('dywithdraw','下一步'));
  case 'withdraw':return dyConfirmWithdrawal(pool[i]?.proof.rights,pool[i]?.src==='demo');
  case 'revoke':return dyWithdraw(arg,false);
  case 'revokeDemo':return dyWithdraw(arg,true);
  case 'guide':return dyGuideSheet();
  case 'import':return dyShowImport(arg||'own');
  case 'sample':return dyPrepare(dySample,'demo',dyToday());
  case 'back':if(!dyStage||dyStage.src==='demo')return closeLayer();{
    const {src,captured,all}=dyStage;dyShowImport(src);el('#dytext').value=all.map(row=>row.map(s=>'"'+s.replaceAll('"','""')+'"').join('\t')).join('\n');el('#dyread').elements.captured.value=captured;return}
  case 'review':case 'fill':return dyReview(i,op==='fill');
  case 'remove':return changeConfirm('移除本题记录','这条候选及其核验信息会从本页移除，不改动来源表。','dy:drop:'+i,'移除');
  case 'drop':pool.splice(i,1);closeLayer();render();return;
  case 'clear':return changeConfirm('清空本题核验池','当前任务版本的临时记录会全部移除，其他任务和原表保持不变。','dy:empty','清空');
  case 'empty':dyStore.delete(dyScope());dyFilter='';dyPage=0;closeLayer();return render();
  case 'task':dyFilter='';dyPage=0;return go('connect',i);
  case 'filter':dyFilter=arg||'';dyPage=0;return render();
  case 'prev':dyPage--;return render();
  case 'next':dyPage++;return render();
  case 'export':return dyDownload(false);
  case 'template':return dyDownload(true)
  }
 }catch(e){say(e.message)}
}
function dyForm(f,d){
 try{
  if(f.id==='dywithdraw')return dyConfirmWithdrawal(d.grant,false);
  if(f.id==='dyread'){if(!d.ok)return say('请核对本批资料的使用范围。');return dyPrepare(d.raw,d.src,d.captured)}
  if(f.id==='dymap')return dyAccept(d);
  if(f.id==='dyproof')return dySave(+f.dataset.index,d)
 }catch(e){say(e.message)}
}
async function dyFile(input){
 const f=input.files[0];if(!f)return;
 const box=el('#dytext');box.value='';
 if(f.size>1500000||!/\.(tsv|csv|txt)$/i.test(f.name))return say('请使用 1.5 MB 以内的 UTF-8 CSV 或 TSV。');
 try{const raw=await f.text();dyRead(raw);if(box.isConnected)box.value=raw}catch(e){say(e.message)}
}

// One grant can be used in several task versions. Purge only matching references.
function dyConfirmWithdrawal(value,demo) {
 const id=dyGrants.ref(value);
 if(!dyGrants.valid(id)) throw Error('编号格式应为 G- 加至少六位字母或数字，含至少一个数字。');
 return changeConfirm('确认撤销授权',id+' 将在所有引用它的任务和版本中失效，关联核验记录会被移除。此操作不能撤销，已下载文件须另行处理。', 'dy:'+(demo?'revokeDemo':'revoke')+':'+id,'撤销授权');
}
function dyWithdraw(id,demo) {
 const stored=dyGrants.withdraw(id,demo);
 dySyncGrants();
 say(stored?'已撤权，所有引用此编号的版本已停止使用。':'仅本页已停用。浏览器未能保存撤权标记，请暂停使用其他页面。');
}
function dySyncGrants() {
 for(const [scope,rows] of dyStore) {
  const remain=rows.filter(c=>!dyGrants.revoked(c.proof,c.src==='demo'));
  if(!remain.length) dyStore.delete(scope);
  else if(remain.length!==rows.length) dyStore.set(scope,remain);
 }
 if(page==='connect') {
  closeLayer();dyPage=0;dyFilter='';render();
 }
}
window.addEventListener?.('storage',e=>{
 if(e.key===null || (e.key.startsWith(dyGrants.prefix) && (e.key.endsWith('.revoked') || e.newValue==null)))dySyncGrants();
});
let dyLastDay=dyToday();
function dyCheckDay(){
 const today=dyToday();
 if(today!==dyLastDay){dyLastDay=today;dySyncGrants()}
}
window.addEventListener?.('focus',dyCheckDay);
window.addEventListener?.('pageshow',e=>{if(e.persisted)dySyncGrants()});
window.setInterval?.(dyCheckDay,30000);
