'use strict';

const catalogue = window.robotStudioAiLifecycle;
const byId = (id) => document.getElementById(id);
const esc = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const paths = {
  camera: 'M3 7h5l2-3h4l2 3h5v13H3zM15 13a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  audio: 'M3 12h2m2-4v8m4-12v16m4-13v10m4-7v4m2-2h1',
  prepare: 'M7 4h7l4 4v12H6V4zM13 4v5h5M9 13h6m-6 4h6',
  optimize: 'M3 6h18M3 12h18M3 18h18M8 3v6m8 0v6m-5 0v6',
  target: 'M12 21S5 16 5 10a7 7 0 1 1 14 0c0 6-7 11-7 11zM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  deploy: 'M12 17V3m-5 5 5-5 5 5M4 15v5h16v-5',
  test: 'M9 3h6m-5 0v7l-6 9c-.4.7 0 2 1 2h14c1 0 1.4-1.3 1-2l-6-9V3M8 15h8',
  monitor: 'M3 4v16h18M6 14l4-4 4 4 6-7',
  onboard: 'M7 7h10v10H7zM10 10h4v4h-4zM9 3v4m6-4v4m-6 10v4m6-4v4M3 9h4m-4 6h4m10-6h4m-4 6h4',
  lan: 'M3 4h18v13H3zM8 21h8m-4-4v4',
  cloud: 'M7 18a5 5 0 1 1 1.4-9.8 6 6 0 0 1 11.1 1.6 4 4 0 0 1-.5 8.2z',
  output: 'M5 4h14v16H5zM9 9h6m-6 4h6m-6 4h3',
  check: 'm5 12 4 4L19 6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zm-9-5v5l3 2',
  activity: 'M2 12h5l3-6 4 12 3-6h5',
  play: 'm8 5 12 7-12 7z',
  pause: 'M9 5v14m6-14v14',
  arrow: 'M4 12h15m-5-5 5 5-5 5',
  back: 'M20 12H5m5 5-5-5 5-5',
  plus: 'M12 5v14M5 12h14',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zm-4-9v2m0 14v2M3 12h2m14 0h2M6 6l1 1m10 10 1 1M6 18l1-1M17 7l1-1',
  moon: 'M20 15.5A8.5 8.5 0 1 1 9 4a8.5 8.5 0 0 0 11 11.5Z',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const tile = (name) => `<span class="tile">${icon(name)}</span>`;
const badge = (label, tone = '') => `<span class="badge ${tone}">${esc(label)}</span>`;
const button = (label, action, { value = '', symbol = '', tone = '', disabled = false } = {}) =>
  `<button type="button" class="button ${tone}" data-action="${action}" data-value="${esc(value)}"${disabled ? ' disabled' : ''}>${symbol ? icon(symbol) : ''}${esc(label)}</button>`;
const facts = (items) => `<dl class="fact-list">${items.map(([name, value]) =>
  `<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
const metrics = (items) => `<div class="results">${items.map(({ label, value, source }) =>
  `<div class="metric"><small>${esc(label)}</small><b>${esc(value)}</b><small>${esc(source)}</small></div>`).join('')}</div>`;

const state = {
  workspace: 'story',
  story: { sample: 'green', step: 'capture', timer: null, paused: false, complete: false },
  model: 'status-light', stage: 'target', target: 'onboard', flow: false, sample: 'green', input: '',
  lifecycle: false, testMode: 'auto', testResult: '', sampleTimer: null,
};
const plans = new Map();
const records = new Map();
const model = () => catalogue.models.find((entry) => entry.id === state.model);
const target = () => catalogue.targets.find((entry) => entry.id === state.target);
const targetProfile = (entry = target()) => entry.profile ?? entry.id;
const art = () => state.model === 'voice' ? 'audio' : 'camera';
const illustration = (kind, sample = state.sample) => window.robotStudioIllustrations.render(kind, { sample, speech: state.model === 'voice' });
const flowchart = (nodes, options) => window.robotStudioFlow.render(nodes, options);
const ready = (record) => record.status === 'healthy';
const announce = (message) => { byId('announcement').textContent = message; };
const sampleTime = () => new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

function plan() {
  if (!plans.has(state.model)) plans.set(state.model, { compared: false, variant: 'original', source: 'import' });
  return plans.get(state.model);
}

function record() {
  const key = `${state.model}/${state.target}`;
  if (!records.has(key)) {
    const initial = target().deployment;
    const seeded = state.model === 'status-light' && initial.status === 'healthy';
    records.set(key, {
      status: seeded ? 'healthy' : 'planned',
      version: seeded ? initial.version : '',
      stagedVersion: '',
      deployedAt: seeded ? initial.deployedAt : '',
      verifiedAt: seeded ? initial.verifiedAt : '',
      evidence: seeded ? 'Sample runtime receipt' : '',
      config: state.target === 'onboard' ? 'U2' : state.target === 'lan' ? 'Vision CPU' : 'existing',
      checkedVersion: seeded ? initial.version : '',
      samples: seeded ? [...target().monitoring.samples] : [],
      sampleNumber: 0,
    });
  }
  return records.get(key);
}

const version = () => model().prepare.version + (plan().variant === 'optimized' ? '-opt1' : '');
const targetReady = () => record().checkedVersion === version();
const statusLabel = (entry) => entry.stagedVersion ? 'Files staged' : ({
  planned: targetReady() ? 'Ready for review' : 'Planned',
  healthy: 'Serving',
  offline: 'Unreachable',
})[entry.status];
const statusTone = (entry) => entry.stagedVersion ? 'info' : entry.status === 'healthy' ? 'good' : entry.status === 'offline' ? 'warn' : 'info';

function header(stage, title = stage.label) {
  return `<header class="section-heading">${tile(stage.id)}<div><h2>${esc(title)}</h2><p>${esc(stage.description)}</p></div></header>`;
}

function ledger(items) {
  return `<ul class="ledger">${items.map(({ label, status, detail }) => `<li>${icon(status === 'done' ? 'check' : 'clock')}
    <div><b>${esc(label)}</b><small>${esc(detail)}</small></div>
    ${badge(({ done: 'Complete', ready: 'Ready', optional: 'Optional', pending: 'Pending', blocked: 'Needs check' })[status],
      status === 'done' ? 'good' : status === 'blocked' ? 'warn' : '')}</li>`).join('')}</ul>`;
}

function showPrepare(stage) {
  const fromTraining = plan().source === 'train';
  const trainingSteps = [
    { label: 'Choose training inputs', status: 'ready', detail: state.model === 'voice' ? 'Use audio clips paired with reference transcripts.' : 'Use status light images with agreed green and amber labels.' },
    { label: 'Train and review the run', status: 'pending', detail: 'Follow the job and its learning metrics in Training. Keep the trainer, data and settings with the result.' },
    { label: 'Evaluate and select the output', status: 'pending', detail: 'Review held-out inputs and select the exported artifact as a release candidate.' },
  ];
  return `${header(stage, 'Prepare this model')}
    <div class="targets" aria-label="Preparation route">
      <button type="button" class="target" data-action="source" data-value="import" aria-pressed="${!fromTraining}">
        ${icon('prepare')}<b>Use a model artifact</b><small>Validate a ready model</small>
      </button>
      <button type="button" class="target" data-action="source" data-value="train" aria-pressed="${fromTraining}">
        ${icon('activity')}<b>Train a version</b><small>Dataset, run and output</small>
      </button>
    </div>
    ${fromTraining ? ledger(trainingSteps) : `${facts([['Source', model().prepare.origin], ['Release candidate', model().prepare.version], ['Format', model().format]])}
      ${ledger(model().prepare.steps)}`}
    <div class="actions">${button('Review optimization', 'stage', { value: 'optimize', tone: 'primary', symbol: 'arrow' })}</div>`;
}

function showOptimize(stage) {
  const comparison = state.model === 'voice' ? [
    { label: 'Artifact size', value: '74 → 41 MB', source: 'Example checkpoint comparison' },
    { label: 'Word error rate', value: '6.8 → 7.1%', source: 'Same demo validation clips' },
  ] : [
    { label: 'Artifact size', value: 'Keep original', source: 'Bundled example is already small' },
    { label: 'Validation', value: 'Green, amber', source: 'Both sample labels match the baseline' },
  ];
  const canSelect = state.model === 'voice' && plan().compared;
  return `${header(stage, 'Compare candidate artifacts')}
    <p>${esc(model().optimize.description)}</p>
    ${ledger(model().optimize.steps.map((step) => plan().compared ? { ...step, status: 'done' } : step))}
    ${plan().compared ? metrics(comparison) : ''}
    ${canSelect ? `<label class="field">Release artifact
      <select data-setting="variant"><option value="original"${plan().variant === 'original' ? ' selected' : ''}>Baseline · ${esc(model().prepare.version)}</option>
        <option value="optimized"${plan().variant === 'optimized' ? ' selected' : ''}>Optimized example · ${esc(model().prepare.version)}-opt1</option></select></label>` : ''}
    <div class="actions">${button('Preview comparison', 'compare', { symbol: 'optimize' })}
      ${button('Choose target', 'stage', { value: 'target', tone: 'primary', symbol: 'arrow' })}</div>`;
}

function selectField(label, options) {
  return `<label class="field">${esc(label)}<select data-setting="config">${options.map(([id, name]) =>
    `<option value="${id}"${record().config === id ? ' selected' : ''}>${esc(name)}</option>`).join('')}</select></label>`;
}

function showTarget(stage) {
  const entry = record();
  const destination = target();
  const choices = catalogue.targets.map((option) => `<button type="button" class="target destination-tile" data-action="target"
    data-value="${option.id}" aria-pressed="${state.target === option.id}">
    <span class="destination-art">${illustration(targetProfile(option))}</span><b>${esc(option.label)}</b>
    <small>${esc(option.custom?.transport ?? ({ onboard: 'Inside the robot', lan: 'Local network', cloud: 'HTTPS API' })[option.id])}</small></button>`).join('');
  const candidates = target().candidates.map(({ id, title, basis, memory, compatibility }) => `<label class="candidate">
    <input type="radio" name="board" value="${id}" data-setting="config"${id === entry.config ? ' checked' : ''}
      ${compatibility === 'blocked' ? ' disabled' : ''}>
    <span><b>${esc(title)}</b><small>${esc(memory)} · ${esc(basis)}</small></span>
    ${compatibility === 'blocked' ? badge('Runtime mismatch', 'warn') : badge('Candidate', 'info')}</label>`).join('');
  const settings = destination.custom
    ? `<h3>${esc(destination.label)}</h3>${facts([
      ['Board, host or endpoint', destination.custom.address], ['Runtime', destination.custom.runtime],
      ['Connection', destination.custom.transport], ['Defined by', destination.custom.source],
      ...(destination.custom.platform ? [['Platform', destination.custom.platform]] : []),
      ...(destination.custom.formats ? [['Artifact formats', destination.custom.formats]] : []),
    ])}`
    : state.target === 'onboard'
    ? `<h3>Boards in Hexapod H1</h3><div>${candidates}</div>`
    : state.target === 'lan'
      ? `${selectField('Shared environment', [['Vision CPU', 'Vision CPU · workstation Python'], ['Studio Python', 'Studio Python · shared setup']])}
        <p>Studio workstation · <code>vision-workstation.local</code> · robot Wi-Fi</p>`
      : `${selectField('Connection type', [['existing', 'Verify an existing inference API'], ['managed', 'Deploy with a configured provider']])}
        <p>Example endpoint <code>https://inference.example.net/v1/predict</code></p>`;
  const method = !destination.custom && state.target === 'onboard' ? 'Preview board benchmark' : 'Preview target check';
  return `${header(stage, 'Choose where inference runs')}
    <div class="destination-heading"><h3>Destinations</h3>${button('Add destination', 'destination-add', { symbol: 'plus' })}</div>
    <div class="targets" aria-label="Inference destination">${choices}</div>
    <div id="route-inline" class="route target-flow" aria-label="Runtime data flow"></div>
    <div class="target-detail"><p>${esc(target().detail)}</p>${settings}</div>
    ${targetReady() && !destination.custom ? metrics(benchmark()) : `<p class="callout">Target performance is unmeasured for ${esc(version())}. Check the runtime and representative inputs on the selected target.</p>`}
    <div class="actions">${button(method, 'benchmark', { symbol: 'activity' })}
      ${button('Review deployment', 'stage', { value: 'deploy', tone: 'primary', symbol: 'arrow' })}</div>`;
}

function benchmark() {
  if (target().custom) return [];
  if (state.model === 'status-light' && state.target === 'lan' && record().config === 'Vision CPU') return target().monitoring.stats;
  const times = ({ onboard: [state.model === 'voice' ? '370 ms' : '8 ms', '', '42 MB'], lan: ['24 ms', '43 ms', '92 MB'], cloud: ['15 ms', '62 ms', '76 MB'] })[state.target];
  return [
    { label: 'Inference latency', value: times[0] + ' p95', source: 'Illustrative target benchmark' },
    ...(times[1] ? [{ label: 'Request latency', value: times[1] + ' p95', source: 'Illustrative round trip' }] : []),
    { label: 'Peak memory', value: times[2], source: 'Illustrative runtime sample' },
    ...(state.target === 'onboard' && state.model === 'status-light' ? [{ label: 'Throughput', value: '91 frames/s', source: 'Illustrative sustained input' }] : []),
  ];
}

function showDeploy(stage) {
  const entry = record();
  const external = target().existingApi || (state.target === 'cloud' && entry.config === 'existing');
  const staged = !!entry.stagedVersion;
  const steps = target().deployment.steps.map((step, index) => ({
    ...step,
    status: ready(entry) && !staged && entry.version === version() ? 'done' :
      index === 0 && (targetReady() || staged) ? 'done' :
        index === 1 && staged ? 'done' : index === 0 ? 'blocked' : 'pending',
  }));
  const action = staged || external
    ? button(external ? 'Simulate endpoint verification' : 'Simulate runtime verification', 'verify', { tone: 'primary', symbol: 'check', disabled: !staged && !targetReady() })
    : button('Review simulated deployment', 'review', { tone: 'primary', symbol: 'deploy', disabled: !targetReady() });
  return `${header(stage, external ? 'Verify the inference endpoint' : 'Deploy the selected version')}
    ${facts([['Candidate', version()], ['Destination', target().route.endpoint], ['Runtime', target().custom?.runtime ?? model().format]])}
    ${ledger(steps)}
    <p class="callout">${external ? 'An endpoint can answer while serving a different revision. Verify the expected version and artifact checksum.' : 'Review the destination and artifact before staging. Mark the release as serving after the runtime reports its version, checksum and health.'}</p>
    <div class="actions">${action}${!targetReady() ? button('Check target', 'stage', { value: 'target', symbol: 'target' }) : ''}
      ${ready(entry) ? button('Test this release', 'stage', { value: 'test', symbol: 'arrow' }) : ''}</div>`;
}

function sampleArt(sample) {
  return `<span class="sample-art">${sample.icon === 'audio' ? icon('audio') : window.robotStudioIllustrations.sampleImage(sample.id)}</span>`;
}

function showTest(stage) {
  const deployed = ready(record());
  const useDeployment = state.testMode === 'auto' ? deployed : state.testMode === 'deployment' && deployed;
  const samples = model().samples.map((sample) => `<button class="sample" type="button" data-action="sample" data-value="${sample.id}"
    aria-pressed="${!state.input && state.sample === sample.id}">${sampleArt(sample)}<b>${esc(sample.title)}</b></button>`).join('');
  return `${header(stage, 'Send a sample to the model')}
    <label class="field">Test destination <select data-setting="test-mode">
      <option value="local"${useDeployment ? '' : ' selected'}>This computer · local check</option>
      <option value="deployment"${useDeployment ? ' selected' : ''}${deployed ? '' : ' disabled'}>${esc(target().route.endpoint)} · deployed version</option>
    </select></label>
    <div class="samples" aria-label="Example inputs">${samples}</div>
    <div class="uploads"><label class="field">Choose an ${state.model === 'voice' ? 'audio clip' : 'image'}
      <input type="file" data-setting="input" accept="${state.model === 'voice' ? 'audio/*' : 'image/*'}"></label>
      ${state.input ? `<p>${esc(state.input)} selected. Run an included sample to preview the returned result.</p>` : ''}
    </div>
    <div class="actions">${button('Run sample test', 'test', { symbol: 'play', tone: 'primary', disabled: !!state.input })}</div>
    ${state.testResult ? `<div class="result-box" role="status"><b>${esc(state.testResult)}</b><small>
      ${useDeployment ? 'Example deployment response · includes network time when applicable' : 'Example local response · no target measurement'}</small></div>` : ''}
    ${state.testResult && useDeployment && !target().custom ? metrics(benchmark().slice(0, state.target === 'onboard' ? 1 : 2)) : ''}`;
}

function showMonitor(stage) {
  const entry = record();
  const isRunning = state.sampleTimer !== null;
  return `${header(stage, 'Monitor the active release')}
    ${ready(entry) ? target().custom ? '<p>Latency and memory appear when the target reports measurements.</p>' : metrics(benchmark()) : `<p class="callout warn">${entry.status === 'offline'
      ? 'The last verified revision is retained. Current health is unknown until the runtime answers again.'
      : 'Verify a deployed version to start sampling.'}</p>`}
    <div class="actions">
      ${button(isRunning ? 'Stop sampling' : 'Start sample monitoring', 'sampling', { symbol: isRunning ? 'pause' : 'activity', tone: 'primary', disabled: !ready(entry) })}
      ${entry.version && entry.verifiedAt ? button(entry.status === 'offline' ? 'Preview reconnection' : 'Preview connection loss', 'connectivity') : ''}
    </div>
    ${isRunning ? '<p role="status">Sampling every two seconds. Keeping the five latest events.</p>' : ''}
    <div id="event-log">${events(entry)}</div>`;
}

function events(entry) {
  return entry.samples.length ? `<ul class="ledger monitor-log" aria-label="Recent sampled events">${entry.samples.map(({ time, event, detail }) =>
    `<li>${icon('activity')}<div><b>${esc(event)}</b><small>${esc(detail)}</small></div><small>${esc(time)}</small></li>`).join('')}</ul>` : '';
}

const views = { prepare: showPrepare, optimize: showOptimize, target: showTarget, deploy: showDeploy, test: showTest, monitor: showMonitor };

function showRoute() {
  const route = target().route;
  const vision = state.model === 'status-light';
  const onboard = targetProfile() === 'onboard';
  const response = onboard ? 'Local result' : target().custom && !target().existingApi ? 'Result returned' : 'API response';
  const inline = byId('route-inline');
  const standalone = byId('route');
  standalone.hidden = !!inline;
  if (inline) standalone.innerHTML = '';
  (inline ?? standalone).innerHTML = `<div class="route-heading"><div><h2>Runtime data flow</h2>
    <p>${esc(target().detail)}</p></div>
    ${button(state.flow ? 'Pause flow' : 'Play flow', 'flow', { symbol: state.flow ? 'pause' : 'play' })}</div>
    ${flowchart([
      { id: 'input', title: vision ? 'Robot camera' : 'Robot microphone', subtitle: vision ? 'Status light image' : 'Short voice clip',
        tag: 'Input', link: route.transport, art: illustration('capture'), accent: 'blue' },
      { id: 'runtime', title: route.endpoint, subtitle: target().custom?.runtime ?? (onboard ? 'Onboard runtime' : 'Inference service'),
        tag: 'Inference', link: response, art: illustration(targetProfile()), accent: 'violet' },
      { id: 'program', title: 'Robot program', subtitle: vision ? 'Light colour' : 'Text for command parser',
        tag: 'Output', art: illustration('deliver'), accent: 'green' },
    ], { active: 'runtime', playing: state.flow, mode: 'route' })}`;
}

function showStatus() {
  const entry = record();
  const matches = entry.version === version();
  byId('status').innerHTML = `<h2>Deployment status</h2>
    <div class="status-slug">${badge(statusLabel(entry), statusTone(entry))}
      ${entry.stagedVersion && ready(entry) ? badge('Existing version serving', 'good') : ''}
      ${badge('Preview data')}</div>
    ${facts([
      ['Target', target().label], ['Candidate version', version()], ['Active version', entry.version || 'None'],
      ...(entry.stagedVersion ? [['Staged candidate', entry.stagedVersion]] : []),
      ['Deployed at', entry.deployedAt || '—'], ['Last verified', entry.verifiedAt || '—'],
      ['Evidence', entry.evidence || (entry.stagedVersion ? 'Simulated staging receipt' : 'Waiting for runtime evidence')],
    ])}
    ${entry.version && !matches ? '<p class="callout">The selected candidate differs from the version recorded on this target.</p>' : ''}
    <p>An agent can report progress. The serving status comes from version, checksum and health evidence on the target.</p>`;
}

function renderStory(keepFocus = false) {
  const story = byId('story');
  const focus = keepFocus && story.contains(document.activeElement) ? document.activeElement.dataset : undefined;
  story.innerHTML = window.robotStudioStory.render(model(), { ...state.story, playing: state.story.timer !== null });
  if (focus?.action) {
    story.querySelector(`[data-action="${focus.action}"][data-value="${focus.value ?? ''}"]`)?.focus({ preventScroll: true });
  }
}

function render() {
  byId('models').innerHTML = catalogue.models.map((entry) => `<button type="button" data-action="model" data-value="${entry.id}"
    aria-pressed="${entry.id === state.model}">${entry.id === 'voice' ? tile('audio') : window.robotStudioIllustrations.sampleImage('green')}
    <span><b>${esc(entry.title)}</b><small>${esc(entry.task)}</small></span></button>`).join('');
  byId('model-heading').innerHTML = `${tile(art())}<div><h1>${esc(model().title)}</h1><p>${esc(model().purpose)}</p></div>`;
  byId('workspace-modes').innerHTML = [
    ['story', 'How it works', 'activity'], ['lifecycle', 'Lifecycle & deployment', 'deploy'],
  ].map(([id, label, symbol]) => `<button type="button" data-action="workspace" data-value="${id}" aria-pressed="${state.workspace === id}">
    ${icon(symbol)}${esc(label)}</button>`).join('');
  const showingStory = state.workspace === 'story';
  byId('story').hidden = !showingStory;
  byId('lifecycle-content').hidden = showingStory;
  if (showingStory) {
    renderStory();
    return;
  }
  const entry = record();
  const hints = {
    prepare: model().prepare.origin, optimize: plan().compared ? 'Comparison previewed' : 'Optional comparison',
    target: target().label, deploy: statusLabel(entry), test: ready(entry) ? 'Local or deployed' : 'Local sample',
    monitor: state.sampleTimer ? 'Sampling' : ready(entry) ? 'Ready to sample' : 'Awaiting verification',
  };
  byId('lifecycle-control').innerHTML = button(state.lifecycle ? 'Pause sequence' : 'Play sequence', 'lifecycle', { symbol: state.lifecycle ? 'pause' : 'play' });
  const stageColors = ['blue', 'cyan', 'violet', 'blue', 'amber', 'green'];
  byId('stages').innerHTML = flowchart(catalogue.stages.map((stage, index) => ({
    id: stage.id, title: stage.label, subtitle: hints[stage.id], art: tile(stage.id), accent: stageColors[index],
  })), { active: state.stage, playing: state.lifecycle, mode: 'lifecycle' });
  byId('stage').innerHTML = views[state.stage](catalogue.stages.find(({ id }) => id === state.stage));
  showRoute();
  showStatus();
}

function stopSampling() {
  if (state.sampleTimer !== null) clearInterval(state.sampleTimer);
  state.sampleTimer = null;
}

function logEvent(event, detail) {
  const entry = record();
  entry.samples = [{ time: sampleTime().slice(11), event, detail }, ...entry.samples].slice(0, 5);
}

function changeContext() {
  stopSampling();
  state.input = '';
  state.testResult = '';
  state.testMode = 'auto';
}

function stopStory(paused = false) {
  clearInterval(state.story.timer);
  state.story.timer = null;
  state.story.paused = paused;
}

function selectStoryStep(id) {
  stopStory();
  state.story.step = id;
  state.story.complete = false;
}

function moveStoryStep(direction) {
  const list = window.robotStudioStory.steps(model());
  const current = list.findIndex(({ id }) => id === state.story.step);
  selectStoryStep(list[Math.max(0, Math.min(list.length - 1, current + direction))].id);
}

function runStory() {
  if (state.story.timer !== null) {
    stopStory(true);
    return;
  }
  const list = window.robotStudioStory.steps(model());
  let index = state.story.paused ? list.findIndex(({ id }) => id === state.story.step) : 0;
  const finish = () => {
    stopStory();
    state.story.step = list.at(-1).id;
    state.story.complete = true;
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    finish();
    return;
  }
  state.story.step = list[index].id;
  state.story.complete = false;
  state.story.timer = setInterval(() => {
    index += 1;
    if (index === list.length - 1) finish();
    else state.story.step = list[index].id;
    renderStory(true);
  }, 2100);
}

function setTheme() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const toggle = byId('theme');
  toggle.innerHTML = icon(dark ? 'sun' : 'moon');
  toggle.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
}

