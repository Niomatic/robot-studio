import { Download, Loader, Ruler, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { xyCompensation, xyCompensationText, type SlicerPrinter, type SlicerSetup, type SlicerStatus, type SlicerVendor } from '@core/slicing';
import { compensation, type Machine } from '@core/workshop';
import { request, useApp } from '@/state/store';
import { LinkFields } from './LinkFields';
import { useSlicer } from './useSlicer';

interface Profiles {
  printers: SlicerPrinter[];
  printer?: string;
  prints: string[];
  filaments: string[];
  suggested: Record<string, string>;
}

const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(0)} MB`;
const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** The printer model of the slicer a machine most likely is, by its name: the longest model name the machine's own holds. */
function guess(machine: Machine, vendors: SlicerVendor[]): { vendor: string; model: string } | undefined {
  const own = squash(`${machine.model ?? ''} ${machine.name}`);
  let best: { vendor: string; model: string; length: number } | undefined;
  for (const v of vendors) {
    for (const m of v.models) {
      const name = squash(m.name);
      if (name.length > 4 && own.includes(name) && name.length > (best?.length ?? 0)) best = { vendor: v.id, model: m.id, length: name.length };
    }
  }
  return best;
}

/**
 * A printer's profiles in PrusaSlicer (brief 174): which maker, model and nozzle it is there, the print profile
 * every part starts from, and a filament profile for each of its materials — all asked of PrusaSlicer itself, so
 * only what goes together can be chosen. Without the slicer it offers to install it, saying what that downloads.
 */
export function SlicerForm({ machine }: { machine: Machine }) {
  const slicer = useSlicer();
  if (!slicer.known) return <p className="wk-slicer-wait">Looking for PrusaSlicer…</p>;
  if (!slicer.status.available) return <Install status={slicer.status} />;
  return <ProfileForm machine={machine} version={slicer.status.version ?? ''} managed={!!slicer.status.managed} />;
}

function Install({ status }: { status: SlicerStatus }) {
  const pkg = status.installable;
  return (
    <div className="wk-form">
      <div className="wk-slicer-install">
        <b>PrusaSlicer is not on this computer</b>
        <p>
          Robot Studio slices printed parts with PrusaSlicer: the exact solid of a part, turned onto the bed as the part says, with this printer's own profiles — and tells you how long the print takes and how much filament it uses.
        </p>
        {pkg ? (
          <>
            <p>
              Installing downloads <span className="mono">{pkg.file}</span> ({megabytes(pkg.sizeBytes)}) from {pkg.source} into Robot Studio's own tools folder. It is checked against a pinned SHA-256 before it is used. PrusaSlicer is licensed {pkg.licence}.
            </p>
            <button className="btn primary" disabled={status.installing} onClick={() => void request('slicer.install')}>
              {status.installing ? <Loader size={14} className="spin" /> : <Download size={14} />}
              {status.installing ? 'Installing — its progress is at the foot of the window' : `Install PrusaSlicer ${pkg.version}`}
            </button>
          </>
        ) : (
          <p>There is no pinned PrusaSlicer build for this computer: install PrusaSlicer yourself, and Robot Studio finds it where its installer puts it.</p>
        )}
        {status.lastFailure && (
          <p className="wk-slicer-bad">
            <TriangleAlert size={13} /> {status.lastFailure}
          </p>
        )}
      </div>
    </div>
  );
}

function ProfileForm({ machine, version, managed }: { machine: Machine; version: string; managed: boolean }) {
  const toast = useApp((s) => s.toast);
  const kept = machine.slicer;
  const [vendors, setVendors] = useState<SlicerVendor[] | null>(null);
  const [vendor, setVendor] = useState(kept?.vendor ?? '');
  const [model, setModel] = useState(kept?.model ?? '');
  const [variant, setVariant] = useState(kept?.variant ?? '');
  const [printer, setPrinter] = useState(kept?.printer ?? '');
  const [print, setPrint] = useState(kept?.print ?? '');
  const [filaments, setFilaments] = useState<Record<string, string>>(kept?.filaments ?? {});
  const [profiles, setProfiles] = useState<Profiles | null>(null);
  const [busy, setBusy] = useState(false);

  // What the printer is set up for, each once: a filament profile is chosen for every one of them.
  const materials = useMemo(() => {
    const seen = new Map<string, string>();
    for (const m of [...machine.materials, ...machine.calibrations.map((c) => c.material), ...Object.keys(kept?.filaments ?? {})]) if (!seen.has(m.toLowerCase())) seen.set(m.toLowerCase(), m);
    return [...seen.values()];
  }, [machine, kept]);

  useEffect(() => {
    void request<SlicerVendor[]>('slicer.vendors').then((list) => {
      if (!list) return;
      setVendors(list);
      // A machine without profiles yet: the model its name says, as a start the person confirms by saving.
      if (kept) return;
      const likely = guess(machine, list);
      if (!likely) return;
      setVendor(likely.vendor);
      setModel(likely.model);
      setVariant(list.find((v) => v.id === likely.vendor)?.models.find((m) => m.id === likely.model)?.variants.find((x) => x === String(machine.nozzle_mm ?? 0.4)) ?? '');
    });
    // Once for this machine.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const models = vendors?.find((v) => v.id === vendor)?.models ?? [];
  const variants = models.find((m) => m.id === model)?.variants ?? [];

  // The profiles of the model that is picked; an answer for an older pick is dropped.
  useEffect(() => {
    setProfiles(null);
    if (!vendor || !model || !variant) return;
    let stale = false;
    void request<Profiles>('slicer.profiles', { vendor, model, variant, ...(printer ? { printer } : {}), materials }).then((got) => {
      if (stale || !got) return;
      setProfiles(got);
      if (!got.printers.some((p) => p.name === printer)) setPrinter(got.printer ?? '');
      setPrint((now) => (got.prints.includes(now) ? now : (got.prints.find((p) => p.startsWith('0.20')) ?? got.prints[0] ?? '')));
      // A material without a profile yet takes the suggestion; one the person chose keeps it while it still exists.
      setFilaments((now) => Object.fromEntries(materials.flatMap((m) => [[m, got.filaments.includes(now[m]) ? now[m] : (got.suggested[m] ?? '')]])));
    });
    return () => {
      stale = true;
    };
    // The materials are read when the pick changes; a change of theirs alone asks again through `machine`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendor, model, variant, printer, machine.id]);

  const bed = profiles?.printers.find((p) => p.name === printer);
  const differs = bed?.bed_mm && (Math.abs(bed.bed_mm[0] - machine.size[0]) > 1 || Math.abs(bed.bed_mm[1] - machine.size[1]) > 1 || (bed.height_mm !== undefined && Math.abs(bed.height_mm - machine.size[2]) > 1));
  const chosen: SlicerSetup = { vendor, model, variant, printer, print, filaments: Object.fromEntries(Object.entries(filaments).filter(([, f]) => f)) };
  const ready = !!(vendor && model && variant && printer && print);
  const changed = JSON.stringify(chosen) !== JSON.stringify(kept ?? null);

  const save = async (slicer: SlicerSetup | null) => {
    setBusy(true);
    const saved = await request<Machine>('slicer.setup', { id: machine.id, slicer });
    setBusy(false);
    if (saved) toast('info', slicer ? `${machine.name} is sliced with "${slicer.printer}".` : `${machine.name} has no slicer profiles any more.`);
  };
  const stop = (e: React.KeyboardEvent) => e.stopPropagation();

  return (
    <div className="wk-form">
      <p className="wk-slicer-is">
        PrusaSlicer {version}
        {managed ? ' — installed by Robot Studio' : ''}. Profiles are PrusaSlicer's own: only those that go together are offered.
      </p>
      <div className="wk-field">
        <label>
          This printer in PrusaSlicer <i>maker, model and nozzle</i>
        </label>
        <div className="wk-slicer-pick">
          <select className="input" value={vendor} onChange={(e) => (setVendor(e.target.value), setModel(''), setVariant(''), setPrinter(''))} onKeyDown={stop}>
            <option value="">{vendors ? 'Maker…' : 'Reading the profiles…'}</option>
            {vendors?.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          <select className="input" value={model} disabled={!vendor} onChange={(e) => (setModel(e.target.value), setVariant(models.find((m) => m.id === e.target.value)?.variants.find((x) => x === String(machine.nozzle_mm ?? 0.4)) ?? ''), setPrinter(''))} onKeyDown={stop}>
            <option value="">Model…</option>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <select className="input" value={variant} disabled={!model} onChange={(e) => (setVariant(e.target.value), setPrinter(''))} onKeyDown={stop}>
            <option value="">Nozzle…</option>
            {variants.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <span className="wk-slicer-hint">Not in the list, or nothing chosen: its parts are sliced all the same, with a generic profile made from this machine's own numbers — its bed, height, nozzle and firmware. Its maker's profiles, where PrusaSlicer has them, are tuned to it.</span>
      </div>

      {vendor && model && variant && !profiles && <p className="wk-slicer-wait">Asking PrusaSlicer for its profiles…</p>}
      {profiles && (
        <>
          <div className="wk-field">
            <label>Printer profile</label>
            <select className="input" value={printer} onChange={(e) => setPrinter(e.target.value)} onKeyDown={stop}>
              {profiles.printers.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
            {bed?.bed_mm && (
              <span className={`wk-slicer-hint ${differs ? 'warn' : ''}`}>
                PrusaSlicer says its bed is {bed.bed_mm[0]} × {bed.bed_mm[1]} mm{bed.height_mm ? `, ${bed.height_mm} mm high` : ''}
                {differs ? ` — this machine is entered as ${machine.size.join(' × ')} mm. Parts are sliced for the profile's bed.` : ', as this machine is entered.'}
              </span>
            )}
          </div>
          <div className="wk-field">
            <label>
              Print profile <i>what every part starts from; its own layers, walls, infill and supports are laid over it</i>
            </label>
            <select className="input" value={print} onChange={(e) => setPrint(e.target.value)} onKeyDown={stop}>
              {profiles.prints.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div className="wk-field">
            <label>
              Filament profile for each material <i>type to search the {profiles.filaments.length} that go with this printer</i>
            </label>
            {!materials.length && <span className="wk-slicer-hint">This printer lists no material yet: add them under Machine, then choose a filament profile for each here.</span>}
            {materials.map((m) => {
              const known = !filaments[m] || profiles.filaments.includes(filaments[m]);
              return (
                <div key={m} className="wk-slicer-filament">
                  <span>{m}</span>
                  <input className={`input ${known ? '' : 'bad'}`} list={`wk-filaments-${machine.id}`} value={filaments[m] ?? ''} placeholder="No profile: parts of this material are not sliced" onChange={(e) => setFilaments({ ...filaments, [m]: e.target.value })} onKeyDown={stop} />
                </div>
              );
            })}
            <datalist id={`wk-filaments-${machine.id}`}>
              {profiles.filaments.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>
        </>
      )}

      {machine.calibrations.map((c) => (
        <div key={c.material} className="wk-cal-result" title="What this printer's calibration comes to in PrusaSlicer">
          <Ruler size={14} />
          <span>
            <b>{c.material}</b> — {xyCompensationText(xyCompensation(compensation(c)))}.
          </span>
        </div>
      ))}

      <div className="wk-actions">
        {kept && (
          <button className="btn ghost" disabled={busy} title="Parts are then no longer sliced for this printer" onClick={() => void save(null)}>
            <Trash2 size={13} /> Remove its profiles
          </button>
        )}
        <button className="btn primary" disabled={!ready || !changed || busy} onClick={() => void save(chosen)}>
          {busy ? 'Checking with PrusaSlicer…' : kept ? 'Save' : 'Slice with these profiles'}
        </button>
      </div>
      <LinkFields machine={machine} />
    </div>
  );
}
