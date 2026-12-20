/* Timers that keep ticking while the app is in the background (Worker timers are not throttled like page timers). */
const BGT=(function(){
  let w=null,id=0;const cb=new Map();
  try{
    const src="const t=new Map();onmessage=e=>{const d=e.data;if(d.c){clearTimeout(t.get(d.i));t.delete(d.i);}else{t.set(d.i,setTimeout(()=>{t.delete(d.i);postMessage(d.i);},d.ms));}};";
    w=new Worker(URL.createObjectURL(new Blob([src],{type:"text/javascript"})));
    w.onmessage=e=>{const f=cb.get(e.data);if(f){cb.delete(e.data);try{f();}catch(err){console.error(err);}}};
    w.onerror=()=>{};
  }catch(e){w=null;}
  return{
    set(fn,ms){if(!w)return setTimeout(fn,ms);const i=++id;cb.set(i,fn);w.postMessage({i,ms:Math.max(0,+ms||0)});return -i;},
    clear(h){if(!h)return;if(h<0){const i=-h;cb.delete(i);if(w)w.postMessage({i,c:1});}else clearTimeout(h);}
  };
})();
function bgSet(fn,ms){return BGT.set(fn,ms);}
function bgClear(h){BGT.clear(h);}
