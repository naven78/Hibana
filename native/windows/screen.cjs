const {spawn}=require('node:child_process');
const path=require('node:path');
let session,unsupported=false,queue=Promise.resolve();
const cwd=path.join(__dirname,'screenai');
function check(w,h,pixels){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>4096||h>4096||pixels.byteLength!==w*h*4)throw Error('image');
 const header=Buffer.alloc(8);header.writeUInt32LE(w);header.writeUInt32LE(h,4);
 return [header,Buffer.from(pixels.buffer,pixels.byteOffset,pixels.byteLength)];
}
function legacy(w,h,pixels){
 const [header,body]=check(w,h,pixels);
 return new Promise((resolve,reject)=>{
  const p=spawn(path.join(cwd,'ScreenReader.exe'),[],{cwd,windowsHide:true,stdio:['pipe','pipe','ignore'],timeout:18000});let parts=[],size=0;
  p.on('error',reject);p.stdin.on('error',reject);p.stdout.on('data',b=>{size+=b.length;if(size>16000000){p.kill();reject(Error('ScreenAI result too large'))}else parts.push(b)});
  p.on('close',code=>code===0?resolve(Buffer.concat(parts)):reject(Error('ScreenAI')));p.stdin.write(header);p.stdin.end(body);
 });
}
function close(){const s=session;session=null;if(s){s.fail(Error('ScreenAI stopped'));s.p.kill()}}
function start(){
 if(unsupported)return Promise.reject(Error('Persistent mode unavailable'));
 if(session)return session.ready;
 const p=spawn(path.join(cwd,'ScreenReader.exe'),['--persistent'],{cwd,windowsHide:true,stdio:['pipe','pipe','ignore']});
 let resolveReady,rejectReady,buffer=Buffer.alloc(0),expected=null,pending=null,done=false,handshake=false;
 const ready=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject});
 const startup=setTimeout(()=>{unsupported=true;fail(Error('ScreenAI startup timeout'));p.kill()},8000);startup.unref();
 function fail(error){if(done)return;done=true;clearTimeout(startup);if(session?.p===p)session=null;if(!handshake)rejectReady(error);if(pending){clearTimeout(pending.timer);pending.reject(error);pending=null}buffer=Buffer.alloc(0)}
 const s={p,ready,fail,request(header,body){return new Promise((resolve,reject)=>{
  if(done||pending)return reject(Error('ScreenAI unavailable'));
  const timer=setTimeout(()=>{fail(Error('ScreenAI timeout'));p.kill()},18000);
  pending={resolve,reject,timer};expected=null;p.stdin.write(header);p.stdin.write(body);
 })}};
 session=s;
 p.on('error',fail);p.stdin.on('error',fail);p.on('close',()=>fail(Error('ScreenAI closed')));
 p.stdout.on('data',part=>{
  if(done)return;
  if(buffer.length+part.length>16000004){fail(Error('ScreenAI result too large'));p.kill();return}
  buffer=Buffer.concat([buffer,part]);
  if(!handshake){if(buffer.length<4)return;if(buffer.readUInt32LE()!==0x524f4248){unsupported=true;fail(Error('Old ScreenAI helper'));p.kill();return}buffer=buffer.subarray(4);handshake=true;clearTimeout(startup);resolveReady(s);}
  if(!pending)return;
  if(expected===null){if(buffer.length<4)return;expected=buffer.readUInt32LE();buffer=buffer.subarray(4);if(expected>16000000){fail(Error('ScreenAI invalid response'));p.kill();return}}
  if(buffer.length>=expected){let result=Buffer.from(buffer.subarray(0,expected));buffer=buffer.subarray(expected);const r=pending;pending=null;expected=null;clearTimeout(r.timer);r.resolve(result)}
 });
 return ready;
}
function screen(w,h,pixels){
 const task=async()=>{const [header,body]=check(w,h,pixels);if(unsupported)return legacy(w,h,pixels);let s;try{s=await start()}catch(e){if(unsupported)return legacy(w,h,pixels);throw e}return s.request(header,body)};
 const result=queue.then(task);queue=result.catch(()=>{});return result;
}
screen.preload=()=>start().catch(()=>{});screen.close=close;module.exports=screen;
