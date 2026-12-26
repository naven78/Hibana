(() => {
  const localFetch = window.fetch.bind(window);
  let port;
  window.addEventListener('message', event => {
    if(event.data!=='hibana-mobile'||!event.ports[0])return;
    port=event.ports[0];
    const api=window.hibanaScan={active:false,send:type=>port.postMessage(JSON.stringify({type}))};
    port.onmessage=({data})=>{
       const state=JSON.parse(data);api.active=state.active;
       if(state.frame)api.pending=state.frame;
       window.dispatchEvent(new Event('hibana-frame'));
    };
    api.send('sync');window.addEventListener('focus',()=>api.send('sync'));
  });
  const originalClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function() {
    if (!this.download || !this.href.startsWith('blob:') || !port) return originalClick.call(this);
    const name = this.download;
    localFetch(this.href).then(response => response.blob()).then(blob => {
      const reader = new FileReader();
      reader.onload = () => port.postMessage(JSON.stringify({type:'save', name, data:String(reader.result).split(',')[1]}));
      reader.readAsDataURL(blob);
    });
  };
})();
