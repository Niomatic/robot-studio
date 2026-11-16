# Writes scripts/library/fastener-standards.json: the tables of the standards themselves — the third
# reading the fastener library is held against (scripts/library/import-fastener-tables.mjs).
#
# Where a standard's PDF has a text layer it is read here, by `pdftotext` (poppler). Where it only
# exists as a scan — the Indian Standards that adopt the ISO text unchanged — its cells are entered
# below as they were read from the page images, by eye: change them only with the page in front of you.
#
# Usage: python scripts/library/read-fastener-standards.py <folder with the PDFs> [output json]
#
# The folder holds, under these names (each fetches with a plain download):
#   ISO-7089-2000.pdf  ISO-7092-2000.pdf  ISO-7093-1-2000.pdf  ISO-7380-1-2011.pdf  ISO-10642-2004.pdf
#   ISO-7040-1997.pdf  ISO-10511-2012.pdf      the ISO samples on cdn.standards.iteh.ai (addresses below)
#   seeger-2007.pdf                             https://energiazero.org/cartelle/meccanica/cuscinetti/catalogo%20seeger.pdf
#   mercateo-K43_726_EN.pdf                     https://static.mercateo.com/ff/e2d28082af85416a8a9b3a6f8a237259/pdf/K43_726_EN.pdf
#   maedler-K43_N79_EN.pdf                      https://smarthost.maedler.de/datenblaetter/K43_N79_EN.pdf
# The scans that were read by eye are at https://law.resource.org/pub/in/bis/S01/ (is.2269.2006.pdf,
# is.1364.2.2002.pdf, is.1364.3.2002.pdf, is.1364.4.2003.pdf, is.6094.1.2006.pdf, is.6094.2.2006.pdf,
# is.6094.4.2006.pdf, is.2393.2010.pdf, is.6689.2003.pdf) and need not be there.
import json, os, re, subprocess, sys

src = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fastener-standards.json')

def text(pdf, first, last, mode='-raw'):
    raw = subprocess.run(['pdftotext', mode, '-f', str(first), '-l', str(last), os.path.join(src, pdf), '-'], capture_output=True).stdout
    return raw.decode('latin-1', 'replace').splitlines()

def num(s):
    return float(s.replace(',', '.'))

def tidy(v):
    return int(v) if float(v).is_integer() else round(float(v), 4)

def numbers(line):
    return [num(x) for x in re.findall(r'\d+(?:[.,]\d+)?', line)]

families = {}

# ---- plain washers: "3 3,20 3,38 7,00 6,64 0,5 0,55 0,45" = size, d1 nom, d1 max, d2 nom, d2 min, h nom, h max, h min
for fid, pdf, title, url in [
    ('iso7089', 'ISO-7089-2000.pdf', 'ISO 7089:2000, Tables 1 and 2', 'https://cdn.standards.iteh.ai/samples/13666/bd926567c06846afbe5fef5c514ba406/ISO-7089-2000.pdf'),
    ('iso7092', 'ISO-7092-2000.pdf', 'ISO 7092:2000, Tables 1 and 2', 'https://cdn.standards.iteh.ai/samples/13674/95f610684c2649df8c45073e2ed6d085/ISO-7092-2000.pdf'),
    ('iso7093-1', 'ISO-7093-1-2000.pdf', 'ISO 7093-1:2000, Tables 1 and 2', 'https://cdn.standards.iteh.ai/samples/13677/a0dc4c7265a048bcb627747f4d7cadf2/ISO-7093-1-2000.pdf'),
]:
    rows = {}
    for line in text(pdf, 7, 7):
        m = re.match(r'^(\d+(?:,\d)?) (\d+,\d+) (\d+,\d+) (\d+,\d+) (\d+,\d+) (\d+(?:,\d+)?) (\d+(?:,\d+)?) (\d+(?:,\d+)?)$', line.strip())
        if m:
            v = [num(x) for x in m.groups()]
            assert v[1] < v[2] and v[4] < v[3] and v[7] < v[5] < v[6], line
            rows['M' + str(tidy(v[0]))] = [tidy(v[1]), tidy(v[3]), tidy(v[5]), tidy(v[6])]
    assert len(rows) >= 18, (fid, len(rows))
    families[fid] = {'source': title, 'url': url, 'page': 'printed page 3', 'read': 'text layer', 'columns': ['d1', 'd2', 'h', 'hmax'], 'rows': rows}

