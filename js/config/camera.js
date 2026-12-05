/* Kamera-Einstellungen wie in Rocket League (Standardwerte der gängigen Pro-Einstellungen; offizielle Defaults gibt es nicht).
   CAM ist ein ganz normales Objekt: Einstellungsmenü und Speicherstand ändern es zur Laufzeit mit setCam({...}),
   camera.js liest die Werte jeden Frame neu. Distanzen stehen in uu (Rocket-League-Einheit) und werden hier mit UU in Spiel-Einheiten umgerechnet. */
import {UU} from './constants.js';
import {V} from '../util.js';

export const CAM_DEFAULT=Object.freeze({
  /* Sichtfeld in Grad, HORIZONTAL gemeint (wie in RL). Three.js braucht das vertikale: vfovFromHfov(). */
  fov:110,
  /* Abstand hinter dem Auto in uu (Auto-Ursprung -> Kamera, waagerecht entlang der Blickrichtung). Spiel-Einheiten = uu*UU. */
  distance:270,
  /* Höhe der Kamera über dem Auto-Ursprung in uu (entlang "oben" der Kamera, an Wänden also senkrecht zur Fläche). */
  height:100,
  /* Neigung der Blickrichtung in Grad; negativ = schaut nach unten. Wirkt auf die Auto-Cam (die Ball-Cam zielt auf den Ball). */
  angle:-3,
  /* Steifheit 0..1: 1 = starr am Auto (fester Abstand, direkte Mitnahme), 0 = locker (Kamera fällt mit Tempo bis ca. 110 uu zurück
     und folgt zeitverzögert). Umgerechnet: Nachlauf-Rate der Position = 5+20*Steifheit pro Sekunde, Zurückfallen = (1-Steifheit)*110 uu bei Höchsttempo. */
  stiffness:.45,
  /* Schwenkgeschwindigkeit (RL: 1..10) fürs manuelle Umsehen mit dem rechten Stick. Wirkt in js/camlook.js (lookRate). */
  swivel:4.7,
  /* Übergangstempo (RL „Transition Speed“, 1,0..2,0): wie schnell die Kamera beim Ball-Cam-Wechsel und beim Vorbeifahren am Ball im Bogen um das Auto schwenkt. */
  transition:1.2,
  /* Ball-Cam beim Start an (Taste wechselt zur Laufzeit G.ballCam). */
  ballCam:true,
  /* Nicht in RL: Sichtfeld-Erhöhung bei Supersonic (Grad). Standard 0 = aus. */
  superFovBoost:0,
  /* Kamera folgt der Wand: an = Kamera-Oben passt sich der Fläche an (Kamera dreht an Wand/Decke mit), aus (Standard) = Kamera-Oben bleibt Welt-oben. */
  followWall:false,
});
export const CAM={...CAM_DEFAULT};
export const setCam=part=>Object.assign(CAM,part);

/* Konstanten der Annäherung (nicht RL-Werte) */
export const CAM_DROP_BACK_UU=110;   // max. Zurückfallen bei Steifheit 0 und Höchsttempo (esports.net: > 100 uu)
export const CAM_TOP_SPEED=2300;     // uu/s, Bezug für das Zurückfallen
export const CAM_MAX_VFOV=100;       // Obergrenze vertikales FOV (Hochformat-Handy), sonst absurde Weitwinkel

/* Horizontales -> vertikales FOV (Grad). Im Hochformat (aspect<1) auf CAM_MAX_VFOV begrenzt. */
export function vfovFromHfov(hfov,aspect){
  const v=2*Math.atan(Math.tan(hfov*Math.PI/360)/Math.max(aspect,.1))*180/Math.PI;
  return Math.min(v,CAM_MAX_VFOV);
}

/* Soll-Position und Soll-Blickpunkt (Spiel-Einheiten).
   p = Auto-Ursprung, fw = Kamera-Vorwärts (waagerecht zur Fläche), up = Kamera-Oben, speed = Autotempo (Einheiten/s),
   ballPos = Ball (oder null für Auto-Cam). Ergebnis in want/look. */
