#!/usr/bin/env python3
"""Unabhängiger Python-Nachbau von Nexto (nur Standardbibliothek) als Referenz für tests/nexto.test.mjs.

Aufruf:  python -I tools/nexto/referenz.py js/nexto/nexto-weights.bin
Liest die umgewandelten Gewichte, baut die Beobachtung nach nexto_obs.py (NextoObsBuilder) für ein festes
Spiel-Szenario in Rocket-League-Koordinaten (uu), rechnet das Netz wie nexto-model.pt (TorchScript-Quelltext
aus dem Zip) und gibt Beobachtung und Logits als JSON aus. Der Test baut dasselbe Szenario im Spiel nach.
"""
import json
import math
import struct
import sys

BOOST_LOCATIONS = [
    (0.0, -4240.0, 70.0), (-1792.0, -4184.0, 70.0), (1792.0, -4184.0, 70.0), (-3072.0, -4096.0, 73.0),
    (3072.0, -4096.0, 73.0), (-940.0, -3308.0, 70.0), (940.0, -3308.0, 70.0), (0.0, -2816.0, 70.0),
    (-3584.0, -2484.0, 70.0), (3584.0, -2484.0, 70.0), (-1788.0, -2300.0, 70.0), (1788.0, -2300.0, 70.0),
    (-2048.0, -1036.0, 70.0), (0.0, -1024.0, 70.0), (2048.0, -1036.0, 70.0), (-3584.0, 0.0, 73.0),
    (-1024.0, 0.0, 70.0), (1024.0, 0.0, 70.0), (3584.0, 0.0, 73.0), (-2048.0, 1036.0, 70.0),
    (0.0, 1024.0, 70.0), (2048.0, 1036.0, 70.0), (-1788.0, 2300.0, 70.0), (1788.0, 2300.0, 70.0),
    (-3584.0, 2484.0, 70.0), (3584.0, 2484.0, 70.0), (0.0, 2816.0, 70.0), (-940.0, 3310.0, 70.0),
    (940.0, 3308.0, 70.0), (-3072.0, 4096.0, 73.0), (3072.0, 4096.0, 73.0), (-1792.0, 4184.0, 70.0),
    (1792.0, 4184.0, 70.0), (0.0, 4240.0, 70.0)]


def lade(pfad):
    d = open(pfad, 'rb').read()
    assert d[:4] == b'NXW1'
    (hl,) = struct.unpack('<I', d[4:8])
    kopf = json.loads(d[8:8 + hl])
    basis = 8 + hl
    t = {}
    for n, m in kopf['tensors'].items():
        k = 1
        for s in m['shape']:
            k *= s
        t[n] = (m['shape'], list(struct.unpack('<%df' % k, d[basis + m['offset']:basis + m['offset'] + 4 * k])))
    return t


def lin(x, w, b):
    """x: Liste (I), w: ([O, I], flach), b: flach -> Liste (O)"""
    (O, I), wf = w[0], w[1]
    return [b[1][o] + sum(x[i] * wf[o * I + i] for i in range(I)) for o in range(O)]


def relu(x):
    return [v if v > 0 else 0.0 for v in x]


def ln(x, w, b):
    m = sum(x) / len(x)
    v = sum((a - m) ** 2 for a in x) / len(x)
    inv = 1.0 / math.sqrt(v + 1e-5)
    return [(a - m) * inv * w[1][i] + b[1][i] for i, a in enumerate(x)]


def tl(t, n):
    return t[n]


def forward(t, q, kv):
    P = 'net.earl.'
    def mlp(x, pre):
        x = relu(lin(x, t[pre + '0.weight'], t[pre + '0.bias']))
        return relu(lin(x, t[pre + '2.weight'], t[pre + '2.bias']))
    qe = mlp(q, P + 'query_preprocess.')
    kve = [mlp(r, P + 'key_value_preprocess.') for r in kv]
    for bi in (0, 1):
        b = P + 'blocks.%d.' % bi
        inw, inb = t[b + 'attention.in_proj_weight'], t[b + 'attention.in_proj_bias']
        def sl(a, b0, b1):
            (O, I) = inw[0]
            return ([b1 - b0, I], inw[1][b0 * I:b1 * I]), ('x', inb[1][b0:b1])
        wq, bq = sl(0, 0, 128)
        wk, bk = sl(0, 128, 256)
        wv, bv = sl(0, 256, 384)
        qn = ln(qe, t[b + 'norm1.weight'], t[b + 'norm1.bias'])
        kvn = [ln(r, t[b + 'norm2.weight'], t[b + 'norm2.bias']) for r in kve]
        Q = lin(qn, wq, bq)
        K = [lin(r, wk, bk) for r in kvn]
        Vv = [lin(r, wv, bv) for r in kvn]
        att = []
        for h in range(4):
            s = [sum(Q[h * 32 + i] * k[h * 32 + i] for i in range(32)) / math.sqrt(32) for k in K]
            mx = max(s)
            e = [math.exp(a - mx) for a in s]
            z = sum(e)
            for i in range(32):
                att.append(sum(e[j] / z * Vv[j][h * 32 + i] for j in range(len(K))))
        o = lin(att, t[b + 'attention.out_proj.weight'], t[b + 'attention.out_proj.bias'])
        qe = [a + c for a, c in zip(qe, o)]
        h1 = relu(lin(ln(qe, t[b + 'norm3.weight'], t[b + 'norm3.bias']), t[b + 'linear1.weight'], t[b + 'linear1.bias']))
        h2 = lin(h1, t[b + 'linear2.weight'], t[b + 'linear2.bias'])
        qe = [a + c for a, c in zip(qe, h2)]
    e = lin(relu(qe), t['net.output.emb_convertor.weight'], t['net.output.emb_convertor.bias'])
    tab = t['const.2'][1]
    logits = []
    for a in range(90):
        x = tab[a * 8:(a + 1) * 8]
        for i in (0, 2, 4):
            x = relu(lin(x, t['net.output.net.%d.weight' % i], t['net.output.net.%d.bias' % i]))
        logits.append(sum(p * c for p, c in zip(e, x)))
    return logits


