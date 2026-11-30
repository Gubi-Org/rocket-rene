import * as THREE from '../vendor/three/three.module.js';
import * as C from './config/constants.js';
import {rnd,UP} from './util.js';
import {scene,cv,mat,addMesh} from './render.js';
import {rene,julius} from './car.js';
import {driverById} from './config/drivers.js';
import {PHONE_REST} from './emotes.js';
import {tex,getEnv,paintTex,paintBump,decalTex,treadTex,sidewallTex,rimTex,brushedTex,carbonTex,fabricTex,hairTex,skinTex,keyboardTex,desktopTex,strapTex,paperTex,paperBump,wantsBump,speckle} from './textures.js';

/* ---------- Figuren ----------
   Baut die Person aus einem look-Block (siehe config/drivers.js). Alles Low-Poly. */
const FRISUREN=['kurz','locken','stachelig','seitenscheitel','glatze','lang','mittelscheitel','wuschel','tolle','wellig'];
/* feste Zufallsfolge, damit wuschel/wellig bei jedem Aufbau gleich aussehen */
const lcg=seed=>()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
function frisur(headG,M,art,hairCol){
  const kappe=(rz=0)=>{const hr=new THREE.Mesh(new THREE.SphereGeometry(.6,20,12,0,Math.PI*2,0,Math.PI*.4),M(hairCol));hr.rotation.set(-.3,0,rz);hr.position.y=.04;headG.add(hr);return hr;};
  const hm=M(hairCol);
  if(art==='locken'){let n=0;while(n<40){const th=rnd(0,Math.PI*2),ph=rnd(0,1.3);const x=Math.sin(ph)*Math.cos(th)*.56,y=Math.cos(ph)*.56+.05,z=Math.sin(ph)*Math.sin(th)*.56;if(z>.2&&y<.4)continue;const b=new THREE.Mesh(new THREE.SphereGeometry(rnd(.16,.24),8,6),hm);b.position.set(x,y,z);headG.add(b);n++;}}
  else if(art==='glatze'){/* keine Haare */}
  else if(art==='stachelig'){kappe();const cg=new THREE.ConeGeometry(.11,.34,5),d=new THREE.Vector3();
    const list=[[0,0],[.62,.3],[.62,1.35],[.62,2.4],[.62,3.45],[.62,4.5],[.62,5.55],[1.05,.9],[1.05,2.9],[1.05,4.3]];
    for(const [ph,th] of list){d.set(Math.sin(ph)*Math.cos(th),Math.cos(ph),Math.sin(ph)*Math.sin(th));const c=new THREE.Mesh(cg,hm);c.position.copy(d).multiplyScalar(.6);c.position.y+=.04;c.quaternion.setFromUnitVectors(UP,d);headG.add(c);}}
  else if(art==='seitenscheitel'){kappe(.1);const f=new THREE.Mesh(new THREE.BoxGeometry(.58,.16,.2),hm);f.position.set(-.16,.34,.43);f.rotation.set(-.35,0,.3);headG.add(f);}
  else if(art==='mittelscheitel'){
    /* Zwei anliegende Kugelschalen (links/rechts) mit schmaler Scheitel-Lücke in der Mitte, dazu je eine abgeflachte Strähne,
       die von der Mitte der Stirn schräg zur Schläfe fällt. Beide Augen und Augenbrauen bleiben frei. DoubleSide: die Schnittkante zeigt keine Innenseite */
    const hs=new THREE.MeshStandardMaterial({color:hairCol,roughness:.6,map:hairTex(),side:THREE.DoubleSide}),g=.07;
    for(const sd of[-1,1]){
      const h=new THREE.Mesh(new THREE.SphereGeometry(.6,16,10,sd>0?Math.PI/2+g:-Math.PI/2+g,Math.PI-2*g,0,Math.PI*.42),hs);
      h.rotation.x=-.3;h.position.y=.04;headG.add(h);
      const f=new THREE.Mesh(new THREE.SphereGeometry(1,8,6),hs);f.scale.set(.27,.09,.17);f.position.set(sd*.22,.37,.38);f.rotation.set(-.4,0,-sd*.5);headG.add(f);
      const t=new THREE.Mesh(new THREE.SphereGeometry(1,8,6),hs);t.scale.set(.08,.2,.17);t.position.set(sd*.5,.14,.12);t.rotation.z=sd*.12;headG.add(t);}}
  else if(art==='wuschel'||art==='tolle'){kappe();
    /* viele abstehende Büschel in zwei Blondtönen, in alle Richtungen verdreht */
    const R=lcg(7),hm2=M(new THREE.Color(hairCol).offsetHSL(0,0,.07).getHex()),bg=new THREE.BoxGeometry(.13,.4,.13),d=new THREE.Vector3();
    for(let n=0;n<26;n++){const th=R()*Math.PI*2,ph=R()*1.5;d.set(Math.sin(ph)*Math.cos(th),Math.cos(ph),Math.sin(ph)*Math.sin(th));
      if(d.z>.45&&d.y<.55){n--;continue;}
      d.x+=(R()-.5)*.5;d.z+=(R()-.5)*.5;d.normalize();
      const c=new THREE.Mesh(bg,n%2?hm:hm2);c.position.copy(d).multiplyScalar(.56);c.position.y+=.04;c.quaternion.setFromUnitVectors(UP,d);
      c.rotateY(R()*Math.PI);c.scale.set(.8+R()*.6,.7+R()*.7,.8+R()*.6);headG.add(c);}
    if(art==='tolle'){
      /* Tolle: drei dicke Büschel am Stirnansatz, die deutlich nach vorn und oben über die Stirn ragen (Spitze etwa 0,3 vor und 0,3 über dem Gesicht) */
      const ta=.95,dy=Math.cos(ta),dz=Math.sin(ta);
      for(const [x,len,rz] of [[-.17,.62,.18],[0,.78,0],[.17,.62,-.18]]){
        const t=new THREE.Mesh(new THREE.BoxGeometry(.2,len,.17),x?hm:hm2);t.rotation.set(ta,0,rz);
        t.position.set(x,.42+dy*len/2,.3+dz*len/2);headG.add(t);}}}
  else if(art==='wellig'){kappe();
    /* wellige Haare, flach anliegend: längliche, abgeflachte Wellen in Reihen rund um den Kopf (Längsachse waagerecht, leicht verkippt),
       dazu eine weiche Welle über der Stirn. Keine großen Locken-Kugeln. Zwei Brauntöne für den Wellen-Look */
    const R=lcg(21),hm2=M(new THREE.Color(hairCol).offsetHSL(0,0,-.03).getHex()),eg=new THREE.SphereGeometry(1,8,6);
    for(const [ph,anz] of [[.3,4],[.72,8],[1.12,10],[1.5,10]])for(let i=0;i<anz;i++){
      const th=(i+R()*.6)/anz*Math.PI*2,d=new THREE.Vector3(Math.sin(ph)*Math.cos(th),Math.cos(ph),Math.sin(ph)*Math.sin(th));
      if(d.z>.4&&d.y<.55)continue; /* Gesicht frei */
      const w=new THREE.Mesh(eg,(i+Math.round(ph*5))%2?hm:hm2);w.scale.set(.27,.1,.16);
      w.position.copy(d).multiplyScalar(.575);w.position.y+=.04;
      w.rotation.order='YXZ';w.rotation.y=-(th+Math.PI/2);w.rotation.z=(R()-.5)*.5;w.rotation.x=-ph*.45; /* folgt der Wölbung */
      headG.add(w);}
    for(const sd of[-1,0,1]){const f=new THREE.Mesh(eg,sd%2?hm:hm2);f.scale.set(.25,.09,.15);f.position.set(sd*.24,.4,.34);f.rotation.set(-.55,0,sd*.35);headG.add(f);}}
  else if(art==='lang'){kappe();
    const b=new THREE.Mesh(new THREE.BoxGeometry(1.0,1.0,.28),hm);b.position.set(0,-.15,-.5);headG.add(b);
    for(const s of[-1,1]){const sd=new THREE.Mesh(new THREE.BoxGeometry(.2,.8,.5),hm);sd.position.set(s*.52,-.1,-.2);headG.add(sd);}}
  else kappe(); /* 'kurz' und alles Unbekannte */
}
/* Roboterkopf (look.kopf:'roboter'): kantiger Metallkasten mit abgeschrägter Oberkante, Antenne mit Leuchtpunkt,
   Ohr-Schrauben, Mundgitter. Low-Poly: nur Boxen und wenige Zylinder. Die Sonnenbrille kommt über look.accessoire. */
