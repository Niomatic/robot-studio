// KiCad's IPC-D-356 netlist of a board, read back: one record per pad on copper, with its net, its
// reference, its pin and where it lies. KiCad writes it in units of 0.0001 inch with Y pointing up.
const UNIT_MM = 0.00254;

export function ipcd356(text) {
  const alias = new Map();
  const pads = [];
  for (const line of text.split(/\r?\n/)) {
    const named = /^P  NNAME(\S+)\s+(.*?)\s*$/.exec(line);
    if (named) { alias.set(named[1], named[2]); continue; }
    if (!/^3[1-6]7/.test(line)) continue;
    const place = /X([+-]\d{6})Y([+-]\d{6})/.exec(line.slice(32));
    if (!place) continue;
    const drill = /^D(\d{4})/.exec(line.slice(32));
    const rawNet = line.slice(3, 17).trim();
    pads.push({
      record: line.slice(0, 3), net: alias.get(rawNet) ?? rawNet, ref: line.slice(20, 26).trim(), pin: line.slice(27, 31).trim(),
      x: Number(place[1]) * UNIT_MM, y: -Number(place[2]) * UNIT_MM, drill: drill ? Number(drill[1]) * UNIT_MM : 0,
    });
  }
  return pads;
}

/**
 * Every pad KiCad lists must be one of ours: same reference and pin (as truncated by the format), same
 * net, within half a unit of the format of where KiCad puts it. Returns what did not match.
 */
export function comparePads(ours, theirs) {
  const tolerance = UNIT_MM / 2 + 1e-6;
  const pool = new Map();
  for (const pad of ours) {
    const key = `${pad.ref.slice(0, 6)}\u0000${pad.number.slice(0, 4)}`;
    if (!pool.has(key)) pool.set(key, []);
    pool.get(key).push(pad);
  }
  const missing = [], misplaced = [], wrongNet = [];
  let matched = 0, worst = 0;
  theirs = theirs.filter((pad) => pad.ref !== 'VIA'); // vias are listed as well; pads only here
  for (const pad of theirs) {
    const candidates = pool.get(`${pad.ref}\u0000${pad.pin}`) ?? [];
    if (!candidates.length) { missing.push(pad); continue; }
    let best = -1, bestDistance = Infinity;
    candidates.forEach((c, i) => {
      const d = Math.hypot(c.x - pad.x, c.y - pad.y);
      if (d < bestDistance) { bestDistance = d; best = i; }
    });
    const [mine] = candidates.splice(best, 1);
    worst = Math.max(worst, Math.max(Math.abs(mine.x - pad.x), Math.abs(mine.y - pad.y)));
    if (Math.abs(mine.x - pad.x) > tolerance || Math.abs(mine.y - pad.y) > tolerance) misplaced.push({ ref: pad.ref, pin: pad.pin, theirs: [pad.x, pad.y], ours: [mine.x, mine.y] });
    else if (!sameNet(mine.net, pad.net)) wrongNet.push({ ref: pad.ref, pin: pad.pin, theirs: pad.net, ours: mine.net });
    else matched++;
  }
  return { kicad: theirs.length, matched, missing: missing.length, misplaced: misplaced.length, wrongNet: wrongNet.length, worstMm: worst, examples: [...missing, ...misplaced, ...wrongNet].slice(0, 4) };
}

/**
 * IPC-D-356 writes a net name in capitals and cut to 14 characters, a longer one whole through an
 * alias, and has no name for a pad on no net.
 */
function sameNet(ours, theirs) {
  if (ours === theirs) return true;
  if (theirs === 'N/C' || theirs === '') return ours === '' || ours.startsWith('unconnected-');
  // It also writes "?" for a character it does not allow (a space, for one).
  const a = ours.toUpperCase(), b = theirs.toUpperCase();
  const like = (x, y) => x.length === y.length && [...y].every((c, i) => c === '?' || c === x[i]);
  return like(a, b) || like(a.slice(0, 14), b.slice(0, 14));
}
