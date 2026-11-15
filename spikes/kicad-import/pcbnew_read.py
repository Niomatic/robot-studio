# Candidate (c), for comparison only: KiCad's own SWIG Python (deprecated since KiCad 9) reads each board.
# It is KiCad, so it reads every board KiCad reads; what is measured is how long that takes, and how many
# footprints and pads it finds. Run with KiCad's bundled python.exe:  python.exe pcbnew_read.py <folder>
import json, os, sys, time
import pcbnew

path = sys.argv[1]  # a folder of boards, or one board
paths = [path] if os.path.isfile(path) else [os.path.join(path, n) for n in sorted(os.listdir(path))]
for file in paths:
    name = os.path.basename(file)
    if not name.endswith('.kicad_pcb'):
        continue
    start = time.perf_counter()
    try:
        board = pcbnew.LoadBoard(file)
        ms = round((time.perf_counter() - start) * 1000)
        footprints = list(board.GetFootprints())
        print(json.dumps({'name': name, 'readMs': ms, 'footprints': len(footprints), 'pads': sum(len(list(f.Pads())) for f in footprints),
                          'tracks': len(board.GetTracks()), 'zones': board.GetAreaCount()}), flush=True)
    except Exception as error:
        print(json.dumps({'name': name, 'error': str(error)[:200]}), flush=True)
