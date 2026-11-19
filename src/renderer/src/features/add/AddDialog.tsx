import { CircuitBoard, FolderPlus, Gamepad2, Package, PencilRuler, X, type LucideIcon } from 'lucide-react';
import { useApp, type AddKind } from '@/state/store';
import { CatalogPicker } from './CatalogPicker';
import { NewAssembly } from './NewAssembly';
import { NewBoard } from './NewBoard';
import { NewControl } from './NewControl';
import { NewDesign } from './NewDesign';
import './add.css';

/** The things that can be added to a robot, each said in a line: nobody has to guess what a button means (brief 53). */
const KINDS: { id: AddKind; icon: LucideIcon; title: string; what: string }[] = [
  { id: 'part', icon: Package, title: 'Part', what: 'From the catalogue: motors, bearings, boards, screws — and parts already designed for this robot' },
  { id: 'assembly', icon: FolderPlus, title: 'Sub-assembly', what: 'A named section of the robot — a leg, the body — that keeps its parts together' },
  { id: 'design', icon: PencilRuler, title: 'New design', what: 'A part made to measure — a plate, a bracket, a shaft — to print or machine' },
  { id: 'board', icon: CircuitBoard, title: 'Circuit board', what: 'A board of this project as its PCB makes it — it follows its PCB, and is edited there' },
  { id: 'control', icon: Gamepad2, title: 'Control', what: 'Something the robot can be told to do — walk, turn, a lamp — and how commands reach it' },
];

/** One dialog for everything that is added to the robot. It opens on "Part"; the others are a click away. */
export function AddDialog() {
  const kind = useApp((s) => s.addDialog);
  const setKind = useApp((s) => s.setAddDialog);
  if (!kind) return null;
  const close = () => setKind(null);
  return (
    <div className="backdrop" onMouseDown={close}>
      <div className="dialog add-dialog" role="dialog" aria-label="Add to the robot" onMouseDown={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <h2>Add to the robot</h2>
          <span className="grow" />
          <button className="icon-btn" title="Close (Esc)" onClick={close}>
            <X size={16} />
          </button>
        </div>
        <div className="add-kinds">
          {KINDS.map(({ id, icon: Icon, title, what }) => (
            <button key={id} className={`add-kind ${kind === id ? 'on' : ''}`} onClick={() => setKind(id)}>
              <Icon size={20} />
              <span>
                <b>{title}</b>
                <small>{what}</small>
              </span>
            </button>
          ))}
        </div>
        {kind === 'part' ? <CatalogPicker onDone={close} /> : kind === 'assembly' ? <NewAssembly onDone={close} /> : kind === 'board' ? <NewBoard onDone={close} /> : kind === 'control' ? <NewControl onDone={close} /> : <NewDesign onDone={close} />}
      </div>
    </div>
  );
}
