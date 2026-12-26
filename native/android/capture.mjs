import fs from 'node:fs/promises'; import path from 'node:path';
const [src, site, origin, buildDir]=process.argv.slice(2);
const routeDir=path.join(site,'routes');
const paths=new Set(['/']);
const dynamic=new Set();
const tree = await fs.readdir(path.join(src,'app'),{recursive:true});
for (const item of tree) {
  let p=item.replaceAll('\\','/');
  if(!p.endsWith('/page.tsx') && p!=='[locale]/page.tsx')continue;
  const parts=p.split('/').filter(s=>s!=='[locale]'&&!s.startsWith('(')).slice(0,-1);
  const route='/'+parts.join('/');
  if(parts.some(s=>s.startsWith('['))) dynamic.add(route); else paths.add(route);
}
for(const name of ['hiragana-base','hiragana-dakuon','hiragana-yoon','katakana-base','katakana-dakuon','katakana-yoon','katakana-foreign'])paths.add('/kana/'+name);
try {
  const pre=JSON.parse(await fs.readFile(path.join(buildDir,'prerender-manifest.json'),'utf8'));
  for(const p of Object.keys(pre.routes)) if(p.startsWith('/en/'))paths.add(p.slice(3));
}catch{}
const seen=new Set(), errors=[], redirects={};
const locales=['en','es'];
const normalize = value => {
  const href=value.replace(/&amp;/g,'&');
  try {
    const u=new URL(href,origin);
    if(u.origin!==origin)return null;
    return u.pathname.replace(/^\/(en|es)(?=\/|$)/,'').replace(/\/$/,'')||'/';
  } catch {return null;}
};
const matches = [...dynamic].map(p=>new RegExp('^'+p.replace(/\[[^/]+\]/g,'[^/]+')+'$'));
const response = async (route, locale, rsc=false) => {
  const headers={cookie:'NEXT_LOCALE='+locale,'accept-language':locale};
  if(rsc) {headers.RSC='1';headers.Accept='text/x-component';}
  return fetch(origin+(route==='/sentry-example-page'?route:'/'+locale+(route==='/'?'':route))+(rsc?'?_rsc':''),{headers,redirect:'manual',signal:AbortSignal.timeout(90000)});
};
const capture = async (route, locale) => {
  const result=await response(route,locale);
  if(result.status>=300&&result.status<400){
    const redirect=normalize(result.headers.get('location')||'');
    if(redirect&&redirect!==route){redirects[route]=redirect;paths.add(redirect);return;}
  }
  const html = await result.text();
  if(!result.ok||!html.startsWith('<!DOCTYPE html>'))throw Error('HTML '+result.status);
  const discovered = [...html.matchAll(/href="([^"]+)"/g)].map(x=>normalize(x[1]));
  for(const href of discovered) if(href&&matches.some(re=>re.test(href)))paths.add(href);
  const storage=path.join(routeDir,locale,route.slice(1));
  await fs.mkdir(storage,{recursive:true});
  await fs.writeFile(path.join(storage,'index.html'),html.replace('<head>','<head><script src="/mobile-bridge.js"></script>'));
  const flight=await response(route,locale,true);
  if((flight.headers.get('content-type')||'').includes('text/x-component')&&flight.ok) {
    await fs.writeFile(path.join(storage,'index.rsc'),await flight.text());
  }
};
while(true){
  const batch=[...paths].filter(route=>!seen.has(route)).slice(0,8);
  if(!batch.length)break;
  await Promise.all(batch.map(async route=>{
    seen.add(route);
    for(const locale of locales){
      try {await capture(route,locale);}
      catch(e) {errors.push([route,locale,e.message]);console.error(route,locale,e.message);}
    }
  }));
  console.log('Captured', seen.size,'/',paths.size);
}
await fs.mkdir(path.join(site,'public'),{recursive:true});
await fs.cp(path.join(src,'public'),path.join(site,'public'),{recursive:true,filter:p=>!p.endsWith(path.sep+'sw.js')});
await fs.cp(path.join(buildDir,'static'),path.join(site,'static'),{recursive:true});
await fs.writeFile(path.join(site,'redirects.json'),JSON.stringify(redirects));
await fs.writeFile(path.join(site,'capture-report.json'),JSON.stringify({routes:[...seen],errors,redirects},null,2));
console.log('Done',seen.size,errors.length,JSON.stringify(redirects));
