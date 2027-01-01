let reel={id:0,part:0,pos:3,job:0},reelTimer=null,localMovie=null;
const sprite=(name,i)=>`<span class="stillTile ${name}" style="background-position:${i%3*50}% ${Math.floor(i/3)*100}%"></span>`;
const clock=s=>[Math.floor(s/60),Math.floor(s%60)].map(n=>String(n).padStart(2,'0')).join(':');
const asSec=t=>t.split(':').reduce((n,x)=>n*60+Number(x),0);
const samples={
 0:[
 [0,5,'入场','母女走进学堂','今天跟谁学行礼呀？','好奇','人物和目的地出现，无法证明引导能力。',0],
 [5,11,'老师示范','老师俯身向孩子行礼','先看看我的手。','专注','示范者是老师，孩子尚未主动表达。',0],
 [11,18,'孩子模仿','女孩跟着做出拱手动作','我也会啦。','自信','孩子完成模仿，仍缺少身份互换。',0],
 [18,26,'角色互换','孩子主动纠正妈妈的手势','妈妈，等一下。你的手要这样放。','主动','妈妈停下来等孩子指出问题，孩子开始教大人。',1],
 [26,34,'解释依据','孩子指给妈妈看两只手的位置','看，这只手在外面，才和老师刚才的一样。','认真','孩子补充理由，形成“指出错误 → 演示 → 解释”的完整动作。',1],
 [34,40,'再次尝试','母女重新向对方行礼','妈妈学会了！','开心','大人按孩子的提示重新尝试，完成互动。',1]],
 12:[
 [0,6,'相遇','主持人拦下扮成书生的演员','先生，可否问个路？','好奇','先提出常规问题，尚未出现应变。',0],
 [6,12,'意外反问','书生摇扇，反问来意','姑娘是问脚下的路，还是心里的路？','意外','对方改变话题，这是应变的触发点。',0],
 [12,16,'停顿留白','主持人停顿回应，没有打断对方','这个嘛……','惊喜','笑场本身不足以证明即兴接话。',0],
 [16,21,'借物追问','她指向扇子，将问题抛回书生','都画在您这把扇子上吗？','机敏','借现场物件承接反问，没有直接返回原稿。',1],
 [21,27,'推动对话','继续顺着画中山水追问','那就请先生领我去画里走一走。','投入','用角色口吻延续话题，向下一段游览过渡。',1],
 [27,32,'收束','两人一起笑，结束问答','好，随我来。','轻松','可作接话线索，仍须第二件独立作品。',1]]
};
function filmCuts(){
 const {id,part}=reel;if(part===0&&samples[id])return samples[id];
 const w=talent[id].works[part],ab=w[2].split('–').map(asSec),ok=!(part&&talent[id].issue==='evidence');
 return [[...ab,'作品片段',w[1],'无逐字稿，请核对原作。','待核对',w[3],Number(ok)]]
}
function stopReel(){clearTimeout(reelTimer);reelTimer=null}
function disposeLocal(){
 const a=localMovie;localMovie=null;
 if(a){if(a.reader){a.reader.pause();a.reader.removeAttribute('src');a.reader.load()}URL.revokeObjectURL(a.url)}
}
function openFilm(id,part=0,i=idx,job=0){
 const n=i<0?idx:i,c=talent[id];if(part===2&&!localMovie)part=0;
 if(!c)return;
 reel={id:+id,part:+part,pos:part===0&&samples[id]?3:0,job:+job};go('film',n)
}
const selectFile=(id,accept,label,ic='Upload')=>`<label class="upFile">${ico(ic,16)}${label}<input type="file" id="${id}" accept="${accept}"></label>`;
function film(){
 const {id,part,pos,job}=reel,c=talent[id],j=jfind(job),t=j?.probe||task(),w=c.works[part]||c.works[0],local=part===2&&localMovie;
 const evs=work().proofs.filter(x=>x.key===ekey(t,id));
 const dt=ev(t,id),fits=c.skills.includes(t.codes[2]),canAssign=inPool(id)&&dt.ok;
 const movie=local?localView():sampleView();
 return heading('视频理解','逐段查看镜头、台词和动作。复核结果绑定当前达人及任务版本。',(j?btn('w:job:'+job,'返回任务','Back'):btn('go:hub','任务中心','Panels'))+selectFile('wxmovie','video/*','导入本地视频'))+
 `<div class="filmTop"><div class="row"><select id="wxperson" aria-label="当前达人">${opt(talent.map(c=>[c.id,c.name+(inPool(c.id)?'':' · 伙伴库')]),id)}</select>${j?.probe?badge('独立试搜 · '+term(j.code)):`<select id="wxbinding" aria-label="关联任务">${opt(P.tasks.map((x,i)=>[i,x.title]),idx)}</select>`}</div>
 <div class="row">${(j?.probe?btn('w:task:'+j.code,'转为拍摄任务','Plus','text'):btn('c:profile:'+id,'达人档案','UserRound','text'))}${btn('f:similar','按此能力找人','Radar','text')}</div></div>
 <div class="taskTabs movieTabs">${c.works.map((x,i)=>btn('f:part:'+i,'作品 '+(i+1)+'　'+x[1],'Film',part===i?'sel':'')).join('')+ (localMovie?btn('f:part:2','本地素材','Upload',part===2?'sel':''):'')}</div>
 ${movie}
 <div class="paperBox inset proofBoard"><div class="apart"><h2>能力判定</h2>${badge(esc(term(t.codes[2])),'gray')}</div>
 <div class="verdict"><div><small>需要看到</small><p>${esc(t.must)}</p></div><div><small>容易误判</small><p>${esc(t.no)}</p></div></div>
 <div class="${canAssign?'notice':'warn'}">${!fits?'样片体现的是「'+term(c.skills[0])+'」。请切换到相关拍摄任务，或为此能力新增任务。':!inPool(id)?'来自伙伴库的线索，可先登记，再人工核实两个独立原作。':dt.ok?'现有资料满足初选要求。仍需由你复核当前片段和原作。':esc(dt.why)+'。一段视频不能独立证明稳定能力。'}</div>
 <div class="actions">${btn('f:review:yes',local?'记录支持证据':'认可片段','Check','primary')+(j?.probe?'':btn('f:review:need','要求补证','ListPlus'))+btn('f:review:no','否决片段','X','danger')+
 (j?.probe?btn('w:task:'+j.code,'转为拍摄任务','Plus'):!fits?btn('w:task:'+c.skills[0],'新建对应任务','Plus'):!inPool(id)?btn('f:join','登记线索','UserPlus'):!dt.ok?btn('verify:'+id,'核验两件原作','ShieldCheck'):j&&j.hits.includes(id)?btn('w:job:'+job,'去交付候选','Arrow','tint'):btn('pick:'+id,'安排席位','UserPlus','tint'))}</div>
 ${evs.length?`<h3>复核记录 · ${evs.length}</h3>${evs.map(v=>`<div class="proofLine">${badge(v.state,v.state==='认可片段'?'':'gray')}<span>${esc(v.note)}<small>${esc(v.source)} · ${esc(v.range)} · ${esc(v.at)}</small></span></div>`).join('')}`:''}</div>`
}
function sampleView(){
 const {id,part,pos}=reel,cuts=filmCuts(),c=talent[id],split=cuts.length>1;
 const step=cuts[pos],w=c.works[part],art=k=>split?sprite(id===12?'interview':'lesson',k):shot(w[0],w[1]);
 return `<div class="filmGrid"><section class="filmDesk"><div class="screen" id="mainShot">${art(pos)}<span class="demoClip">${split?'演示分镜 · 模拟语义':'示例作品 · 静帧'}</span><div class="caption">${esc(step[4])}</div></div>
 <div class="movieTools">${split?ib('f:play','播放或暂停分镜','Play'):ico('Film')}<span>${clock(step[0])} / ${clock(cuts.at(-1)[1])}</span><input aria-label="分镜位置" id="wxscrub" type="range" min="0" max="${cuts.length-1}" value="${pos}" ${split?'':'disabled'}><span>${pos+1} / ${cuts.length}</span>${btn('f:decide','复核此段','Check','fastCheck')}</div>
 <div class="strip">${split?cuts.map(([s,e,l],k)=>`<button data-a="f:cut:${k}" class="${pos===k?'isCut':''}" title="${l}">${art(k)}<span>${clock(s)}</span></button>`).join(''):'<small>仅有作品关键帧，不能播放连续分镜。</small>'}</div>
 <div class="frameNote"><div class="apart"><h3>${step[2]} · ${step[3]}</h3>${badge(step[5],'gray')}</div><p>${esc(step[6])}</p></div></section>
 <section class="paperBox analysisPane"><div class="apart"><h2>镜头拆解</h2>${badge(cuts.length+' 段','gray')}</div>
 <small>${split?'点击任一段查看对应画面和判断依据。':'请结合第二件原作交叉核对。'}</small>
 <div class="timelineCuts">${cuts.map(([a,b,n,v,text,mood,why,fit],k)=>`<button class="${k===pos?'activeCut':''}" data-a="f:cut:${k}"><span>${clock(a)}</span><div><div class="apart"><b>${n}</b>${badge(fit?'动作线索':'证据不足',fit?'':'gray')}</div><small>${v}</small></div></button>`).join('')}</div>
 <div class="insight"><b>${ico('Sparkles',16)} 复核提示</b><p>${esc(c.reason)}</p></div>${btn('f:part:'+(1-part),'核对另一件原作','ArrowLeftRight','text')}</section></div>`
}
function paintSample(auto=false){
 if(page!=='film'||reel.part===2)return;
 stopReel();el('#canvas .filmGrid').outerHTML=sampleView();
 if(auto){
  const b=el('[data-a="f:play"]');b.innerHTML=ico('Pause');
  reelTimer=setTimeout(()=>{if(reel.pos+1>=filmCuts().length)return paintSample(false);reel.pos++;paintSample(true)},2000)
 }
}
function filmAction(a,y,z,i){
 const {id,part,job}=reel;
 switch(a){
 case 'similar':{const c=talent[id],p=presets.find(x=>x.codes[2]===c.skills[0]);selectedHunt=null;huntDraft=p?p.must:'寻找具备'+term(c.skills[0])+'能力的达人。';const i=P.tasks.findIndex(t=>t.codes[2]===c.skills[0]);return go('hunt',i<0?idx:i)}
 case 'open':return openFilm(+y,+z,+i||0);
 case 'part':return openFilm(id,+y,idx,job);
 case 'cut':reel.pos=+y;return paintSample();
 case 'play':if(reelTimer)return paintSample(false);if(reel.pos===filmCuts().length-1)reel.pos=0;return paintSample(true);
 case 'join':return commit('已登记为线索，尚未计入合格候选。',()=>{if(!inPool(id))work().joined.push(id)});
 case 'decide':{
 const j=jfind(job);stopReel();paintSample();
 const [start,end,title,action,,,why]=filmCuts()[reel.pos];
 return overlay('复核此段',`<small>${nm(id)}　·　${clock(start)}–${clock(end)}</small><h3>${esc(title)} · ${esc(action)}</h3><div class="notice">${esc(why)}</div><p>需要看到　${esc((j?.probe||task()).must)}</p><p>排除反例　${esc((j?.probe||task()).no)}</p>`,btn('f:review:no','否决片段','X','danger')+(j?.probe?'':btn('f:review:need','要求补证','ListPlus'))+btn('f:review:yes','认可片段','Check','primary'),'compact')}
 case 'review':return reviewClip(y);
 case 'seek':el('#player').currentTime=+y;return;
 case 'mark':return markFrame();
 case 'clear':disposeLocal();return openFilm(id,0,idx,job);
 case 'openjob':return jobPanel(+y)
 }
}
function reviewClip(kind){
 if(reelTimer)paintSample();stopReel();const {id,part,pos}=reel,loc=part===2,video=loc?el('#player'):null;
 if(video){video.pause();localMovie.time=video.currentTime}
 const step=loc?null:filmCuts()[pos],from=loc?clock(video.currentTime):clock(step[0]),to=loc?clock(Math.ceil(Math.min(video.duration||video.currentTime,video.currentTime+5))):clock(step[1]);
 const label={yes:'认可片段',need:'要求补证',no:'否决片段'}[kind],t=jfind(reel.job)?.probe||task();
 const explanation=kind==='need'?'请补交另一条独立原作，需看到'+t.must:kind==='no'?t.no:loc?'':step[6];
 overlay(label,`<div class="apart">${acct(id,40)}${badge(esc(term(t.codes[2])))}</div>
 <form id="fsEvidence" data-kind="${kind}">${field('作品标识 · 保存在本机','source',loc?'本地素材 '+(work().proofs.length+1):talent[id].works[part][1])}
 <div class="two">${field('开始（分:秒）','from',from)+field('结束（分:秒）','to',to)}</div>
 ${area(kind==='yes'?'谁做了什么，如何证明能力':'原因与待确认事项','note',explanation,4)}
 <div class="${kind==='yes'?'notice':'warn'}">${t.probeMode?'仅记录该次探索的观察意见，不改正式任务。':kind==='yes'?'记录片段证据。只有已满足两条原作及其他要求的候选可标为通过。':'本题将标为待补证，暂时无法交付该达人。已选席位会保留并提示风险。'}${loc?'仅保存手填说明和时间，不保存视频。':''}</div></form>`,btn('close','取消')+submit('fsEvidence','保存复核'),'compact')
}
function filmSubmit(f,d){
 const kind=f.dataset.kind,{id,part,job}=reel,j=jfind(job),t=j?.probe||task(),key=ekey(t,id),s=work();
 if(part!==2&&asSec(d.to)>filmCuts().at(-1)[1])return say('请在当前作品的时间范围内标记。');
 if(![d.from,d.to].every(v=>/^\d{1,5}:[0-5]\d$/.test(v))||asSec(d.to)<=asSec(d.from))return say('请按分:秒填写有效的起止时间。');
 if(part===2&&asSec(d.to)>Math.ceil(localMovie.duration))return say('结束时间超出视频时长。');
 const range=d.from+'–'+d.to,state={yes:'认可片段',need:'需要补证',no:'已否决'}[kind];
 commit(nm(id)+' · '+state+'，记录已写入档案。',()=>{
  const item={key,id,state,note:d.note,range,source:d.source,at:stamp()};
  s.proofs.unshift(item);wMemo('视频复核',nm(id)+' · '+state,d.source+' '+range+'　'+d.note,id,t.codes[2]);
  if(kind!=='yes'&&!j?.probe){
   s.blocks[key]=d.note;
   if(!P.asks.some(a=>a.uid===t.uid&&a.id===id))P.asks.push({id,uid:t.uid,label:nm(id)+' · '+d.note});
  }
  if(j&&activeTask(j)===t&&j.hits.includes(id)&&['wait','done'].includes(jobStatus(j))){
   const ok=kind==='yes'&&ev(t,id).ok&&inPool(id);
   j.checked[id]=j.probe&&kind==='yes'?'已记录':ok?'已通过':kind==='no'?'已否决':'待补证';
   logJob(j,nm(id)+' · '+range+' · '+j.checked[id]+' · '+d.note);
   if(!ok||j.status!=='done'){j.step=3;j.status='wait';j.reason=ok||j.probe?'review':'extra'}
  }
 });
 if(j&&activeTask(j)===t&&j.status==='wait')jobPanel(j.id)
}
function localView(){
 const a=localMovie;
 return `<div class="filmGrid"><section class="filmDesk localDesk"><video playsinline controls id="player" aria-label="本地视频播放器"></video>
 <div class="movieTools"><span id="wxclock">00:00</span><span class="spacer"></span>${btn('f:mark','标记当前帧','Bookmark')+btn('f:clear','移除视频','X')}</div>
 <div class="localStrip" id="localStrip"></div><div class="frameNote"><small>字幕 · 按时间定位</small><p id="subtitle">可导入同一视频的 SRT 字幕。</p></div></section>
 <div class="paperBox analysisPane"><h2>本地视频分析</h2><b>${esc(a.name)}</b><small id="clipMeta">正在读取媒体信息…</small><p id="wxscan" role="status">准备抽帧…</p>
 <div class="actions">${selectFile('wxsrt','.srt,.vtt','导入 SRT / VTT','FileText')}</div>
 <div id="wxsubs" class="transcripts"></div><div class="notice">浏览器按间隔抽帧，比较像素差异并标出疑似切镜。按当前任务标记字幕中的相关词句，需回看画面确认动作和说话人。视频和字幕仅在当前页面使用。</div></div></div>`
}
function parseCaptions(v){
 return v.replace(/\r/g,'').split(/\n\s*\n/).flatMap(unit=>{
 const lines=unit.trim().split('\n'),k=lines.findIndex(l=>l.includes('-->'));if(k<0)return [];
 const times=lines[k].match(/(?:\d+:)?\d{2}:\d{2}[,.]\d{1,3}/g);
 if(!times||times.length<2)return [];
 const [start,end]=times.map(s=>asSec(s.replace(',','.'))),text=lines.slice(k+1).join(' ').replace(/<[^>]*>/g,'');
 return text&&end>start?[{start,end,text}]:[]
 }).slice(0,2000)
}
function displayFrames(a){
 if(page!=='film'||reel.part!==2||a!==localMovie)return;
 el('#wxscan').textContent=a.status;
 el('#localStrip').innerHTML=a.frames.map(s=>`<button data-a="f:seek:${s.time}" title="${s.flag}"><img src="${s.image}" alt="关键帧"><span>${clock(s.time)} ${s.flag}</span></button>`).join('');
 showSubtitles(a)
}
function mountLocal(){
 if(reel.part!==2||!localMovie)return;
 const player=el('#player'),a=localMovie;
 player.onloadedmetadata=()=>{
  if(a!==localMovie||reel.part!==2||page!=='film')return;
  a.duration=player.duration;
  el('#clipMeta').textContent=player.videoWidth+' × '+player.videoHeight+'　·　'+clock(a.duration)+'　·　仅本机读取';
  if(a.time)player.currentTime=a.time;
  if(!a.reader&&isFinite(a.duration)&&a.duration>0)sampleFrames(a);
 };
 player.onerror=()=>{if(page==='film'&&a===localMovie&&reel.part===2)el('#clipMeta').textContent='浏览器无法播放此文件，请尝试其他视频格式。'};
 player.ontimeupdate=()=>{if(page!=='film'||a!==localMovie||reel.part!==2||player!==el('#player'))return;
 a.time=player.currentTime;el('#wxclock').textContent=clock(a.time);
 el('#subtitle').textContent=a.cues.find(c=>c.start<=a.time&&c.end>a.time)?.text||(a.cues.length?'本段无字幕。':'可导入同一视频的 SRT 字幕。')};
 player.src=a.url;displayFrames(a)
}
function currentFrame(v){
 const cv=document.createElement('canvas'),ctx=cv.getContext('2d',{willReadFrequently:true});cv.width=192;cv.height=108;
 const ratio=Math.min(192/v.videoWidth,108/v.videoHeight),w=ratio*v.videoWidth,h=ratio*v.videoHeight;
 ctx.drawImage(v,(192-w)/2,(108-h)/2,w,h);
 return {image:cv.toDataURL('image/jpeg',.72),pixels:ctx.getImageData(0,0,192,108).data}
}
function frameDelta(a,b){
 let sum=0;
 for(let i=0;i<a.length;i+=16)sum+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
 return sum*16/(a.length*3)
}
function sampleFrames(a){
 const v=a.reader=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';
 const count=Math.max(2,Math.min(24,Math.ceil(a.duration/2)));let i=0,prev;
 const failed=()=>{a.status='无法自动抽帧，请播放视频后手动标记。';displayFrames(a)};
 v.onerror=failed;
 v.onloadedmetadata=()=>{if(a===localMovie)v.currentTime=Math.min(.04,a.duration/4)};
 v.onseeked=()=>{
  if(a!==localMovie)return;
  try{
   const {image,pixels}=currentFrame(v),diff=prev?frameDelta(prev,pixels):0;
   prev=pixels;a.frames.push({image,time:v.currentTime,flag:diff>37?'疑似切镜':''});i++;
   a.status=i<count?'抽帧 '+i+' / '+count:'已抽取 '+count+' 帧，发现 '+a.frames.filter(x=>x.flag==='疑似切镜').length+' 处画面变化。';
   displayFrames(a);if(i<count)v.currentTime=i*a.duration/count
  }catch{failed()}
 };
 v.src=a.url
}
function markFrame(){
 const v=el('#player');if(v.readyState<2)return say('请先播放一段视频。');
 try{const a=localMovie;a.frames.unshift({image:currentFrame(v).image,time:v.currentTime,flag:'标记'});displayFrames(a);say('已标记 '+clock(v.currentTime))}catch{say('此视频暂时无法抽帧。')}
}
async function workChange(f){
 const file=f.files?.[0];
 if(f.id==='wxperson')return openFilm(+f.value,0,idx,0);
 if(f.id==='wxbinding')return openFilm(reel.id,reel.part,+f.value,0);
 if(f.id==='wxscrub'){reel.pos=+f.value;return paintSample()}
 if(!file)return;
 if(f.id==='wxmovie'){
  disposeLocal();localMovie={name:file.name,url:URL.createObjectURL(file),time:0,frames:[],cues:[],status:'正在分析…',duration:0};
  return openFilm(reel.id,2,idx,reel.job)
 }
 if(file.size>3000000)return say('请使用小于 3 MB 的文本文件。');
 const a=localMovie;
 try{
  const text=await file.text();if(!f.isConnected)return;
  if(f.id==='wxsrt'&&a&&a===localMovie){a.cues=parseCaptions(text);displayFrames(a);return say(a.cues.length?'已匹配 '+a.cues.length+' 条字幕。':'没有识别到字幕时间码。')}
  if(f.id==='wxbrief'){el('#briefbox').value=text;return extract()}
  if(f.id==='wxdiag'){el('#diagText').value=text;return refreshDiagnosis()}
 }catch{say('文本读取失败，请检查编码。')}
}
// Subtitle cues are search hints, never proof of a visual action.
function cueHint(text,code){
 const rules={
 'A02-04':[[/我教|教你|不对|应该这样|看我|你看|错了|改一下|不是这样|跟我/,'纠正或示范'],[/为什么|因为|所以|先要|然后再/,'说明理由']],
 'A08-03':[[/\d+\s*(分|秒|米|公里)|计时|耗时|排队|等了|步行/,'用时或距离'],[/台阶|推车|坡道|接驳|扶梯|绕路/,'转场条件']],
 'A01-01':[[/敢问|先生|姑娘|你说呢|既然|不如|要不|[?？]/,'对话或追问']],
 'A09-01':[[/第一步|第二步|接下来|再来|重做|先把/,'工序说明']],
 'A04-01':[[/记载|文献|出土|史料|展签|资料/,'史料来源']]
 };
 return rules[code]?.find(([r])=>r.test(text))?.[1]||''
}
function showSubtitles(a){
 const code=jfind(reel.job)?.code||task().codes[2],labels=a.cues.map(c=>cueHint(c.text,code));
 const hits=labels.filter(Boolean).length;
 el('#wxsubs').innerHTML=(a.cues.length?`<small>${a.cues.length} 条字幕　·　${hits} 条「${term(code)}」相关词句</small>`:'')+a.cues.map((c,i)=>`<button data-a="f:seek:${c.start}" class="${labels[i]?'cueHit':''}"><small>${clock(c.start)}</small><span>${labels[i]?badge(labels[i])+' ':''}${esc(c.text)}</span></button>`).join('')
}
