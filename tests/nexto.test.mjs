/* Nexto (js/nexto): node tests/nexto.test.mjs
   Prüft: Gewichte laden, Aktionstabelle = Tabelle im Modell, Netz gegen unabhängigen Python-Nachbau (tools/nexto/referenz.py),
   Beobachtung (Länge, Reihenfolge, Spiegelung Blau/Orange), Vorzeichen der Eingaben gegen die Physik, Rechenzeit und ein kurzes Spiel gegen den Profi-Bot.
   Referenzwerte unten: aus `python -I tools/nexto/referenz.py js/nexto/nexto-weights.bin` (Szenario 2v2, Sicht von Blau und von Orange). */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {H} from '../js/config/handling.js';
H.MODEL='rs4';
import * as THREE from '../vendor/three/three.module.js';
import {UU,DT,R} from '../js/config/constants.js';
import {G} from '../js/state.js';
import {cars,setupCars,makeState} from '../js/car.js';
import {ball} from '../js/ball.js';
import {pads,initPadData} from '../js/pads.js';
import {step,kickoffPlace} from '../js/physics.js';
import {on} from '../js/events.js';
import {V} from '../js/util.js';
import {buildRoster} from '../js/teams.js';
import {parseWeights,makeNet} from '../js/nexto/net.js';
import {buildObs,makeObsBuffer,padIndexMap,BOOST_LOCATIONS} from '../js/nexto/obs.js';
import {LOOKUP,applyAction,pickAction} from '../js/nexto/actions.js';
import {nextoLoadFrom,nextoReady,nextoBot,nextoLoad} from '../js/nexto/nexto.js';
import {bot as profiBot,updateRoles} from '../js/bot.js';

