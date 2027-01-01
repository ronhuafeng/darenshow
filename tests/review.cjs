'use strict';
const assert=require('node:assert/strict');
const {review}=require('../scripts/review.cjs');
const {govern}=require('../scripts/govern.cjs');
const input=Array.from({length:501},(_,n)=>({平台:'抖音',达人编号:'A'+n,抖音ID:'00'+n,抖音昵称:'示例'+n,
 星图参考价:n<91?5000:6000,原始内容类型:n<9?'亲子':'旅行'}));
const sample=govern(input);
assert.throws(()=>review(input,'2027-01-01'));
assert.throws(()=>review([...sample,sample[0]],'2027-01-01'));
const samplePage=review(sample,'2027-01-01');
const html=process.argv[2]?require('node:fs').readFileSync(process.argv[2],'utf8'):samplePage;
const payload=html.match(/id="payload">(.+?)<\/script>/)[1];
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
class E {
 constructor(){this.children=[];this.selectedIndex=0;this.value=''}
 append(child){this.children.push(child)}
 replaceChildren(){this.children=[]}
 setAttribute(){}
}
const els=new Map();
function getElementById(k){if(!els.has(k))els.set(k,new E());return els.get(k)}
getElementById('payload').textContent=payload;
const store=new Map();
function run(){
 els.clear();getElementById('payload').textContent=payload;
 new Function('document','localStorage',script)({getElementById,createElement:()=>new E()},
  {getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)});
}
run();
const el=getElementById;
assert.equal(el('grid').children.length,35);assert(el('summary').textContent.includes('501 / 501'));
el('queues').children[0].onclick();assert(el('summary').textContent.includes('91 / 501'));
el('next').onclick();el('next').onclick();assert.equal(el('grid').children.length,21);
el('reset').onclick();el('find').value='亲子';el('find').oninput();assert.equal(el('grid').children.length,9);
const select=el('grid').children[0].children[7].children[0];
select.value='已复核';select.onchange();run();assert(el('summary').textContent.includes('已复核 1'));
el('status').value='已复核';el('status').selectedIndex=3;el('status').onchange();assert.equal(el('grid').children.length,1);
console.log('PASS offline view (mock DOM): filters, paging, exact totals and saved progress');