function robotKopf(headG,L,M){
  const metall=mat(0x7d8799,{metalness:.6,roughness:.4}),dunkel=mat(0x3a4150,{metalness:.5,roughness:.5}),leucht=new THREE.MeshBasicMaterial({color:L.akzent!==undefined?L.akzent:0x45d9ff});
  const kopf=new THREE.Mesh(new THREE.BoxGeometry(.98,.9,.9),metall);headG.add(kopf);
  const dach=new THREE.Mesh(new THREE.BoxGeometry(.82,.12,.74),metall);dach.position.y=.5;headG.add(dach); /* abgesetzte Oberkante statt runder Kante */
  const hals=new THREE.Mesh(new THREE.CylinderGeometry(.2,.24,.2,8),dunkel);hals.position.y=-.52;headG.add(hals);
  for(const s of[-1,1]){const o=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.1,8),dunkel);o.rotation.z=Math.PI/2;o.position.set(s*.53,-.02,0);headG.add(o);}
  const mund=new THREE.Mesh(new THREE.BoxGeometry(.42,.08,.04),dunkel);mund.position.set(0,-.25,.46);headG.add(mund);
  for(let i=-1;i<=1;i++){const z=new THREE.Mesh(new THREE.BoxGeometry(.03,.1,.05),metall);z.position.set(i*.12,-.25,.465);headG.add(z);}
  const mast=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.34,5),dunkel);mast.position.y=.73;headG.add(mast);
  const kn=new THREE.Mesh(new THREE.SphereGeometry(.07,8,6),leucht);kn.position.y=.93;headG.add(kn);
}
export function person(look){
  const L=Object.assign({haut:0xe6b592,haare:0x2a1a10,frisur:'kurz',oberteil:0x17171b,oberteilArt:'hoodie',kordeln:false,groesse:1,accessoire:'keins',joint:false,statur:'normal'},look);
  const g=new THREE.Group();const M=c=>mat(c,{roughness:.7});
  const HM=c=>new THREE.MeshStandardMaterial({color:c,roughness:.55,metalness:.05,map:hairTex(),envMap:getEnv(),envMapIntensity:.3}); /* Haare mit Strähnen */
  const art=L.oberteilArt,akz=L.akzent!==undefined?L.akzent:0xeeeeee;
  const accs=[].concat(L.accessoire||[]),has=n=>accs.includes(n);
  const LENS=new THREE.MeshStandardMaterial({color:0xdfeeff,transparent:true,opacity:.17,roughness:.04,metalness:.7,envMap:getEnv(),envMapIntensity:1.2,depthWrite:false,side:THREE.DoubleSide}); /* Brillenglas, leicht spiegelnd */
  const breit=L.statur==='breit',SX=breit?1.28:1,SZ=breit?1.1:1,ARMX=breit?.72:.55;
  const kind=art==='hoodie'?'knit':'weave',F=(c,rx,ry)=>mat(c,{roughness:.82,map:fabricTex(kind,rx,ry)}); /* Stoffstruktur: Hoodie Strick, sonst Gewebe */
  const torso=new THREE.Mesh(new THREE.CylinderGeometry(.48,.6,.95,14),F(L.oberteil,6,3));torso.position.y=.5;torso.scale.set(SX,1,SZ);g.add(torso);
  if(art==='hoodie'){const hood=new THREE.Mesh(new THREE.SphereGeometry(.42,14,10,0,Math.PI*2,0,Math.PI/2),F(L.oberteil,5,2));hood.position.set(0,.95,-.2);hood.rotation.x=-.5;hood.scale.x=SX;g.add(hood);
    if(L.kordeln)for(const s of[-1,1]){const st=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.35,5),M(0xeeeeee));st.position.set(s*.13,.82,.5);st.rotation.x=.25;g.add(st);}}
  else if(art==='jacke'){const kr=new THREE.Mesh(new THREE.TorusGeometry(.4,.1,6,12),M(L.oberteil));kr.rotation.x=Math.PI/2;kr.position.y=.98;g.add(kr);
    const zp=new THREE.Mesh(new THREE.BoxGeometry(.05,.85,.04),M(akz));zp.position.set(0,.5,.55);g.add(zp);}
  else if(art==='hemd'){
    /* Kragen (zwei Spitzen am Hals), Knopfleiste und Knöpfe; Kragen und Leiste sind etwas heller als das Hemd */
    const hell=new THREE.Color(L.oberteil).offsetHSL(0,0,.08).getHex();
    for(const s of[-1,1]){const k=new THREE.Mesh(new THREE.BoxGeometry(.3,.12,.2),M(hell));k.position.set(s*.16,1.0,.4);k.rotation.set(.45,-s*.35,s*.5);g.add(k);}
    const kb=new THREE.Mesh(new THREE.TorusGeometry(.4,.07,6,12),M(hell));kb.rotation.x=Math.PI/2;kb.position.y=.97;kb.scale.set(1,1.05,.6);g.add(kb);
    const leiste=new THREE.Mesh(new THREE.BoxGeometry(.12,.86,.03),M(hell));leiste.position.set(0,.5,.555);leiste.rotation.x=-.126;g.add(leiste);
    for(let i=0;i<5;i++){const kn=new THREE.Mesh(new THREE.SphereGeometry(.035,6,4),mat(0xf4f4f0,{roughness:.22,metalness:.1,envMap:getEnv(),envMapIntensity:.6}));const y=.88-i*.17;kn.position.set(0,y,.585-(y-.5)*.13);g.add(kn);}}
  /* Mittelscheitel: Haarfarbe als sRGB-Wert angeben (r128 liest Hex sonst als linear; dunkle Haare wirkten grau, Braun beige) */
  const haarCol=(L.frisur==='mittelscheitel'||L.frisur==='tolle'||L.frisur==='wuschel')?new THREE.Color(L.haare).convertSRGBToLinear().getHex():L.haare;
  const headG=new THREE.Group();headG.position.y=1.48;g.add(headG);
  const roboter=L.kopf==='roboter';
  if(roboter)robotKopf(headG,L,M);
  else{
  headG.add(new THREE.Mesh(new THREE.SphereGeometry(.56,24,18),mat(L.haut,{roughness:.62,map:skinTex()}))); /* Haut mit leichter Wangenröte */
  const augM=mat(0x111111,{roughness:.15,metalness:.3,envMap:getEnv(),envMapIntensity:.8});
  for(const s of[-1,1]){const e=new THREE.Mesh(new THREE.SphereGeometry(.075,8,6),augM);e.position.set(s*.2,.06,.51);headG.add(e);
    const b=new THREE.Mesh(new THREE.BoxGeometry(.2,.04,.04),HM(haarCol));b.position.set(s*.2,.2,.5);b.rotation.z=-s*.15;headG.add(b);}
  const mouth=new THREE.Mesh(new THREE.BoxGeometry(.18,.04,.04),M(0x6a2f25));mouth.position.set(.05,-.2,.53);headG.add(mouth);
  frisur(headG,HM,FRISUREN.includes(L.frisur)?L.frisur:'kurz',haarCol);
  }
  const arms=[];
  for(const s of[-1,1]){const p=new THREE.Group();p.position.set(s*ARMX,.85,0);if(breit)p.scale.set(1.25,1,1.25);
    if(art==='tshirt'){const a=new THREE.Mesh(new THREE.CylinderGeometry(.13,.125,.3,8),F(L.oberteil,3,1));a.position.y=-.15;p.add(a);const u=new THREE.Mesh(new THREE.CylinderGeometry(.115,.1,.5,8),M(L.haut));u.position.y=-.5;p.add(u);}
    else{const a=new THREE.Mesh(new THREE.CylinderGeometry(.13,.12,.75,8),F(L.oberteil,3,2));a.position.y=-.35;p.add(a);}
    const hd=new THREE.Mesh(new THREE.SphereGeometry(.14,8,6),M(L.haut));hd.position.y=-.75;p.add(hd);g.add(p);arms.push(p);}
  const wheel=new THREE.Mesh(new THREE.TorusGeometry(.32,.05,8,20),M(0x1a1a1a));wheel.position.set(0,.55,.78);wheel.rotation.x=-.5;g.add(wheel);
  let tip=null,jointTip=null,phone=null;
  if(has('zigarette')){const cg=new THREE.Group();cg.position.set(.14,-.2,.52);cg.rotation.set(.25,.35,0);
    const cig=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.42,8),M(0xf4f1ea));cig.rotation.x=Math.PI/2;cig.position.z=.21;cg.add(cig);
    const filt=new THREE.Mesh(new THREE.CylinderGeometry(.037,.037,.1,8),M(0xd59a4a));filt.rotation.x=Math.PI/2;filt.position.z=.04;cg.add(filt);
    tip=new THREE.Mesh(new THREE.SphereGeometry(.045,8,6),new THREE.MeshBasicMaterial({color:0xff5a1a}));tip.position.z=.43;cg.add(tip);headG.add(cg);}
  if(L.joint){
    /* dicker Joint: nach vorn breiter werdende Papierröhre, gedrehtes Ende am Mund, glühende Spitze (eigene Rauchquelle: jointTip) */
    const jg=new THREE.Group();jg.position.set(.15,-.2,.52);jg.rotation.set(.22,.4,0);
    const jp=new THREE.Mesh(new THREE.CylinderGeometry(.078,.05,.52,8),M(0xf1ede0));jp.rotation.x=Math.PI/2;jp.position.z=.27;jg.add(jp);
    const twist=new THREE.Mesh(new THREE.CylinderGeometry(.04,.025,.1,6),M(0xd9d3bf));twist.rotation.x=Math.PI/2;twist.position.z=.02;jg.add(twist);
    jointTip=new THREE.Mesh(new THREE.SphereGeometry(.075,8,6),new THREE.MeshBasicMaterial({color:0xff5a1a}));jointTip.position.z=.55;jg.add(jointTip);headG.add(jg);}
  if(has('cap')){const cm=M(L.akzent!==undefined?L.akzent:0xd7263d);
    const dome=new THREE.Mesh(new THREE.SphereGeometry(.63,16,10,0,Math.PI*2,0,Math.PI*.46),cm);dome.rotation.x=-.12;dome.position.y=.06;headG.add(dome);
    const brim=new THREE.Mesh(new THREE.BoxGeometry(.72,.05,.44),cm);brim.position.set(0,.2,.7);brim.rotation.x=.1;headG.add(brim);}
  if(has('brille')){const bm=M(L.akzent!==undefined?L.akzent:0x222222);
    for(const s of[-1,1]){const r=new THREE.Mesh(new THREE.TorusGeometry(.14,.025,6,14),bm);r.position.set(s*.2,.06,.54);headG.add(r);}
    const br=new THREE.Mesh(new THREE.BoxGeometry(.12,.025,.025),bm);br.position.set(0,.08,.55);headG.add(br);
    for(const s of[-1,1]){const gl=new THREE.Mesh(new THREE.CircleGeometry(.135,14),LENS);gl.position.set(s*.2,.06,.541);headG.add(gl);}}
  if(has('brille-eckig')){
    /* viereckige Fassung (vier Balken je Glas), kräftig und gut sichtbar, mit Steg und Bügeln */
    const bm=M(L.akzent!==undefined?L.akzent:0x111111),fw=.34,fh=.25,t=.05;
    for(const s of[-1,1]){const cx=s*.22,cy=.07,z=.55;
      for(const [w,h,x,y] of [[fw,t,0,fh/2],[fw,t,0,-fh/2],[t,fh,-fw/2,0],[t,fh,fw/2,0]]){const f=new THREE.Mesh(new THREE.BoxGeometry(w,h,.05),bm);f.position.set(cx+x,cy+y,z);headG.add(f);}
      const bg=new THREE.Mesh(new THREE.BoxGeometry(.05,.05,.4),bm);bg.position.set(s*.46,.12,.33);headG.add(bg);}
    const br=new THREE.Mesh(new THREE.BoxGeometry(.12,.05,.05),bm);br.position.set(0,.12,.55);headG.add(br);
    for(const s of[-1,1]){const gl=new THREE.Mesh(new THREE.PlaneGeometry(fw-t,fh-t),LENS);gl.position.set(s*.22,.07,.58);headG.add(gl);}}
  if(has('sonnenbrille')&&roboter){
    /* Roboter: ein breiter dunkler Balken quer über die Vorderseite des Kopfes, leicht glänzend */
    const sm=mat(0x0a0a0e,{roughness:.2,metalness:.5});
    const bar=new THREE.Mesh(new THREE.BoxGeometry(.98,.24,.07),sm);bar.position.set(0,.1,.5);bar.userData.sonnenbrille=true;headG.add(bar);
    for(const s of[-1,1]){const bg=new THREE.Mesh(new THREE.BoxGeometry(.05,.07,.5),sm);bg.position.set(s*.49,.14,.25);headG.add(bg);}}
  else if(has('sonnenbrille')){const sm=mat(0x0d0d10,{roughness:.12,metalness:.55,envMap:getEnv(),envMapIntensity:1.1});
    for(const s of[-1,1]){const l=new THREE.Mesh(new THREE.BoxGeometry(.32,.2,.05),sm);l.position.set(s*.2,.06,.54);l.rotation.z=-s*.08;headG.add(l);}
    const br=new THREE.Mesh(new THREE.BoxGeometry(.9,.04,.05),sm);br.position.set(0,.13,.53);headG.add(br);}
  if(has('kopfhoerer')){const km=M(L.akzent!==undefined?L.akzent:0x2b2f3a);
    const band=new THREE.Mesh(new THREE.TorusGeometry(.68,.04,6,16,Math.PI),km);band.position.y=.02;headG.add(band);
    for(const s of[-1,1]){const c=new THREE.Mesh(new THREE.CylinderGeometry(.17,.17,.14,10),km);c.rotation.z=Math.PI/2;c.position.set(s*.62,0,0);headG.add(c);}}
  if(has('uhr')){
    /* billige Digitaluhr am linken Handgelenk: schwarzes Gehäuse und Band, helles Display nach oben (Arm-Koordinaten: +z = oben) */
    const am=arms[0],bk=M(0x0c0c0e);
    const band=new THREE.Mesh(new THREE.CylinderGeometry(.145,.145,.12,10),bk);band.position.y=-.6;am.add(band);
    const gh=new THREE.Mesh(new THREE.BoxGeometry(.24,.2,.07),bk);gh.position.set(0,-.6,.13);am.add(gh);
    const dp=new THREE.Mesh(new THREE.BoxGeometry(.18,.12,.012),new THREE.MeshBasicMaterial({color:0xc4e3b4}));dp.position.set(0,-.6,.168);am.add(dp);}
  if(has('laptop')){
    /* zugeklappter Laptop, unter den linken Arm geklemmt (ohne Logo) */
    const lg=new THREE.Group();lg.position.set(-ARMX-.14,.5,.12);lg.rotation.set(0,0,.08);
    const lb=new THREE.Mesh(new THREE.BoxGeometry(.1,.52,.78),mat(0xb9bec7,{metalness:.6,roughness:.4}));lg.add(lb);
    const kante=new THREE.Mesh(new THREE.BoxGeometry(.115,.04,.8),M(0x2b2f36));kante.position.y=-.24;lg.add(kante);g.add(lg);}
  if(has('handy')){
    /* rotes Smartphone (großes Pro-Max-Format, ohne Logo) in der rechten Hand. Die Rückseite (-z) trägt den Kamera-Block.
       In Ruhe zeigt der Bildschirm zum Fahrer; beim Hochheben des Arms dreht es sich so, dass die Rückseite nach hinten zeigt (updEmote) */
    phone=new THREE.Group();phone.position.y=-.75;arms[1].add(phone);
    const red=mat(0x8a0f1a,{roughness:.35,metalness:.3}),blk=new THREE.MeshBasicMaterial({color:0x0a0c12});
    const body=new THREE.Mesh(new THREE.BoxGeometry(.24,.5,.04),red);body.position.y=-.2;phone.add(body);
    const scr=new THREE.Mesh(new THREE.BoxGeometry(.21,.46,.01),blk);scr.position.set(0,-.2,.024);phone.add(scr);
    const cam=new THREE.Mesh(new THREE.BoxGeometry(.15,.15,.03),mat(0x5e0a12,{roughness:.4,metalness:.3}));cam.position.set(-.04,-.38,-.034);phone.add(cam);
    const lens=new THREE.CylinderGeometry(.03,.03,.03,8),lm=mat(0x101216,{roughness:.2,metalness:.6});
    for(const [x,y] of [[-.08,-.42],[0,-.42],[-.04,-.34]]){const l=new THREE.Mesh(lens,lm);l.rotation.x=Math.PI/2;l.position.set(x,y,-.056);phone.add(l);}
    phone.rotation.set(PHONE_REST,Math.PI,0);}
  g.scale.setScalar(L.groesse);
  return{g,arms,headG,tip,jointTip,phone,lookY:0};
}