const REF={"q":[1.0,1.0,0.0,0.0,0.0,-0.347826087,-0.652173913,0.00739130435,0.130434783,0.47826087,0.0,0.362357754,0.932039086,0.0,-0.0,0.0,1.0,0.0,0.0,0.145454545,0.55,0.0,1.0,1.0,1.0,-1.0,0.0,-1.0,0.0,0.0,1.0,0.0],"rows":{"0":[1.0,1.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0517312192,0.493021879,0.0,0.0,1.0,0.0,-0.0,0.0,1.0,0.0,0.0,0.145454545,0.55,0.0,1.0,1.0],"1":[0.0,1.0,0.0,0.0,0.0,1.16835936,-0.245493823,0.0,-0.182315603,0.348956262,0.0,-0.479425539,0.877582562,0.0,0.0,0.0,1.0,0.0,0.0,-0.0727272727,0.12,0.0,1.0,1.0],"2":[0.0,0.0,1.0,0.0,0.0,0.204970385,1.15260468,0.166521739,-0.0608250278,-0.443484372,0.130434783,-0.0537661466,-0.919490379,0.389418342,0.498557184,0.313177937,0.808307067,0.301228108,-0.273040076,0.0545454545,0.9,0.0,0.0,1.0],"3":[0.0,0.0,1.0,0.0,0.0,0.596803277,2.42450621,0.0,0.22056559,-0.567328139,0.0,0.42737988,-0.904072142,0.0,0.0,0.0,1.0,0.0,0.0,0.0,0.0,1.0,1.0,1.0],"4":[0.0,0.0,0.0,1.0,0.0,-0.0021937121,0.605578126,0.253478261,0.288131234,-0.261168768,0.108695652,0.0,0.0,0.0,0.0,0.0,0.0,0.404806532,-0.0376951958,0.545454545,0.0,0.0,0.0,0.0],"5":[0.0,0.0,0.0,0.0,1.0,0.755865877,-0.984304736,0.0230434783,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.12,0.0,0.0,0.0],"18":[0.0,0.0,0.0,0.0,1.0,0.249195208,0.318929047,0.0230434783,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.12,1.0,0.0,0.0],"38":[0.0,0.0,0.0,0.0,1.0,-0.58013141,2.45208285,0.0230434783,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.12,1.0,0.0,0.0]},"logits":[1.42202334,0.141699492,-2.54102341,-5.37589664,-5.70602871,-8.30469471,-0.130179206,0.338835253,-5.36847708,-5.94164811,-8.73841382,-9.09845019,-0.824000585,0.468238618,-3.72401406,-1.95193982,-7.02609818,-6.61162087,-10.3619281,-9.86663667,-10.8607626,-9.66002237,-14.1693307,-13.5512919,-0.313013846,-3.28954003,-0.157938099,-3.42115579,0.00539046311,-3.39237853,-5.19698142,-9.88839935,-12.9068827,-18.9363444,-5.01083501,-9.99671766,-14.8711519,-20.7432063,-4.81125007,-9.80396832,-16.3543788,-21.4806603,-8.58685175,-13.8895106,-8.53396598,-13.8295861,-8.08352879,-13.3016098,-0.0922627021,-3.55606336,0.00930015299,-3.7034267,-5.2098562,-10.3778191,-11.0835132,-16.6374493,-10.5706847,-15.8019277,-4.96796025,-10.0867295,-15.8247339,-19.9856548,-8.64495928,-14.1060455,-8.40513325,-13.897319,-0.0231499872,-3.67194858,-0.0298769346,-3.89876484,0.0103514597,-3.88502227,-5.16947447,-10.1565867,-12.2235172,-17.5886912,-5.22399255,-10.6215433,-13.30254,-18.0166944,-5.33496101,-10.2837942,-16.399102,-20.3109479,-8.71279229,-14.0727239,-8.62241848,-14.2321894,-8.51014033,-13.8741419],"q2":[1.0,1.0,0.0,0.0,0.0,-0.260869565,-0.347826087,0.173913043,0.217391304,0.391304348,0.130434783,0.383296619,0.837518392,0.389418342,-0.578157236,-0.111238016,0.808307067,-0.181818182,0.363636364,0.0545454545,0.9,0.0,0.0,1.0,1.0,-1.0,0.0,-1.0,0.0,0.0,1.0,0.0],"rows2":{"0":[1.0,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0348332872,0.44627874,0.130434783,0.0,0.921060994,0.389418342,-0.479425539,-0.341746746,0.808307067,-0.316652927,0.254990549,0.0545454545,0.9,0.0,0.0,1.0],"1":[0.0,1.0,0.0,0.0,0.0,-0.316918567,-1.29260557,-0.166521739,-0.25330677,0.55348539,0.0,-0.479425539,0.877582562,0.0,0.0,-0.0,1.0,0.0,-0.0,0.0,0.0,1.0,1.0,1.0],"2":[0.0,0.0,1.0,0.0,0.0,0.137338554,1.1626042,-0.166521739,0.0804227357,-0.4891614,0.0,0.0583741434,-0.998294776,0.0,0.0,0.0,1.0,0.0,-0.0,0.145454545,0.55,0.0,1.0,1.0],"3":[0.0,0.0,1.0,0.0,0.0,-1.04335898,1.33947742,-0.166521739,0.202374737,-0.337718696,0.0,0.529836141,-0.848100032,0.0,-0.0,0.0,1.0,0.0,-0.0,-0.0727272727,0.12,0.0,1.0,1.0],"4":[0.0,0.0,0.0,1.0,0.0,0.174878629,0.558186774,0.0869565217,-0.302885409,0.243904003,0.108695652,0.0,-0.0,0.0,0.0,-0.0,0.0,-0.406316671,0.0140006825,0.545454545,0.0,0.0,0.0,0.0],"5":[0.0,0.0,0.0,0.0,1.0,-0.674696348,2.10110745,-0.143478261,0.0,-0.0,0.0,0.0,-0.0,0.0,0.0,-0.0,0.0,0.0,-0.0,0.0,0.12,0.0,0.0,0.0],"18":[0.0,0.0,0.0,0.0,1.0,-0.0928145103,0.829672438,-0.143478261,0.0,-0.0,0.0,0.0,-0.0,0.0,0.0,-0.0,0.0,0.0,-0.0,0.0,0.12,1.0,0.0,0.0],"38":[0.0,0.0,0.0,0.0,1.0,0.859618945,-1.25143263,-0.143478261,0.0,-0.0,0.0,0.0,-0.0,0.0,0.0,-0.0,0.0,0.0,-0.0,0.0,0.12,1.0,0.0,0.0]},"logits2":[-7.42015702,0.984865273,-3.06497258,6.35788096,-4.05149452,2.16147931,0.643288635,1.69167903,6.00286284,7.87007699,3.33081359,3.51261973,3.22262643,0.665204239,11.1186279,8.95424596,9.55034659,8.85438401,17.7506848,16.6309154,6.7828017,3.77821076,14.4096507,11.6650254,-2.84007474,4.81223183,-2.51876723,6.54140755,-3.9591714,5.57962996,1.97513824,10.9771311,-39.4428992,-33.6215525,1.95293852,11.6417696,-21.8767152,-15.6140176,-0.258103472,9.20583281,-17.8934388,-9.48044164,-0.285667983,10.521376,-1.37648506,8.97213839,-4.75694812,5.29488873,0.20006394,9.83272616,-0.0404011404,10.8338073,4.74021155,17.1523585,-52.4965017,-42.8314834,-21.0285572,-6.6455022,4.20290422,16.0372842,-17.3473092,-8.5055528,3.24998155,14.9210397,1.14609137,12.772271,1.69365062,12.6065204,1.79984547,13.4664328,0.697644665,12.3207797,6.79062435,19.1904198,-67.0449024,-55.7906067,7.16683585,19.619926,-50.8782399,-36.1255388,5.50261416,17.1276544,-33.7365187,-25.6451995,5.80015865,16.6218708,5.32422248,16.404706,3.67692302,14.1976652]};
const close=(a,b,tol,msg)=>{assert.ok(Math.abs(a-b)<=tol,`${msg}: ${a} statt ${b}`);};
initPadData(()=>({position:V()}));

