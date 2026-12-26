'use client';
import {useEffect,useRef,useState} from 'react';
import {ScanLine,X,Monitor,ImagePlus,ZoomIn,ZoomOut,ChevronLeft,ScanText} from 'lucide-react';
import {getTokenizer} from '@/features/Vocabulary/lib/exampleFurigana';
import {VietnameseWord} from '@/features/Vocabulary/components/VietnameseWord';
import {useDisplayLanguage} from '@/shared/hooks/generic/useDisplayLanguage';
import './reader.css';

type Piece={label:string,base:string,reading:string,left:number,width:number};
type Line={text:string,x:number,y:number,a:number,w:number,h:number,centers?:number[],parts:Piece[]};
type Phone={send:(type:string)=>void,active:boolean,pending?:string};
declare global { interface Window { hibanaScan?:Phone } }
async function split(lines:Line[]){
 const tokenizer=await getTokenizer().catch(()=>null);
 const seg=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ja',{granularity:'word'}):null;
 return lines.map(line=>{
  const str=line.text;
  const units:{label:string,base:string,reading:string,offset:number}[]=[];
  const jp=/[ぁ-ヿ一-龯々]/.test(str);
  if(tokenizer&&jp){
    let offset=0;
    for(const token of tokenizer.tokenize(str)){
      let label=token.surface_form,base=token.basic_form&&token.basic_form!=='*'?token.basic_form:label;
      const last=units[units.length-1];
      if(last&&token.pos==='助動詞'&&/^(た|ます|まし|ない|れる|られる|たい|せる)$/.test(label)){
        last.label+=label;last.reading='';
      }else units.push({label,base,reading:base===label?(token.reading||'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)):'',offset});
      offset+=label.length;
    }
  }else for(const item of seg?Array.from(seg.segment(str)):Array.from(str.matchAll(/\S+/g),m=>({index:m.index!,segment:m[0]})))units.push({label:item.segment,base:item.segment,reading:'',offset:item.index});
  const c=line.centers;
  function at(i:number){if(i<=0)return 0;if(i>=str.length)return 1;return c?.length===str.length?(c[i-1]+c[i])/2:i/str.length}
  return {...line,parts:units.filter(u=>u.label.trim()).map(u=>({...u,left:100*at(u.offset),width:100*(at(u.offset+u.label.length)-at(u.offset))}))};
 })
}
export default function ScanReader(){
 const vi=useDisplayLanguage()==='vi', t=(v:string,e:string)=>vi?v:e;
 const [open,show]=useState(false),[phone,setPhone]=useState(false),[on,active]=useState(false);
 const [pic,setPic]=useState<{url:string,w:number,h:number}>(),[lines,setLines]=useState<Line[]>([]);
 const [draft,edit]=useState(''),[view,setView]=useState<'image'|'text'|'edit'>('image');
 const [busy,setBusy]=useState(''),[err,error]=useState(''),[zoom,setZoom]=useState(1);
 const file=useRef<HTMLInputElement>(null),job=useRef(0),worker=useRef<Worker|null>(null),url=useRef(''),source=useRef<Blob|null>(null);
 const [fine,quality]=useState(false);
 function reset(){
  job.current++;worker.current?.terminate();worker.current=null;
  if(url.current)URL.revokeObjectURL(url.current);url.current='';source.current=null;
  setPic(undefined);setLines([]);edit('');setBusy('');error('');setZoom(1);setView('image')
 }
 function close(){reset();show(false);window.hibanaScan?.send('dismiss')}
 async function run(blob:Blob,detail=fine){
  reset();show(true);const id=job.current;source.current=blob;
  setBusy(t('Đang tìm chữ…','Detecting text…'));
  const fail=()=>{if(id===job.current){worker.current?.terminate();setBusy('');error(t('Không thể đọc ảnh. Thử ảnh nhỏ hơn hoặc nhập văn bản.','Cannot scan. Try a smaller image or paste text.'))}};
  try{
   const image=await createImageBitmap(blob);
   if(id!==job.current){image.close();return}
   url.current=URL.createObjectURL(blob);setPic({url:url.current,w:image.width,h:image.height});
   const w=new Worker('/ocr/scan.mjs',{type:'module'});worker.current=w;
   w.onerror=fail;w.onmessage=async ({data})=>{
    if(id!==job.current)return;
    if(data.error)return fail();
    if(data.progress){setBusy(t('Đang đọc ','Reading ')+data.progress);return}
    w.terminate();worker.current=null;setBusy(t('Đang tách từ…','Segmenting…'));
    const results=await split(data.lines).catch(()=>[]);
    if(id!==job.current)return;
    setBusy('');setLines(results);edit(results.map(l=>l.text).join('\n'));
    if(!results.length)error(t('Chưa tìm thấy chữ. Thử quét kỹ hoặc cắt ảnh sát vùng chữ.','No text found. Try detailed mode or a closer crop.'));
   };
   w.postMessage({image,mode:detail?'fine':'auto'},[image])
  }catch{fail()}
 }
 async function screen(){
  let stream:MediaStream|undefined;
  const id=job.current;
  try{
   stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});
   const video=document.createElement('video');video.srcObject=stream;video.muted=true;await video.play();
   const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;
   canvas.getContext('2d')!.drawImage(video,0,0);video.pause();
   canvas.toBlob(blob=>{if(blob&&id===job.current)void run(blob)})
  }catch{if(id===job.current)error(t('Chưa chia sẻ màn hình. Bạn cũng có thể dùng ảnh chụp.','Screen not shared. You can also open a screenshot.'))}
  finally{stream?.getTracks().forEach(track=>track.stop())}
 }
 useEffect(()=>{
  function update(){
   const api=window.hibanaScan;if(!api)return;
   setPhone(true);active(api.active);
   if(api.pending){
    const key=api.pending;delete api.pending;show(true);
    const id=job.current;
    fetch('/api/frame/'+key,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.blob()}).then(b=>{if(job.current===id)void run(b)}).catch(()=>error('OCR · Không nhận được ảnh / Capture failed'))
   }
  }
  function back(){if(open)close()}
  function paste(e:ClipboardEvent){const f=e.clipboardData?.files[0];if(open&&f?.type.startsWith('image/')){e.preventDefault();void run(f)}}
  function key(e:KeyboardEvent){
   if(!open){if(e.altKey&&e.shiftKey&&e.code==='KeyO'){e.preventDefault();show(true)}return}
   if(document.querySelector('[data-dictionary]'))return;
   e.stopPropagation();if(e.key==='Escape')close()
  }
  update();window.addEventListener('hibana-back',back);window.addEventListener('hibana-frame',update);window.addEventListener('paste',paste);window.addEventListener('keydown',key,true);
  return ()=>{window.removeEventListener('hibana-back',back);window.removeEventListener('hibana-frame',update);window.removeEventListener('paste',paste);window.removeEventListener('keydown',key,true)}
 },[open,vi,fine]);
 const lookup=(p:Piece)=>/[\p{L}\p{N}]/u.test(p.label)?<VietnameseWord text={p.base} scanLabel={p.label} reading={p.reading}/>:<span>{p.label}</span>;
 if(!open)return <button className="scan-fab" title="OCR · Alt+Shift+O" aria-label="OCR" onClick={()=>show(true)}><ScanLine size={22}/></button>;
 return <section className="scanner" translate="no" role="dialog" aria-label="OCR">
  <header><b><ScanText/> Hibana OCR</b>
   {phone&&<button onClick={()=>window.hibanaScan?.send(on?'stop':'enable')}>{on?t('Tắt bóng nổi','Stop bubble'):t('Bật bóng nổi','Enable bubble')}</button>}
   <button aria-label={t('Đóng','Close')} onClick={close}><X/></button>
  </header>
  <nav>
   {!phone&&<button onClick={screen}><Monitor size={17}/>{t('Chụp màn hình','Capture screen')}</button>}
   <button onClick={()=>file.current?.click()}><ImagePlus size={17}/>{t('Mở ảnh','Open image')}</button>
   <input type="file" accept="image/*" hidden ref={file} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void run(f)}}/>
   <label><input type="checkbox" checked={fine} onChange={e=>{quality(e.target.checked);if(source.current)void run(source.current,e.target.checked)}}/>{t('Quét kỹ','Detailed')}</label>
   <button onClick={()=>setView('edit')} disabled={!!busy}>{t('Sửa chữ','Edit text')}</button>
  </nav>
  {(busy||err)&&<div role="status">{busy||err}</div>}
  {pic&&<nav>
   <button aria-pressed={view==='image'} onClick={()=>setView('image')}>{t('Trên ảnh','Image')}</button>
   <button aria-pressed={view==='text'} onClick={()=>setView('text')}>{t('Văn bản','Text')}</button>
   <button aria-label="−" onClick={()=>setZoom(z=>Math.max(1,z-.5))}><ZoomOut size={18}/></button>
   <button aria-label="+" onClick={()=>setZoom(z=>Math.min(5,z+.5))}><ZoomIn size={18}/></button>
  </nav>}
  <div className="scan-scroll">
   {!pic&&view==='image'&&<article><ScanLine size={48}/><h2>{t('Chạm vào chữ để tra','Tap text to look up')}</h2>
   <p>{phone?t('Bật bóng nổi, cho phép hiển thị trên ứng dụng khác và chia sẻ màn hình. Mở trang muốn đọc rồi chạm nút nổi. Kéo để di chuyển, nhấn giữ để tắt.','Allow the overlay and screen sharing. Tap the bubble to scan, drag to move, hold to stop.'):t('Chọn màn hình hoặc cửa sổ muốn đọc, mở ảnh hoặc dán ảnh bằng Ctrl + V.','Choose a screen or window, open an image or paste with Ctrl + V.')}</p>
   <small>{t('Ảnh được xử lý trên thiết bị. Bật quét kỹ cho chữ nhỏ hoặc lộn ngược.','Processed on device. Use detailed mode for small or inverted text.')}</small></article>}
   {view==='image'&&pic&&<div className="snapshot" style={{width:zoom*100+'%',maxWidth:Math.max(850,pic.w)*zoom}}><img src={pic.url} alt="OCR"/>
    {lines.map((l,i)=><div key={i} className="scan-line" style={{width:l.w/pic.w*100+'%',height:l.h/pic.h*100+'%',left:l.x/pic.w*100+'%',top:l.y/pic.h*100+'%',transform:'translate(-50%,-50%) rotate('+l.a+'deg)'}}>
     {l.parts.map((p,j)=><div key={j} style={{left:p.left+'%',width:p.width+'%'}}>{lookup(p)}</div>)}
    </div>)}
   </div>}
   {view==='text'&&<article lang="ja">{lines.map((l,i)=><p key={i}>{l.parts.map((p,j)=><span key={j}>{lookup(p)}</span>)}</p>)}</article>}
   {view==='edit'&&<article><textarea maxLength={12000} value={draft} placeholder="日本語…" onChange={e=>edit(e.target.value)}/><button disabled={!draft.trim()||!!busy} onClick={async()=>{
     const id=job.current,res=await split(draft.slice(0,12000).split('\n').map((text,i)=>({...lines[i],text,centers:undefined,x:lines[i]?.x||0,y:lines[i]?.y||0,w:lines[i]?.w||0,h:lines[i]?.h||0,a:lines[i]?.a||0})));
     if(id===job.current){setLines(res);error('');setView('text')}
   }}>{t('Tách từ lại','Segment text')}</button></article>}
  </div>
  {phone&&on&&<button className="scan-return" onClick={()=>{reset();show(false);window.hibanaScan?.send('return')}}><ChevronLeft size={18}/>{t('Quay lại ứng dụng đang đọc','Return to reader')}</button>}
 </section>
}