def columnar(lines, picks, sizes_at):
    """Rows of a table whose columns are thread sizes: `picks` are (pattern, name) in the order the lines come."""
    sizes, got, i = None, {}, 0
    for line in lines:
        s = line.strip()
        if sizes is None:
            if re.match(sizes_at, s):
                sizes = re.findall(r'M\d+(?:[.,]\d)?', s)
            continue
        if i < len(picks) and re.match(picks[i][0], s):
            vals = numbers(re.sub(picks[i][0], '', s, count=1))
            name = picks[i][1]
            if name:
                assert len(vals) == len(sizes), (name, s, len(vals), len(sizes))
                got[name] = vals
            i += 1
    assert i == len(picks), ('not all rows found', i, picks[i] if i < len(picks) else None)
    return [x.replace(',', '.') for x in sizes], got

def lengths(lines):
    out = []
    for line in lines:
        m = re.match(r'^(\d+) (\d+,\d+|\d+) (\d+,\d+|\d+)(?: |$)', line.strip())
        if m and num(m.group(2)) < num(m.group(1)) < num(m.group(3)) and num(m.group(3)) - num(m.group(2)) < 3:
            out.append(tidy(num(m.group(1))))
    return out

# ---- ISO 7380-1:2011
sizes, got = columnar(text('ISO-7380-1-2011.pdf', 7, 7), [
    (r'^Pa ', 'P'), (r'^bb ref\. ', 'b'), (r'^da max\. ', None), (r'^max\. ', 'dk'), (r'^min\. ', None), (r'^L ref\. ', 'dl'),
    (r'^max\. ', None), (r'^min\. ', None), (r'^w min\. ', None), (r'^ecd min\. ', None), (r'^max\. ', 'k'), (r'^min\. ', None),
    (r'^max\. ', None), (r'^min\. ', None), (r'^rs min\. ', None), (r'^rt min\. ', None), (r'^nom\. ', 's'), (r'^max\. ', None), (r'^min\. ', None), (r'^t min\. ', 't'),
], r'^Thread, d M3')
ls = lengths(text('ISO-7380-1-2011.pdf', 8, 8))
families['iso7380-1'] = {'source': 'ISO 7380-1:2011, Table 1', 'url': 'https://cdn.standards.iteh.ai/samples/53671/84df01c5fcce4a91896ac3b0c55ca128/ISO-7380-1-2011.pdf', 'page': 'printed pages 3 and 4', 'read': 'text layer; the length ranges from the page image', 'lengths': ls,
    'columns': ['dk', 'dl', 'k', 's', 't', 'b', 'lmin', 'lmax'],
    'rows': {size: [tidy(got['dk'][i]), tidy(got['dl'][i]), tidy(got['k'][i]), tidy(got['s'][i]), tidy(got['t'][i]), tidy(got['b'][i]), lmin, lmax] for i, (size, (lmin, lmax)) in enumerate(zip(sizes, [(6, 30), (6, 40), (8, 50), (10, 60), (12, 80), (16, 90), (20, 90), (25, 90)]))}}

# ---- ISO 10642:2004 (the size row is drawn, not text: its ten columns are M3 … M20 with (M14))
lines = text('ISO-10642-2004.pdf', 8, 9)
picks = [(r'^a ', 'P'), (r'^b ref\. ', 'b'), (r'^max\. ', None), (r'^theor\. max\. ', 'dk'), (r'^actual min\. ', None), (r'^max\. ', None), (r'^min\. ', None), (r'^c, d min\. ', None), (r'^max\. ', 'k'),
         (r'^e max\. ', None), (r'^min\. ', None), (r'^nom\. ', 's'), (r'^max\. ', None), (r'^min\. ', None), (r'^min\. ', 't')]
