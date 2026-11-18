/** Fixed pcbnew adapter: all geometry and identifiers arrive as JSON, never executable text. */
export const zoneBridgeScript = String.raw`
import json, sys, hashlib
from pathlib import Path
import pcbnew as k

def phase(label):
    print('Robot Studio native zones: '+label,file=sys.stderr,flush=True)

folder = Path(sys.argv[2]).resolve()
request = json.loads((folder / 'zones.json').read_text(encoding='utf-8'))
if k.GetBuildVersion() != '10.0.8':
    raise RuntimeError('Zone filling requires pcbnew 10.0.8')
phase('loading physical board')
board = k.LoadBoard(str(folder / 'robot.kicad_pcb'))
phase('loaded physical board')
if board is None:
    raise RuntimeError('The native board could not be loaded')
# The board's datum is the top left of its outline's box: a rectangle, or a shape of its own whose corners and round
# cutouts KiCad holds as lines and circles (brief 159, 161). Its lines reach every side of the box; a cutout lies inside.
edges = [d for d in board.GetDrawings() if d.GetLayer() == k.Edge_Cuts and d.GetShape() == k.SHAPE_T_SEGMENT]
if len(edges) < 3:
    raise RuntimeError('The board outline is missing')
points = [p for d in edges for p in [d.GetStart(), d.GetEnd()]]
origin = [min(p.x for p in points), min(p.y for p in points)]
size = [max(p.x for p in points)-origin[0], max(p.y for p in points)-origin[1]]
if any(abs(a-b) > 2000 for a, b in zip(size, request['sizeNm'])):
    raise RuntimeError('The native board dimensions changed')
layers = {'top':k.F_Cu, 'bottom':k.B_Cu, **{'inner'+str(i):getattr(k,'In'+str(i)+'_Cu') for i in range(1,9)}}

def xy(point):
    return [point.x, point.y]

def fingerprint():
    # Refilling may change native caches and zone geometry, never physical source copper.
    footprints = []
    for fp in board.GetFootprints():
        pads = sorted((p.GetNumber(), xy(p.GetPosition()), xy(p.GetSize()), xy(p.GetDrillSize()), int(p.GetShape()), int(p.GetAttribute()), p.GetOrientationDegrees(), list(p.GetLayerSet().Seq()), p.GetNetname()) for p in fp.Pads())
        footprints.append([fp.GetReference(), xy(fp.GetPosition()), fp.GetOrientationDegrees(), fp.GetLayer(), pads])
    tracks = []
    for t in board.GetTracks():
        width = t.GetWidth(k.F_Cu) if isinstance(t, k.PCB_VIA) else t.GetWidth()
        value = [int(t.Type()), xy(t.GetStart()), xy(t.GetEnd()), width, t.GetLayer(), t.GetNetname()]
        if isinstance(t, k.PCB_VIA): value += [t.GetDrillValue(), list(t.GetLayerSet().Seq())]
        if isinstance(t, k.PCB_ARC): value += [xy(t.GetMid())]
        tracks.append(value)
    return hashlib.sha256(json.dumps([sorted(footprints), sorted(tracks), sorted([xy(d.GetStart()),xy(d.GetEnd()),d.GetWidth()] for d in edges)],sort_keys=True).encode()).hexdigest()

def outline(zone, polygon):
    shape = zone.Outline()
    outer = shape.NewOutline()
    for p in polygon['outer']: shape.Append(round(p[0]*1e6)+origin[0],round(p[1]*1e6)+origin[1],outer)
    for ring in polygon['holes']:
        hole = shape.NewHole(outer)
        for p in ring: shape.Append(round(p[0]*1e6)+origin[0],round(p[1]*1e6)+origin[1],outer,hole)

if sys.argv[1] == 'prepare':
    phase('binding real nets')
    for zone in list(board.Zones()): board.Remove(zone)
    nets = board.GetNetsByName()
    names = {}
    for net in request['nets']:
        if net['name'] in names: raise RuntimeError('Native copper zones require unique net names')
        if net['name'] not in nets:
            code = max(board.GetNetsByNetcode().keys(),default=0)+1
            board.Add(k.NETINFO_ITEM(board, net['name'], code))
            nets = board.GetNetsByName()
        names[net['name']] = net['id']
    ids = {net['id']:nets[net['name']].GetNetCode() for net in request['nets']}
    mapping = {}
    phase('creating native copper zones')
    for entry in request['zones']:
        zone = k.ZONE(board)
        zone.SetLayer(layers[entry['layer']]); zone.SetNetCode(ids[entry['netId']])
        zone.SetZoneName(entry['name']); zone.SetAssignedPriority(entry['priority'])
        zone.SetLocalClearance(round(entry['clearance']*1e6)); zone.SetMinThickness(round(entry['minThickness']*1e6))
        zone.SetPadConnection({'thermal':k.ZONE_CONNECTION_THERMAL,'solid':k.ZONE_CONNECTION_FULL,'thermal-tht':k.ZONE_CONNECTION_THT_THERMAL,'none':k.ZONE_CONNECTION_NONE}[entry['connection']])
        if entry.get('smoothing'):
            zone.SetCornerSmoothingType(k.ZONE_SETTINGS.CORNER_SMOOTHING_CHAMFER if entry['smoothing']=='chamfer' else k.ZONE_SETTINGS.CORNER_SMOOTHING_FILLET)
            zone.SetCornerRadius(round(entry['smoothingRadius']*1e6))
        zone.SetThermalReliefGap(round(entry['thermalGap']*1e6)); zone.SetThermalReliefSpokeWidth(round(entry['thermalSpokeWidth']*1e6))
        zone.SetIslandRemovalMode({'always':k.ISLAND_REMOVAL_MODE_ALWAYS,'never':k.ISLAND_REMOVAL_MODE_NEVER,'area':k.ISLAND_REMOVAL_MODE_AREA}[entry['islandRemoval']])
        zone.SetMinIslandArea(round(entry['minIslandArea']*1e12)); zone.SetLocked(entry.get('locked',False))
        outline(zone,entry['polygon']); board.Add(zone)
        mapping[entry['id']] = zone.m_Uuid.AsString()
    phase('creating native keepouts')
    for entry in request['keepouts']:
        zone = k.ZONE(board); zone.SetIsRuleArea(True); zone.SetZoneName(entry['name'])
        mask = k.LSET()
        for layer in entry['layers']: mask.AddLayer(layers[layer])
        zone.SetLayerSet(mask); zone.SetLocked(entry.get('locked',False))
        zone.SetDoNotAllowTracks(entry['tracks']); zone.SetDoNotAllowVias(entry['vias'])
        zone.SetDoNotAllowPads(entry['pads']); zone.SetDoNotAllowZoneFills(entry['pours'])
        outline(zone,entry['polygon']); board.Add(zone)
    phase('binding stitching vias')
    for entry in request.get('stitchVias', []):
        x, y = round(entry['at'][0]*1e6)+origin[0], round(entry['at'][1]*1e6)+origin[1]
        found = [t for t in board.GetTracks() if t.Type() == k.PCB_VIA_T and abs(t.GetPosition().x-x) <= 1000 and abs(t.GetPosition().y-y) <= 1000 and t.GetNetCode() == ids[entry['netId']]]
        via = found[0] if found else k.PCB_VIA(board)
        if not found:
            via.SetPosition(k.VECTOR2I(x, y)); via.SetViaType(k.VIATYPE_THROUGH); via.SetLayerPair(k.F_Cu, k.B_Cu)
            via.SetWidth(round(entry['diameter']*1e6)); via.SetDrill(round(entry['drill']*1e6)); via.SetNetCode(ids[entry['netId']]); board.Add(via)
        via.SetIsFree(True)
    teardrops = request.get('teardrops')
    if teardrops:
        phase('enabling native teardrops')
        def teardrop(item):
            item.SetTeardropsEnabled(True); item.SetTeardropCurved(teardrops['curved'])
            item.SetTeardropBestLengthRatio(teardrops['lengthRatio']); item.SetTeardropMaxLength(round(teardrops['maxLength']*1e6))
            item.SetTeardropBestWidthRatio(teardrops['widthRatio']); item.SetTeardropMaxWidth(round(teardrops['maxWidth']*1e6))
            item.SetTeardropPreferZoneConnections(True); item.SetTeardropAllowSpanTwoTracks(True)
        for fp in board.GetFootprints():
            for pad in fp.Pads():
                if teardrops['pads'] and pad.GetAttribute() in (k.PAD_ATTRIB_PTH, k.PAD_ATTRIB_SMD): teardrop(pad)
        for track in board.GetTracks():
            if teardrops['vias'] and track.Type() == k.PCB_VIA_T and not track.GetIsFree(): teardrop(track)
    phase('checking physical source geometry')
    (folder/'zones-map.json').write_text(json.dumps({'mapping':mapping,'fingerprint':fingerprint(),'origin':origin}),encoding='utf-8')
    phase('saving prepared native board')
    if not k.SaveBoard(str(folder/'robot.kicad_pcb'),board): raise RuntimeError('Could not save the prepared native zones')
    phase('saved prepared native board')
elif sys.argv[1] in ('stitch', 'unstitch'):
    saved = json.loads((folder/'zones-map.json').read_text(encoding='utf-8'))
    if saved['fingerprint'] != fingerprint() or saved['origin'] != origin:
        raise RuntimeError('Native filling changed the physical source board')
    record = folder/'stitched.json'
    if sys.argv[1] == 'stitch':
        job = json.loads((folder/'stitch.json').read_text(encoding='utf-8'))
        phase('placing stitching vias on the native fill')
        code = board.GetNetsByName()[job['net']].GetNetCode()
        radius, keep = round(job['diameter']*5e5), round(job['clearance']*1e6)
        region = None
        for name in job['layers']:
            copper = k.SHAPE_POLY_SET()
            for zone in board.Zones():
                if zone.GetIsRuleArea() or zone.IsTeardropArea() or zone.GetNetCode() != code or not zone.IsOnLayer(layers[name]): continue
                filled = k.SHAPE_POLY_SET(zone.GetFilledPolysList(layers[name])); filled.Unfracture(); copper.BooleanAdd(filled)
            if region is None: region = copper
            else: region.BooleanIntersection(copper)
        region.Deflate(radius+round(job['margin']*1e6), k.CORNER_STRATEGY_ROUND_ALL_CORNERS, 5000)
        # A via keeps its clearance from every pad and via, and KiCad's hole-to-hole distance from every hole.
        h2h = board.GetDesignSettings().m_HoleToHoleMin
        drill = round(job['drill']*5e5)
        obstacles = [(p.GetPosition(), p.GetBoundingRadius()+radius+keep, (max(p.GetDrillSize().x,p.GetDrillSize().y)//2+drill+h2h) if p.HasHole() else 0) for fp in board.GetFootprints() for p in fp.Pads()]
        obstacles += [(t.GetPosition(), t.GetWidth(k.F_Cu)//2+radius+keep, t.GetDrillValue()//2+drill+h2h) for t in board.GetTracks() if t.Type() == k.PCB_VIA_T]
        # Nor under printed text (brief 168): the board's own and its components', on either side — a via under it makes it illegible.
        printed = []
        silk = (k.F_SilkS, k.B_SilkS)
        texts = [d for d in board.Drawings() if d.Type() == k.PCB_TEXT_T and d.GetLayer() in silk]
        for fp in board.GetFootprints():
            texts += [d for d in fp.GraphicalItems() if d.Type() == k.PCB_TEXT_T and d.GetLayer() in silk]
            texts += [f for f in (fp.Reference(),) if f.IsVisible() and f.GetLayer() in silk]
        for text in texts:
            box = text.GetBoundingBox(); box.Inflate(radius+200000); printed.append(box)
        pitch, step = round(job['pitch']*1e6), round(job['pitch']*1e6*(3**.5/2 if job['pattern'] == 'staggered' else 1))
        placed, row, y = [], 0, origin[1]+pitch//2
        while y < origin[1]+request['sizeNm'][1]:
            x = origin[0]+pitch//2+(pitch//2 if job['pattern'] == 'staggered' and row % 2 else 0)
            while x < origin[0]+request['sizeNm'][0]:
                at = k.VECTOR2I(origin[0]+round((x-origin[0])/1000)*1000, origin[1]+round((y-origin[1])/1000)*1000)
                if region.Contains(at) and all((at.x-p.x)**2+(at.y-p.y)**2 >= max(a,b)**2 for p,a,b in obstacles) and not any(box.Contains(at) for box in printed):
                    via = k.PCB_VIA(board); via.SetPosition(at); via.SetViaType(k.VIATYPE_THROUGH); via.SetLayerPair(k.F_Cu, k.B_Cu)
                    via.SetWidth(round(job['diameter']*1e6)); via.SetDrill(round(job['drill']*1e6)); via.SetNetCode(code); via.SetIsFree(True)
                    board.Add(via); placed.append(via)
                    if len(placed) > 5000: raise RuntimeError('Stitching would place more than 5000 vias; use a wider pitch')
                x += pitch
            y += step; row += 1
        kept = {v.m_Uuid.AsString():[(v.GetPosition().x-origin[0])/1e6,(v.GetPosition().y-origin[1])/1e6] for v in placed}
    else:
        phase('removing stitching vias KiCad rejected')
        kept = json.loads(record.read_text(encoding='utf-8'))
        drop = set(json.loads((folder/'unstitch.json').read_text(encoding='utf-8')))
        for t in list(board.GetTracks()):
            if t.m_Uuid.AsString() in drop and t.m_Uuid.AsString() in kept: board.Remove(t)
        kept = {key:value for key,value in kept.items() if key not in drop}
    record.write_text(json.dumps(kept),encoding='utf-8')
    saved['fingerprint'] = fingerprint()
    (folder/'zones-map.json').write_text(json.dumps(saved),encoding='utf-8')
    if not k.SaveBoard(str(folder/'robot.kicad_pcb'),board): raise RuntimeError('Could not save the stitched native board')
elif sys.argv[1] == 'extract':
    phase('extracting filled native contours')
    saved = json.loads((folder/'zones-map.json').read_text(encoding='utf-8'))
    if saved['fingerprint'] != fingerprint() or saved['origin'] != origin:
        raise RuntimeError('Native filling changed the physical source board')
    zones = {z.m_Uuid.AsString():z for z in board.Zones() if not z.GetIsRuleArea()}
    output = []
    vertices = 0
    def ring(chain):
        global vertices
        vertices += chain.PointCount()
        if vertices > 500000: raise RuntimeError('Native fill exceeds the supported vertex count')
        return [[(chain.CPoint(i).x-origin[0])/1e6,(chain.CPoint(i).y-origin[1])/1e6] for i in range(chain.PointCount())]
    for entry in request['zones']:
        zone = zones.get(saved['mapping'][entry['id']])
        if zone is None or zone.GetLayer() != layers[entry['layer']] or zone.GetNetname() != next(n['name'] for n in request['nets'] if n['id']==entry['netId']):
            raise RuntimeError('Native filling changed a zone identity, net or layer')
        shape = zone.GetFilledPolysList(layers[entry['layer']])
        shape.Unfracture()
        polygons = [{'outer':ring(shape.Outline(i)),'holes':[ring(shape.Hole(i,h)) for h in range(shape.HoleCount(i))]} for i in range(shape.OutlineCount())]
        output.append({'zoneId':entry['id'],'netId':entry['netId'],'layer':entry['layer'],'polygons':polygons})
    fill = {'source':request['source'],'engine':'kicad','version':'10.0.8','zones':output}
    if request.get('teardrops'):
        # KiCad made these zones itself (TEARDROP_MANAGER) before it filled: they are copper of their track's net.
        names = {layer:name for name,layer in layers.items()}
        nets = {n['name']:n['id'] for n in request['nets']}
        drops = {}
        for zone in board.Zones():
            if not zone.IsTeardropArea() or zone.GetLayer() not in names: continue
            if zone.GetNetname() not in nets: raise RuntimeError('A native teardrop belongs to an unknown net')
            shape = k.SHAPE_POLY_SET(zone.GetFilledPolysList(zone.GetLayer())); shape.Unfracture()
            drops.setdefault((nets[zone.GetNetname()], names[zone.GetLayer()]), []).extend({'outer':ring(shape.Outline(i)),'holes':[ring(shape.Hole(i,h)) for h in range(shape.HoleCount(i))]} for i in range(shape.OutlineCount()))
        fill['teardrops'] = [{'netId':net,'layer':layer,'polygons':polygons} for (net,layer),polygons in sorted(drops.items())]
    (folder/'filled-zones.json').write_text(json.dumps({'origin':[v/1e6 for v in origin],'fill':fill}),encoding='utf-8')
else:
    raise RuntimeError('Unknown native zone adapter operation')
`;