const _d=V(),_dir=V(),_r=V();
export function camTarget(p,fw,up,speed,ballPos,want,look){
  const dist=(CAM.distance+(1-CAM.stiffness)*CAM_DROP_BACK_UU*Math.min(speed/(CAM_TOP_SPEED*UU),1))*UU,h=CAM.height*UU;
  if(ballPos){
    _d.subVectors(p,ballPos);_d.addScaledVector(up,-_d.dot(up));if(_d.length()<.01)_d.copy(fw).negate();_d.normalize();
    want.copy(p).addScaledVector(_d,dist).addScaledVector(up,h);
    look.copy(p).lerp(ballPos,.55).addScaledVector(up,h*.25);
  }else{
    const a=CAM.angle*Math.PI/180;
    want.copy(p).addScaledVector(fw,-dist).addScaledVector(up,h);
    _dir.copy(fw).multiplyScalar(Math.cos(a)).addScaledVector(up,Math.sin(a));
    look.copy(want).addScaledVector(_dir,CAM.distance*UU);
  }
}
/* Kamera ohne Mitdrehen: Blickrichtung des Autos waagerecht projiziert. Zeigt das Auto fast senkrecht (Wand hoch/runter, h < CAM_FLAT_MIN),
   ist die Projektion unzuverlässig: dann bleibt die letzte gültige Richtung (prev). Ergebnis in out (Länge 1, y = 0). */
export const CAM_FLAT_MIN=.3;
export function camFlatFwd(fw,prev,out){
  const h=Math.hypot(fw.x,fw.z);
  if(h>=CAM_FLAT_MIN)return out.set(fw.x/h,0,fw.z/h);
  const p=Math.hypot(prev.x,prev.z);
  return p>1e-6?out.set(prev.x/p,0,prev.z/p):out.set(0,0,1);
}
/* Folge-Raten (1/s) aus der Steifheit */
export const camPosRate=()=>5+20*CAM.stiffness;
export const camLookRate=()=>camPosRate()*1.25;

/* Übergangstempo 1..2 (begrenzt). Ball-Cam-Wechsel: Schwenk im Bogen, Dauer 0,35 s bei 1,0 und halb so lang bei 2,0. */
export const camTempo=()=>{const t=Number(CAM.transition);return Number.isFinite(t)?Math.min(2,Math.max(1,t)):CAM_DEFAULT.transition;};
export const CAM_TRANS_TIME=.35;
export const camTransDur=()=>CAM_TRANS_TIME/camTempo();
/* Rate (1/s) während des Wechsels für Winkel, Abstand, Höhe und Blickpunkt: nach der Dauer ist der Rest unter 0,1 % */
export const camTransRate=()=>7/camTransDur();
/* Ball-Cam im Fahren: Winkelrate des Herumschwenkens und Blickpunkt-Rate (Auto-Cam bleibt bei camPosRate/camLookRate) */
export const camBallAngRate=()=>camPosRate()*2*camTempo();
export const camBallLookRate=()=>camLookRate()*(1+.5*camTempo());
/* Kamera im Bogen um das Auto nachziehen. pos = aktuelle Kameraposition (wird verändert), p = Auto, want = Soll, up = Kamera-Oben.
   Abstand und Höhe zum Auto gleiten mit posRate, die Richtung (waagerecht um up) dreht mit angRate auf dem kürzesten Weg: kein Durchschwenken durchs Auto.
   Ist die Kamera oder das Ziel (fast) über dem Auto, bleibt es bei der geradlinigen Annäherung. */
const _r0=V(),_rw=V(),_h0=V(),_hw=V(),_c=V();
export function camFollow(pos,p,want,up,dt,posRate,angRate){
  const kp=1-Math.exp(-posRate*dt),ka=1-Math.exp(-angRate*dt);
  _r0.subVectors(pos,p);_rw.subVectors(want,p);
  const d0=_r0.dot(up),dw=_rw.dot(up);
  _h0.copy(_r0).addScaledVector(up,-d0);_hw.copy(_rw).addScaledVector(up,-dw);
  const l0=_h0.length(),lw=_hw.length();
  if(l0<1e-4||lw<1e-4){pos.lerp(want,kp);return pos;}
  _h0.divideScalar(l0);_hw.divideScalar(lw);
  _c.crossVectors(up,_h0);                                  // up x h0 = Drehrichtung
  const ang=Math.atan2(_hw.dot(_c),_hw.dot(_h0)),st=ang*ka;
  const l=l0+(lw-l0)*kp,d=d0+(dw-d0)*kp;
  pos.copy(p).addScaledVector(_h0,Math.cos(st)*l).addScaledVector(_c,Math.sin(st)*l).addScaledVector(up,d);
  return pos;
}