sizes, got = columnar(lines, picks, r'^Thread \( \) M3')
assert sizes == ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12', 'M14', 'M16', 'M20'], sizes
ranges = [(8, 30), (8, 40), (8, 50), (8, 60), (10, 80), (12, 100), (20, 100), (25, 100), (30, 100), (35, 100)]
families['iso10642'] = {'source': 'ISO 10642:2004, Table 1', 'url': 'https://cdn.standards.iteh.ai/samples/34454/32dec7e84d974361b85f744935ab2175/ISO-10642-2004.pdf', 'page': 'printed pages 4 and 5', 'read': 'text layer; the length ranges from the page image', 'lengths': lengths(lines),
    'columns': ['dk', 'k', 's', 't', 'b', 'lmin', 'lmax'],
    'rows': {size: [tidy(got['dk'][i]), tidy(got['k'][i]), tidy(got['s'][i]), tidy(got['t'][i]), tidy(got['b'][i]), ranges[i][0], ranges[i][1]] for i, size in enumerate(sizes)}}

# ---- prevailing-torque nuts
sizes, got = columnar(text('ISO-7040-1997.pdf', 4, 4), [(r'^P 2\) ', 'P'), (r'^h max\. ', 'h'), (r'^m3\) min\. ', 'm'), (r'^s max\. ', 's')], r'^Thread \(d\) M3')
families['iso7040'] = {'source': 'ISO 7040:1997, Table 1', 'url': 'https://cdn.standards.iteh.ai/samples/13600/03011b80b3a54617ae5176373a1f9f9d/ISO-7040-1997.pdf', 'page': 'printed page 2', 'read': 'text layer', 'columns': ['h', 's', 'm'],
    'rows': {size: [tidy(got['h'][i]), tidy(got['s'][i]), tidy(got['m'][i])] for i, size in enumerate(sizes)}}
lines = text('ISO-10511-2012.pdf', 6, 6)
sizes, got = columnar(lines, [(r'^Pb ', 'P'), (r'^max\. ', None), (r'^min\. ', None), (r'^dw min\. ', None), (r'^e min\. ', None), (r'^max\. ', 'h'), (r'^min\. ', None), (r'^m min\. ', 'm'), (r'^mw min\. ', None), (r'^max\. ', 's')], r'^M3 M4 M5')
families['iso10511'] = {'source': 'ISO 10511:2012, Table 1', 'url': 'https://cdn.standards.iteh.ai/samples/61369/9332a361b820448895a2594727485014/ISO-10511-2012.pdf', 'page': 'printed page 2', 'read': 'text layer', 'columns': ['h', 's', 'm'],
    'rows': {size: [tidy(got['h'][i]), tidy(got['s'][i]), tidy(got['m'][i])] for i, size in enumerate(sizes)}}

# ---- retaining rings: the ring from Seeger-Orbis ("A 20 20 1,20 ±0,06 18,5 +0,13 -0,42 4,0 2,6 2,0 1,30"), the groove from MÄDLER where it lists the size
def seeger(prefix, pages):
    """The ring rows of a page, and the groove rows of the page that faces it: the same sizes in the same order."""
    rows = {}
    for page in pages:
        ring, groove = [], []
        for line in text('seeger-2007.pdf', page, page):
            m = re.match(r'^%s ?(\d+) (\d+) (\d,\d+) \S+ (\d+(?:,\d+)?) \S+ \S+ (\d+,\d) (\d+,\d) (\d,\d) (\d+(?:,\d+)?)' % prefix, line.strip())
            if m and m.group(1) == m.group(2):
                ring.append((m.group(1), dict(zip(['s', 'd3', 'a', 'b', 'd5', 'W'], [tidy(num(x)) for x in m.groups()[2:]]))))
        for line in text('seeger-2007.pdf', page + 1, page + 1):
            # "2,8 –0,04 0,50 0,10 0,3 …" for a shaft, "8,4 + 0,09 0,90 0,20 0,6 …" for a bore: d2, its tolerance, m, t, n.
            m = re.match(r'^(\d+(?:,\d+)?) (?:\+ \d,\d+|\S+) (\d,\d+) (\d,\d+) (\d+,\d+) \d+(?:,\d+)? \d+(?:,\d+)? ', line.strip())
            if m:
                groove.append(dict(zip(['d2', 'm', 't', 'n'], [tidy(num(x)) for x in m.groups()])))
        assert len(ring) == len(groove) == 50, (prefix, page, len(ring), len(groove))
        for (key, r), g in zip(ring, groove):
            rows[key] = {**r, **g}
    return rows