const actions = {
  workspace(value) {
    stopSampling();
    stopStory(state.story.timer !== null || state.story.paused);
    state.workspace = value;
  },
  'story-step': selectStoryStep,
  'story-sample'(value) {
    selectStoryStep('capture');
    state.story.sample = value;
  },
  'story-run': runStory,
  'story-next': () => moveStoryStep(1),
  'story-previous': () => moveStoryStep(-1),
  'destination-add'() {
    window.robotStudioDestinations.open(byId('destination-editor'), (definition) => {
      catalogue.targets.push(definition);
      actions.target(definition.id);
      render();
      byId('stage').querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
      announce('Destination added to this preview.');
    });
  },
  stage(value) {
    if (value !== 'monitor') stopSampling();
    state.stage = value;
  },
  model(value) {
    changeContext();
    state.model = value;
    state.sample = model().samples[0].id;
    selectStoryStep('capture');
    state.story.sample = state.sample;
  },
  target(value) { changeContext(); state.target = value; },
  flow() { state.flow = !state.flow; },
  lifecycle() { state.lifecycle = !state.lifecycle; },
  source(value) { plan().source = value; },
  compare() { plan().compared = true; announce('Example comparison ready.'); },
  benchmark() {
    record().checkedVersion = version();
    announce('Example target check complete.');
  },
  review() {
    const review = byId('review');
    review.returnValue = '';
    byId('review-content').innerHTML = `<h2 id="review-title">Review the deployment</h2>
      ${facts([['Destination', target().route.endpoint], ['Artifact', version()], ['Format', model().format]])}
      <p>The preview stages the selected release. Runtime verification is the following step.</p>`;
    review.showModal();
  },
  verify() {
    const entry = record();
    const verifiedVersion = entry.stagedVersion || (entry.status === 'offline' ? entry.version : version());
    Object.assign(entry, { status: 'healthy', version: verifiedVersion, stagedVersion: '',
      deployedAt: entry.stagedVersion ? sampleTime() : entry.version === verifiedVersion ? entry.deployedAt : '',
      verifiedAt: sampleTime(), evidence: 'Simulated version, checksum and health check' });
    logEvent('Runtime answered', `${verifiedVersion} and its artifact checksum match the release.`);
    announce(`${verifiedVersion} serving in this preview.`);
  },
  sample(value) { state.sample = value; state.input = ''; state.testResult = ''; },
  test() {
    const example = model().samples.find(({ id }) => id === state.sample);
    state.testResult = example.output;
    if (ready(record()) && state.testMode !== 'local') logEvent('Example inference returned', `${example.output} · sample response`);
  },
  sampling() {
    if (state.sampleTimer !== null) { stopSampling(); return; }
    const collect = () => {
      const entry = record();
      entry.sampleNumber += 1;
      entry.verifiedAt = sampleTime();
      logEvent(`Health sample ${entry.sampleNumber}`, `${entry.version} answered with the expected checksum.`);
      byId('event-log').innerHTML = events(entry);
      showStatus();
    };
    state.sampleTimer = setInterval(collect, 2000);
    collect();
  },
  connectivity() {
    stopSampling();
    const entry = record();
    if (entry.status === 'offline') { actions.verify(); return; }
    entry.status = 'offline';
    entry.evidence = 'Simulated health timeout';
    logEvent('Connection timed out', 'Last verified version retained. Current health is unknown.');
  },
};

