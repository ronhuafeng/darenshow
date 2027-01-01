'use strict';
const fs=require('node:fs');
const {join}=require('node:path');
const queues=['优先核实档期与授权','核对同名或重复','复核原始标识','补ID·人工查链','补源·回查历史','补价格','补题材','复询预算与规格'];
const columns=['达人编号','核查队列','旧ID检查','主页形态','重复线索','题材线索','价格口径','待补字段','处理权限'];
function review(rows,date){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('请提供快照日期 YYYY-MM-DD');
 if(!rows.length||new Set(rows.map(r=>r.达人编号)).size!==rows.length)throw Error('无记录或编号重复');
 for(const r of rows){
  if(Object.keys(r).length!==columns.length||columns.some(k=>typeof r[k]!=='string'||!r[k])||
     !queues.includes(r.核查队列)||r.处理权限!=='未验证·禁止评分和导出')
   throw Error('只接受治理脚本的最小字段集');
 }
 const sorted=rows.slice().sort((a,b)=>queues.indexOf(a.核查队列)-queues.indexOf(b.核查队列)||a.达人编号.localeCompare(b.达人编号,'zh-CN',{numeric:true}));
 const data=JSON.stringify({date,rows:sorted}).replace(/</g,'\\u003c');
 return fs.readFileSync(join(__dirname,'review.template.html'),'utf8').replace('__DATA__',()=>data);
}
module.exports={review};
if(require.main===module)process.stdout.write(review(JSON.parse(fs.readFileSync(0,'utf8')),process.argv[2]));