def maedler(pdf):
    rows = {}
    for line in text(pdf, 1, 9, '-layout'):
        v = re.findall(r'\d+(?:,\d+)?', re.sub(r'^\s*\d{3} \d{3} \d{2}(\s+\d{3} \d{3} \d{2})?', '', line))
        if re.match(r'^\s*\d{3} \d{3} \d{2}', line) and len(v) == 10:
            d1, s, d3, a, b, d5, w, d2, m, n = [num(x) for x in v]
            rows[str(tidy(d1))] = {'s': tidy(s), 'd3': tidy(d3), 'a': tidy(a), 'b': tidy(b), 'd5': tidy(d5), 'd2': tidy(d2), 'm': tidy(m), 'n': tidy(n)}
    return rows

for fid, prefix, pages, pdf, std in [('din471', 'A', [24, 26], 'mercateo-K43_726_EN.pdf', 'DIN 471'), ('din472', 'J', [34, 36], 'maedler-K43_N79_EN.pdf', 'DIN 472')]:
    ring, second = seeger(prefix, pages), maedler(pdf)
    cols = ['s', 'd3', 'a', 'b', 'd5', 'W', 'd2', 'm', 't', 'n']
    # The second catalogue has ring and groove of a size on one line: it has to agree, which also proves the pairing of Seeger's facing pages.
    differ = ['%s %s: Seeger %s, MÄDLER %s' % (key, c, ring[key][c], g[c]) for key, g in second.items() for c in g if ring[key][c] != g[c]]
    assert not differ, differ
    sign = -1 if fid == 'din471' else 1
    for key, r in ring.items():
        assert r['s'] < r['m'] and (r['d2'] - float(key)) * sign > 0 and abs(abs(r['d2'] - float(key)) / 2 - r['t']) < 0.051, (fid, key, r)
    print(fid, 'Seeger rows', len(ring), 'agreeing with all', len(second), 'rows of MÄDLER')
    families[fid] = {'source': 'Seeger-Orbis catalogue, data charts "%s … / %s": the ring on one page, its groove on the facing one, in the same order; every cell MÄDLER catalogue 43 ("Retaining Rings %s", %d sizes, ring and groove on one line) lists agrees' % (prefix, std, std, len(second)),
        'url': 'https://energiazero.org/cartelle/meccanica/cuscinetti/catalogo%20seeger.pdf', 'page': 'printed pages %d to %d' % (pages[0] - 2, pages[1] - 1), 'read': 'text layer', 'columns': cols, 'rows': {key: [r[c] for c in cols] for key, r in ring.items()}}

# ---- from page images (scans of the Indian Standards that adopt the ISO text unchanged, and the ISO 4762:1997 sample)
BIS = 'https://law.resource.org/pub/in/bis/S01/'
T = ['M1.6', 'M2', 'M2.5', 'M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12', 'M14', 'M16', 'M20', 'M24']
families['iso4762'] = {'source': 'IS 2269:2006 (identical to ISO 4762:2004), Table 1; the nominal lengths and the length ranges also on the ISO 4762:1997 sample', 'url': BIS + 'is.2269.2006.pdf', 'page': 'printed pages 4 to 7', 'read': 'page image',
    'lengths': [2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200],
    'columns': ['dk', 'dkk', 'k', 's', 't', 'b', 'lmin', 'lmax'],
    'rows': dict(zip(T, [[None] * 6 + list(r) for r in [(2.5, 16), (3, 20), (4, 25), (5, 30), (6, 40), (8, 50), (10, 60), (12, 80), (16, 100), (20, 120), (25, 140), (25, 160), (30, 200), (40, 200)]]))}
