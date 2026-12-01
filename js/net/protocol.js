/* ---------- Online-Protokoll: Raumcodes, Einladungslinks, Nachrichtentypen + Validierer ----------
   Reine Logik (kein DOM, kein PeerJS). Jede Nachricht ist ein JSON-Objekt {type:<Typ>, ...Felder} (t ist bei input/ping/pong eine Zeit).
   Alles, was von außen kommt, läuft durch validate(msg, 'client'|'host') bevor es benutzt wird. */

/* ---- Raumcode ---- */
export const CODE_ALPHABET='ABCDEFGHJKMNPQRSTUVWXYZ23456789'; /* ohne 0 O 1 I L */
export const CODE_LEN=5;
export function makeRoomCode(rand=Math.random){
  let s='';for(let i=0;i<CODE_LEN;i++)s+=CODE_ALPHABET[Math.min(CODE_ALPHABET.length-1,Math.floor(rand()*CODE_ALPHABET.length))];
  return s;
}
export const normalizeCode=s=>String(s==null?'':s).replace(/\s+/g,'').toUpperCase();
export function isRoomCode(s){
  if(typeof s!=='string'||s.length!==CODE_LEN)return false;
  for(const c of s)if(!CODE_ALPHABET.includes(c))return false;
  return true;
}
/* PeerJS-ID des Hosts (nur [a-z0-9-]) */
export const peerIdFor=code=>'rocketrene-'+normalizeCode(code).toLowerCase();

/* ---- Einladungslink ---- */
const HASH_RE=/^#?raum-([A-Za-z0-9]+)$/;
export function parseHash(hash){
  const m=HASH_RE.exec(String(hash||''));
  if(!m)return null;
  const c=normalizeCode(m[1]);
  return isRoomCode(c)?c:null;
}
export function inviteLink(baseUrl,code){return String(baseUrl).split('#')[0]+'#raum-'+normalizeCode(code);}

/* ---- Nachrichtentypen ---- */
/* Client -> Host */
export const C2H={HELLO:'hello',INPUT:'input',PROFILE:'profile',TEAM:'team',READY:'ready',CHAT:'chat',PING:'ping',REMATCH:'rematch'};
/* Host -> Client */
export const H2C={WELCOME:'welcome',REJECT:'reject',LOBBY:'lobby',START:'start',SNAP:'snap',EVENT:'event',PONG:'pong',END:'end',BYE:'bye',HOSTSTATE:'hoststate'};
export const REJECT_REASONS=['version','full','closed','invalid'];
export const BYE_REASONS=['hostLeft','kicked','teamEmpty','closed'];

/* ---- kleine Prüfer ---- */
const num=(min,max)=>v=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const int=(min,max)=>v=>Number.isInteger(v)&&v>=min&&v<=max;
const bool=v=>typeof v==='boolean';
const str=(max,min=0)=>v=>typeof v==='string'&&v.length>=min&&v.length<=max;
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,24}$/.test(v);
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const arr=max=>v=>Array.isArray(v)&&v.length<=max;
const oneOf=l=>v=>l.includes(v);
const axis=num(-1,1);
/* Eingabe-Liste: jeder Eintrag [Gas,Lenken,Nick,Roll (ganze Zahlen -100..100), Flags (0..15)] */
const a100=v=>Number.isInteger(v)&&v>=-100&&v<=100;
const inputList=v=>Array.isArray(v)&&v.length>=1&&v.length<=40&&v.every(a=>Array.isArray(a)&&a.length===5&&a0(a));
const a0=a=>a100(a[0])&&a100(a[1])&&a100(a[2])&&a100(a[3])&&Number.isInteger(a[4])&&a[4]>=0&&a[4]<=15;

/* Spezifikation: required = Pflichtfelder, optional = erlaubte Zusatzfelder, max = größte JSON-Länge */
const SPEC={
  client:{
    hello:  {max:512, req:{version:str(24,1),protocol:int(0,9999),name:str(20),driver:id,skin:id}},
    input:  {max:1500, req:{seq:int(0,2**31),t:num(0,1e9),e:int(0,2**32),list:inputList,jumpSeq:int(0,2**31)}},
    profile:{max:512, req:{name:str(20),driver:id,skin:id}},
    team:   {max:128, req:{team:int(0,1)}},
    ready:  {max:128, req:{ready:bool}},
    chat:   {max:128, req:{i:int(0,3)}},
    ping:   {max:128, req:{t:num(0,1e12)}},
    rematch:{max:128, req:{}}
  },
  host:{
    welcome:{max:8192, req:{pid:id,room:obj}},
    reject: {max:512,  req:{reason:oneOf(REJECT_REASONS)},opt:{msg:str(120)}},
    lobby:  {max:8192, req:{state:obj}},
    start:  {max:8192, req:{slots:arr(6),cfg:obj,seed:int(0,2**32)}},
    snap:   {max:6144, req:{}},   /* Inhalt prüft decodeSnapshot (snapshot.js) */
    event:  {max:1024, req:{e:str(32,1)}},
    pong:   {max:128,  req:{t:num(0,1e12)},opt:{h:num(0,1e12)}},
    end:    {max:2048, req:{}},
    bye:    {max:256,  req:{reason:oneOf(BYE_REASONS)}},
    hoststate:{max:128, req:{hidden:bool}}  /* Tab des Hosts ist im Hintergrund (Spiel steht, Verbindung lebt) */
  }
};