/* ---------- 1. Gewichte laden ---------- */
const file=readFileSync(new URL('../js/nexto/nexto-weights.bin',import.meta.url));
const ab=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength);
const w=parseWeights(ab);
assert.equal(Object.keys(w.tensors).length,47,'Anzahl Tensoren');
assert.deepEqual(w.shapes['net.earl.blocks.1.attention.in_proj_weight'],[384,128]);
assert.equal(w.constants.c0_int64,4);close(w.constants.c1_double,Math.sqrt(32),1e-12,'Skalierung');
for(const t of Object.values(w.tensors))for(let i=0;i<t.length;i++)assert.ok(Number.isFinite(t[i]),'Gewicht nicht endlich');
assert.equal(nextoReady(),false);
assert.equal(await nextoLoad(),false,'nextoLoad in Node: nichts tun');
assert.equal(nextoLoadFrom(ab),true);assert.equal(nextoReady(),true);
console.log(`Gewichte: ${file.length} Byte, ${Object.keys(w.tensors).length} Tensoren`);

/* ---------- 2. Aktionstabelle = Tabelle im Modell ---------- */
assert.equal(LOOKUP.length,90);
const net=makeNet(w),tab=w.tensors['const.2'];
for(let a=0;a<90;a++)for(let k=0;k<8;k++)assert.equal(LOOKUP[a][k],tab[a*8+k],`Aktion ${a} Spalte ${k}`);
assert.deepEqual(LOOKUP[0],[-1,-1,0,-1,0,0,0,0]);
assert.deepEqual(LOOKUP[23],[1,1,0,1,0,0,1,1]);
/* Auswahl: argmax, beta 0,5 = Stichprobe aus softmax */
assert.equal(pickAction([0,3,1],1),1);
{let s=0;for(let i=0;i<2000;i++)if(pickAction([0,Math.log(3)],0.5,Math.random)===1)s++;assert.ok(Math.abs(s/2000-0.75)<0.04,'Stichprobe 3:1 ergibt '+s/2000);}

