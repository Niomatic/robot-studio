import { Box, Copy, PencilRuler, Plus, RotateCcw, Save } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useState } from 'react';
import { geometryBounds } from '@core/geometry';
import type { Feature, PlaneName, Sketch } from '@core/solid';
import { moduleFeatures } from '@core/solidShape';
import { TEMPLATES, TEMPLATE_MATERIALS } from '@core/templates';
import type { Manufacturing, ModuleDef } from '@core/types';
import { isDesign, viewKey } from '@core/windows';
import { useKernelPreview } from '@/features/parts/PartPreview';
import { StartingShapePicker } from '@/features/parts/StartingShapePicker';
import { TemplateForm, type Design } from '@/features/parts/TemplateForm';
import { ManufacturingPlan } from '@/features/parts/manufacturing/ManufacturingPlan';
import { designSourceKey, uniqueDesignId } from '@/features/parts/partsDraft';
import { placePartInRobot } from '@/features/robot/fromParts';
import { AnnotateButton } from '@/features/annotate/AnnotateButton';
import { BackgroundWork } from '@/shell/BackgroundWork';
import { historyScope, request, useApp } from '@/state/store';
import { client } from '@/state/api';
import { BLANK_PART, buildDraft, designId, templateDimensions, validateMaking } from './designDraft';
import { partEdits } from './draftHistory';
import { DesignToolbar, type DesignTab, type HoleKind } from './DesignToolbar';
import { Gone } from './EditorWindow';
import { FeatureEditor } from './FeatureEditor';
import { FeaturePreview, type PreviewStart } from './preview/FeaturePreview';
import { canPlace, placeOnFace, type Placement } from './preview/featurePlacement';
import { FeatureOutline } from './FeatureOutline';
import { FeatureTree } from './FeatureTree';
import { FEATURE_TOOLS, featureName, newFeature } from './featureCatalog';
import { applyFeatureAt, editFeatureList, featureListAt, withFeatures } from './featureDraft';
import { MachiningWizard } from './wizard/MachiningWizard';
import { useModelInspection } from './useModelInspection';
import { EdgeFinishPicker, type FinishStart } from './finishing/EdgeFinishPicker';
import { startMachining, type WizardStart } from './wizard/wizardDraft';
import { CosmeticThread } from './wizard/CosmeticThread';
import { laserSheetFeature, usesOnlyLaser } from './laserTools';
import { ModelViewport } from './ModelViewport';
import { SketchWorkbench } from './SketchWorkbench';
import { SketchInspector } from './SketchInspector';
import { hasProfile, makeProfileFeature, type ProfileOperation } from './profileFeature';
import { sketchProblem } from './sketchDraft';
import { useProfileSession } from './useProfileSession';
import '@/features/parts/parts.css';
import './design.css';

type Panel = 'starting-shape' | 'properties' | 'manufacturing';

export function DesignWindow({ moduleId }: { moduleId?: string }) {
  const projectId = useApp((s) => s.project!.id);
  return <DesignSession key={`${projectId}:${moduleId ?? 'new'}`} moduleId={moduleId} />;
}

function DesignSession({ moduleId }: { moduleId?: string }) {
  const [createdId, setCreatedId] = useState<string>();
  const id = moduleId ?? createdId;
  const source = useApp((s) => s.project!.customModules.find((module) => module.id === id));
  if (id && (!source || source.board)) return <Gone what="design" />;
  return <DesignEditor source={source ?? BLANK_PART} creating={!id} onCreated={setCreatedId} />;
}

