/* ---------- Verbindungstest (nur Browser) ----------
   Schritt 1: Verbindungsserver (PeerJS-Cloud) erreichbar? -> temporärer Peer, wartet auf 'open'.
   Schritt 2: WebRTC-Aufbau möglich? -> zwei lokale RTCPeerConnections mit unserer ICE-Konfiguration, ein DataChannel muss aufgehen;
              dabei werden die gesammelten ICE-Kandidaten gezählt: srflx = STUN erreichbar, relay = TURN erreichbar.
   Die Bewertung (Ampel/Text) steht als reine Funktion in lobby/logic.js (evaluateConnTest). */
import {NET} from '../config/net.js';
import {openPeer} from './peer.js';
import {candidateType} from '../lobby/logic.js';

const TIMEOUT=8000;

/* Schritt 1 */
export async function testServer(timeout=TIMEOUT){
  try{
    const {peer}=await openPeer(null,timeout/1000);
    try{peer.destroy();}catch(e){}
    return true;
  }catch(e){return false;}
}

/* Schritt 2: liefert {channel, srflx, relay} */
export function testWebRTC(timeout=TIMEOUT){
  const out={channel:false,srflx:false,relay:false};
  const RTC=typeof RTCPeerConnection==='function'?RTCPeerConnection:null;
  if(!RTC)return Promise.resolve(out);
  return new Promise(resolve=>{
    let pc1=null,pc2=null,dc=null,finished=false,grace=0,total=0,complete=0;
    const finish=()=>{
      if(finished)return;finished=true;clearTimeout(grace);clearTimeout(total);
      for(const c of [dc,pc1,pc2]){try{c&&c.close();}catch(e){}}
      resolve(out);
    };
    /* Fertig, sobald der Kanal offen ist und die Kandidatensuche durch ist; nach Kanal + erstem STUN/TURN-Kandidaten höchstens 2 s warten */
    const check=()=>{
      if(!out.channel)return;
      if(complete>=2||(out.srflx&&out.relay))return finish();
      if((out.srflx||out.relay)&&!grace)grace=setTimeout(finish,2000);
    };
    try{
      const cfg={iceServers:NET.iceServers};
      pc1=new RTC(cfg);pc2=new RTC(cfg);
      const onCand=to=>e=>{
        if(!e.candidate){complete++;check();return;}
        const t=candidateType(e.candidate.candidate);
        if(t==='srflx')out.srflx=true;else if(t==='relay')out.relay=true;
        try{to.addIceCandidate(e.candidate).catch(()=>{});}catch(x){}
        check();
      };
      pc1.onicecandidate=onCand(pc2);pc2.onicecandidate=onCand(pc1);
      dc=pc1.createDataChannel('test');
      dc.onopen=()=>{out.channel=true;check();};
      total=setTimeout(finish,timeout);
      (async()=>{
        const offer=await pc1.createOffer();await pc1.setLocalDescription(offer);
        await pc2.setRemoteDescription(offer);
        const answer=await pc2.createAnswer();await pc2.setLocalDescription(answer);
        await pc1.setRemoteDescription(answer);
      })().catch(finish);
    }catch(e){finish();}
  });
}

/* Ganzer Test: beide Schritte laufen gleichzeitig (höchstens ca. 8 s). Räumt alles auf. Wirft nie. */
export async function runConnTest(){
  const [server,rtc]=await Promise.all([testServer().catch(()=>false),testWebRTC().catch(()=>({}))]);
  return{server:!!server,channel:!!rtc.channel,srflx:!!rtc.srflx,relay:!!rtc.relay};
}