/* ---------- 3. Szenario aus Rocket-League-Daten in unseren Spielzustand ---------- */
/* RL (x,y,z) -> unser (x,z,y); Winkelgeschwindigkeit ω_unser = -(ωx,ωz,ωy); Ausrichtung aus Gier/Nick/Roll nach RLU-Formeln */
function rlCar(team,pos,vel,yaw,pitch,roll,ang,boost,ground,flip,demo=0){
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
  const fw=[cp*cy,cp*sy,sp],up=[-cr*cy*sp-sr*sy,-cr*sy*sp+sr*cy,cp*cr];
  const c=makeState(team,null,'rene');
  c.pos.set(pos[0]*UU,pos[2]*UU,pos[1]*UU);c.vel.set(vel[0]*UU,vel[2]*UU,vel[1]*UU);
  const f=new THREE.Vector3(fw[0],fw[2],fw[1]),u=new THREE.Vector3(up[0],up[2],up[1]),l=new THREE.Vector3().crossVectors(u,f);
  c.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(l,u,f));
  c.ang.set(-ang[0],-ang[2],-ang[1]);c.boost=boost*100;c.onSurf=!!ground;c.canFlip=!!flip;c.airT=0;c.dead=demo?1:0;
  return c;
}
const rlBall=(pos,vel,ang)=>{ball.pos.set(pos[0]*UU,pos[2]*UU,pos[1]*UU);ball.vel.set(vel[0]*UU,vel[2]*UU,vel[1]*UU);ball.angVel.set(-ang[0],-ang[2],-ang[1]);};
const padsSet=a=>{const pm=padIndexMap(pads);for(let k=0;k<34;k++)pads[pm[k]].t=a[k]?0:5;};
const scenario=(mirror=false)=>{
  const s=mirror?-1:1,Y=mirror?Math.PI:0,tm=mirror?1:0,to=mirror?0:1;
  const P=(p)=>[s*p[0],s*p[1],p[2]],A=(a)=>[s*a[0],s*a[1],a[2]];
  return [
    rlCar(tm,P([-800,-1500,17]),P([300,1100,0]),1.2+Y,0,0,A([0,0,0.8]),0.55,1,1),
    rlCar(tm,P([1500,-3000,17]),P([-100,900,0]),1.7+Y,0,0,A([0,0,-0.4]),0.12,1,1),
    rlCar(to,P([600,800,400]),P([-500,-900,300]),-2.0+Y,0.4,0.5,A([1,-2,0.3]),0.9,0,1),
    rlCar(to,P([2500,3200,17]),P([0,-1400,0]),-1.5+Y,0,0,A([0,0,0]),0,1,1,1)];
};
const setScene=(mirror)=>{
  const sc=scenario(mirror);cars.length=0;cars.push(...sc);
  const b=mirror?-1:1;rlBall([b*-300,b*-200,600],[b*400,b*-800,250],[b*2,b*-1,3]);
  const avail=[];for(let i=0;i<34;i++)avail.push((i*7%5)?1:0);
  /* gespiegelte Welt: das Pad an Ort L liegt dort, wo im Original -L lag */
  if(!mirror)padsSet(avail);
  else{const m=BOOST_LOCATIONS.map(L=>BOOST_LOCATIONS.findIndex(M=>Math.abs(M[0]+L[0])<10&&Math.abs(M[1]+L[1])<10));padsSet(avail.map((_,k)=>avail[m[k]]));}
  return sc;
};
const PREV=[1,-1,0,-1,0,0,1,0];
const buf=makeObsBuffer();

{ // Blau: Sicht von Auto 0
  const sc=setScene(false);
  const o=buildObs(buf,sc[0],cars,ball,pads,PREV);
  assert.equal(o.n,4+1+34,'Anzahl Einträge');assert.equal(o.q.length,32);
  for(let i=0;i<o.n*24;i++)assert.ok(Number.isFinite(o.kv[i]),'NaN in der Beobachtung');
  REF.q.forEach((v,i)=>close(o.q[i],v,2e-5,'q['+i+']'));
  for(const [r,vals] of Object.entries(REF.rows))vals.forEach((v,i)=>close(o.kv[r*24+i],v,2e-5,`Blau Zeile ${r} Spalte ${i}`));
  const lg=net.forward(o.q,o.kv,o.n);
  REF.logits.forEach((v,i)=>close(lg[i],v,1e-4,'Logit '+i));
  let md=0;REF.logits.forEach((v,i)=>{md=Math.max(md,Math.abs(lg[i]-v));});console.log('Netz gegen Python-Nachbau, Blau: größte Abweichung',md.toExponential(2));
}
{ // Orange: Auto 2 (Index 2 im Szenario) als "ich": Reihenfolge wie bot.py (ich, Mitspieler, Gegner)
  const sc=setScene(false);
  const o=buildObs(buf,sc[2],cars,ball,pads,PREV);
  REF.q2.forEach((v,i)=>close(o.q[i],v,2e-5,'q2['+i+']'));
  for(const [r,vals] of Object.entries(REF.rows2))vals.forEach((v,i)=>close(o.kv[r*24+i],v,2e-5,`Orange Zeile ${r} Spalte ${i}`));
  const lg=net.forward(o.q,o.kv,o.n);
  let md=0;REF.logits2.forEach((v,i)=>{md=Math.max(md,Math.abs(lg[i]-v));});
  assert.ok(md<1e-4,'Orange-Logits weichen ab: '+md);console.log('Netz gegen Python-Nachbau, Orange: größte Abweichung',md.toExponential(2));
}

