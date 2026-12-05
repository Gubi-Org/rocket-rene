#!/usr/bin/env python3
"""Wandelt nexto-model.pt (TorchScript-Zip) ohne torch in js/nexto/nexto-weights.bin um.

Aufruf:  python -I tools/nexto/convert.py <nexto-model.pt> <ausgabe.bin>

Es wird nur zipfile + pickle aus der Standardbibliothek benutzt. Der Unpickler baut
die __torch__-Module als einfache Objekte nach und liest die Tensoren direkt aus den
Rohdateien (little endian float32). Es wird nichts aus dem Modell ausgeführt.

Dateiformat (alles little endian):
  4 Byte  Magic "NXW1"
  4 Byte  uint32 Länge L der JSON-Kopfzeile
  L Byte  JSON: {"tensors": {"name": {"shape": [...], "offset": N}}, "constants": {...}}
          offset = Byte-Offset der Daten ab dem Ende des Kopfes (auf 4 ausgerichtet)
  Rest    float32-Daten
"""
import collections
import json
import pickle
import struct
import sys
import zipfile


class Speicher:
    """Platzhalter für eine Tensor-Rohdatei im Zip."""
    def __init__(self, key, numel, typ):
        self.key = key
        self.numel = numel
        self.typ = typ


class Tensor:
    def __init__(self, storage, offset, size, stride):
        self.storage = storage
        self.offset = offset
        self.size = tuple(size)
        self.stride = tuple(stride)


class Objekt:
    """Stellvertreter für ein __torch__-Modul (Attribute landen in __dict__)."""
    def __init__(self, *a):
        pass

    def __setstate__(self, state):
        if isinstance(state, tuple):
            state = state[0]
        self.__dict__.update(state)


def _rebuild_tensor_v2(storage, offset, size, stride, *rest):
    return Tensor(storage, offset, size, stride)


class StorageTyp:
    def __init__(self, name):
        self.name = name


class Entpickler(pickle.Unpickler):
    def __init__(self, f, prefix):
        super().__init__(f)
        self.prefix = prefix

    def find_class(self, modul, name):
        if modul.startswith('__torch__'):
            return type(name, (Objekt,), {})
        if modul == 'torch._utils' and name == '_rebuild_tensor_v2':
            return _rebuild_tensor_v2
        if modul == 'torch' and name.endswith('Storage'):
            return StorageTyp(name)
        if modul == 'collections' and name == 'OrderedDict':
            return collections.OrderedDict
        raise pickle.UnpicklingError('unerwartet: %s.%s' % (modul, name))

    def persistent_load(self, pid):
        # ('storage', Typ, key, location, numel)
        assert pid[0] == 'storage', pid
        typ = pid[1]
        return Speicher(pid[2], pid[4], typ.name)


def lies_tensor(z, prefix, t, sub):
    n = 1
    for s in t.size:
        n *= s
    # Nur zusammenhängende Tensoren (Standard bei gespeicherten Gewichten)
    erwartet = []
    st = 1
    for s in reversed(t.size):
        erwartet.append(st)
        st *= s
    erwartet = tuple(reversed(erwartet))
    assert t.stride == erwartet or n <= 1, ('nicht zusammenhaengend', t.size, t.stride)
    roh = z.read('%s/%s/%s' % (prefix, sub, t.storage.key))
    fmt, gr = {'FloatStorage': ('f', 4), 'LongStorage': ('q', 8), 'DoubleStorage': ('d', 8)}[t.storage.typ]
    start = t.offset * gr
    werte = struct.unpack('<%d%s' % (n, fmt), roh[start:start + n * gr])
    return struct.pack('<%df' % n, *werte)  # immer als float32 ablegen


def sammle(obj, pfad, aus):
    if isinstance(obj, Tensor):
        aus.append((pfad, obj))
    elif isinstance(obj, Objekt):
        for k, v in obj.__dict__.items():
            if k in ('training', '_is_full_backward_hook'):
                continue
            sammle(v, pfad + [k], aus)
    elif isinstance(obj, (dict,)):
        for k, v in obj.items():
            sammle(v, pfad + [str(k)], aus)


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(1)
    quelle, ziel = sys.argv[1], sys.argv[2]
    z = zipfile.ZipFile(quelle)
    prefix = z.namelist()[0].split('/')[0]
    wurzel = Entpickler(__import__('io').BytesIO(z.read(prefix + '/data.pkl')), prefix).load()
    teile = []
    sammle(wurzel, [], teile)

    # Konstanten (Aktionstabelle c2 usw.)
    konst = Entpickler(__import__('io').BytesIO(z.read(prefix + '/constants.pkl')), prefix).load()
    konst_t = []
    sammle({str(i): v for i, v in enumerate(konst)}, [], konst_t) if isinstance(konst, tuple) else None

    kopf = {'tensors': {}, 'constants': {}}
    daten = bytearray()
    for pfad, t in teile:
        name = '.'.join(pfad)
        kopf['tensors'][name] = {'shape': list(t.size), 'offset': len(daten)}
        daten += lies_tensor(z, prefix, t, 'data')
    for pfad, t in konst_t:
        name = 'const.' + '.'.join(pfad)
        kopf['tensors'][name] = {'shape': list(t.size), 'offset': len(daten)}
        daten += lies_tensor(z, prefix, t, 'constants')
    # Skalare Konstanten (0: Kopfzahl, 1: Skalierung) stehen als int64/double in constants/0,1
    kopf['constants']['c0_int64'] = struct.unpack('<q', z.read(prefix + '/constants/0'))[0]
    kopf['constants']['c1_double'] = struct.unpack('<d', z.read(prefix + '/constants/1'))[0]

    js = json.dumps(kopf, separators=(',', ':')).encode('utf-8')
    while (8 + len(js)) % 4:
        js += b' '
    with open(ziel, 'wb') as f:
        f.write(b'NXW1')
        f.write(struct.pack('<I', len(js)))
        f.write(js)
        f.write(bytes(daten))
    print('Tensoren:', len(kopf['tensors']), 'Bytes:', 8 + len(js) + len(daten))
    for n, m in kopf['tensors'].items():
        print(' ', n, m['shape'])
    print(kopf['constants'])


if __name__ == '__main__':
    main()
