import { Download, Loader, Plus, Puzzle, Ruler, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { offerOfSlicer, type AddonOffer, type AddonSummary } from '@core/addons';
import { NO_SLICER, PRUSASLICER, coreOf, matchModel, slicerName, slicerSpec, slicerSpecs, twoCompensation, twoCompensationText, xyCompensation, xyCompensationText, type SlicerCore, type SlicerPrinter, type SlicerSetup, type SlicerStatus, type SlicerVendor } from '@core/slicing';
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

/**
 * A printer's profiles in a slicer (brief 174): which slicer — PrusaSlicer, the app's own, or one an add-on brings
 * (brief 202) — and there which maker, model and nozzle it is, the print profile every part starts from, and a
 * filament profile for each of its materials — all read from the slicer itself, so only what goes together can be
 * chosen. A slicer whose program is not on this computer offers to be installed, saying what that downloads; one
 * that comes with an add-on that is not added offers the add-on.
 */
export function SlicerForm({ machine }: { machine: Machine }) {
  const slicer = useSlicer();
  const toast = useApp((s) => s.toast);
  // The slicers follow the add-ons: read again when they change.
  const addons = useApp((s) => s.addons);
  const specs = slicerSpecs();
  // The slicer this printer's profiles are of; without profiles, the first slicer that is there.
  const [core, setCore] = useState<SlicerCore>(() => (machine.slicer ? coreOf(machine.slicer) : PRUSASLICER.id));
  const [adding, setAdding] = useState<string | null>(null);
  const there = specs.filter((spec) => slicer.cores[spec.id]?.available).map((spec) => spec.id).join(',');
  useEffect(() => {
    if (machine.slicer) setCore(coreOf(machine.slicer));
    else if (slicer.known && !slicer.cores[core]?.available && there) setCore(there.split(',')[0]);
    // When the machine or what is installed changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machine.id, machine.slicer?.core, slicer.known, there]);
  if (!slicer.known) return <p className="wk-slicer-wait">Looking for the slicers…</p>;
  const spec = slicerSpec(core);
  const status = slicer.cores[core] ?? NO_SLICER;
  // The add-ons that would bring another slicer, offered and not added.
  const more = (addons?.offers ?? []).filter((offer) => offer.state === 'new' && offer.provides.slicers?.length);
  // The slicer this printer names, when its add-on is not added: what it is called is in the add-on's offer.
  const missing = spec ? undefined : (addons && offerOfSlicer(addons, core)?.provides.slicers?.find((s) => s.id === core)?.name) || core;
  const add = async (offer: AddonOffer) => {
    setAdding(offer.id);
    const done = await request<AddonSummary>('addons.install', { source: offer.source, id: offer.id });
    setAdding(null);
    if (done) {
      toast('info', `${done.name} is added. Its program is installed from this tab.`);
      const brought = done.provides.slicers?.[0]?.id;
      if (brought) setCore(brought);
    }
  };
  return (
    <div className="wk-form">
      <div className="wk-field">
        <div className="seg wk-slicer-core" role="radiogroup" aria-label="Slicer">
          {specs.map((s) => (
            <button key={s.id} role="radio" aria-checked={s.id === core} className={s.id === core ? 'on' : ''} title={s.what} onClick={() => setCore(s.id)}>
              {s.name}
              {coreOf(machine.slicer) === s.id && machine.slicer ? ' · in use' : ''}
            </button>
          ))}
          {!spec && (
            <button role="radio" aria-checked className="on" title="This printer's profiles are of a slicer that comes with an add-on, which is not added on this computer">
              {missing} · in use
            </button>
          )}
        </div>
        <span className="wk-slicer-hint">{spec ? spec.what : `This printer's profiles are ${missing}'s, a slicer that comes with an add-on which is not added on this computer: its parts are not sliced until it is.`}</span>
        {more.length > 0 && (
          <div className="wk-addons">
            <span className="wk-slicer-hint">
              <Puzzle size={12} /> A slicer for the printers these do not know comes as an add-on — added when you need it, not before:
            </span>
            {more.map((offer) => (
              <button key={offer.id} className={`btn sm ${offer.provides.slicers?.some((s) => s.id === core) ? 'primary' : ''}`} disabled={adding !== null} title={`${offer.description} Adding it makes ${Math.max(1, Math.round(offer.bytes / 1000))} kB of Robot Studio's own code part of the running app — nothing is downloaded; the slicer itself is installed after that, from this tab.`} onClick={() => void add(offer)}>
                {adding === offer.id ? <Loader size={13} className="spin" /> : <Plus size={13} />} Add {offer.name}
              </button>
            ))}
          </div>
        )}
      </div>
      {!spec ? null : status.available ? <ProfileForm key={`${machine.id}:${core}`} machine={machine} core={core} version={status.version ?? ''} managed={!!status.managed} /> : <Install core={core} status={status} />}
      <LinkFields machine={machine} />
    </div>
  );
}

function Install({ core, status }: { core: SlicerCore; status: SlicerStatus }) {
  const pkg = status.installable;
  const name = slicerName(core);
  return (
    <div className="wk-slicer-install">
      <b>{name} is not on this computer</b>
      <p>
        {core === PRUSASLICER.id
          ? 'Robot Studio slices printed parts with PrusaSlicer: the exact solid of a part, turned onto the bed as the part says, with this printer\'s own profiles — and tells you how long the print takes and how much filament it uses.'
          : `With ${name}, Robot Studio slices with that slicer's own profiles and start G-code. ${slicerSpec(core)?.what ?? ''}`}
      </p>
      {pkg ? (
        <>
          <p>
            Installing downloads <span className="mono">{pkg.file}</span> ({megabytes(pkg.sizeBytes)}) from {pkg.source} into Robot Studio's own tools folder. It is checked against a pinned SHA-256 before it is used. {name} is licensed {pkg.licence}.
          </p>
          <button className="btn primary" disabled={status.installing} onClick={() => void request('slicer.install', { core })}>
            {status.installing ? <Loader size={14} className="spin" /> : <Download size={14} />}
            {status.installing ? 'Installing — its progress is at the foot of the window' : `Install ${name} ${pkg.version}`}
          </button>
        </>
      ) : (
        <p>
          There is no pinned {name} build for this computer: install {name} yourself, and Robot Studio finds it where its installer puts it.
        </p>
      )}
      {status.lastFailure && (
        <p className="wk-slicer-bad">
          <TriangleAlert size={13} /> {status.lastFailure}
        </p>
      )}
    </div>
  );
}

function ProfileForm({ machine, core, version, managed }: { machine: Machine; core: SlicerCore; version: string; managed: boolean }) {
  const toast = useApp((s) => s.toast);
  const name = slicerName(core);
  const spec = slicerSpec(core);
  const others = slicerSpecs().filter((s) => s.id !== core).map((s) => s.name);
  // The profiles this printer has in this slicer; those of the other slicer are replaced by saving here.
  const kept = machine.slicer && coreOf(machine.slicer) === core ? machine.slicer : undefined;
  const other = machine.slicer && !kept ? slicerName(coreOf(machine.slicer)) : undefined;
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
    void request<SlicerVendor[]>('slicer.vendors', { core }).then((list) => {
      if (!list) return;
      setVendors(list);
      // A machine without profiles here yet: the model its name says, as a start the person confirms by saving.
      if (kept) return;
      const likely = matchModel(machine, list);
      if (!likely) return;
      setVendor(likely.vendor);
      setModel(likely.model);
      setVariant(likely.variant);
    });
    // Once for this machine and slicer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const models = vendors?.find((v) => v.id === vendor)?.models ?? [];
  const variants = models.find((m) => m.id === model)?.variants ?? [];

  // The profiles of the model that is picked; an answer for an older pick is dropped.
  useEffect(() => {
    setProfiles(null);
    if (!vendor || !model || !variant) return;
    let stale = false;
    void request<Profiles>('slicer.profiles', { core, vendor, model, variant, ...(printer ? { printer } : {}), materials }).then((got) => {
      if (stale || !got) return;
      setProfiles(got);
      if (!got.printers.some((p) => p.name === printer)) setPrinter(got.printer ?? '');
      setPrint((now) => (got.prints.includes(now) ? now : (got.prints.find((p) => /^0\.20 ?mm standard/i.test(p)) ?? got.prints.find((p) => p.startsWith('0.20')) ?? got.prints[0] ?? '')));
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
  const chosen: SlicerSetup = { ...(core !== PRUSASLICER.id ? { core } : {}), vendor, model, variant, printer, print, filaments: Object.fromEntries(Object.entries(filaments).filter(([, f]) => f)) };
  const ready = !!(vendor && model && variant && printer && print);
  // What the studio chose by itself is the person's own once they save it.
  const changed = JSON.stringify(chosen) !== JSON.stringify(kept ? { ...kept, auto: undefined } : null);

  const save = async (slicer: SlicerSetup | null) => {
    setBusy(true);
    const saved = await request<Machine>('slicer.setup', { id: machine.id, slicer });
    setBusy(false);
    if (saved) toast('info', slicer ? `${machine.name} is sliced with ${name}: "${slicer.printer}".` : `${machine.name} has no slicer profiles any more.`);
  };
  const stop = (e: React.KeyboardEvent) => e.stopPropagation();

  return (
    <>
      <p className="wk-slicer-is">
        {name} {version}
        {managed ? ' — installed by Robot Studio' : ''}. Profiles are {name}'s own: only those that go together are offered.
        {kept?.auto ? ' These were found by the studio from the printer\'s name and its bed: change them if they are not right.' : ''}
        {other ? ` This printer is sliced with ${other} now: saving profiles here changes that.` : ''}
      </p>
      <div className="wk-field">
        <label>
          This printer in {name} <i>maker, model and nozzle</i>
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
        <span className="wk-slicer-hint">
          {core === PRUSASLICER.id
            ? `Not in the list, or nothing chosen: its parts are sliced all the same, with a generic profile made from this machine's own numbers — its bed, height, nozzle and firmware.${others.length ? ` ${others.join(' and ')} may have a printer that is missing here.` : ''}`
            : 'Not in the list: its parts are sliced by PrusaSlicer with a generic profile made from this machine\'s own numbers — its bed, height, nozzle and firmware.'}
        </span>
      </div>

      {vendor && model && variant && !profiles && <p className="wk-slicer-wait">Reading {name}'s profiles…</p>}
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
                {name} says its bed is {bed.bed_mm[0]} × {bed.bed_mm[1]} mm{bed.height_mm ? `, ${bed.height_mm} mm high` : ''}
                {differs ? ` — this machine is entered as ${machine.size.join(' × ')} mm. Parts are sliced for the profile's bed.` : ', as this machine is entered.'}
              </span>
            )}
          </div>
          {!!spec?.plates?.length && (
            <div className="wk-field">
              <label>
                Bed plate on this printer <i>the bed is heated, and the first layer set, for the plate a part is sliced for</i>
              </label>
              <select className="input" value={machine.plate ?? ''} title={spec.plates.find((p) => p.name === machine.plate)?.is} onChange={(e) => void request('workshop.setMachine', { id: machine.id, plate: e.target.value || null })} onKeyDown={stop}>
                <option value="">Not said — the profile's own, else the first the filament is printed on</option>
                {spec.plates.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name} — {p.is}
                  </option>
                ))}
                {machine.plate && !spec.plates.some((p) => p.name === machine.plate) && <option value={machine.plate}>{machine.plate} — not a plate {name} names</option>}
              </select>
              <span className="wk-slicer-hint">{machine.plate ? `Parts are sliced for the ${machine.plate} and no other: a filament that is not printed on it is refused, and says so.` : 'Each sliced part says which plate its file is for. Say the plate that is on the printer and every part is sliced for that one.'}</span>
            </div>
          )}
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
        <div key={c.material} className="wk-cal-result" title={`What this printer's calibration comes to in ${name}`}>
          <Ruler size={14} />
          <span>
            <b>{c.material}</b> — {spec?.compensation === 'two' ? twoCompensationText(twoCompensation(compensation(c)), name) : xyCompensationText(xyCompensation(compensation(c)))}.
          </span>
        </div>
      ))}

      <div className="wk-actions">
        {kept && (
          <button className="btn ghost" disabled={busy} title="Its parts are then sliced with a generic profile made from its own numbers" onClick={() => void save(null)}>
            <Trash2 size={13} /> Remove its profiles
          </button>
        )}
        <button className="btn primary" disabled={!ready || !changed || busy} onClick={() => void save(chosen)}>
          {busy ? `Checking with ${name}…` : kept ? 'Save' : 'Slice with these profiles'}
        </button>
      </div>
    </>
  );
}