/* ---------- Auto-Modelle ---------- */
const box=(body,sx,sy,sz,m,x,y,z,rx=0)=>addMesh(body,new THREE.BoxGeometry(sx,sy,sz),m,x,y,z,rx);
/* Reifen mit Profil und Flanke, Felge mit Speichen (Texturen aus textures.js, einmal gebaut und von allen Rädern geteilt) */
function wheelMats(rim){
  const bump=wantsBump()?treadTex():null;
  const side=new THREE.MeshStandardMaterial({map:treadTex(),bumpMap:bump,bumpScale:1.2,roughness:.85}),cap=new THREE.MeshStandardMaterial({map:sidewallTex(),roughness:.75});
  const rimSide=mat(rim,{metalness:.8,roughness:.3,envMap:getEnv(),envMapIntensity:.7}),rimFace=mat(rim,{map:rimTex(),metalness:.75,roughness:.32,envMap:getEnv(),envMapIntensity:.7});
  return{tire:[side,cap,cap],rim:[rimSide,rimFace,rimFace]};
}
function wheelSet(body,list,r,w,tire,rim){const wheels=[],wg=new THREE.CylinderGeometry(r,r,w,20),rg=new THREE.CylinderGeometry(r*.58,r*.58,w+.02,12),wm=wheelMats(rim);
  for(const [x,y,z] of list){const g=new THREE.Group();g.position.set(x,y,z);const spin=new THREE.Group();const t=new THREE.Mesh(wg,wm.tire);t.rotation.z=Math.PI/2;const rr=new THREE.Mesh(rg,wm.rim);rr.rotation.z=Math.PI/2;spin.add(t,rr);g.add(spin);body.add(g);wheels.push({w:g,spin,front:z>0});}
  wheels.r=r;return wheels;}