/* ---------- 4. Spiegelung: dieselbe Lage, Welt um 180° gedreht und Teams getauscht -> gleiche Beobachtung ---------- */
{
  const sc=setScene(false);const a=buildObs(makeObsBuffer(),sc[0],cars,ball,pads,PREV);
  const aq=Array.from(a.q),akv=Array.from(a.kv.slice(0,a.n*24)),aN=a.n;
  const sm=setScene(true);   // Auto 0 steht jetzt bei Orange; Mitspieler/Gegner entsprechend getauscht
  const b=buildObs(makeObsBuffer(),sm[0],cars,ball,pads,PREV);
  assert.equal(sm[0].team,1);assert.equal(b.n,aN);
  aq.forEach((v,i)=>close(b.q[i],v,1e-5,'Spiegel q['+i+']'));
  /* Autos und Ball (Zeilen 0-4): gleich; Pads: je Ort gleich (Reihenfolge der Zeilen ist durch die Spiegelung vertauscht, das Netz ist reihenfolgeunabhängig) */
  for(let i=0;i<5*24;i++)close(b.kv[i],akv[i],1e-5,'Spiegel kv['+i+']');
  /* Zuordnung nach Ort (Toleranz 23 uu: zwei Pads liegen im Original je 2 uu unsymmetrisch) */
  for(let r=5;r<aN;r++){
    let hit=-1;for(let q=5;q<aN;q++)if(Math.abs(b.kv[r*24+5]-akv[q*24+5])<0.01&&Math.abs(b.kv[r*24+6]-akv[q*24+6])<0.01){hit=q;break;}
    assert.ok(hit>=0,'Pad-Ort fehlt, Zeile '+r);assert.equal(b.kv[r*24+21],akv[hit*24+21],'Pad-Zustand Zeile '+r);
  }
  const la=Float32Array.from(net.forward(a.q,Float32Array.from(akv),aN)),lb=Float32Array.from(net.forward(b.q,b.kv,b.n));
  let md=0;for(let i=0;i<90;i++)md=Math.max(md,Math.abs(la[i]-lb[i]));
  assert.ok(md<5e-3,'Spiegelung ändert die Logits: '+md);console.log('Spiegelung Blau/Orange: Beobachtung gleich, Logits-Abweichung',md.toExponential(2));
}

/* ---------- 5. Pad-Zuordnung ---------- */
{
  const pm=padIndexMap(pads);const seen=new Set();
  for(let k=0;k<34;k++){assert.ok(pm[k]>=0,'Pad '+k+' ohne Gegenstück');seen.add(pm[k]);
    close(pads[pm[k]].x,BOOST_LOCATIONS[k][0]*UU,3*UU,'Pad x '+k);close(pads[pm[k]].z,BOOST_LOCATIONS[k][1]*UU,3*UU,'Pad z '+k);
    assert.equal(pads[pm[k]].big,BOOST_LOCATIONS[k][2]>72,'Pad groß '+k);}
  assert.equal(seen.size,34,'jedes Pad nur einmal');
}

/* ---------- 6. Eingabe-Vorzeichen gegen die Physik (Luft, rs4) ----------
   Geprüft wird (a) in unserer (sichtbaren) Welt: Roll rechts = rechte Seite nach unten, Nick -1 = Nase nach unten, Gieren rechts = Nase dreht im Uhrzeigersinn (von oben);
   (b) die Beobachtung: d(vorn)/dt = ω × vorn und d(oben)/dt = ω × oben mit der ω der Beobachtung (gleiche Kreuzprodukt-Formel in RL-Koordinaten). */
