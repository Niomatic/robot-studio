'use strict';

const { project, files } = window.projectMockupSample;
const byId = (id) => document.getElementById(id);
const icon = (name) => window.projectMockupIcons[name] ?? '';
const manifest = files[0];
const titleField = byId('title-field');
const descriptionField = byId('description-field');
const projectionField = byId('projection-field');
const cover = byId('cover');
const imageFile = byId('image-file');
const sampleRoot = '../samples/hexapod/';
const renderRoot = 'verification/robot-view-modes-v1/';
const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });
let selected = manifest.path;
let selectedView = 'overview';
let mode = 'explorer';
let customCover = '';
let imageRequest = 0;
let toastTimer;

const categories = [
  ['mechanical', 'Mechanical', 'Box', 'structure'],
  ['electrical', 'Electrical', 'CircuitBoard', 'electronics'],
  ['code', 'Code', 'CodeXml', 'control'],
  ['controls', 'Controls', 'Gamepad2', 'control'],
  ['custom', 'Custom parts', 'Shapes', 'motion'],
  ['library', 'Library', 'BookOpen', 'structure'],
  ['extensions', 'Apps & tools', 'Plug', 'cover'],
];
const fileIcons = {
  manifest: 'FileText', assembly: 'Boxes', mates: 'Workflow', motion: 'Activity',
  wires: 'Cable', nets: 'Network', schematic: 'Workflow', pcb: 'CircuitBoard',
  picture: 'Image', code: 'CodeXml', custom: 'Shapes', controls: 'Gamepad2', extensions: 'Plug',
};
const endings = { motions: 'Motions', schematic: 'Schematic', pcb: 'PCB', pictures: 'Pictures' };
const fileMap = new Map(files.map((file) => [file.path, file]));
const folders = new Map();

for (const file of files) {
  const segments = file.path.split('/');
  segments.pop();
  segments.forEach((segment, index) => {
    const path = segments.slice(0, index + 1).join('/');
    if (!folders.has(path)) {
      const [, label, glyph, tone] = categories.find(([key]) => key === path) ??
        [path, endings[segment] ?? segment, 'Folder', 'structure'];
      folders.set(path, { path, label, glyph, tone, files: [] });
    }
    folders.get(path).files.push(file);
  });
}

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content) node.textContent = content;
  return node;
}

function setIcon(node, name) {
  // The sprite comes from the bundled Lucide icon set.
  node.querySelector(':scope > svg')?.remove();
  node.insertAdjacentHTML('afterbegin', icon(name));
}

function categoryIcon(folder) {
  const mark = element('span', 'category-icon');
  mark.style.setProperty('--tone', 'var(--group-' + folder.tone + ')');
  setIcon(mark, folder.glyph);
  return mark;
}

function fileButton(file, className, label, showDetails = false) {
  const button = element('button', className);
  button.type = 'button';
  button.dataset.path = file.path;
  button.title = file.path;
  setIcon(button, fileIcons[file.kind] ?? 'FileText');
  button.append(element('span', showDetails ? 'file-name' : 'row-name', label));
  if (showDetails) {
    if (file.summary) button.append(element('span', 'file-summary', file.summary));
    button.insertAdjacentHTML('beforeend', icon('ChevronRight'));
  }
  return button;
}

function folderTree(folder) {
  const branch = element('details');
  branch.dataset.folder = folder.path;
  const summary = element('summary');
  setIcon(summary, 'ChevronRight');
  summary.firstElementChild.classList.add('chevron');
  summary.append(categoryIcon(folder), element('span', 'row-name', folder.label), element('span', 'row-count', folder.files.length));
  const list = element('ul');
  for (const child of folders.values()) {
    if (parent(child.path) !== folder.path) continue;
    const row = element('li');
    row.append(folderTree(child));
    list.append(row);
  }
  for (const file of folder.files) {
    if (parent(file.path) !== folder.path) continue;
    const row = element('li');
    row.append(fileButton(file, '', file.path.split('/').at(-1)));
    list.append(row);
  }
  branch.append(summary, list);
  return branch;
}

function parent(path) {
  return path.substring(0, path.lastIndexOf('/'));
}

