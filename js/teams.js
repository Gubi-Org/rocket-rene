/* ---------- Aufstellung (Teams, Menschen, Bots) – reine Logik, ohne DOM und ohne PeerJS ----------
   buildRoster(cfg, humans, manual) -> Slot-Liste [{team, idx, kind:'human'|'bot'|'empty', pid|null, name, driver, skin}]
   Das Array hat zusätzlich das Feld `spectators` (Menschen ohne Platz, gleiche Form wie humans). */
import {DRIVERS} from './config/drivers.js';

export const PER_TEAM={'1v1':1,'2v2':2,'3v3':3};
export const BOT_DRIVER='sigma';
export const BOT_SKIN='standard';

export function defaultConfig(){return{mode:'1v1',matchLen:180,diff:'normal',fill:[true,true]};}

/* Name-Stamm der Bots: Fahrer 'sigma' aus der Config, sonst "Sigma-Bot" */
export function botBaseName(){const d=DRIVERS.find(x=>x.id===BOT_DRIVER);return(d&&d.name)||'Sigma-Bot';}

/* humans: [{pid,name,driver,skin,team}] in Beitrittsreihenfolge
   manual: {'team:idx':'human'|'bot'|'empty'} (Host-Überschreibung für nicht von Menschen belegte Plätze) */
export function buildRoster(cfg,humans,manual={}){
  const n=PER_TEAM[cfg.mode]||1;
  const fill=cfg.fill||[true,true];
  const teams=[[],[]],spectators=[];
  for(const h of humans){
    const w=h.team===1?1:0;
    if(teams[w].length<n)teams[w].push(h);
    else if(teams[1-w].length<n)teams[1-w].push(h);
    else spectators.push(h);
  }
  const slots=[];
  for(let t=0;t<2;t++)for(let i=0;i<n;i++){
    const h=teams[t][i];
    if(h){slots.push({team:t,idx:i,kind:'human',pid:h.pid,name:h.name,driver:h.driver,skin:h.skin});continue;}
    const m=manual[t+':'+i];
    let kind;
    if(m==='bot')kind='bot';
    else if(m==='empty'||m==='human')kind='empty';
    else kind=fill[t]?'bot':'empty';
    slots.push({team:t,idx:i,kind,pid:null,name:'',driver:'',skin:'',reserved:m==='human'});
  }
  const bots=slots.filter(s=>s.kind==='bot');
  const base=botBaseName();
  bots.forEach((s,k)=>{s.name=bots.length>1?base+' '+(k+1):base;s.driver=BOT_DRIVER;s.skin=BOT_SKIN;});
  slots.spectators=spectators;
  return slots;
}

/* Startbar, wenn jedes Team mindestens einen Menschen oder Bot hat */
export function canStart(slots){
  for(let t=0;t<2;t++)if(!slots.some(s=>s.team===t&&((s.kind==='human'&&s.pid!=null)||s.kind==='bot')))return false;
  return true;
}