function luftProbe(act){
  const slots=buildRoster({mode:'1v1',matchLen:60,diff:'normal',fill:[true,true]},[]);
  setupCars(slots,'none',null);for(const c of cars)c.model=null;
  G.state='play';G.ballActive=false;
  const c=cars[0];
  c.pos.set(0,25,0);c.vel.set(0,0,0);c.q.identity();c.ang.set(0,0,0);c.onSurf=false;c.canFlip=false;c.airT=0.5;
  cars[1].pos.set(40,25,40);cars[1].onSurf=false;
  const ob=()=>buildObs(makeObsBuffer(),c,cars,ball,pads,PREV);
  for(let i=0;i<12;i++){applyAction(c,act,false);cars[1].input.throttle=0;step(DT);}
  const right=new THREE.Vector3(-1,0,0).applyQuaternion(c.q),nose=new THREE.Vector3(0,0,1).applyQuaternion(c.q);
  /* ein weiterer Tick: Änderung von vorn/oben gegen ω × vorn / ω × oben (ω und Vektoren aus der Beobachtung) */
  const o1=ob(),a1=Array.from(o1.q.slice(11,17)),w1=[o1.q[17]*5.5,o1.q[18]*5.5,o1.q[19]*5.5];
  applyAction(c,act,false);cars[1].input.throttle=0;step(DT);
  const o2=ob(),a2=Array.from(o2.q.slice(11,17)),w2=[o2.q[17]*5.5,o2.q[18]*5.5,o2.q[19]*5.5];
  const wv=w1.map((v,i)=>(v+w2[i])/2);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const fm=a1.map((v,i)=>(v+a2[i])/2),pre=[...cross(wv,fm.slice(0,3)),...cross(wv,fm.slice(3))];
  const dfdt=a2.map((v,i)=>(v-a1[i])/DT);
  return {rightY:right.y,noseY:nose.y,noseRight:nose.x*-1,omega:wv,pre,dfdt};
}
{
  const r=luftProbe([0,0,0,0,1,0,0,0]);
  assert.ok(r.rightY<-0.03,'Roll +1 muss die rechte Seite senken: '+r.rightY);
  const p=luftProbe([0,0,-1,0,0,0,0,0]);
  assert.ok(p.noseY<-0.03,'Nick -1 muss die Nase senken: '+p.noseY);
  const y=luftProbe([0,1,0,1,0,0,0,0]);
  assert.ok(y.noseRight>0.03,'Gieren +1 muss die Nase nach rechts drehen: '+y.noseRight);
  for(const x of [r,p,y]){const n=Math.hypot(...x.dfdt);assert.ok(n>0.3,'Drehung zu klein');for(let i=0;i<6;i++)close(x.pre[i],x.dfdt[i],0.1*n,'ω × vorn gegen d(vorn)/dt');}
  console.log('Vorzeichen Luft: Roll rechts, Nase runter, Gieren rechts stimmen; ω der Beobachtung passt zur Drehung des Vorn-Vektors');
}

/* ---------- 7. Rechenzeit ---------- */
{
  const sc=setScene(false);
  /* 6 Autos (3v3): 41 Einträge */
  const six=[...sc,rlCar(0,[0,-4000,17],[0,0,0],1.5,0,0,[0,0,0],0.3,1,1),rlCar(1,[0,4000,17],[0,0,0],-1.5,0,0,[0,0,0],0.3,1,1)];
  cars.length=0;cars.push(...six);
  const b2=makeObsBuffer();let sink=0;
  for(let i=0;i<150;i++){const o=buildObs(b2,six[i%6],cars,ball,pads,PREV);sink+=net.forward(o.q,o.kv,o.n)[0];}
  const N=600,t0=process.hrtime.bigint();
  for(let i=0;i<N;i++){const o=buildObs(b2,six[i%6],cars,ball,pads,PREV);sink+=net.forward(o.q,o.kv,o.n)[i%90];}
  const ms=Number(process.hrtime.bigint()-t0)/1e6/N;
  assert.ok(Number.isFinite(sink));
  console.log(`Rechenzeit: ${ms.toFixed(2)} ms je Entscheidung (3v3, 41 Einträge), 5 Bots à 15/s = ${(ms*75).toFixed(0)} ms je Sekunde`);
  assert.ok(ms<25,'Entscheidung zu langsam');
}

