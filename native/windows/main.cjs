const {app, BrowserWindow, globalShortcut, desktopCapturer, screen, ipcMain, protocol, Menu}=require('electron');
const path=require('node:path'), fs=require('node:fs'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const origin='https://overlay.hibana.invalid';
const base=path.join(__dirname,'public');
let layer,bubble,db,frame,scanning=false,closing=false,layerVisible=false,layerReady=false,loadingLayer=null,pendingEvent=null,selectedEngine="screen";
const engines=["screen","manga","v5"];
function modelFile(){return path.join(app.getPath("userData"),"ocr-engine.json")}
function readEngine(){try{const id=JSON.parse(fs.readFileSync(modelFile(),"utf8")).engine;if(engines.includes(id))selectedEngine=id}catch{}}
function saveEngine(id){if(!engines.includes(id))return;if(selectedEngine==="screen"&&id!=="screen")require("./screen.cjs").close();selectedEngine=id;if(id==="screen")require("./screen.cjs").preload();try{fs.mkdirSync(path.dirname(modelFile()),{recursive:true});fs.writeFileSync(modelFile(),JSON.stringify({engine:id}),"utf8")}catch{}}
function sendLayer(type,detail){if(layer&&!layer.isDestroyed()&&layerReady)layer.webContents.send("hibana-ocr-event",type,detail);else if(type==="hibana-native-frame")pendingEvent={type,detail};}
function flushLayer(){if(pendingEvent){const event=pendingEvent;pendingEvent=null;sendLayer(event.type,event.detail);}}
const mime={'.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.wasm':'application/wasm'};
const fail=()=>new Response('Missing',{status:404});
function lookup(u){
  const term=u.searchParams.get('term')||'',reading=u.searchParams.get('reading')||'';
  if(!term||term.length>120)return fail();
  db??=new DatabaseSync(path.join(__dirname,'dictionaries.sqlite'),{readOnly:true});
  const kana=/^[ぁ-ヿー]+$/.test(term)?term.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)):'';
  const sql='SELECT DISTINCT term,reading,tags,definitions FROM entries WHERE source=? AND '+(kana?'(term=? OR term=? OR reading=?)':'term=?')+' ORDER BY (term=?) DESC,(reading=?) DESC LIMIT 12';
  const query=db.prepare(sql);
  const all=db.prepare('SELECT id,title FROM sources ORDER BY id').all().map(({id,title})=>{
    const params=kana?[id,term,kana,kana,term,reading]:[id,term,term,reading];
    return {title,entries:query.all(...params).map(row=>({...row,definitions:JSON.parse(row.definitions)}))};
  });
  return Response.json(u.pathname.endsWith('mobile-dictionaries')?all.slice(1):all[0]);
}
async function local(req){
 const u=new URL(req.url);
 if(u.origin!==origin||req.method!=='GET')return fail();
 if(u.pathname.startsWith('/api/frame/')){
   if(!frame||u.pathname!=='/api/frame/'+frame.key)return fail();
   const bytes=frame.bytes;frame=null;
   return new Response(bytes,{headers:{'Content-Type':'image/png','Cache-Control':'no-store'}});
 }
 if(['/api/vietnamese-dictionary','/api/mobile-dictionaries'].includes(u.pathname))return lookup(u);
 const file=path.resolve(base,'.'+decodeURIComponent(u.pathname));
 if(!file.startsWith(base+path.sep))return fail();
 try{return new Response(await fs.promises.readFile(file),{headers:{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data: blob:; object-src 'none'"}})}catch{return fail()}
}
function win(bounds,focusable=false){
 const view=new BrowserWindow({...bounds,enableLargerThanScreen:true,transparent:true,backgroundColor:'#00000000',frame:false,show:false,alwaysOnTop:true,hasShadow:false,skipTaskbar:true,resizable:false,focusable,fullscreenable:false,webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
 view.setAlwaysOnTop(true,'screen-saver');
 view.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 view.webContents.on('will-navigate',e=>e.preventDefault());
 return view;
}
function dismiss(){
 frame=null;pendingEvent=null;layerVisible=false;
 if(layer&&!layer.isDestroyed()){sendLayer("hibana-native-clear");layer.hide();}
 globalShortcut.unregister("Escape");
 if(!closing&&bubble&&!bubble.isDestroyed())bubble.showInactive();
}
function disposeLayer(){const old=layer;layer=null;layerReady=false;layerVisible=false;loadingLayer=null;frame=null;pendingEvent=null;if(old&&!old.isDestroyed())old.destroy();}
async function ensureLayer(display){if(layer&&!layer.isDestroyed()){if(loadingLayer)await loadingLayer;if(layer&&!layer.isDestroyed()){layer.setBounds(display.bounds);layer.monitorId=display.id;return layer;}}const view=layer=win(display.bounds,true);layerReady=false;view.monitorId=display.id;view.webContents.on("render-process-gone",()=>{if(view===layer){disposeLayer();if(!closing&&bubble&&!bubble.isDestroyed())bubble.showInactive()}});loadingLayer=view.loadURL(origin+"/overlay.html#prewarm=1&engine="+encodeURIComponent(selectedEngine));try{await loadingLayer}catch(e){if(layer===view)disposeLayer();throw e}finally{if(layer===view)loadingLayer=null}return view;}
function prewarm(display){if(closing)return;if(selectedEngine==="screen")require("./screen.cjs").preload();ensureLayer(display).then(()=>sendLayer("hibana-native-engine",selectedEngine)).catch(()=>{});}
async function grab(display,fine=false){
 if(scanning||closing)return;
 scanning=true;
 try{
  if(layerVisible)dismiss();
  bubble.hide();if(layer&&!layer.isDestroyed())layer.hide();
  await new Promise(resolve=>setTimeout(resolve,190));
  const {bounds,scaleFactor}=display;
  const scale=Math.min(scaleFactor,2800/Math.max(bounds.width,bounds.height));
  const thumb={width:Math.round(bounds.width*scale),height:Math.round(bounds.height*scale)};
  const list=await desktopCapturer.getSources({types:['screen'],thumbnailSize:thumb,fetchWindowIcons:false});
  const source=list.find(s=>s.display_id===String(display.id))||(list.length===1?list[0]:null);
  if(!source||source.thumbnail.isEmpty())throw Error('Không chụp được màn hình.');
  const key=crypto.randomUUID();
  frame={key,bytes:source.thumbnail.toPNG()};
  setTimeout(()=>{if(frame?.key===key)frame=null},60000).unref();
  const view=await ensureLayer(display);
  if(view!==layer||view.isDestroyed())return;
  view.setBounds(bounds);view.monitorId=display.id;layerVisible=true;
  sendLayer("hibana-native-frame",{key,fine:!!fine});
  view.showInactive();globalShortcut.unregister("Escape");globalShortcut.register("Escape",dismiss);
 }catch(e){dismiss();require('electron').dialog.showErrorBox('Hibana OCR',e.message)}
 finally{if(!layerVisible&&!closing&&bubble&&!bubble.isDestroyed())bubble.showInactive();scanning=false}
}
function stop(){closing=true;app.quit()}
function activate(){
 if(!app.requestSingleInstanceLock()){app.quit();return}
 app.on('second-instance',()=>{if(!layerVisible&&bubble)bubble.showInactive()});
 app.whenReady().then(async()=>{
  protocol.handle('https',local);
  readEngine();
  ipcMain.on('ocr-ready',e=>{if(layer&&e.sender===layer.webContents&&e.senderFrame===layer.webContents.mainFrame){layerReady=true;sendLayer('hibana-native-engine',selectedEngine);flushLayer()}});
  ipcMain.on('ocr-engine',(e,id)=>{if(layer&&e.sender===layer.webContents&&e.senderFrame===layer.webContents.mainFrame)saveEngine(id)});
  for(const task of ['screen','lens'])ipcMain.handle(task,(event,...args)=>{
    if(!layerVisible||!layer||event.sender!==layer.webContents||event.senderFrame!==layer.webContents.mainFrame)throw Error('overlay');
    return task==='screen'?require('./screen.cjs')(...args):require('./lens.cjs')(...args);
  });
  const {x,y,width}=screen.getPrimaryDisplay().workArea;
  bubble=win({width:58,height:58,x:x+width-83,y:y+142});
  bubble.on('closed',stop);
  ipcMain.on('control',(e,cmd)=>{
    if(layer&&e.sender===layer.webContents){
      const d=screen.getAllDisplays().find(s=>s.id===layer.monitorId);
      if(cmd==='stop')stop();
      else if(d&&(cmd==='again'||cmd==='fine'))grab(d,cmd==='fine');
      else if(cmd==='close')dismiss();
    }else if(e.sender===bubble.webContents){
      if(cmd==='scan')grab(screen.getDisplayMatching(bubble.getBounds()));
      if(cmd==='move'){const p=screen.getCursorScreenPoint();bubble.setPosition(p.x-29,p.y-29)}
      if(cmd==='menu')Menu.buildFromTemplate([{label:'Chọn model OCR',submenu:[['screen','Chrome ScreenAI'],['manga','PaddleOCR v6 Manga'],['v5','PaddleOCR v5']].map(([id,label])=>({label,type:'radio',checked:id===selectedEngine,click:()=>{saveEngine(id);prewarm(screen.getDisplayMatching(bubble.getBounds()))}}))},{label:'Quét kỹ (HD)',click:()=>grab(screen.getDisplayMatching(bubble.getBounds()),true)},{label:'Tắt Hibana OCR',click:stop}]).popup();
    }
  });
  screen.on('display-metrics-changed',()=>{if(layerVisible)dismiss()});
  screen.on('display-removed',()=>{dismiss();const area=screen.getPrimaryDisplay().workArea;bubble.setPosition(area.x+area.width-83,area.y+140)});
  await bubble.loadURL(origin+'/bubble.html');
  bubble.showInactive();
  prewarm(screen.getDisplayMatching(bubble.getBounds()));
  globalShortcut.register('Alt+Shift+O',()=>layerVisible?dismiss():grab(screen.getDisplayNearestPoint(screen.getCursorScreenPoint())));
 });
 app.on('will-quit',()=>{closing=true;disposeLayer();require("./screen.cjs").close();globalShortcut.unregisterAll();db?.close()});
}
activate();