/* ---------- Sound ---------- */
let AC=null,master,boostGain,engOsc,engGain,noiseBuf,muted=false;
export function initAudio(){if(AC){if(AC.state==='suspended')AC.resume();return;}try{AC=new(window.AudioContext||window.webkitAudioContext)();master=AC.createGain();master.gain.value=.5;master.connect(AC.destination);
  noiseBuf=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const src=AC.createBufferSource();src.buffer=noiseBuf;src.loop=true;const bp=AC.createBiquadFilter();bp.type='bandpass';bp.frequency.value=900;bp.Q.value=.7;boostGain=AC.createGain();boostGain.gain.value=0;src.connect(bp).connect(boostGain).connect(master);src.start();
  engOsc=AC.createOscillator();engOsc.type='sawtooth';engOsc.frequency.value=50;const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=320;engGain=AC.createGain();engGain.gain.value=0;engOsc.connect(lp).connect(engGain).connect(master);engOsc.start();
}catch(e){AC=null;}}
function tone(f,dur,type='sine',vol=.2,f2){if(!AC||muted)return;const n=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,n);if(f2)o.frequency.exponentialRampToValueAtTime(f2,n+dur);g.gain.setValueAtTime(vol,n);g.gain.exponentialRampToValueAtTime(.001,n+dur);o.connect(g).connect(master);o.start();o.stop(n+dur);}
function noise(dur,vol,freq){if(!AC||muted)return;const n=AC.currentTime,s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();s.buffer=noiseBuf;f.type='lowpass';f.frequency.value=freq;g.gain.setValueAtTime(vol,n);g.gain.exponentialRampToValueAtTime(.001,n+dur);s.connect(f).connect(g).connect(master);s.start();s.stop(n+dur);}
export const sfx={hit:v=>{noise(.15,.12+.45*v,800);tone(120,.18,'sine',.1+.3*v,50);},jump:()=>tone(260,.14,'triangle',.08,430),pad:()=>tone(880,.08,'square',.04,1320),beep:f=>tone(f,.25,'square',.07),
  goal:()=>{[392,494,587,784].forEach((f,i)=>setTimeout(()=>tone(f,.9,'sawtooth',.06),i*90));noise(1.8,.25,1600);},demo:()=>{noise(.6,.5,420);tone(80,.5,'sawtooth',.2,30);},
  unlock:()=>{[523,659,784,1047].forEach((f,i)=>setTimeout(()=>tone(f,.4,'triangle',.08),i*110));}};
/* Taste M */
export function toggleMute(){muted=!muted;if(master)master.gain.value=muted?0:.5;}
/* Motor- und Boost-Ton pro Frame (play = Spiel läuft, c = Renes Auto) */
export function updateEngine(play,c){
  if(AC&&!muted){boostGain.gain.value+=((c.boosting&&play?.07:0)-boostGain.gain.value)*.2;engGain.gain.value=play?.022:0;engOsc.frequency.value=45+c.vel.length()*2;}
}
