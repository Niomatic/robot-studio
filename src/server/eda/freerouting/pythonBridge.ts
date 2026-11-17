/** Fixed KiCad10.0.8 bridge. Project data is JSON, never executable Python or shell text. */
export const PYTHON_BRIDGE = String.raw`
import json
import sys
from pathlib import Path
import pcbnew

folder = Path(__file__).resolve().parent
board_file = folder / 'robot.kicad_pcb'
board = pcbnew.LoadBoard(str(board_file))
if pcbnew.GetBuildVersion() != '10.0.8':
    raise RuntimeError('Verified DSN/SES bridge requires KiCad10.0.8')
config = json.loads((folder / 'request.json').read_text(encoding='utf-8'))
origin = config['origin']
point = lambda p: [round(pcbnew.ToMM(p.x) - origin[0], 6), round(pcbnew.ToMM(p.y) - origin[1], 6)]
layer_ids = {'top':pcbnew.F_Cu,'bottom':pcbnew.B_Cu, **{'inner'+str(i):getattr(pcbnew,'In'+str(i)+'_Cu') for i in range(1,9)}}

def keepouts():
    result = []
    for zone in board.Zones():
        if not zone.GetIsRuleArea(): raise RuntimeError('A private routing template contains an unexpected copper pour')
        shape = zone.Outline()
        chain = lambda ring: [point(ring.CPoint(i)) for i in range(ring.PointCount())]
        result.append([zone.GetZoneName(),list(zone.GetLayerSet().Seq()),zone.GetDoNotAllowTracks(),zone.GetDoNotAllowVias(),zone.GetDoNotAllowPads(),zone.GetDoNotAllowZoneFills(),[[chain(shape.Outline(i)),[chain(shape.Hole(i,h)) for h in range(shape.HoleCount(i))]] for i in range(shape.OutlineCount())]])
    return sorted(result)

def pads():
    result = []
    for fp in board.GetFootprints():
        for pad in fp.Pads():
            result.append([fp.GetReference(), pad.GetNumber(), point(pad.GetPosition()),
                pad.GetNetname(), int(pad.GetShape()), [pcbnew.ToMM(pad.GetSize().x), pcbnew.ToMM(pad.GetSize().y)],
                pad.GetDrillSize().x, pad.GetDrillSize().y, pad.GetOrientationDegrees(), pad.m_Uuid.AsString()])
    # Several NPTH pads have a blank number; serialization may reorder those siblings.
    return sorted(result, key=lambda p: (p[0], p[1], p[-1]))

if sys.argv[1] == 'export':
    if len(list(board.GetTracks())):
        raise RuntimeError('Private routing template already contains copper')
    (folder / 'pads-before.json').write_text(json.dumps(pads()), encoding='utf-8')
    for entry in config.get('keepouts',[]):
        zone = pcbnew.ZONE(board);zone.SetIsRuleArea(True);zone.SetZoneName(entry['id'])
        mask = pcbnew.LSET()
        for layer in entry['layers']: mask.AddLayer(layer_ids[layer])
        zone.SetLayerSet(mask)
        zone.SetDoNotAllowTracks(entry['tracks']);zone.SetDoNotAllowVias(entry['vias']);zone.SetDoNotAllowPads(entry['pads']);zone.SetDoNotAllowZoneFills(entry['pours'])
        outline = zone.Outline();outer = outline.NewOutline()
        append = lambda p,hole=-1: outline.Append(pcbnew.FromMM(p[0]+origin[0]),pcbnew.FromMM(p[1]+origin[1]),outer,hole)
        for p in entry['polygon']['outer']: append(p)
        for ring in entry['polygon']['holes']:
            hole = outline.NewHole(outer)
            for p in ring: append(p,hole)
        board.Add(zone)
    (folder/'keepouts-before.json').write_text(json.dumps(keepouts()),encoding='utf-8')
    if not pcbnew.SaveBoard(str(board_file),board): raise RuntimeError('Could not preserve the native routing rule areas')
    # DSN has no pad-only restriction: fixed pad placement is checked by the final native DRC.
    for zone in list(board.Zones()):
        if not zone.GetDoNotAllowTracks() and not zone.GetDoNotAllowVias(): board.Remove(zone)
    if not pcbnew.ExportSpecctraDSN(board, str(folder / 'board.dsn')):
        raise RuntimeError('Native DSN export failed')
elif sys.argv[1] == 'import':
    if not pcbnew.ImportSpecctraSES(board, str(folder / 'routed.ses')):
        raise RuntimeError('Native SES import failed')
    board.BuildConnectivity()
    if pads() != json.loads((folder / 'pads-before.json').read_text(encoding='utf-8')):
        raise RuntimeError('SES import changed physical pad identities or geometry')
    if keepouts() != json.loads((folder/'keepouts-before.json').read_text(encoding='utf-8')):
        raise RuntimeError('SES import changed native keepout flags, layers or geometry')
    pcbnew.SaveBoard(str(board_file), board)
    layers = {'F.Cu': 'top', 'B.Cu': 'bottom'}
    layers.update({'In%d.Cu' % i: 'inner%d' % i for i in range(1, 9)})
    traces, vias = [], []
    for raw in board.GetTracks():
        track = pcbnew.Cast_to_PCB_TRACK(raw)
        if track.Type() == pcbnew.PCB_VIA_T:
            via = pcbnew.Cast_to_PCB_VIA(raw)
            if via.GetViaType() != pcbnew.VIATYPE_THROUGH:
                raise RuntimeError('Blind/buried vias are outside the canonical model')
            vias.append({'net': via.GetNetname(), 'at': point(via.GetPosition()),
                'drill': pcbnew.ToMM(via.GetDrillValue()), 'diameter': pcbnew.ToMM(via.GetWidth(pcbnew.F_Cu))})
        elif track.Type() == pcbnew.PCB_TRACE_T:
            traces.append({'net': track.GetNetname(), 'layer': layers[board.GetLayerName(track.GetLayer())],
                'width': pcbnew.ToMM(track.GetWidth()), 'points': [point(track.GetStart()), point(track.GetEnd())]})
        else:
            raise RuntimeError('Native route contains unsupported curved copper')
    (folder / 'routes.json').write_text(json.dumps({'traces': traces, 'vias': vias}), encoding='utf-8')
else:
    raise RuntimeError('Unknown fixed routing operation')
`;
