/* Nexto: Rechenteil des Netzes in reinem JavaScript (Float32Array, keine Bibliothek).
   Nachbau von nexto-model.pt (TorchScript, Necto/Nexto, CC BY-NC-SA 4.0, siehe LICENSE in diesem Ordner):
     Anfrage q (32)   -> Linear 32->128, ReLU, Linear 128->128, ReLU
     Schlüssel/Werte kv (n x 24) -> Linear 24->128, ReLU, Linear 128->128, ReLU       (einmal, für beide Blöcke)
     2 x Perceiver-Block:  q += Attention(LN1(q), LN2(kv));   q += Linear2(ReLU(Linear1(LN3(q))))
         Attention: 4 Köpfe à 32, Skalierung 1/sqrt(32), kein Maskeneffekt (alle Einträge gültig); mit nur einer Anfrage werden K und V nicht je Eintrag berechnet
                    (Umformung, mathematisch gleich, rund 3x schneller)
     Ausgabe: e = Linear 128->32 (ReLU(q));  Logit[a] = e · Aktions-Einbettung[a]
         Aktions-Einbettung = ReLU(Lin(ReLU(Lin(ReLU(Lin(Aktionstabelle 90x8)))))) (hängt nicht von der Beobachtung ab, einmal berechnet)
   Gewichtsdatei: siehe tools/nexto/convert.py (Magic "NXW1", JSON-Kopf, float32). */

const D=128,HEADS=4,HD=32,FF=512,EMB=32,NACT=90,LN_EPS=1e-5;

/* Gewichtsdatei lesen: {tensors:{name:Float32Array}, shapes:{name:[..]}, constants:{..}} */
export function parseWeights(buf){
  const dv=new DataView(buf);
  const magic=String.fromCharCode(dv.getUint8(0),dv.getUint8(1),dv.getUint8(2),dv.getUint8(3));
  if(magic!=='NXW1')throw new Error('Nexto: unbekanntes Gewichtsformat');
  const hl=dv.getUint32(4,true);
  const head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,8,hl)));
  const base=8+hl,tensors={},shapes={};
  if(base%4)throw new Error('Nexto: Kopf nicht ausgerichtet');
  for(const [name,m] of Object.entries(head.tensors)){
    const n=m.shape.reduce((a,b)=>a*b,1);
    tensors[name]=new Float32Array(buf,base+m.offset,n);shapes[name]=m.shape;
  }
  return {tensors,shapes,constants:head.constants};
}

/* y[r][o] = b[o] + sum_i x[r][i]*W[o][i]   (W: [O][I] wie in PyTorch); optional ReLU. x, y dürfen nicht dasselbe Feld sein. */
function linear(x,rows,I,W,b,O,y,relu,wOff=0,bOff=0){
  const O4=O-(O%4);
  for(let r=0;r<rows;r++){
    const xo=r*I,yo=r*O;
    /* je 4 Ausgänge zugleich (spart Ladevorgänge von x und Schleifenaufwand) */
    for(let o=0;o<O4;o+=4){
      const w0=wOff+o*I,w1=w0+I,w2=w1+I,w3=w2+I;
      let s0=b[bOff+o],s1=b[bOff+o+1],s2=b[bOff+o+2],s3=b[bOff+o+3];
      for(let i=0;i<I;i++){
        const xi=x[xo+i];
        s0+=xi*W[w0+i];s1+=xi*W[w1+i];s2+=xi*W[w2+i];s3+=xi*W[w3+i];
      }
      if(relu){if(s0<0)s0=0;if(s1<0)s1=0;if(s2<0)s2=0;if(s3<0)s3=0;}
      y[yo+o]=s0;y[yo+o+1]=s1;y[yo+o+2]=s2;y[yo+o+3]=s3;
    }
    for(let o=O4;o<O;o++){
      const wo=wOff+o*I;let s=b[bOff+o];
      for(let i=0;i<I;i++)s+=x[xo+i]*W[wo+i];
      y[yo+o]=relu&&s<0?0:s;
    }
  }
}
function layerNorm(x,rows,w,b,y){
  for(let r=0;r<rows;r++){
    const o=r*D;let m=0;
    for(let i=0;i<D;i++)m+=x[o+i];
    m/=D;let v=0;
    for(let i=0;i<D;i++){const d=x[o+i]-m;v+=d*d;}
    const inv=1/Math.sqrt(v/D+LN_EPS);
    for(let i=0;i<D;i++)y[o+i]=(x[o+i]-m)*inv*w[i]+b[i];
  }
}