function buildExplorer() {
  const tree = byId('tree');
  tree.append(fileButton(manifest, '', 'Project overview'));
  for (const [path] of categories) {
    const folder = folders.get(path);
    tree.append(folderTree(folder));
    const card = element('section', 'package-card panel');
    const button = element('button');
    button.type = 'button';
    button.dataset.path = path;
    button.append(categoryIcon(folder), element('span', '', folder.label), element('span', 'row-count', folder.files.length + ' files'));
    button.insertAdjacentHTML('beforeend', icon('ChevronRight'));
    card.append(button);
    for (const file of folder.files.filter((item) => item.kind !== 'picture').slice(0, 2)) {
      card.append(fileButton(file, 'package-file', file.title, true));
    }
    byId('package-grid').append(card);
  }

  const stats = [
    [480, 'Parts', 'Boxes', 'mechanical/assembly.json'],
    [18, 'Joints', 'Workflow', 'mechanical/mates.json'],
    [4, 'Motions', 'Activity', 'mechanical/motions'],
    [31, 'Nets', 'Network', 'electrical/schematic/nets.json'],
    [7, 'Code files', 'CodeXml', 'code'],
    [12, 'Controls', 'Gamepad2', 'controls/controls.json'],
  ];
  for (const [count, name, glyph, path] of stats) {
    const button = element('button', 'metric');
    button.type = 'button';
    button.dataset.path = path;
    setIcon(button, glyph);
    const text = element('span');
    text.append(element('strong', '', count), element('small', '', name));
    button.append(text);
    byId('metrics').append(button);
  }
  const groups = [
    ['structure', 'Structure', 367], ['motion', 'Motion', 54],
    ['electronics', 'Electronics', 18], ['wiring', 'Wires', 39], ['cover', 'Covers', 2],
  ];
  for (const [tone, label, count] of groups) {
    const swatch = element('i');
    swatch.style.background = 'var(--group-' + tone + ')';
    const group = element('span', '', label + ' ' + count);
    group.prepend(swatch);
    byId('part-groups').append(group);
  }
  byId('package-count').textContent = files.length + ' files';
  const mib = files.reduce((sum, file) => sum + file.bytes, 0) / 1024 ** 2;
  byId('package-size').textContent = files.length + ' files · ' + mib.toFixed(2) + ' MiB';
}

function updateDetails() {
  byId('outline-name').textContent = project.name;
  byId('project-title').textContent = project.name;
  byId('description').textContent = project.description || 'Add a description';
  byId('created').textContent = dateFormat.format(new Date(project.createdAt));
  byId('updated').textContent = dateFormat.format(new Date(project.updatedAt));
  byId('projection').textContent = project.projection ?? 'First-angle';
}

function editDetails(open, focus = false) {
  if (open) {
    titleField.value = project.name;
    descriptionField.value = project.description;
    projectionField.value = project.projection ?? 'First-angle';
    titleField.setCustomValidity('');
  }
  byId('edit-details').hidden = !open;
  byId('details').hidden = open;
  byId('facts').hidden = open;
  if (focus) (open ? titleField : byId('edit')).focus();
}

function updateCover() {
  const light = document.documentElement.dataset.theme === 'light';
  cover.src = customCover || renderRoot + (light ? 'realistic-light.jpg' : 'realistic.jpg');
  cover.alt = customCover ? 'Custom project image for ' + project.name : 'Hexapod H1 3D model';
  cover.classList.toggle('custom-cover', Boolean(customCover));
  const caption = byId('cover-caption');
  caption.textContent = customCover ? 'Custom image' : '3D render';
  setIcon(caption, customCover ? 'Image' : 'Box');
  byId('restore-cover').hidden = !customCover;
}

function coverError(message = '') {
  const error = byId('cover-error');
  error.textContent = message;
  error.hidden = !message;
}

function setCover(url) {
  if (customCover) URL.revokeObjectURL(customCover);
  customCover = url;
  coverError();
  updateCover();
}

function renderFile(file, folder) {
  const card = element('section', 'file-card panel');
  card.append(element('h2', '', file?.title ?? folder.label));
  if (folder) {
    const list = element('ul');
    for (const item of folder.files) {
      const row = element('li');
      row.append(fileButton(item, 'package-file', item.title, true));
      list.append(row);
    }
    card.append(list);
  } else {
    card.append(element('p', '', file.summary ?? file.path));
    if (file.kind === 'picture') {
      const image = element('img', 'cover-file-preview');
      image.src = sampleRoot + file.path;
      image.alt = file.title;
      card.append(image);
    }
    const places = { assembly: 'Robot', mates: 'Robot', wires: 'Robot', motion: 'Motion',
      nets: 'Schematic', schematic: 'Schematic', picture: 'Schematic', pcb: 'PCB', code: 'Code',
      custom: 'Parts', library: 'Parts', controls: 'Robot', connections: 'Robot', extensions: 'Build', 'extension-file': 'Build' };
    const destination = file.path === 'mechanical/assembly-steps.json' ? 'Build' : places[file.kind];
    if (destination) {
      const label = 'Open in ' + destination;
      const button = element('button', 'button', label);
      button.type = 'button';
      button.dataset.demo = label;
      setIcon(button, 'ArrowUpRight');
      card.append(button);
    }
  }
  byId('file-overview').replaceChildren(card);
}

