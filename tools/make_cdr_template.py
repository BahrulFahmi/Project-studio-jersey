# Builds client/src/engine/cdrTemplate.json from a CorelDRAW X7 file: document structure only,
# no artwork, text, pictures or author data. Usage: python tools/make_cdr_template.py file.cdr
import base64, json, struct, sys, zipfile
z = zipfile.ZipFile(sys.argv[1]); rd = z.read; b64 = lambda b: base64.b64encode(b).decode()
root = rd('content/root.dat'); names = rd('content/dataFileList.dat').decode().split(); S = [rd('content/data/' + n) for n in names]
def data(p, n):
    if n != 16: return root[p:p+n], None
    st, ln, off, _ = struct.unpack_from('<iIII', root, p)
    return (root[p+8:p+8+ln], -1) if st < 0 else (S[st][off:off+ln], st)
def tree(o, e):
    r = []
    while o + 8 <= e:
        c = root[o:o+4]; n = struct.unpack_from('<I', root, o+4)[0]; p = o + 8
        if c in (b'LIST', b'RIFF'): r.append([root[p:p+4].decode(), tree(p+4, p+n)])
        else: x, st = data(p, n); r.append([c.decode(), b64(x), st])
        o = p + n + (n & 1)
    return r
kid = lambda n, i: [k for k in n[1] if k[0] == i]
T = tree(0, len(root))[0]; doc = kid(T, 'doc ')[0]; clpt = kid(doc, 'clpt')[0]
page = kid(T, 'page')[1]; gobj = kid(page, 'gobj')[0]; layer = kid(gobj, 'layr')[3]; objs = kid(layer, 'obj '); grp = kid(layer, 'grp ')[0]
bmp = [k for k in kid(T, 'bmpt')[0][1]][1]; rec = base64.b64decode(bmp[1])
clipg = clpt[1][0]
def loda_type(o): return struct.unpack_from('<I', base64.b64decode(kid(kid(o, 'lgob')[0], 'loda')[0][1]), 16)[0]
proto = {'clipGroup': [clipg[0], [k for k in clipg[1] if k[0] not in ('obj ', 'grp ')]], 'clipObj': objs[-1], 'curve': kid(grp, 'grp ')[0][1][-1],
  'bitmap': [o for o in kid(grp, 'obj ') if loda_type(o) == 5][0], 'fild': kid(kid(doc, 'filt')[0], 'filc')[2], 'bmp': [bmp[0], b64(rec[:40+78]), bmp[2]]}
m = struct.unpack_from('<I', rec, 42)[0]; mo = 40 + m
proto['mask'] = b64(rec[mo:mo+struct.unpack_from('<I', rec, mo+10)[0]])
clpt[1] = []; kid(T, 'bmpt')[0][1] = []; layer[1] = [k for k in layer[1] if k[0] not in ('obj ', 'grp ')]
keep = ['mimetype', 'META-INF/container.xml', 'META-INF/links.xml', 'color/color.xml', 'color/profiles/rgb/srgb color space profile.icm', 'color/profiles/cmyk/uswebcoatedswop.icc', 'color/docPalette.xml', 'styles/document.cdss', 'font/fontTable.dat']
json.dump({'names': names, 'root': T, 'proto': proto, 'files': {n: b64(rd(n)) for n in keep if n in z.namelist()}, 'meta': ''}, open('client/src/engine/cdrTemplate.json', 'w'), separators=(',', ':'))
print('ok', [len(json.dumps(proto[k])) for k in proto])