/* Netz aus den geparsten Gewichten bauen. Rückgabe: {forward(q,kv,n) -> Float32Array(90) (Logits, wiederverwendeter Puffer), actionEmb} */
export function makeNet(w){
  const T=w.tensors,P='net.earl.';
  const g=n=>{const t=T[n];if(!t)throw new Error('Nexto: Tensor fehlt: '+n);return t;};
  const qp=[g(P+'query_preprocess.0.weight'),g(P+'query_preprocess.0.bias'),g(P+'query_preprocess.2.weight'),g(P+'query_preprocess.2.bias')];
  const kp=[g(P+'key_value_preprocess.0.weight'),g(P+'key_value_preprocess.0.bias'),g(P+'key_value_preprocess.2.weight'),g(P+'key_value_preprocess.2.bias')];
  const blocks=[0,1].map(i=>{const b=P+'blocks.'+i+'.';return{
    inW:g(b+'attention.in_proj_weight'),inB:g(b+'attention.in_proj_bias'),outW:g(b+'attention.out_proj.weight'),outB:g(b+'attention.out_proj.bias'),
    l1W:g(b+'linear1.weight'),l1B:g(b+'linear1.bias'),l2W:g(b+'linear2.weight'),l2B:g(b+'linear2.bias'),
    n1W:g(b+'norm1.weight'),n1B:g(b+'norm1.bias'),n2W:g(b+'norm2.weight'),n2B:g(b+'norm2.bias'),n3W:g(b+'norm3.weight'),n3B:g(b+'norm3.bias')};});
  const eW=g('net.output.emb_convertor.weight'),eB=g('net.output.emb_convertor.bias');
  /* Aktions-Einbettung (90 x 32) aus der im Modell gespeicherten Aktionstabelle (const.2, 90 x 8) */
  const table=g('const.2'),h1=new Float32Array(NACT*EMB),h2=new Float32Array(NACT*EMB),actEmb=new Float32Array(NACT*EMB);
  linear(table,NACT,8,g('net.output.net.0.weight'),g('net.output.net.0.bias'),EMB,h1,true);
  linear(h1,NACT,EMB,g('net.output.net.2.weight'),g('net.output.net.2.bias'),EMB,h2,true);
  linear(h2,NACT,EMB,g('net.output.net.4.weight'),g('net.output.net.4.bias'),EMB,actEmb,true);
  const SCALE=1/Math.sqrt(HD);
  /* Arbeitspuffer (wachsen bei mehr Einträgen) */
  let cap=0,kvE,kvT,kvN,score;
  const U=new Float32Array(D),M=new Float32Array(D),qE=new Float32Array(D),qT=new Float32Array(D),qN=new Float32Array(D),Q=new Float32Array(D),att=new Float32Array(D),proj=new Float32Array(D),hid=new Float32Array(FF),tmp=new Float32Array(D),emb=new Float32Array(EMB),out=new Float32Array(NACT);
  const grow=n=>{if(n<=cap)return;cap=n+8;kvE=new Float32Array(cap*D);kvT=new Float32Array(cap*D);kvN=new Float32Array(cap*D);score=new Float64Array(cap);};
  function forward(q,kv,n){
    grow(n);
    /* Vorverarbeitung */
    linear(q,1,32,qp[0],qp[1],D,qT,true);linear(qT,1,D,qp[2],qp[3],D,qE,true);
    linear(kv,n,24,kp[0],kp[1],D,kvT,true);linear(kvT,n,D,kp[2],kp[3],D,kvE,true);
    for(const b of blocks){
      layerNorm(qE,1,b.n1W,b.n1B,qN);layerNorm(kvE,n,b.n2W,b.n2B,kvN);
      linear(qN,1,D,b.inW,b.inB,D,Q,false,0,0);
      /* Aufmerksamkeit mit nur einer Anfrage, ohne K und V für alle Einträge auszurechnen (mathematisch gleich):
           Punktzahl_j = (Q_h · (Wk_h n_j + bk_h)) / sqrt(32) = ((Wk_hᵀ Q_h) · n_j + Q_h · bk_h) / sqrt(32)
           Ausgabe_h  = Σ_j p_j (Wv_h n_j + bv_h) = Wv_h (Σ_j p_j n_j) + bv_h        (Σ p_j = 1) */
      for(let h=0;h<HEADS;h++){
        const ho=h*HD;
        for(let i=0;i<D;i++)U[i]=0;
        let cq=0;
        for(let d=0;d<HD;d++){
          const qd=Q[ho+d],wo=(D+ho+d)*D;cq+=qd*b.inB[D+ho+d];
          for(let i=0;i<D;i++)U[i]+=qd*b.inW[wo+i];
        }
        let mx=-Infinity;
        for(let j=0;j<n;j++){
          let sc=cq;const no=j*D;
          for(let i=0;i<D;i++)sc+=U[i]*kvN[no+i];
          sc*=SCALE;score[j]=sc;if(sc>mx)mx=sc;
        }
        let sum=0;
        for(let j=0;j<n;j++){const e=Math.exp(score[j]-mx);score[j]=e;sum+=e;}
        for(let i=0;i<D;i++)M[i]=0;
        for(let j=0;j<n;j++){
          const p=score[j]/sum,no=j*D;
          for(let i=0;i<D;i++)M[i]+=p*kvN[no+i];
        }
        for(let d=0;d<HD;d++){
          const wo=(2*D+ho+d)*D;let sv=b.inB[2*D+ho+d];
          for(let i=0;i<D;i++)sv+=b.inW[wo+i]*M[i];
          att[ho+d]=sv;
        }
      }
      linear(att,1,D,b.outW,b.outB,D,proj,false);
      for(let i=0;i<D;i++)qE[i]+=proj[i];
      layerNorm(qE,1,b.n3W,b.n3B,tmp);
      linear(tmp,1,D,b.l1W,b.l1B,FF,hid,true);
      linear(hid,1,FF,b.l2W,b.l2B,D,proj,false);
      for(let i=0;i<D;i++)qE[i]+=proj[i];
    }
    for(let i=0;i<D;i++)tmp[i]=qE[i]>0?qE[i]:0;
    linear(tmp,1,D,eW,eB,EMB,emb,false);
    for(let a=0;a<NACT;a++){let s=0;const ao=a*EMB;for(let i=0;i<EMB;i++)s+=emb[i]*actEmb[ao+i];out[a]=s;}
    return out;
  }
  return {forward,actionEmb:actEmb,table};
}