document.addEventListener('click', (event) => {
  const control = event.target.closest('button[data-action]');
  if (!control || control.disabled) return;
  const { action, value } = control.dataset;
  actions[action](value);
  if (action === 'review' || action === 'destination-add') return;
  render();
  document.querySelector(`button[data-action="${action}"][data-value="${value}"]`)?.focus({ preventScroll: true });
});

document.addEventListener('change', (event) => {
  const input = event.target;
  switch (input.dataset.setting) {
    case 'config':
      record().config = input.value;
      record().checkedVersion = '';
      break;
    case 'variant': plan().variant = input.value; break;
    case 'test-mode': state.testMode = input.value; state.testResult = ''; break;
    case 'input': state.input = input.files[0]?.name ?? ''; state.testResult = ''; break;
    default: return;
  }
  const setting = input.dataset.setting;
  render();
  document.querySelector(`[data-setting="${setting}"]${input.type === 'radio' ? `[value="${input.value}"]` : ''}`)?.focus({ preventScroll: true });
});

byId('review').addEventListener('close', (event) => {
  if (event.target.returnValue !== 'confirm') return;
  record().stagedVersion = version();
  announce('Release staged for runtime verification.');
  render();
  document.querySelector('[data-action="verify"]')?.focus();
});

byId('theme').addEventListener('click', () => {
  document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme();
});
if (new URLSearchParams(location.search).get('theme') === 'dark') document.documentElement.dataset.theme = 'dark';
setTheme();
render();
