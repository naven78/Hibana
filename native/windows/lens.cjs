async function sendLens(payload) {
 if(!(payload instanceof Uint8Array)||!payload.length||payload.byteLength>12*1024*1024)throw Error("Size");
 const cfg=require('./lens-client.json');
 const res=await fetch(cfg.LENS_CRUPLOAD_ENDPOINT,{method:'POST',redirect:'error',headers:{'Content-Type':'application/x-protobuf','User-Agent':cfg.DEFAULT_USER_AGENT,'X-Goog-Api-Key':cfg.DEFAULT_API_KEY},body:payload,signal:AbortSignal.timeout(16000)});
 if(!res.ok)throw Error('Lens '+res.status);
 const bytes=new Uint8Array(await res.arrayBuffer());
 if(bytes.length>8*1024*1024)throw Error('Size');
 return bytes
}
module.exports=sendLens;