/* Räder mit eigenem Radius/Breite (Rollstuhl): list = [{x,y,z,r,w,front,tire,rim,ring}], ref = Bezugsradius (wheelR);
   w.k = ref/r lässt größere Räder langsamer drehen (siehe visuals.js). ring = Dicke eines Greifreifens außen am Rad */
function wheelCustom(body,list,ref){const wheels=[];
  for(const o of list){const r=o.r,w=o.w||.3,g=new THREE.Group();g.position.set(o.x,o.y,o.z);const spin=new THREE.Group();
    const wm=wheelMats(o.rim||0xcfd5de),rimM=wm.rim[0];
    const t=new THREE.Mesh(new THREE.CylinderGeometry(r,r,w,20),wm.tire);t.rotation.z=Math.PI/2;
    const rr=new THREE.Mesh(new THREE.CylinderGeometry(r*.6,r*.6,w+.02,12),wm.rim);rr.rotation.z=Math.PI/2;spin.add(t,rr);
    if(o.ring){const tr=new THREE.Mesh(new THREE.TorusGeometry(r*.88,o.ring,6,18),rimM);tr.rotation.y=Math.PI/2;tr.position.x=Math.sign(o.x)*(w/2+.08);spin.add(tr);}
    g.add(spin);body.add(g);wheels.push({w:g,spin,front:!!o.front,k:ref/r});}
  wheels.r=ref;return wheels;}
/* Lack: Karosserie-Material mit Fugenlinien (Spaltmaß), leichtem Glanz und Umgebungsspiegelung; o überschreibt Werte */
const paint=(col,o={})=>new THREE.MeshStandardMaterial(Object.assign({color:col,map:paintTex(),bumpMap:paintBump(),bumpScale:.8,roughness:.3,metalness:.5,envMap:getEnv(),envMapIntensity:.75},o));
const metalM=(col,o={})=>new THREE.MeshStandardMaterial(Object.assign({color:col,map:brushedTex(),metalness:.85,roughness:.32,envMap:getEnv(),envMapIntensity:.8},o));
/* Aufkleber als Fläche knapp vor der Karosserie; side = +1/-1 (rechts/links), x = Abstand der Seitenfläche */
function decal(body,t,w,h,x,y,z,side){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map:t,transparent:true,depthWrite:false,roughness:.45,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
  m.position.set(side*(x+.006),y,z);m.rotation.y=side*Math.PI/2;body.add(m);return m;}