# ---------- Beobachtung (nexto_obs.py) ----------
def baue_obs(spieler, ball, pads, team_ich, idx_ich, vor_aktion):
    """spieler: Liste von dict(team,pos,vel,fw,up,ang,boost,demo,ground,flip) in RL-Koordinaten (uu); self zuerst,
    dann Mitspieler, dann Gegner (wie bot.py); pads: 34 Werte 0/1 (Blau-Reihenfolge). Rückgabe q (32), kv (n x 24)."""
    inv = [1] * 5 + [-1, -1, 1] * 5 + [1] * 4
    norm = [1.0] * 5 + [2300.0] * 6 + [1.0] * 6 + [5.5] * 3 + [1.0] * 4
    zeilen = []
    for i, p in enumerate(spieler):
        z = [0.0] * 24
        z[0] = 1.0 if i == 0 else 0.0
        z[1] = 1.0 if p['team'] == team_ich else 0.0  # auch die eigene Zeile zählt als Mitspieler (wie im Original)
        z[2] = 1.0 if p['team'] != team_ich else 0.0
        z[5:8] = p['pos']; z[8:11] = p['vel']; z[11:14] = p['fw']; z[14:17] = p['up']; z[17:20] = p['ang']
        z[20] = p['boost']; z[21] = p['demo']; z[22] = p['ground']; z[23] = p['flip']
        zeilen.append(z)
    z = [0.0] * 24
    z[3] = 1.0
    z[5:8] = ball['pos']; z[8:11] = ball['vel']; z[17:20] = ball['ang']
    zeilen.append(z)
    for k, (x, y, h) in enumerate(BOOST_LOCATIONS):
        z = [0.0] * 24
        z[4] = 1.0
        z[5:8] = [x, y, h]
        z[20] = 0.12 + 0.88 * (1 if h > 72 else 0)
        z[21] = pads[k]
        zeilen.append(z)
    if team_ich == 1:  # Orange: spiegeln (Mitspieler/Gegner sind oben schon aus Sicht von Orange gesetzt)
        for z in zeilen:
            for j in range(24):
                z[j] *= inv[j]
    for z in zeilen:
        for j in range(24):
            z[j] /= norm[j]
    q = list(zeilen[0]) + list(vor_aktion)
    # relativ zum eigenen Auto
    fw = q[11:14]
    th = math.atan2(fw[0], fw[1])
    ct, st = math.cos(th), math.sin(th)
    for z in zeilen:
        for j in range(5, 8):
            z[j] -= q[j]
        for a in (5, 8, 11, 14, 17):
            xs, ys = z[a], z[a + 1]
            z[a] = ct * xs - st * ys
            z[a + 1] = st * xs + ct * ys
    return q, zeilen


def szenario():
    # 2 gegen 2, Blau = ich (idx 0), Orange spielt mit
    def car(team, pos, vel, yaw, pitch, roll, ang, boost, ground, flip, demo=0):
        cy, sy, cp, sp, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
        fw = [cp * cy, cp * sy, sp]
        up = [-cr * cy * sp - sr * sy, -cr * sy * sp + sr * cy, cp * cr]
        return dict(team=team, pos=pos, vel=vel, fw=fw, up=up, ang=ang, boost=boost, demo=demo, ground=ground, flip=flip)
    ich = car(0, [-800.0, -1500.0, 17.0], [300.0, 1100.0, 0.0], 1.2, 0.0, 0.0, [0.0, 0.0, 0.8], 0.55, 1.0, 1.0)
    mate = car(0, [1500.0, -3000.0, 17.0], [-100.0, 900.0, 0.0], 1.7, 0.0, 0.0, [0.0, 0.0, -0.4], 0.12, 1.0, 1.0)
    g1 = car(1, [600.0, 800.0, 400.0], [-500.0, -900.0, 300.0], -2.0, 0.4, 0.5, [1.0, -2.0, 0.3], 0.9, 0.0, 1.0)
    g2 = car(1, [2500.0, 3200.0, 17.0], [0.0, -1400.0, 0.0], -1.5, 0.0, 0.0, [0.0, 0.0, 0.0], 0.0, 1.0, 1.0, demo=1)
    ball = dict(pos=[-300.0, -200.0, 600.0], vel=[400.0, -800.0, 250.0], ang=[2.0, -1.0, 3.0])
    pads = [1 if (i * 7 % 5) else 0 for i in range(34)]
    vor = [1, -1, 0, -1, 0, 0, 1, 0]
    return [ich, mate, g1, g2], ball, pads, vor


def main():
    t = lade(sys.argv[1])
    sp, ball, pads, vor = szenario()
    q, kv = baue_obs(sp, ball, pads, 0, 0, vor)
    logits = forward(t, q, kv)
    # Orange-Sicht: Auto g1 (Index 2) als "ich"
    sp2 = [sp[2], sp[3], sp[0], sp[1]]
    q2, kv2 = baue_obs(sp2, ball, pads, 1, 0, vor)
    logits2 = forward(t, q2, kv2)
    print(json.dumps({'q': q, 'kv': kv, 'logits': logits, 'q2': q2, 'kv2': kv2, 'logits2': logits2}))


if __name__ == '__main__':
    main()
