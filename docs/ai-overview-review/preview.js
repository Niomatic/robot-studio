const routes = {
  board: {
    icon: '#i-ai',
    stage: 'Onboard board',
    detail: 'Runs your model on the robot',
    summary: 'Images or audio stay on the robot. Its board runs the model and gives the result to the robot’s code.',
  },
  computer: {
    icon: '#i-computer',
    stage: 'This computer',
    detail: 'Runs your model on your PC',
    summary: 'The robot sends data over Wi‑Fi or Ethernet. Your computer processes it and sends back the result.',
  },
  cloud: {
    icon: '#i-cloud',
    stage: 'Cloud server',
    detail: 'Runs your model on a server you set up',
    summary: 'The robot sends data to your server’s endpoint. That server runs the model and returns the result.',
  },
  api: {
    icon: '#i-api',
    stage: 'Online AI service',
    detail: 'Uses a model hosted by the provider',
    summary: 'The robot calls the provider’s API, which runs its own model and returns the result.',
  },
};

const routeOptions = document.querySelectorAll('.route-option');
const preview = document.querySelector('.flow-preview');
const stage = document.querySelector('#route-stage');
const routeIcon = document.querySelector('#route-icon');
const detail = document.querySelector('#route-detail');
const summary = document.querySelector('#route-summary');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function updateRouteMotion() {
  preview.querySelectorAll('.flow-signal').forEach((signal, index) => {
    signal.getAnimations().forEach((animation) => animation.cancel());
    if (reducedMotion.matches) return;
    signal.animate([
      { strokeDashoffset: '1.14', opacity: 0 },
      { opacity: .9, offset: .18 },
      { opacity: .9, offset: .78 },
      { strokeDashoffset: '.07', opacity: 0 },
    ], { delay: index * 160, duration: 830, easing: 'ease-out' });
  });
}

function previewRoute(key) {
  const route = routes[key];
  preview.dataset.route = key;
  routeOptions.forEach((option) => option.setAttribute('aria-pressed', String(option.dataset.route === key)));
  routeIcon.setAttribute('href', route.icon);
  stage.textContent = route.stage;
  detail.textContent = route.detail;
  summary.textContent = route.summary;
  updateRouteMotion();
}

reducedMotion.addEventListener('change', updateRouteMotion);
routeOptions.forEach((option) => option.addEventListener('click', () => previewRoute(option.dataset.route)));
previewRoute('computer');

document.querySelectorAll('[data-art]').forEach((spot) => {
  spot.innerHTML = window.overviewCardArt[spot.dataset.art];
});

const themeToggle = document.querySelector('#theme-toggle');
themeToggle.addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme !== 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeToggle.setAttribute('aria-pressed', String(dark));
  themeToggle.title = dark ? 'Turn on light mode' : 'Turn on dark mode';
  themeToggle.querySelector('use').setAttribute('href', dark ? '#i-sun' : '#i-moon');
});

const modelsFold = document.querySelector('#models-fold');
const modelsTree = document.querySelector('#models-tree');
function showModels(show) {
  modelsTree.hidden = !show;
  modelsFold.setAttribute('aria-expanded', String(show));
}

modelsFold.addEventListener('click', () => showModels(modelsTree.hidden));
document.querySelectorAll('[data-jump]').forEach((button) => button.addEventListener('click', () => {
  switch (button.dataset.jump) {
    case 'overview':
      document.querySelector('h1').focus();
      break;
    case 'add-model':
      document.querySelector('#add-heading').focus();
      break;
    case 'models-tree':
      showModels(true);
      modelsTree.querySelector('[data-entry="example"]').focus();
      break;
  }
}));

const entries = {
  vision: ['Add a vision model', 'The model picker opens with Vision selected. Choose a recommended model, search Hugging Face, or use your own files.'],
  voice: ['Add a voice model', 'The model picker opens with Voice recognition selected. Choose a model that turns spoken audio into text.'],
  motion: ['Add a motion model', 'The model picker opens with Robot motion selected. Choose a policy for your robot or open Training to create one.'],
  language: ['Add a language model', 'The model picker opens with Language & text selected. Choose a model for the text your robot needs to read or produce.'],
  import: ['Import model files', 'The file or folder form opens directly. Studio checks the files before you choose the model’s purpose and add it.'],
  training: ['Training', 'The Training page opens with your tasks and runs. Start a new run from that page.'],
  example: ['Status light classifier', 'The model page opens. Its lifecycle contains deployment, tests and monitoring for the selected destination.'],
};

const entryPreview = document.querySelector('#entry-preview');
document.querySelectorAll('[data-entry]').forEach((button) => button.addEventListener('click', () => {
  const [title, description] = entries[button.dataset.entry];
  document.querySelector('#entry-title').textContent = title;
  document.querySelector('#entry-description').textContent = description;
  entryPreview.showModal();
}));