for size, dims in {'M3': [5.5, 5.68, 3, 2.5, 1.3, 18], 'M5': [8.5, 8.72, 5, 4, 2.5, 22], 'M8': [13, 13.27, 8, 6, 4, 28], 'M12': [18, 18.27, 12, 10, 6, 36], 'M20': [30, 30.33, 20, 17, 10, 52], 'M24': [36, 36.39, 24, 19, 12, 60]}.items():
    families['iso4762']['rows'][size][:6] = dims

H = ['M1.6', 'M2', 'M2.5', 'M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12', 'M14', 'M16', 'M18', 'M20', 'M22', 'M24']
k4017 = {'M1.6': 1.1, 'M2': 1.4, 'M2.5': 1.7, 'M3': 2, 'M4': 2.8, 'M5': 3.5, 'M6': 4, 'M8': 5.3, 'M10': 6.4, 'M12': 7.5, 'M14': 8.8, 'M16': 10, 'M20': 12.5, 'M24': 15}
s4017 = {'M1.6': 3.2, 'M2': 4, 'M2.5': 5, 'M3': 5.5, 'M4': 7, 'M5': 8, 'M6': 10, 'M8': 13, 'M10': 16, 'M12': 18, 'M14': 21, 'M16': 24, 'M20': 30, 'M24': 36}
r4017 = [(2, 16), (4, 20), (5, 25), (6, 30), (8, 40), (10, 50), (12, 60), (16, 80), (20, 100), (25, 120), (30, 140), (30, 200), (35, 200), (40, 200), (45, 200), (50, 200)]
families['iso4017'] = {'source': 'IS 1364 (Part 2):2002 (identical to ISO 4017:1999), Tables 1 and 2', 'url': BIS + 'is.1364.2.2002.pdf', 'page': 'printed pages 4 to 7', 'read': 'page image',
    'lengths': [2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200],
    'columns': ['k', 's', 'lmin', 'lmax'], 'rows': {size: [k4017.get(size), s4017.get(size), r4017[i][0], r4017[i][1]] for i, size in enumerate(H)}}

S = ['M1.6', 'M2', 'M2.5', 'M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12', 'M16', 'M20', 'M24']
s_set = [0.7, 0.9, 1.3, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12]
t_set = [1.5, 1.7, 2, 2, 2.5, 3, 3.5, 5, 6, 8, 10, 12, 15]
r_set = [(2, 8), (2, 10), (2.5, 12), (3, 16), (4, 20), (5, 25), (6, 30), (8, 40), (10, 50), (12, 60), (16, 60), (20, 60), (25, 60)]
for fid, part, std in [('iso4026', '1', 'ISO 4026:2003'), ('iso4027', '2', 'ISO 4027:2003'), ('iso4029', '4', 'ISO 4029:2003')]:
    full = fid == 'iso4026'
    families[fid] = {'source': 'IS 6094 (Part %s):2006 (identical to %s), Table 1' % (part, std), 'url': BIS + 'is.6094.%s.2006.pdf' % part, 'page': 'printed page 3', 'read': 'page image',
        'lengths': [2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60],
        'columns': ['s', 't', 'lmin', 'lmax'],
        # The socket depth was read on the flat-point table only, and of the other two the socket from M3 to M10.
        'rows': {size: [s_set[i] if full or size in ('M3', 'M4', 'M5', 'M6', 'M8', 'M10') else None, t_set[i] if full else None, r_set[i][0], r_set[i][1]] for i, size in enumerate(S)}}

