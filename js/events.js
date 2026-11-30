/* Kleiner synchroner Event-Bus: Handler laufen sofort an der Stelle von emit(). */
const handlers=new Map();
export function on(name,fn){let l=handlers.get(name);if(!l){l=[];handlers.set(name,l);}l.push(fn);}
export function emit(name,...args){const l=handlers.get(name);if(l)for(const f of l)f(...args);}
