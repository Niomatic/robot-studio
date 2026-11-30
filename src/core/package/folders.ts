/** The standard folders of a project package, in the words the Project place and the agents are given. */
export const FOLDERS: Record<string, { label: string; what: string }> = {
  mechanical: { label: 'Mechanical', what: 'The robot as a thing: its parts and sub-assemblies, how they hold and move, its wires and its motions.' },
  'mechanical/motions': { label: 'Motions', what: 'What the robot does, one motion per file.' },
  electrical: { label: 'Electrical', what: 'The circuit: as a schematic and as copper.' },
  'electrical/schematic': { label: 'Schematic', what: 'What is connected to what, and where each symbol sits on the sheet.' },
  'electrical/schematic/pictures': { label: 'Pictures', what: 'The pictures of the boards and modules, shown on their symbols so each is recognised at a glance.' },
  'electrical/pcb': { label: 'PCB', what: 'The boards: outline, footprints and copper.' },
  code: { label: 'Code', what: 'The programs on the boards: real source files, one folder per controller.' },
  controls: { label: 'Controls', what: 'What the robot can be told to do, and how commands reach it.' },
  agent: { label: 'For the agent', what: 'Notes the person wrote for the AI agent in the window, each on what it is about, and where the agent stands with each: waiting, taken, done.' },
  ai: { label: 'AI', what: 'The robot\'s AI models: what each is, where it came from and which computer it runs on.' },
  'ai/models': { label: 'Models', what: 'The files of each model — its weights and configuration — one folder per model.' },
  extensions: { label: 'Apps & tools', what: 'Extensions: programs made for this robot that run on a computer, not on its boards — a control panel, the installer of one board, a script that builds its system image. Each in a folder of its own, kept as it is.' },
  custom: { label: 'Custom parts', what: 'Parts designed for this robot and made: their features, material and process.' },
  guides: { label: 'Build guides', what: 'Guides and pictures for this robot’s manufacturing steps, by module and step.' },
  library: { label: 'Library', what: 'The standard parts this robot uses, bought: a copy of each, so the project opens anywhere.' },
  assets: { label: 'Assets', what: 'Files other files refer to.' },
  'assets/models': { label: 'Models', what: 'Geometry imported from STEP and STL files.' },
};

/** The folder a file of the package is in ('' for the project folder itself). */
export const folderOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')));