function paintView() {
  const explorer = mode === 'explorer';
  const file = fileMap.get(selected);
  const folder = folders.get(selected);
  const home = file === manifest;
  const source = explorer && selectedView === 'source' && file?.src;
  const headIcon = explorer ? (folder?.glyph ?? fileIcons[file?.kind] ?? 'FileText') : 'GitBranch';
  setIcon(byId('page-icon'), headIcon);
  byId('page-title').textContent = explorer ? (file?.title ?? folder.label) : 'Source control';
  byId('page-path').textContent = explorer ? selected : 'Git setup';
  byId('preview-switch').hidden = !explorer || !file?.src;
  byId('overview').hidden = !explorer || !home || Boolean(source);
  byId('file-overview').hidden = !explorer || home || Boolean(source);
  byId('source-view').hidden = !source;
  byId('git-view').hidden = explorer;
  byId('explorer').hidden = !explorer;
  byId('git-nav').hidden = explorer;
  if (source) byId('source-text').textContent = file.src;
  if (explorer && !home && !source) renderFile(file, folder);
  document.querySelectorAll('[data-mode]').forEach((button) => button.setAttribute('aria-pressed', button.dataset.mode === mode));
  document.querySelectorAll('[data-view]').forEach((button) => button.setAttribute('aria-pressed', button.dataset.view === selectedView));
  byId('sheet-body').scrollTop = 0;
}

function selectFile(path) {
  selected = path;
  selectedView = 'overview';
  for (let folder = folders.has(path) ? path : parent(path); folder; folder = parent(folder)) {
    byId('tree').querySelector('[data-folder="' + CSS.escape(folder) + '"]').open = true;
  }
  for (const button of byId('tree').querySelectorAll('[data-path]')) {
    const active = button.dataset.path === path;
    button.classList.toggle('selected', active);
    if (active) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  }
  paintView();
}

function notify(message) {
  const toast = byId('message');
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3600);
}

document.querySelectorAll('[data-icon]').forEach((node) => setIcon(node, node.dataset.icon));
buildExplorer();
updateDetails();
updateCover();
selectFile(manifest.path);

byId('theme').addEventListener('click', (event) => {
  const light = document.documentElement.dataset.theme === 'dark';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  const button = event.currentTarget;
  setIcon(button, light ? 'Moon' : 'Sun');
  button.title = light ? 'Switch to dark theme' : 'Switch to light theme';
  button.setAttribute('aria-label', button.title);
  updateCover();
});
byId('edit').addEventListener('click', () => editDetails(true, true));
byId('cancel-edit').addEventListener('click', () => editDetails(false, true));
titleField.addEventListener('input', () => titleField.setCustomValidity(''));
byId('edit-details').addEventListener('keydown', (event) => {
  if (event.key === 'Escape') editDetails(false, true);
});
byId('edit-details').addEventListener('submit', (event) => {
  event.preventDefault();
  const name = titleField.value.trim();
  if (!name) {
    titleField.setCustomValidity('Enter a project title.');
    titleField.reportValidity();
    return;
  }
  project.name = name;
  project.description = descriptionField.value.trim();
  project.projection = projectionField.value;
  project.updatedAt = new Date().toISOString();
  updateDetails();
  updateCover();
  editDetails(false, true);
  notify('Project details updated');
});
byId('cover-picker').addEventListener('click', () => imageFile.click());
imageFile.addEventListener('change', async () => {
  const file = imageFile.files[0];
  imageFile.value = '';
  if (!file) return;
  const request = ++imageRequest;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    coverError('Choose a PNG, JPEG or WebP image.');
    return;
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(url);
    if (request === imageRequest) coverError('This image could not be opened. Choose another file.');
    return;
  }
  if (request === imageRequest) setCover(url);
  else URL.revokeObjectURL(url);
});
byId('restore-cover').addEventListener('click', () => {
  ++imageRequest;
  setCover('');
  byId('cover-picker').focus();
});
document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const { path, mode: newMode, view, demo } = button.dataset;
  if (path) {
    const fromSheet = Boolean(button.closest('#sheet-body'));
    selectFile(path);
    if (fromSheet) byId('page-title').focus();
  }
  if (newMode) {
    mode = newMode;
    paintView();
  }
  if (view) {
    selectedView = view;
    paintView();
  }
  if (demo) notify(demo + ' · Opens in the desktop app');
});
