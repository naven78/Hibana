let p,moved;const b=document.querySelector('button');
b.onpointerdown=e=>{if(e.button!==0)return;p=[e.screenX,e.screenY];moved=false;b.setPointerCapture(e.pointerId)};
b.onpointermove=e=>{if(!p)return;if(Math.hypot(e.screenX-p[0],e.screenY-p[1])>5)moved=true;if(moved)desktopOCR.send('move')};
b.onpointerup=e=>{if(p&&!moved)desktopOCR.send('scan');p=null};b.onpointercancel=()=>p=null;
document.oncontextmenu=e=>{e.preventDefault();desktopOCR.send('menu')};