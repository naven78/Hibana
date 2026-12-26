const { chromium }=require('playwright');
const esbuild=require('esbuild'), fs=require('fs'), path=require('path'), http=require('http'), assert=require('node:assert/strict');
const root=process.cwd(), overlay=path.join(root,'hibana-overlay'), pub=path.join(root,'public');
const bundled=esbuild.buildSync({stdin:{contents:fs.readFileSync(path.join(overlay,'Overlay.tsx'),'utf8'),resolveDir:root,loader:'tsx'},alias:{'hibana-lens':path.join(overlay,'lens.mjs'),'@/features/Preferences':path.join(overlay,'theme.js'),'@':root},bundle:true,target:'chrome80',jsx:'automatic',write:false,minify:true,define:{'process.env.HIBANA_PUBLIC_APK':JSON.stringify('1'),'process.env.NODE_ENV':JSON.stringify('production')}}).outputFiles[0].contents;
const requests=[];let frame;
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1'),p=url.pathname;requests.push(p);
  const send=(mime,b)=>{res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'});res.end(b)};
  if(p==='/overlay.js')return send(types['.js'],bundled);
  if(p.startsWith('/api/frame/'))return send(types['.png'],frame);
  const file=p==='/overlay.html'?path.join(root,'native/windows/public/overlay.html'):p==='/overlay.css'?path.join(overlay,'overlay.css'):path.resolve(pub,'.'+p);
  if(fs.existsSync(file)&&fs.statSync(file).isFile())return send(types[path.extname(file)]||'application/octet-stream',fs.readFileSync(file));
  res.writeHead(404);res.end();
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const browser=await chromium.launch({headless:true,...(process.env.HIBANA_TEST_BROWSER?{executablePath:process.env.HIBANA_TEST_BROWSER}:fs.existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe')?{executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}:{})});
  try{
    const context=await browser.newContext({viewport:{width:412,height:915},isMobile:true,hasTouch:true});
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    const data=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=280;const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,640,280);x.fillStyle='black';x.font='bold 68px "Yu Gothic","Meiryo","MS Gothic",sans-serif';x.fillText('日本語 学校',24,110);x.font='40px "Yu Gothic","Meiryo",sans-serif';x.fillText('こんにちは',30,210);return c.toDataURL('image/png').split(',')[1]});frame=Buffer.from(data,'base64');
    await page.addInitScript(()=>{window.engine='manga';window.readyModel='';window.HibanaToolbar={getEngine:()=>window.engine,setEngine:x=>{window.engine=x},ready:()=>{window.toolbarReady=true},modelState:(id,_,ready)=>{if(ready)window.readyModel=id}};});
    const base='http://127.0.0.1:'+server.address().port;const count=pattern=>requests.filter(x=>pattern.test(x)).length;
    await page.goto(base+'/overlay.html#prewarm=1&engine=manga');await page.waitForFunction(()=>window.toolbarReady&&window.readyModel==='manga',null,{timeout:60000});
    assert.equal(count(/^\/api\/frame\//),0);assert.equal(count(/manga_det\.onnx$/),1);assert.equal(count(/manga_rec\.onnx$/),1);
    const event=(type,detail)=>page.evaluate(({type,detail})=>window.dispatchEvent(new CustomEvent(type,{detail})),{type,detail});
    for(let i=0;i<2;i++){
      const before=Date.now();await event('hibana-native-frame',{key:'screen-'+i,fine:false});await page.waitForFunction(()=>document.querySelectorAll('.scan-line').length>0&&!document.querySelector('.ocr-progress'),null,{timeout:60000});console.log('Warm Manga scan',i+1,Date.now()-before,'ms');await event('hibana-native-clear',null);await page.waitForFunction(()=>!document.querySelector('.scan-line'));}
    assert.equal(count(/manga_det\.onnx$/),1);assert.equal(count(/manga_rec\.onnx$/),1);assert.equal(count(/^\/api\/frame\//),2);
    await page.evaluate(()=>{window.engine='v5';window.readyModel=''});await event('hibana-native-engine','v5');await page.waitForFunction(()=>window.readyModel==='v5',null,{timeout:60000});
    assert.equal(count(/\/det\.onnx$/),1);assert.equal(count(/\/rec\.onnx$/),1);assert.equal(count(/^\/api\/frame\//),2);await event('hibana-native-frame',{key:'v5',fine:false});await page.waitForFunction(()=>document.querySelectorAll('.scan-line').length>0&&!document.querySelector('.ocr-progress'),null,{timeout:60000});assert.equal(count(/\/det\.onnx$/),1);assert.equal(count(/\/rec\.onnx$/),1);assert.equal(count(/\/scan.mjs$/),1);assert.deepEqual(errors,[]);
    console.log('PASS: no capture during prewarm, a single worker, two warm scans without model reload, dismissal, engine prewarm and v5 scan');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