/* ---------- 8. Spiel: Nexto gegen den Profi-Bot ---------- */
const seedRand=seed=>{let s=seed*7919+13;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};};
let lastTouch=null;const ev={goal:[0,0],og:[0,0]};
function anstoss(){ball.pos.set(0,R,0);ball.vel.set(0,0,0);ball.angVel.set(0,0,0);G.ballActive=true;G.kickoff=true;G.lastBy=[null,null];kickoffPlace(cars,Math.random);for(const p of pads)p.t=0;}
on('ballInGoal',t=>{ev.goal[t]++;if(lastTouch&&lastTouch.team!==t)ev.og[lastTouch.team]++;lastTouch=null;G.score[t]++;anstoss();});
function spiel(seed,nextoTeam,seconds=60,fps=60){
  const slots=buildRoster({mode:'1v1',matchLen:seconds,diff:'normal',fill:[true,true]},[]);
  setupCars(slots,'none',null);for(const c of cars)c.model=null;
  Math.random=seedRand(seed);
  G.state='play';G.score=[0,0];G.respawns=[0,0];G.roleT=0;G.ballActive=true;G.lastBy=[null,null];
  ev.goal=[0,0];ev.og=[0,0];lastTouch=null;
  for(const c of cars){c.touches=0;c.demos=0;c.goals=0;c.dead=0;c.ai.js=0;c.ai.t=0;c.nexto=undefined;}
  anstoss();
  const dt=1/fps,n=Math.round(seconds*fps);let acc=0,nexMs=0,boosts=0,jumps=0,flips=0,air=0,frames=0;
  const tch=cars.map(()=>0);let prevJ=cars.map(()=>false);
  for(let f=0;f<n;f++){
    updateRoles(cars,dt);
    const t0=process.hrtime.bigint();
    for(const c of cars)if(c.team===nextoTeam)nextoBot(c,dt);
    nexMs+=Number(process.hrtime.bigint()-t0)/1e6;
    for(const c of cars)if(c.team!==nextoTeam)profiBot(c,dt,'profi');
    acc+=dt;while(acc>=DT){step(DT);acc-=DT;}
    cars.forEach((c,k)=>{
      if(!Number.isFinite(c.pos.x+c.pos.y+c.pos.z+c.vel.x+c.vel.y+c.vel.z+c.q.x+c.q.w))throw new Error('NaN bei Auto '+k);
      if(c.touches>tch[k]){tch[k]=c.touches;lastTouch=c;}
      if(c.team===nextoTeam){if(c.boosting)boosts++;if(!c.onSurf)air++;frames++;if(c.hasFlipped&&!prevJ[k])flips++;prevJ[k]=c.hasFlipped;}
    });
    if(!Number.isFinite(ball.pos.x+ball.pos.y+ball.pos.z))throw new Error('NaN beim Ball');
  }
  const nx=cars.find(c=>c.team===nextoTeam),pr=cars.find(c=>c.team!==nextoTeam);
  return {seed,nextoTeam,score:G.score.slice(),tore:{nexto:ev.goal[nextoTeam],profi:ev.goal[1-nextoTeam]},kontakte:{nexto:nx.touches,profi:pr.touches},
    boostAnteil:boosts/frames,luftAnteil:air/frames,flips,msFrame:nexMs/n,calls:nx.nexto?nx.nexto.calls:0};
}
const results=[];
for(const [seed,team] of [[1,0],[2,1],[3,0]]){
  const r=spiel(seed,team,60);results.push(r);
  console.log(`Spiel ${r.seed} (Nexto ${team===0?'Blau':'Orange'}, 60 s): Tore Nexto ${r.tore.nexto} : ${r.tore.profi} Profi, Ballkontakte Nexto ${r.kontakte.nexto} / Profi ${r.kontakte.profi}, Boost ${(r.boostAnteil*100).toFixed(0)} %, Luft ${(r.luftAnteil*100).toFixed(0)} %, Flips ${r.flips}, ${r.msFrame.toFixed(3)} ms/Frame`);
}
const sum=(f)=>results.reduce((a,r)=>a+f(r),0);
console.log(`Gesamt: Tore Nexto ${sum(r=>r.tore.nexto)} : ${sum(r=>r.tore.profi)} Profi, Ballkontakte Nexto ${sum(r=>r.kontakte.nexto)} / Profi ${sum(r=>r.kontakte.profi)}`);
assert.ok(sum(r=>r.kontakte.nexto)>=6,'Nexto berührt den Ball kaum');
assert.ok(results.every(r=>r.calls>100),'Nexto entscheidet zu selten');
console.log('Nexto-Test OK');