/* validate(msg, 'client'|'host') -> {ok:true, msg} oder {ok:false, why}
   'client' = Nachrichten, die der Host von Clients erhält; 'host' = Nachrichten, die Clients vom Host erhalten.
   Unbekannte Zusatzfelder werden verworfen (die Kopie enthält nur bekannte Felder; bei snap/end/event/lobby/start/welcome bleibt der Rest erhalten). */
export function validate(msg,from){
  const table=typeof from==='string'&&Object.hasOwn(SPEC,from)?SPEC[from]:null;
  if(!table)return{ok:false,why:'Richtung'};
  if(!obj(msg)||typeof msg.type!=='string')return{ok:false,why:'Form'};
  const sp=Object.hasOwn(table,msg.type)?table[msg.type]:null;
  if(!sp)return{ok:false,why:'Typ'};
  let len;
  try{len=JSON.stringify(msg).length;}catch(e){return{ok:false,why:'JSON'};}
  if(len>sp.max)return{ok:false,why:'zu groß'};
  for(const k in sp.req)if(!sp.req[k](msg[k]))return{ok:false,why:'Feld '+k};
  if(sp.opt)for(const k in sp.opt)if(msg[k]!==undefined&&!sp.opt[k](msg[k]))return{ok:false,why:'Feld '+k};
  return{ok:true,msg};
}
export const validateFromClient=m=>validate(m,'client');
export const validateFromHost=m=>validate(m,'host');

/* Name säubern (Steuerzeichen raus, Länge begrenzen, nie leer) */
export function cleanName(s,fallback='Spieler'){
  const t=String(s==null?'':s).replace(/[\u0000-\u001f\u007f<>]/g,'').trim().slice(0,20);
  return t||fallback;
}

/* ---- Eingabe-Nachricht ----
   Der Client erzeugt eine nummerierte Eingabe (seq = Tick-Nummer) pro Physik-Tick (1/120 s) und schickt pro Frame die letzten noch nicht bestätigten:
   {type:'input', seq (= Nummer der LETZTEN Eingabe der Liste), t (Client-Zeit), e (Spiel-Kennung = seed aus 'start'), jumpSeq, list:[[gas,lenken,nick,roll,flags],...]}
   Eintrag i der Liste gehört zu Tick seq-(list.length-1-i). Werte der Achsen in Hundertsteln (-100..100).
   flags: 1 = Boost, 2 = Powerslide, 4 = Sprung gehalten, 8 = Sprung-Druck genau in diesem Tick.
   jumpSeq zählt jeden Sprung-Druck des Clients hoch: Ist ein Druck samt Eintrag verloren gegangen (Lücke größer als die Liste), holt der Host ihn daran nach. */
export const F_BOOST=1,F_SLIDE=2,F_JHELD=4,F_JUMP=8;
const q100=v=>Math.round(Math.max(-1,Math.min(1,+v||0))*100)+0;
/* inp = car.input-ähnliches Objekt {throttle,steer,pitch,roll,boost,slide,jumpHeld}; jump = Sprung-Druck in diesem Tick */
export const packInput=(inp,jump)=>[q100(inp.throttle),q100(inp.steer),q100(inp.pitch),q100(inp.roll),(inp.boost?F_BOOST:0)|(inp.slide?F_SLIDE:0)|(inp.jumpHeld?F_JHELD:0)|(jump?F_JUMP:0)];
/* Eintrag -> car.input (Werte exakt wie sie der Host sieht); out wird überschrieben */
export function unpackInput(a,out){
  out.throttle=a[0]/100;out.steer=a[1]/100;out.pitch=a[2]/100;out.roll=a[3]/100;
  out.boost=!!(a[4]&F_BOOST);out.slide=!!(a[4]&F_SLIDE);out.jumpHeld=!!(a[4]&F_JHELD);out.jumpPressed=!!(a[4]&F_JUMP);
  return out;
}
export function makeInput(seq,t,list,jumpSeq,epoch){
  return{type:C2H.INPUT,seq,t,e:epoch,jumpSeq,list};
}
/* Host: neuer Sprung-Druck? lastSeq = zuletzt gesehener jumpSeq dieses Spielers */
export const jumpPressedNow=(lastSeq,jumpSeq)=>jumpSeq>lastSeq;