const sides=(fn)=>{for(const s of[-1,1])fn(s);};
const W4=(x,y,z)=>[[x,y,z],[-x,y,z],[x,y,-z],[-x,y,-z]];
/* Texturen mit Zufall bzw. Schrift: erst nach dem Laden der Schriften bauen (initCarAssets) */
let filterTex=null,leerTex=null,uhrTex=null;
export function initCarAssets(){
  filterTex=tex('filter',128,128,g=>{const r=lcg(17);g.fillStyle='#cf8a3e';g.fillRect(0,0,128,128);speckle(g,128,128,500,r,['#a8662a','#e8b06a','#8a5220'],1.5,3.5,.4,.9);});
  uhrTex=tex('uhr',256,208,(g,w,h)=>{g.fillStyle='#b7d3a4';g.fillRect(0,0,w,h);g.fillStyle='#1c2a1a';g.font='italic 400 92px "Russo One", monospace';g.textAlign='center';g.textBaseline='middle';g.fillText('12:34',w/2,h/2-8);
    g.font='700 26px "Exo 2", sans-serif';g.fillText('ALARM  MON',w/2,h-28);g.fillRect(14,14,w-28,4);});
  leerTex=tex('leer',256,128,g=>{g.fillStyle='#f2c230';g.fillRect(0,0,256,128);g.fillStyle='#1b2130';g.font='900 italic 80px "Exo 2", sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('LEER',128,68);});
}
/* Rumpf der Rakete (u rund, v längs, vorn oben): Plattenfugen, Nietenreihen, Startnummer und Schriftzug auf beiden Seiten */
const raketeTex=()=>tex('rakete',512,256,(g,w,h)=>{
  const r=lcg(23);g.fillStyle='#f4f4f4';g.fillRect(0,0,w,h);speckle(g,w,h,800,r,['#d8dde6','#ffffff'],1,3,.1,.3);
  for(let y=h*.12;y<h;y+=h*.22){g.fillStyle='rgba(0,0,0,.35)';g.fillRect(0,y,w,3);g.fillStyle='rgba(255,255,255,.7)';g.fillRect(0,y+3,w,2);g.fillStyle='rgba(60,70,90,.7)';for(let x=6;x<w;x+=14){g.beginPath();g.arc(x,y-7,2,0,7);g.arc(x,y+11,2,0,7);g.fill();}}
  g.fillStyle='rgba(0,0,0,.3)';for(let x=0;x<w;x+=w/6)g.fillRect(x,0,2,h);
  g.textAlign='center';g.textBaseline='middle';
  for(const x of[.25,.75]){g.save();g.translate(x*w,h*.5);g.rotate(-Math.PI/2);
    g.fillStyle='#d9262c';g.beginPath();g.arc(-72,0,40,0,7);g.fill();g.fillStyle='#fff';g.font='italic 400 52px "Russo One", sans-serif';g.fillText('1',-72,4);
    g.fillStyle='#1b2130';g.font='italic 400 40px "Russo One", sans-serif';g.fillText('RENÉ-X',34,-4);g.font='700 17px "Exo 2", sans-serif';g.fillText('RRRRRAUMFAHRT',34,24);g.restore();}
},{wrap:true});
export const BUILD={
  standard(body,col=0x1f7df0,acc=0x0d0f14,num='07'){
    const pm=paint(col,{roughness:.28,metalness:.5}),am=paint(acc,{roughness:.5,metalness:.2}),dm=mat(0x15171c,{roughness:.6});
    const orange=col!==0x1f7df0;
    sides(s=>decal(body,decalTex(num,'RENÉ-OIL','#ffffff',orange?'#ff6a00':'#ff8a1a'),1.1,.55,1.1,.7,.1,s));
    box(body,2.2,.55,4.1,pm,0,.68,0);box(body,2.0,.3,1.5,pm,0,1.0,1.3,.16);box(body,2.26,.2,4.16,am,0,.46,0);box(body,2.0,.5,1.1,pm,0,1.1,-1.5);
    box(body,.12,.45,.2,dm,.7,1.5,-1.85);box(body,.12,.45,.2,dm,-.7,1.5,-1.85);box(body,2.45,.1,.65,am,0,1.75,-1.95,-.12);
    box(body,1.9,.55,.06,new THREE.MeshStandardMaterial({color:0x9fd0ff,transparent:true,opacity:.35,roughness:.05}),0,1.35,.62,-.5);
    const hl=new THREE.MeshBasicMaterial({color:0xfff6d0}),tl=new THREE.MeshBasicMaterial({color:0xff2a2a});
    for(const s of[-1,1]){box(body,.45,.14,.05,hl,s*.68,.8,2.06);box(body,.45,.12,.05,tl,s*.68,.85,-2.06);}
    addMesh(body,new THREE.CylinderGeometry(.28,.34,.4,12),dm,0,.75,-2.15,Math.PI/2);
    return{wheels:wheelSet(body,W4(1.15,.58,1.35),.58,.48,0x15171c,0xcfd5de),flameAt:[.75,-2.35],flameCol:col===0x1f7df0?0x6fc3ff:0xffa040,perAt:[0,.8,-.3,1]};
  },
  kippe(body,gold=false){
    const paper=gold?mat(0xe0b44a,{map:paperTex(true),bumpMap:paperBump(),bumpScale:.6,metalness:.85,roughness:.25,emissive:0x3a2a00,envMap:getEnv(),envMapIntensity:.9}):mat(0xf6f3ec,{map:paperTex(false),bumpMap:paperBump(),bumpScale:.6,roughness:.8});
    const filt=gold?mat(0xfff8e6,{roughness:.6}):new THREE.MeshStandardMaterial({map:filterTex,bumpMap:wantsBump()?filterTex:null,bumpScale:.5,roughness:.8});
    const cyl=(r,len,m,z)=>addMesh(body,new THREE.CylinderGeometry(r,r,len,28),m,0,.98,z,Math.PI/2);
    cyl(.8,2.9,paper,.45);cyl(.81,1.1,filt,-1.55);cyl(.815,.09,gold?mat(0xffffff):mat(0xd9b24a,{metalness:.7}),-.98);cyl(.79,.16,mat(0x6b6b6b,{roughness:1}),1.98);
    const ember=new THREE.Mesh(new THREE.SphereGeometry(.78,20,12),new THREE.MeshStandardMaterial({color:0xff5a10,emissive:0xff3a00,emissiveIntensity:1.5}));ember.scale.set(1,1,.22);ember.position.set(0,.98,2.07);body.add(ember);
    addMesh(body,new THREE.CircleGeometry(.48,20),mat(0x111111),0,1.785,.15,-Math.PI/2);
    return{wheels:wheelSet(body,W4(.84,.42,1.3),.42,.3,0x15171c,gold?0xe0b44a:0xcfd5de),flameAt:[.98,-2.15],flameCol:gold?0xffd54a:0xff7a2a,perAt:[0,1.15,.15,.7],extra:{ember}};
  },
  rucksack(body){
    const navy=mat(0x2b3445,{roughness:.85,map:fabricTex('canvas',3,2)}),lite=mat(0x3d4a63,{roughness:.85,map:fabricTex('canvas',2,2)}),yel=mat(0xf2c230,{metalness:.5,roughness:.35,envMap:getEnv(),envMapIntensity:.7});
    box(body,2.3,1.3,3.8,navy,0,.98,0);box(body,2.0,.34,3.5,navy,0,1.78,0);
    box(body,1.7,.9,.45,lite,0,.88,2.1);box(body,1.5,.05,.05,yel,0,1.21,2.34);box(body,.08,.22,.04,yel,.5,1.1,2.35);
    for(const s of[-1,1]){box(body,.3,.7,1.2,lite,s*1.3,.85,0);
      const st=addMesh(body,new THREE.TorusGeometry(.55,.09,6,14,Math.PI),lite,s*.55,1.05,-1.92);st.rotation.set(0,Math.PI/2,-Math.PI/2);
      addMesh(body,new THREE.PlaneGeometry(1.2,.6),new THREE.MeshStandardMaterial({map:leerTex,roughness:.7}),s*1.46,1.05,-.2,0,s*Math.PI/2);}
    addMesh(body,new THREE.CircleGeometry(.55,20),mat(0x0b0d12),0,1.96,-.2,-Math.PI/2);
    return{wheels:wheelSet(body,W4(1.15,.5,1.35),.5,.4,0x15171c,0xcfd5de),flameAt:[.9,-2.05],flameCol:0x9be15d,perAt:[0,1.35,-.2,.8]};
  },
  bobby(body){
    const red=paint(0xe31d1d,{roughness:.22,metalness:.12}),wht=mat(0xffffff,{roughness:.4}),blk=mat(0x111111);
    box(body,1.6,.55,2.9,red,0,.8,-.1);
    sides(s=>decal(body,decalTex('5','BOBBY-X','#ffffff','#ffd23f'),.95,.475,.8,.8,-.1,s));
    const nose=addMesh(body,new THREE.SphereGeometry(.8,20,14),red,0,.85,1.3);nose.scale.set(1,.62,.9);
    box(body,.9,.28,1.0,blk,0,1.2,-.7);box(body,.9,.5,.15,red,0,1.4,-1.25);
    addMesh(body,new THREE.CylinderGeometry(.07,.07,.75,8),wht,0,1.3,1.0,-.3);
    addMesh(body,new THREE.CylinderGeometry(.06,.06,1.1,8),wht,0,1.65,.9,0,0,Math.PI/2);
    for(const s of[-1,1])addMesh(body,new THREE.SphereGeometry(.13,10,8),new THREE.MeshBasicMaterial({color:0xfff2a0}),s*.45,.95,1.95);
    return{wheels:wheelSet(body,W4(.86,.45,1.15),.45,.36,0x111111,0xffffff),flameAt:[.8,-1.65],flameCol:0xff4a4a,perAt:[0,1.2,-.55,.88]};
  },
  feuerzeug(body){
    const plast=new THREE.MeshStandardMaterial({color:0xff6a00,transparent:true,opacity:.62,roughness:.15});
    const fuel=new THREE.MeshStandardMaterial({color:0xffc080,transparent:true,opacity:.5,roughness:.1});
    const metal=metalM(0xc9ced6,{roughness:.25});
    box(body,1.9,1.2,3.0,plast,0,1.0,-.5);
    sides(s=>decal(body,decalTex('13','ZAPP-GAS','#ffffff','#ff4a00'),1.3,.65,.96,1.0,-.5,s));box(body,1.6,.55,2.7,fuel,0,.72,-.5);box(body,1.95,1.25,1.0,metal,0,1.02,1.5);
    addMesh(body,new THREE.CylinderGeometry(.3,.3,.55,14),mat(0x555a62,{metalness:.8,roughness:.4}),0,1.8,1.25,0,0,Math.PI/2);
    box(body,.36,.18,.36,metal,0,1.73,1.8);
    const topFlame=new THREE.Group();topFlame.userData.nofit=true;topFlame.position.set(0,1.85,1.8);body.add(topFlame);
    const c1=new THREE.Mesh(new THREE.ConeGeometry(.24,1.1,12),new THREE.MeshBasicMaterial({color:0xff8a1a,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}));c1.position.y=.55;topFlame.add(c1);
    const c2=new THREE.Mesh(new THREE.ConeGeometry(.11,.55,10),new THREE.MeshBasicMaterial({color:0xfff2b0,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));c2.position.y=.3;topFlame.add(c2);
    return{wheels:wheelSet(body,W4(1.05,.45,1.25),.45,.36,0x15171c,0xcfd5de),flameAt:[.9,-2.05],flameCol:0xff9a1a,perAt:[0,1.58,-.9,.75],extra:{topFlame}};
  },
  goldkippe(body){return BUILD.kippe(body,true);},

  /* ---- Rollstuhl-Mobil: zwei große Hinterräder mit Greifreifen, zwei kleine Lenkrollen vorn, Sitz, Lehne ---- */
  rollstuhl(body){
    const frame=metalM(0xaab0b8,{roughness:.3}),cloth=mat(0x1d2a44,{roughness:.85,map:fabricTex('weave',3,3)}),dk=mat(0x15171c,{roughness:.7});
    addMesh(body,new THREE.CylinderGeometry(.07,.07,2.3,8),frame,0,.95,-.7,0,0,Math.PI/2); /* Hinterachse */
    box(body,1.5,.14,1.5,cloth,0,1.2,-.1); /* Sitz */
    box(body,1.5,.95,.12,cloth,0,1.75,-.95,-.12); /* Lehne */
    for(const s of[-1,1]){
      box(body,.1,.1,3.1,frame,s*.8,1.0,.45); /* Seitenrahmen */
      box(body,.1,1.0,.1,frame,s*.8,1.65,-.98); /* Lehnenholm */
      box(body,.1,.1,.7,frame,s*.8,2.18,-1.25); /* Schiebegriff */
      box(body,.08,.3,1.1,cloth,s*.82,1.45,-.1); /* Seitenteil */
      box(body,.1,.8,.1,frame,s*.8,.7,1.6,.12); /* Gabel zur Lenkrolle */
      box(body,.1,.1,.55,frame,s*.5,.6,2.0); /* Fußstütze, Träger */
    }
    box(body,1.2,.08,.55,dk,0,.55,2.05); /* Fußplatte */
    const wheels=wheelCustom(body,[
      {x:1.15,y:.95,z:-.7,r:.95,w:.12,ring:.035,tire:0x1a1a1a,rim:0xaab0b8},{x:-1.15,y:.95,z:-.7,r:.95,w:.12,ring:.035,tire:0x1a1a1a,rim:0xaab0b8},
      {x:.8,y:.32,z:1.6,r:.32,w:.16,front:true,rim:0xaab0b8},{x:-.8,y:.32,z:1.6,r:.32,w:.16,front:true,rim:0xaab0b8}],.58);
    return{wheels,flameAt:[.9,-1.75],flameCol:0xffb04a,perAt:[0,1.3,-.2,.78]};
  },

  /* ---- Laptop-Mobil: Laptop auf Rädern, hinten die Tastatur, vorn der leuchtende Bildschirm (zum Fahrer geneigt) ---- */
  laptop(body){
    const al=metalM(0xc3c8d0,{metalness:.7,roughness:.35}),kbm=mat(0xffffff,{roughness:.6,map:keyboardTex()}),key=mat(0x4a4e57,{roughness:.7});
    box(body,2.5,.2,3.3,al,0,1.0,.1);box(body,2.1,.04,1.5,kbm,0,1.12,-.35);
    box(body,.8,.03,.55,mat(0x9aa0a8,{roughness:.5}),0,1.12,.9);
    const hinge=new THREE.Group();hinge.position.set(0,1.1,1.5);hinge.rotation.x=-.2;body.add(hinge);
    const lid=metalM(0xb4bac4,{metalness:.7,roughness:.35});
    addMesh(hinge,new THREE.BoxGeometry(2.4,1.0,.09),lid,0,.5,0);
    const scr=new THREE.MeshBasicMaterial({map:desktopTex()}),win=new THREE.MeshBasicMaterial({color:0xe6f4ff}),bar=new THREE.MeshBasicMaterial({color:0x1b3a66});
    addMesh(hinge,new THREE.BoxGeometry(2.2,.84,.02),scr,0,.52,-.055);
    return{wheels:wheelSet(body,W4(1.2,.45,1.3),.45,.4,0x15171c,0x9aa0a8),flameAt:[.95,-1.95],flameCol:0x7fc8ff,perAt:[0,1.1,-.5,.78]};
  },

  /* ---- Billig-Uhr: große Digitaluhr, Display mit Ziffern, Armband-Stücke vorn und hinten ---- */
  uhr(body){
    const blk=mat(0x15171c,{roughness:.5}),strap=mat(0xffffff,{roughness:.85,map:strapTex()}),sil=metalM(0x9aa0a8,{roughness:.3});
    box(body,3.0,.9,2.8,blk,0,1.1,0);box(body,3.1,.1,2.9,sil,0,1.58,0);
    const disp=uhrTex?new THREE.MeshBasicMaterial({map:uhrTex}):new THREE.MeshBasicMaterial({color:0xb7d3a4});
    addMesh(body,new THREE.PlaneGeometry(2.3,1.9),disp,0,1.64,.55,-Math.PI/2,0,Math.PI);
    for(const s of[-1,1]){box(body,.28,.3,.4,sil,s*1.6,1.25,.55);box(body,.28,.3,.4,sil,s*1.6,1.25,-.55);}
    for(const [z,sg] of [[2.05,1],[-2.05,-1]]){
      box(body,2.3,.3,1.2,strap,0,1.0-.04,z,sg*.12);
      for(let i=0;i<3;i++)box(body,2.34,.06,.1,mat(0x2a2d33,{roughness:.8}),0,1.17-.04,z-.4+i*.4,sg*.12);}
    box(body,1.5,.22,.2,sil,0,.85,-2.65);
    return{wheels:wheelSet(body,W4(1.5,.5,1.45),.5,.45,0x15171c,0x9aa0a8),flameAt:[.95,-2.85],flameCol:0xb7ff9a,perAt:[0,1.62,-.8,.8]};
  },

  /* ---- Rrrrrakete: weiß-rote Rakete mit Bullaugen, Leitwerk und dauerhaft brennender Düsenflamme ---- */
  rakete(body){
    const wht=mat(0xffffff,{roughness:.28,metalness:.3,map:raketeTex(),envMap:getEnv(),envMapIntensity:.7}),red=paint(0xd9262c,{roughness:.28,metalness:.3}),dk=mat(0x262a33,{roughness:.6});
    addMesh(body,new THREE.CylinderGeometry(.9,.9,3.6,20),wht,0,1.25,-.1,Math.PI/2);
    addMesh(body,new THREE.ConeGeometry(.9,1.6,20),red,0,1.25,2.5,Math.PI/2);
    addMesh(body,new THREE.CylinderGeometry(.5,.65,.5,14),dk,0,1.25,-2.15,Math.PI/2);
    addMesh(body,new THREE.CylinderGeometry(.92,.92,.35,20),red,0,1.25,.3,Math.PI/2);
    addMesh(body,new THREE.CylinderGeometry(.92,.92,.35,20),red,0,1.25,-1.0,Math.PI/2);
    box(body,.9,.08,1.4,dk,0,2.14,-.4); /* Cockpit-Öffnung */
    const glas=new THREE.MeshStandardMaterial({color:0x8fd0ff,emissive:0x1d5a8a,roughness:.1});
    for(const s of[-1,1]){addMesh(body,new THREE.CylinderGeometry(.28,.28,.1,12),glas,s*.88,1.45,1.0,0,0,Math.PI/2);addMesh(body,new THREE.TorusGeometry(.28,.05,6,12),dk,s*.9,1.45,1.0,0,Math.PI/2,0);}
    for(const s of[-1,1])box(body,.8,.08,1.3,red,s*.95,1.25,-1.7);
    box(body,.08,.9,1.2,red,0,2.2,-1.7);
    const topFlame=new THREE.Group();topFlame.userData.nofit=true;topFlame.position.set(0,1.25,-2.4);topFlame.rotation.x=-Math.PI/2;body.add(topFlame);
    const c1=new THREE.Mesh(new THREE.ConeGeometry(.42,1.5,12),new THREE.MeshBasicMaterial({color:0xff8a1a,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}));c1.position.y=.75;topFlame.add(c1);
    const c2=new THREE.Mesh(new THREE.ConeGeometry(.2,.8,10),new THREE.MeshBasicMaterial({color:0xfff2b0,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));c2.position.y=.4;topFlame.add(c2);
    return{wheels:wheelSet(body,W4(1.2,.5,1.3),.5,.4,0x15171c,0xcfd5de),flameAt:[1.25,-2.7],flameCol:0xffa040,perAt:[0,1.95,-.35,.75],extra:{topFlame}};
  },

  /* ---- Ungarn-Auto: Auto in Rot, Weiß, Grün (drei Streifen übereinander wie die Flagge) ---- */
  ungarn(body){
    const red=paint(0xcd2a3e,{roughness:.3,metalness:.4}),wht=paint(0xf4f4f4,{roughness:.3,metalness:.4}),grn=paint(0x3a8a55,{roughness:.3,metalness:.4}),dm=mat(0x15171c,{roughness:.6});
    sides(s=>decal(body,decalTex('36','MAGYAR-OIL','#ffffff','#3a8a55'),1.1,.55,1.1,.88,.1,s));
    box(body,2.2,.3,4.1,grn,0,.58,0);box(body,2.2,.3,4.1,wht,0,.88,0);box(body,2.2,.3,4.1,red,0,1.18,0);
    box(body,2.0,.3,1.5,wht,0,1.1,1.3,.16);box(body,2.0,.5,1.1,red,0,1.35,-1.5);
    box(body,.12,.45,.2,dm,.7,1.7,-1.85);box(body,.12,.45,.2,dm,-.7,1.7,-1.85);box(body,2.45,.1,.65,grn,0,1.95,-1.95,-.12);
    box(body,1.9,.55,.06,new THREE.MeshStandardMaterial({color:0x9fd0ff,transparent:true,opacity:.35,roughness:.05}),0,1.5,.62,-.5);
    const hl=new THREE.MeshBasicMaterial({color:0xfff6d0}),tl=new THREE.MeshBasicMaterial({color:0xff2a2a});
    for(const s of[-1,1]){box(body,.45,.14,.05,hl,s*.68,.8,2.06);box(body,.45,.12,.05,tl,s*.68,.85,-2.06);}
    return{wheels:wheelSet(body,W4(1.15,.58,1.35),.58,.48,0x15171c,0xcfd5de),flameAt:[.75,-2.35],flameCol:0x6fe08a,perAt:[0,.95,-.3,1]};
  },

  /* ---- Breitbau: besonders breit und tief, riesige Reifen, Kotflügel-Verbreiterung, Heckflügel (wide: Optik breiter als die Hitbox) ---- */
  breitbau(body){
    const dk=paint(0x1b1d24,{roughness:.35,metalness:.5}),org=paint(0xff6a00,{roughness:.35,metalness:.3}),blk=mat(0x0d0f14,{roughness:.6}),cf=mat(0x888c96,{map:carbonTex(),roughness:.3,metalness:.4,envMap:getEnv(),envMapIntensity:.6});
    sides(s=>decal(body,decalTex('88','WIDE-BOOST','#ffffff','#ff6a00'),1.2,.5,1.5,.68,-.1,s));
    box(body,3.0,.5,4.1,dk,0,.68,0);box(body,3.1,.14,4.1,org,0,.46,0);
    box(body,2.6,.25,1.6,dk,0,.98,1.3,.1);box(body,.8,.2,.9,org,0,1.15,1.0);
    box(body,2.4,.5,1.1,dk,0,1.1,-1.5);box(body,.35,.03,4.1,org,0,.94,0);
    box(body,2.2,.5,.06,new THREE.MeshStandardMaterial({color:0x9fd0ff,transparent:true,opacity:.35,roughness:.05}),0,1.3,.55,-.5);
    for(const sx of[-1,1])for(const sz of[-1,1])box(body,.62,.16,1.6,org,sx*1.62,1.0,sz*1.3);
    for(const s of[-1,1])box(body,.12,.55,.2,blk,s*1.0,1.5,-1.85);
    box(body,3.2,.1,.7,cf,0,1.8,-1.95,-.1);
    const hl=new THREE.MeshBasicMaterial({color:0xfff6d0}),tl=new THREE.MeshBasicMaterial({color:0xff2a2a});
    for(const s of[-1,1]){box(body,.6,.14,.05,hl,s*.95,.8,2.06);box(body,.6,.12,.05,tl,s*.95,.85,-2.06);}
    return{wheels:wheelSet(body,W4(1.45,.72,1.3),.72,.8,0x15171c,0xcfd5de),flameAt:[.8,-2.35],flameCol:0xff8a1a,perAt:[0,.85,-.3,1.0],wide:1.3};
  },

  /* ---- Bürostuhl: Sternfuß mit fünf Rollen, Gasdruckfeder, Sitz, Lehne, Armlehnen ---- */
  buerostuhl(body){
    const chr=metalM(0x8d939c,{roughness:.28}),seat=mat(0x2f3440,{roughness:.85,map:fabricTex('mesh',4,4)}),acc=mat(0xd23b3b,{roughness:.7,map:fabricTex('weave',3,3)}),dk=mat(0x15171c,{roughness:.6});
    const pts=[];for(let i=0;i<5;i++){const a=i*Math.PI*2/5;pts.push([1.4*Math.sin(a),2.0*Math.cos(a)]);}
    for(const [x,z] of pts){const d=Math.hypot(x,z);addMesh(body,new THREE.BoxGeometry(.34,.2,d),chr,x/2,.8,z/2,0,Math.atan2(x,z),0);box(body,.14,.3,.14,dk,x,.58,z);}
    addMesh(body,new THREE.CylinderGeometry(.3,.3,.35,10),chr,0,.85,0);
    addMesh(body,new THREE.CylinderGeometry(.14,.14,.7,8),dk,0,1.2,0);
    box(body,2.0,.38,2.0,seat,0,1.55,0);box(body,1.6,.08,1.6,acc,0,1.76,0);
    box(body,1.8,.95,.28,seat,0,2.0,-.95,-.12);box(body,1.2,.3,.06,acc,0,1.85,-.78,-.12);
    for(const s of[-1,1]){box(body,.16,.1,1.1,dk,s*1.1,1.95,-.1);box(body,.12,.4,.12,chr,s*1.1,1.75,-.5);}
    return{wheels:wheelSet(body,pts.map(([x,z])=>[x,.38,z]),.38,.24,0x15171c,0xcfd5de),flameAt:[.9,-2.25],flameCol:0xff6a6a,perAt:[0,1.95,-.1,.78]};
  }
};
/* ---------- Passung an die Hitbox ----------
   Die Modelle sind oben in "Modell-Einheiten" gebaut (ca. 4,3 lang). buildModel misst die Karosserie samt Rädern
   (ohne Fahrer, Boost-Flamme, Feuerzeug-Flamme), skaliert sie gleichmäßig auf die Länge der Octane-Hitbox, setzt die
   Räderspur so, dass auch die Breite passt, und schiebt alles so, dass die Radunterkante auf der Fahrfläche steht
   (Ursprung = CARH darüber) und die Boxmitte auf der Hitbox-Mitte liegt. Fallback-Werte = Octane (RocketSim). */
const UU=C.UU||2.6/91.25;
export const HB=C.CAR_HB||{L:120.507*UU,W:86.6994*UU,H:38.6591*UU,offF:13.8757*UU,offU:20.755*UU};
export const CAR_Y=C.CAR_HB?C.CARH:17.0*UU;
const LEN_TOL=1.06,WID_TOL=.95;
function fitBox(root){root.updateMatrixWorld(true);const bb=new THREE.Box3(),t=new THREE.Box3();
  const walk=o=>{if(o.userData.nofit)return;if(o.isMesh){if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();t.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);bb.union(t);}for(const k of o.children)walk(k);};
  walk(root);return bb;}
/* Debug: Hitbox als Drahtgitter, per ?hitbox in der URL oder Taste F9 (standardmäßig aus) */
const hbBoxes=[];let hbOn=false;
try{hbOn=/[?&]hitbox/.test(location.search);}catch(e){}
function hbToggle(){hbOn=!hbOn;for(const h of hbBoxes)h.visible=hbOn;}
try{addEventListener('keydown',e=>{if(e.code==='F9'){e.preventDefault();hbToggle();}});}catch(e){}
function hitboxLines(){const h=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(HB.W,HB.H,HB.L)),new THREE.LineBasicMaterial({color:0x00ff66,depthTest:false}));
  h.position.set(0,HB.offU,HB.offF);h.renderOrder=20;h.visible=hbOn;hbBoxes.push(h);return h;}
export function buildModel(skin,driverId,orange=false){
  const root=new THREE.Group(),body=new THREE.Group(),shell=new THREE.Group();root.add(body);body.add(shell);
  /* Team Orange: das René-Mobil (und Bots) in orangem Lack, jeder andere Skin bleibt, nur die Boost-Flamme wird orange */
  const r=orange&&skin==='standard'?BUILD.standard(shell,0xff7a12,0xffffff,'99'):(BUILD[skin]||BUILD.standard)(shell);
  if(orange&&skin!=='standard')r.flameCol=0xff8a1a;
  /* 1) Länge bestimmt den Maßstab, 2) Räderspur zieht die Breite nach */
  let bb=fitBox(shell),sz=new THREE.Vector3();bb.getSize(sz);
  const s=HB.L*LEN_TOL/sz.z;
  const wide=r.wide||1,WT=HB.W*WID_TOL*wide; /* wide: Breitbau darf optisch breiter als die Hitbox sein */
  const dx=(WT/s-sz.x)/2;
  if(Math.abs(dx)>.01){for(const w of r.wheels)w.w.position.x+=Math.sign(w.w.position.x)*dx;bb=fitBox(shell);bb.getSize(sz);}
  const cx=(bb.min.x+bb.max.x)/2,cz=(bb.min.z+bb.max.z)/2;
  /* Reicht die Räderspur nicht (breite Seitentaschen): Hülle leicht in x strecken (nur Breite, Räder bleiben rund) */
  const sxr=Math.max(.9,Math.min(1.15,WT/(sz.x*s)));
  shell.scale.set(s*sxr,s,s);
  shell.position.set(-cx*s,-CAR_Y-bb.min.y*s,HB.offF-cz*s);
  /* Fahrer und Flamme sitzen neben der Hülle (damit visuals.js sie frei skalieren darf) und folgen ihrer Transformation */
  const at=(x,y,z)=>new THREE.Vector3(x,y,z).multiplyScalar(s).add(shell.position);
  const per=person(driverById(driverId).look);per.g.position.copy(at(r.perAt[0],r.perAt[1],r.perAt[2]));per.g.scale.multiplyScalar(r.perAt[3]*s*1.12);body.add(per.g);
  const flameRoot=new THREE.Group();flameRoot.position.copy(at(0,r.flameAt[0],r.flameAt[1]));flameRoot.scale.setScalar(s);body.add(flameRoot);
  const flame=new THREE.Group();flameRoot.add(flame);
  const f1=new THREE.Mesh(new THREE.ConeGeometry(.34,1.9,12),new THREE.MeshBasicMaterial({color:r.flameCol,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}));f1.rotation.x=-Math.PI/2;f1.position.z=-.95;flame.add(f1);
  const f2=new THREE.Mesh(new THREE.ConeGeometry(.17,1.1,10),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));f2.rotation.x=-Math.PI/2;f2.position.z=-.55;flame.add(f2);flame.visible=false;
  body.traverse(o=>{if(o.isMesh&&o.material.blending!==THREE.AdditiveBlending&&!o.material.transparent)o.castShadow=true;});
  root.add(hitboxLines());
  scene.add(root);
  return{root,body,shell,wheels:r.wheels,wheelR:r.wheels.r*s,scale:s,flame,per,flameCol:r.flameCol,wide,extra:r.extra||{},skin,driver:driverId};
}
export function makeTag(text,col){const t=cv(512,128,(g,w,h)=>{g.font='italic 900 66px "Exo 2", sans-serif';g.textAlign='center';g.textBaseline='middle';g.lineWidth=12;g.strokeStyle='rgba(0,0,0,.65)';g.strokeText(text,w/2,h/2);g.fillStyle=col;g.fillText(text,w/2,h/2);});
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthTest:false,transparent:true}));s.scale.set(5,1.25,1);s.renderOrder=10;scene.add(s);return s;}
/* Namensschilder pro Team; werden neu gebaut, wenn sich der Fahrer eines Autos ändert */
export const tags=[];
export function setTag(team,driverId){
  const d=driverById(driverId),old=tags[team];
  if(old){scene.remove(old);old.material.map.dispose();old.material.dispose();}
  tags[team]=makeTag(d.name,d.farbe);
}
export function buildTags(){setTag(0,rene.driver);setTag(1,julius.driver);}
/* Auto und Fahrer des Spielers setzen (baut nur neu, wenn sich etwas ändert) */
export function setLook(skin,driverId){
  const m=rene.model;
  if(rene.driver!==driverId){rene.driver=driverId;if(tags[0])setTag(0,driverId);}
  if(m&&m.skin===skin&&m.driver===driverId)return;
  if(m){scene.remove(m.root);m.root.traverse(o=>{if(o.geometry)o.geometry.dispose();});}
  rene.model=buildModel(skin,driverId,false);
}
