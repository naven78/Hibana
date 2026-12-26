const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://appassets.androidplatform.net/overlay.html#prewarm=1&engine=manga',runScripts:'dangerously',pretendToBeVisual:true});
const w=dom.window;let ready=0,selected='manga',calls=[],created=0,terminated=0,frameReads=0,loaded='';
w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});
w.HibanaToolbar={getEngine:()=>selected,setEngine:id=>{selected=id},ready:()=>{ready++},modelState:()=>{}};
w.fetch=async()=>{frameReads++;return {ok:true,blob:async()=>new w.Blob(['dummy'])}};
w.createImageBitmap=async()=>({width:480,height:260,close(){}});
w.Worker=class{constructor(){created++}postMessage(msg){calls.push(msg);if(msg.op==='cancel')return;if(msg.op==='preload'){loaded=msg.engine;setTimeout(()=>this.onmessage?.({data:{id:msg.id,engine:msg.engine,ready:true}}),15)}else if(msg.op==='scan'){setTimeout(()=>this.onmessage?.({data:{id:msg.id,engine:msg.engine,progress:'1/2'}}),15)}}terminate(){terminated++}};
w.eval(fs.readFileSync('hibana-overlay/overlay.js','utf8'));
async function until(fn,label){for(let i=0;i<120;i++){if(fn())return;await new Promise(r=>setTimeout(r,20))}throw Error('Timed out '+label)}
async function run(){
 await until(()=>w.document.querySelector('.tray')&&ready&&loaded==='manga','toolbar and preload before frame');
 assert.equal(frameReads,0);assert.equal(created,1);assert.equal(ready,1);
 const btn=w.document.querySelector('.mode-btn');btn.click();
 await until(()=>w.document.querySelector('.mode-panel'),'model menu');let panel=w.document.querySelector('.mode-panel');assert(panel.textContent.includes('PaddleOCR v6 Manga'));assert(panel.textContent.includes('PaddleOCR v5'));assert(!panel.textContent.includes('Google Lens'));
 [...panel.querySelectorAll('button')].find(b=>b.textContent.includes('PaddleOCR v5')).click();
 await until(()=>selected==='v5'&&loaded==='v5','native model preload');assert.equal(frameReads,0);
 w.dispatchEvent(new w.CustomEvent('hibana-native-frame',{detail:{key:'synthetic',fine:false}}));await until(()=>calls.some(m=>m.op==='scan'&&m.engine==='v5'),'OCR with selected model');
 await until(()=>w.document.querySelector('.ocr-progress')?.value===1&&w.document.querySelector('.ocr-progress')?.max===2,'progress');
 btn.click();await until(()=>w.document.querySelector('.mode-panel'),'model menu again');[...w.document.querySelectorAll('.mode-panel button')].find(b=>b.textContent.includes('PaddleOCR v6 Manga')).click();
 await until(()=>calls.some(m=>m.op==='scan'&&m.engine==='manga'),'switch same frame');assert.equal(selected,'manga');assert.equal(created,1);assert.equal(frameReads,1);assert.equal(terminated,0);
 w.dispatchEvent(new w.CustomEvent('hibana-native-clear'));await until(()=>calls.some(m=>m.op==='preload'&&m.engine==='manga'),'clear returns to prewarm');
 console.log('PASS: toolbar and model preload before screenshot, switch same image, one persistent worker, progress, clear.');dom.window.close();
}
run().catch(e=>{console.error(e);dom.window.close();process.exitCode=1});