for fid, part, year, std, m in [('iso4032', '3', '2002', 'ISO 4032:1999', {'M2': 1.6, 'M3': 2.4, 'M4': 3.2, 'M5': 4.7, 'M6': 5.2, 'M8': 6.8, 'M10': 8.4, 'M12': 10.8, 'M16': 14.8, 'M20': 18, 'M24': 21.5}),
                                ('iso4035', '4', '2003', 'ISO 4035:1999', {'M2': 1.2, 'M3': 1.8, 'M4': 2.2, 'M5': 2.7, 'M6': 3.2, 'M8': 4, 'M10': 5, 'M12': 6, 'M16': 8, 'M20': 10, 'M24': 12})]:
    s = {'M2': 4, 'M3': 5.5, 'M4': 7, 'M5': 8, 'M6': 10, 'M8': 13, 'M10': 16, 'M12': 18, 'M16': 24, 'M20': 30, 'M24': 36}
    families[fid] = {'source': 'IS 1364 (Part %s):%s (identical to %s), Table 1' % (part, year, std), 'url': BIS + 'is.1364.%s.%s.pdf' % (part, year), 'page': 'printed page 3', 'read': 'page image', 'columns': ['m', 's'], 'rows': {size: [m[size], s[size]] for size in m}}

P = ['1', '1.5', '2', '2.5', '3', '4', '5', '6', '8', '10', '12', '16', '20']
c_pin = [0.2, 0.3, 0.35, 0.4, 0.5, 0.63, 0.8, 1.2, 1.6, 2, 2.5, 3, 3.5]
for fid, pdf, std, rng in [('iso2338', 'is.2393.2010.pdf', 'IS 2393:2010 (identical to ISO 2338:1997)', [(4, 10), (4, 16), (6, 20), (6, 24), (8, 30), (8, 40), (10, 50), (12, 60), (14, 80), (18, 95), (22, 140), (26, 180), (35, 200)]),
                           ('iso8734', 'is.6689.2003.pdf', 'IS 6689:2003 (identical to ISO 8734:1997)', [(3, 10), (4, 16), (5, 20), (6, 24), (8, 30), (10, 40), (12, 50), (14, 60), (18, 80), (22, 100), (26, 100), (40, 100), (50, 100)])]:
    families[fid] = {'source': std + ', Table 1', 'url': BIS + pdf, 'page': 'printed page 2', 'read': 'page image',
        **({'lengths': [2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 120, 140, 160, 180, 200]} if fid == 'iso2338' else {}), 'columns': ['c', 'lmin', 'lmax'], 'rows': {size: [c_pin[i], rng[i][0], rng[i][1]] for i, size in enumerate(P)}}

# ---- writing: a family as a card above its table, one row a line
def row(v):
    return '[' + ', '.join('null' if x is None else json.dumps(x) for x in v) + ']'
order = ['iso4762', 'iso7380-1', 'iso10642', 'iso4017', 'iso4026', 'iso4027', 'iso4029', 'iso4032', 'iso4035', 'iso7040', 'iso10511', 'iso7089', 'iso7092', 'iso7093-1', 'din471', 'din472', 'iso8734', 'iso2338']
assert set(order) == set(families), set(order) ^ set(families)
parts = []
for fid in order:
    f = families[fid]
    head = ''.join('      %s: %s,\n' % (json.dumps(k), row(v) if isinstance(v, list) else json.dumps(v, ensure_ascii=False)) for k, v in f.items() if k != 'rows')
    body = ',\n'.join('        %s: %s' % (json.dumps(k), row(v)) for k, v in f['rows'].items())
    parts.append('    %s: {\n%s      "rows": {\n%s\n      }\n    }' % (json.dumps(fid), head, body))
about = 'Written by scripts/library/read-fastener-standards.py: change that, not this. What the standards themselves say: the third reading of the fastener tables, beside the two open transcriptions the library is converted from (scripts/library/import-fastener-tables.mjs). A cell given here is the library\'s: where a transcription lacks it or differs, this is taken and the difference is reported in library/mechanical/fasteners/CROSSCHECK.md; the tests hold the library to every cell. \\"read\\" says how a table was read: \\"text layer\\" by script from the PDF named, \\"page image\\" by eye from its scanned page. null: not read. Millimetres; W in grams.'
open(out + '.tmp', 'w', encoding='utf-8', newline='\n').write('{\n  "about": "%s",\n  "families": {\n%s\n  }\n}\n' % (about, ',\n'.join(parts)))
os.replace(out + '.tmp', out)
json.load(open(out, encoding='utf-8'))
print('written', out, {k: len(v['rows']) for k, v in families.items()})