function DesignEditor({ source, creating, onCreated }: { source: ModuleDef; creating: boolean; onCreated(id: string): void }) {
  const draft = partEdits.useHistory((s) => s.current);
  const setDraft = partEdits.set;
  useLayoutEffect(() => () => partEdits.reset(null), []);
  const [path, setPath] = useState<number[]>([]);
  // Entering a sub-body isolates it. Picking a nested face only reveals its tree and keeps the camera in context.
  const [isolated, setIsolated] = useState<number[]>([]);
  const [reveal, setReveal] = useState<{ index: number } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [partSelected, setPartSelected] = useState(false);
  const [showTemplate, setShowTemplate] = useState(!!source.parametric);
  const [panel, setPanel] = useState<Panel>(creating ? 'starting-shape' : 'properties');
  const [tab, setTab] = useState<DesignTab>(creating ? 'sketch' : 'features');
  const sketch = useProfileSession();
  const [sketchVertex, setSketchVertex] = useState(0);
  const { session } = sketch;
  const [wizard, setWizard] = useState<WizardStart | null>(null);
  const [finishing, setFinishing] = useState<FinishStart | null>(null);
  const [pending, setPending] = useState<PreviewStart | null>(null);
  const [busy, setBusy] = useState(false);
  const sourceKey = useMemo(() => designSourceKey(source), [source]);
  const draftSourceKey = useMemo(() => draft ? designSourceKey(draft.source) : null, [draft?.source]);
  const changed = [draftSourceKey, session?.sourceKey, wizard?.sourceKey, finishing?.sourceKey, pending?.sourceKey].some((key) => key != null && key !== sourceKey);
  const template = draft && 'template' in draft ? draft.template : templateDimensions(draft && 'module' in draft ? draft.module : source);
  const templateDefinition = template && TEMPLATES.find((candidate) => candidate.id === template.templateId);
  const built = useMemo(() => {
    try {
      return { module: buildDraft(source, draft), error: null };
    } catch (e) { return { module: null, error: (e as Error).message }; }
  }, [draft, source]);
  const working = draft && 'module' in draft ? draft.module : built.module ?? source;
  const making = draft?.making ? draft.making.value : working.manufacturing;
  const makingError = useMemo(() => validateMaking(making), [making]);
  const laser = usesOnlyLaser(making);
  const allFeatures = useMemo(() => moduleFeatures(working), [working]);
  const canEditFeatures = !!working.solid || allFeatures.length === working.geometry.primitives.length;
  const features = featureListAt(allFeatures, path);
  const visibleFeatures = featureListAt(allFeatures, isolated);
  useLayoutEffect(() => {
    if (path.length && !features.length) setPath((p) => p.slice(0, -1));
    if (isolated.length && !visibleFeatures.length) setIsolated((p) => p.slice(0, -1));
    if (selected !== null && selected >= features.length) setSelected(null);
  }, [features.length, path.length, isolated.length, visibleFeatures.length, selected]);
  const feature = selected === null ? undefined : features[selected];
  const lastFeature = features.at(-1);
  const params = showTemplate && working.parametric && templateDefinition ? template : null;
  const hasGeometry = working.solid ? allFeatures.length > 0 : working.geometry.primitives.length > 0;
  const shown = useMemo(() => {
    const module = built.module ?? source;
    if (module.solid && !module.solid.features.length || !module.solid && !module.geometry.primitives.length) return null;
    return { ...module, manufacturing: making, geometry: module.geometry.primitives.length ? module.geometry : source.geometry };
  }, [built.module, source, making]);
  const sketchOwner = session?.owner;
  const inSketch = !!session;
  const reference = useMemo(() => {
    if ((!path.length && !inSketch) || (!path.length && sketchOwner === null && shown?.solid)) return shown;
    const items = featureListAt(allFeatures, path).slice(0, sketchOwner ?? undefined);
    return items.length ? withFeatures(working, items) : null;
  }, [inSketch, sketchOwner, shown, allFeatures, path, working]);
  const locked = busy || changed || !canEditFeatures;
  const toolOpen = !!wizard || !!finishing || !!pending;
  const inspecting = !inSketch && !toolOpen && canEditFeatures && hasGeometry;
  const visibleModel = useMemo(() => isolated.length ? withFeatures(working, visibleFeatures) : shown, [isolated, visibleFeatures, working, shown]);
  const { preview: modelPreview, topology, warning } = useModelInspection(visibleModel, inspecting ? visibleFeatures : null);
  const localScope = features === visibleFeatures;
  const toolReference = useKernelPreview((inspecting && localScope) || toolOpen ? null : reference);
  const preview = inspecting && localScope ? modelPreview : toolReference;
  const pickedPath = useMemo(() => partSelected ? [] : selected === null ? null : [...path.slice(isolated.length), selected], [partSelected, selected, path, isolated.length]);
  const geometryError = preview.error ?? modelPreview.error;
  const canSave = !!built.module && hasGeometry && !!working.name.trim() && !makingError && !busy && !changed && !toolOpen && !session && !geometryError;
  const ready = session?.stage === 'ready';
  const needsReference = !!session && !!reference?.solid && !preview.def?.solid?.derived && !reference.geometry.primitives.length;
  const outline = session?.value;
  const profileError = useMemo(() => sketchProblem(outline ?? null), [outline]);
  const canFinish = !!outline && !session?.tool && !profileError && !needsReference;
  const bounds = preview.def?.solid?.derived?.bounds ?? geometryBounds(reference?.geometry ?? working.geometry);

  function choose(index: number | null) {
    setSelected(index);
    setPartSelected(false);
    setReveal(null);
    setShowTemplate(false);
    setPanel('properties');
  }

  function pickFeature(target: number[] | null) {
    if (!target?.length) { if (selected !== null || partSelected) choose(null); return; }
    const parent = [...isolated, ...target.slice(0, -1)];
    const index = target[target.length - 1];
    if (!featureListAt(allFeatures, parent)[index]) return;
    if (parent.length !== path.length || parent.some((value, i) => value !== path[i])) setPath(parent);
    choose(index);
    setReveal({ index });
  }

  function openBody(next: number[], index: number | null) {
    setPath(next);
    setIsolated(next);
    choose(index);
  }

  function editList(edit: (f: Feature[]) => Feature[]) {
    if (busy || changed || !canEditFeatures) return;
    setDraft({ source: draft?.source ?? source, making: draft?.making, module: withFeatures(working, editFeatureList(allFeatures, path, edit)) });
  }

  function previewFeature(initial: Feature, index: number | null, proposed?: Feature, placement?: Placement, editProfile?: boolean) {
    if (locked || toolOpen) return;
    setPending({ initial, index, proposed, placement, sourceKey, editProfile });
    setTab('features');
  }

  function applyTool(index: number | null, operation: Feature) {
    if (locked) return;
    if (index === null || JSON.stringify(features[index]) !== JSON.stringify(operation)) {
      editList((list) => applyFeatureAt(list, index, operation));
    }
    choose(index ?? features.length);
    setWizard(null);
    setFinishing(null);
    setPending(null);
    if (session) sketch.clear();
  }

  function beginSketch(tool: Sketch['type'] = 'rect', plane: PlaneName = 'XY', intent?: ProfileOperation) {
    if (locked || ready || toolOpen) return;
    setPanel('properties');
    setSketchVertex(0);
    setTab('sketch');
    if (session) sketch.update({ tool });
    else sketch.begin(sourceKey, laser ? 'XY' : plane, tool, intent);
  }

  function editSketch(index: number | null = selected) {
    if (locked || session && !ready) return;
    if (!ready) choose(index);
    setSketchVertex(0);
    sketch.edit(sourceKey, index === null ? undefined : features[index], index);
    setTab('sketch');
  }

  function consumeProfile(operation: ProfileOperation) {
    if (!session?.value || locked || needsReference || operation === 'revolve' && session.plane !== 'XZ') return;
    const next = makeProfileFeature(operation, session.plane, session.value, features, bounds, laser, making);
    sketch.update({ stage: 'ready', previous: undefined });
    previewFeature(next, null);
  }

  function finishSketch() {
    if (!session?.value || !canFinish || locked) return;
    const owner = session.owner === null ? undefined : features[session.owner];
    if (hasProfile(owner) && session.owner !== null) {
      const next = owner.op === 'extrude' ? { ...owner, sketch: session.value, plane: session.plane } : { ...owner, sketch: session.value };
      previewFeature(next, session.owner);
    } else if (session.intent) consumeProfile(session.intent);
    else sketch.update({ stage: 'ready', previous: undefined });
    setTab('features');
  }

  function cancelSketch() {
    sketch.cancel();
    setTab('features');
  }

  function profileTool(operation: ProfileOperation) {
    if (ready) consumeProfile(operation);
    else beginSketch(operation === 'cut' || laser && features.length ? 'circle' : 'rect', operation === 'revolve' ? 'XZ' : 'XY', operation);
  }

  function newTool(op: typeof FEATURE_TOOLS[number]['op'], kind?: HoleKind) {
    if (op === 'extrude' || op === 'revolve') { profileTool(laser && features.length ? 'cut' : op); return; }
    if (session || locked || toolOpen) return;
    if (op === 'hole' && !laser) { openWizard(kind ?? 'Drilled'); return; }
    let next = newFeature(op, bounds);
    if (next.op === 'fillet' || next.op === 'chamfer') {
      setFinishing({ feature: next, index: null, sourceKey });
      return;
    }
    if (laser) next = laserSheetFeature(next, features, bounds, making);
    let placement: Placement | undefined;
    if (canPlace(next)) {
      placement = { point: features.length ? [(bounds.min[0] + bounds.max[0]) / 2, (bounds.min[1] + bounds.max[1]) / 2, bounds.max[2]] : [0, 0, 0], normal: [0, 0, 1] };
      next = placeOnFace(next, placement.point, placement.normal);
    }
    previewFeature(next, null, undefined, placement);
  }

  function openWizard(kind: HoleKind | 'Wizard' | 'Die' | 'Edit') {
    if (locked || session || toolOpen || !features.length || (laser && kind !== 'Edit')) return;
    const initial = kind === 'Edit' ? feature : startMachining(kind, bounds);
    if (initial?.op !== 'hole' && initial?.op !== 'externalThread') return;
    setWizard({ initial, editing: kind === 'Edit' ? selected : null, sourceKey });
    setTab('holes');
  }

  function editSelectedOnModel() {
    if (!feature || selected === null || locked) return;
    if (!laser && (feature.op === 'hole' || feature.op === 'externalThread')) openWizard('Edit');
    else if (feature.op === 'fillet' || feature.op === 'chamfer') {
      setTab('features');
      setFinishing({ feature, index: selected, sourceKey });
    } else if (feature.op === 'body') openBody([...path, selected], null);
    else previewFeature(feature, selected);
  }

  function openShapeLibrary() {
    setPanel('starting-shape');
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.cad-inspector .starting-shape-search input')?.focus());
  }

  function pickTemplate(templateId: string) {
    const material = TEMPLATE_MATERIALS.find((grade) => grade.id === template?.material || grade.name === making?.material) ?? TEMPLATE_MATERIALS.find((grade) => grade.id === 'aluminium')!;
    setDraft({ source, template: { templateId, params: {}, material: material.id, process: making?.process ?? '', name: working.name === BLANK_PART.name ? '' : working.name }, making: draft?.making && making ? { value: { ...making, material: material.name } } : undefined });
    openBody([], null);
    setShowTemplate(true);
  }

  function changeDimensions(patch: Partial<Design>) {
    if (!params) return;
    const material = patch.material && TEMPLATE_MATERIALS.find(({ id }) => id === patch.material)?.name;
    const updateMaking = material && making ? { value: { ...making, material } } : draft?.making;
    setDraft({ source: draft?.source ?? source, making: updateMaking, template: { ...params, ...patch }, basis: working });
  }

  function changeMaking(value: Manufacturing | undefined) {
    setDraft({ ...(draft ?? { source, module: working }), making: { value } });
  }

  function reset() {
    sketch.clear();
    setWizard(null);
    setFinishing(null);
    setPending(null);
    partEdits.reset(null);
    openBody([], null);
    setShowTemplate(!!source.parametric);
    if (creating) setPanel('starting-shape');
  }

  async function save(action: 'save' | 'copy' | 'place' = 'save') {
    if (!built.module || !canSave || (action !== 'copy' && !draft)) return;
    const { project, revision } = useApp.getState();
    if (!project) return;
    if (!creating) {
      const latest = project.customModules.find((module) => module.id === source.id);
      if (!latest || designSourceKey(latest) !== designSourceKey(draft?.source ?? source)) return;
    }
    setBusy(true);
    partEdits.useHistory.setState({ blocked: true });
    try {
      const name = action === 'copy' ? `${built.module.name} copy` : built.module.name.trim();
      const id = creating || action === 'copy' ? uniqueDesignId(designId(name), project.customModules) : source.id;
      const module = { ...built.module, id, name, manufacturing: making };
      const guard = { projectId: project.id, revision };
      const result = module.solid
        ? await request<{ usedBy?: string[] }>('solid.define', { module, source: guard, replaceManufacturing: true, place: false })
        : await request<{ usedBy?: string[] }>('dispatch', { cmd: { type: 'module.define', module, replaceManufacturing: true }, scope: historyScope(), source: guard });
      if (result) {
        if (action !== 'copy') partEdits.reset(null);
        if (creating) onCreated(id);
        const count = result.usedBy?.length ?? 0;
        useApp.getState().toast('info', `${module.name} saved${count ? ` · ${count} ${count === 1 ? 'instance' : 'instances'} updated` : ''}.`);
        if (action === 'place') placePartInRobot(id);
      }
    } finally { partEdits.useHistory.setState({ blocked: false }); setBusy(false); }
  }

  const saveFromShortcut = useEffectEvent(() => void save());
  const clearSelection = useEffectEvent(() => { if (!inSketch && !toolOpen && (selected !== null || partSelected)) choose(null); });
  useEffect(() => {
    const saveKey = () => saveFromShortcut();
    const escape = () => clearSelection();
    window.addEventListener('rs:design-save', saveKey);
    window.addEventListener('rs:escape', escape);
    return () => {
      window.removeEventListener('rs:design-save', saveKey);
      window.removeEventListener('rs:escape', escape);
    };
  }, []);

  return <div className="cad-editor">
    <div className="cad-toolbar">
      <DesignToolbar tab={tab} onTab={(next) => { setTab(next); setPanel(next === 'manufacturing' ? 'manufacturing' : 'properties'); }}
        onHoleWizard={() => openWizard('Wizard')} onExternalThread={() => openWizard('Die')} wizardActive={!!wizard} activeWizard={wizard?.initial.op}
        onTool={newTool} onCut={() => profileTool('cut')} onBeginSketch={beginSketch} onEditSketch={() => editSketch()} onFinishSketch={finishSketch} onCancelSketch={cancelSketch}
        sketching={!pending && session?.stage === 'drawing'} sketchTool={session?.tool ?? null} readyProfile={ready && !pending} readyPlane={session?.plane}
        canEditSketch={ready || hasProfile(feature)} canFinishSketch={canFinish} manufacturing={making}
        onStartingShape={creating ? openShapeLibrary : undefined} locked={locked || !!finishing || !!pending} previewing={pending?.initial.op === 'extrude' && pending.initial.mode === 'cut' ? 'cut' : pending?.initial.op} finishing={finishing?.feature.op} hasSolid={features.length > 0} nestedDepth={path.length} laser={laser} />
      <div className="cad-save-actions">
        {creating ? <button type="button" className="btn sm" disabled={!canSave || !draft} onClick={() => void save('place')}><Plus size={14} /> Save &amp; place</button> : <button type="button" className="btn sm" title="Save as a separate design in Parts" disabled={!canSave} onClick={() => void save('copy')}><Copy size={14} /> Save a copy</button>}
        <button type="button" className="btn sm primary" disabled={!draft || !canSave} onClick={() => void save()}><Save size={15} />{busy ? 'Saving…' : 'Save design'}</button>
      </div>
    </div>
    {(changed || built.error || makingError || geometryError || profileError || warning) && <div className="cad-alert" role="alert">
      {changed ? 'This design was changed elsewhere. Reload the latest design before editing it again.' : profileError ?? built.error ?? makingError ?? geometryError ?? warning}
      {changed && <button type="button" className="btn sm" onClick={reset}>Reload design</button>}
    </div>}
    <div className="cad-body">
      <FeatureTree key={path.join('.')} features={features} name={working.name} reveal={reveal} sketchIndex={session?.owner} selected={params ? null : selected} partSelected={partSelected} locked={locked || !!session || toolOpen} navigationLocked={!!session || toolOpen} machining={toolOpen}
        laser={laser} onPlaneSketch={(plane) => beginSketch('rect', plane)} onEditSketch={editSketch} onSelectPart={() => { openBody([], null); setPartSelected(true); }}
        nested={!!path.length} onSelect={choose} onEnter={(i) => openBody([...path, i], null)} onBack={() => {
          const parent = path.slice(0, -1);
          if (parent.length < isolated.length) setIsolated(parent);
          setPath(parent);
          choose(path.at(-1) ?? null);
        }} onMove={(i, direction) => {
        const next = [...features];
        const target = i + direction;
        [next[i], next[target]] = [next[target], next[i]];
        editList(() => next);
        choose(target);
      }} onRemove={(i) => { editList((list) => list.filter((_, index) => i !== index)); choose(Math.min(i, features.length - 2)); }} />
      {pending ? <FeaturePreview start={pending} module={working} features={allFeatures} path={path} laser={laser} locked={locked}
        onCancel={() => { setPending(null); if (session?.stage === 'drawing') setTab('sketch'); }} onApply={(operation) => applyTool(pending.index, operation)} />
        : finishing ? <EdgeFinishPicker start={finishing} module={working} features={allFeatures} path={path} locked={locked}
        onCancel={() => setFinishing(null)} onApply={(operation) => applyTool(finishing.index, operation)} />
        : wizard ? <MachiningWizard start={wizard} module={working} features={allFeatures} path={path} locked={locked}
        onCancel={() => setWizard(null)} onApply={(operation) => applyTool(wizard.editing, operation)} />
        : <>{session ? <div className="cad-viewport"><SketchWorkbench plane={session.plane} value={session.value} tool={session.tool} disabled={ready || locked}
        selectedVertex={sketchVertex} onSelectVertex={setSketchVertex}
        referenceBody={preview.def} points={session.points} onPointsChange={(points) => sketch.update({ points })} onUndoPoint={sketch.undo}
        onChange={(value) => sketch.update({ value, tool: null, points: [] })} onToolChange={(tool) => sketch.update({ tool })} /></div>
        : <ModelViewport module={inspecting ? visibleModel : reference} preview={inspecting ? modelPreview : preview} name={working.name} locked={locked} laser={laser} onNewSketch={() => beginSketch()}
          sectionTarget={isDesign(client.view) ? viewKey(client.view) : undefined}
          selection={inspecting && !warning ? { features: visibleFeatures, selected: pickedPath, topology, onSelect: pickFeature,
            onEdit: !locked && feature && selected !== null && feature.op !== 'step' ? editSelectedOnModel : undefined,
            onEditSketch: !locked && hasProfile(feature) ? () => previewFeature(feature, selected, undefined, undefined, true) : undefined } : undefined}
          onStartingShape={creating ? openShapeLibrary : undefined}>
          {localScope && lastFeature?.op === 'externalThread' && <CosmeticThread feature={lastFeature} />}
          {inspecting && visibleModel && !!pickedPath?.length && topology && <FeatureOutline module={visibleModel} features={visibleFeatures} selected={pickedPath} topology={topology} />}
        </ModelViewport>}
      <aside className="cad-inspector" aria-label="Feature properties" aria-busy={busy}>
        <header>{session ? <PencilRuler size={17} /> : <Box size={16} />}<h2>{session ? ready ? 'Closed sketch' : 'Sketch properties' : panel === 'starting-shape' ? 'Starting shape' : panel === 'manufacturing' ? 'Manufacturing route' : params ? 'Template dimensions' : feature ? featureName(feature) : 'Design properties'}</h2></header>
        <fieldset className="cad-inspector-scroll" disabled={busy || changed}>
          {session ? <SketchInspector session={session} laser={laser} hasBody={features.length > 0} building={needsReference && !preview.error}
            revolve={session.intent === 'revolve' || session.owner !== null && features[session.owner]?.op === 'revolve'}
            selectedVertex={sketchVertex} onSelectVertex={setSketchVertex} onPointsChange={(points) => sketch.update({ points })}
            onPlane={(plane) => { setSketchVertex(0); sketch.update({ plane }); }} onProfile={(value) => sketch.update({ value, tool: null, points: [] })}
            onExtrude={() => profileTool(laser && features.length ? 'cut' : 'extrude')} onEdit={() => editSketch()} />
            : panel === 'starting-shape' ? <StartingShapePicker selectedId={template?.templateId} onSelect={pickTemplate} onBlank={hasGeometry ? undefined : () => beginSketch()} />
            : panel === 'manufacturing' ? <ManufacturingPlan value={making} onChange={changeMaking} materialInTemplate={!!working.parametric} />
            : params && templateDefinition ? <TemplateForm design={params} template={templateDefinition} editing={source.id} error={null} showProcess={false} onChange={changeDimensions} onPickTemplate={() => undefined} />
            : feature && !canEditFeatures ? <p className="cad-properties cad-note">This legacy design includes geometry that cannot be converted to a solid without losing elements.</p>
            : feature ? <>
              {feature.op !== 'hole' && feature.op !== 'externalThread' && feature.op !== 'fillet' && feature.op !== 'chamfer' &&
                <button type="button" className="btn sm cad-position-tool" onClick={() => previewFeature(feature, selected)}>Edit feature</button>}
              <FeatureEditor key={`${path.join('.')}/${selected}`} feature={feature} first={selected === 0} onEditSketch={() => editSketch()} onEditWizard={() => openWizard('Edit')}
                onPickEdge={feature.op === 'fillet' || feature.op === 'chamfer' ? () => { setTab('features'); setFinishing({ feature, index: selected, sourceKey }); } : undefined}
                laser={laser && (feature.op === 'extrude' && (feature.plane ?? 'XY') === 'XY' || feature.op === 'hole' && !feature.profile && feature.depth === undefined && (!feature.axis || feature.axis[0] === 0 && feature.axis[1] === 0))} onChange={(next) => previewFeature(feature, selected, next)} />
            </> : <div className="cad-properties">
              <label className="cad-title-field">Name<input className="input" value={working.name} onChange={(e) => setDraft({ source: draft?.source ?? source, making: draft?.making, module: { ...working, name: e.target.value } })} /></label>
              <p className="cad-note">{hasGeometry ? 'Select a feature to edit its parameters.' : 'Draw a profile or start with a solid from Features.'}</p>
            </div>}
        </fieldset>
        {!session && panel === 'properties' && working.parametric && templateDefinition && !params && <button type="button" className="btn sm cad-inspector-action" onClick={() => { choose(null); setShowTemplate(true); }}>Template dimensions</button>}
      </aside></>}
      <div className="cad-annotation-dock annotation-corner annotate-ui"><AnnotateButton /></div>
    </div>
    <footer className="cad-status">
      <span>{wizard ? wizard.initial.op === 'externalThread' ? 'External thread preview' : 'Hole Wizard preview' : pending ? `Previewing ${featureName(pending.initial)}` : session ? `${ready ? 'Closed sketch' : 'Editing sketch'} · ${session.plane} plane` : draft ? ('module' in draft && source.parametric && !working.parametric ? 'Unsaved changes · saving switches this part to feature editing' : 'Unsaved changes') : creating ? 'New part' : source.id}</span>
      {draft && !session && !toolOpen && !changed && <button type="button" className="btn sm ghost" disabled={busy} onClick={reset}><RotateCcw size={13} /> Discard changes</button>}
      <BackgroundWork />
    </footer>
  </div>;
}
