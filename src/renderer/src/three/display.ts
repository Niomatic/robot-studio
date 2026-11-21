import * as THREE from 'three';
import type { ViewDisplay } from '@core/robotView';
import type { MaterialKind, Theme } from '@core/types';
import { HIGHLIGHT, MATERIALS, MATERIALS_AGENT, MATERIALS_FADED, MATERIALS_GHOST, MATERIALS_PROBLEM, MATERIALS_REVEALED, MATERIALS_SELECTED, MATERIALS_STUDIO } from '@/three/build';
import { EDGE_MATERIAL } from '@/three/solidMesh';
import { SCENE } from '@/three/theme';

/** Selection is blue in the view. A selection revealed from the Parts library is green. */
export type PartLook = 'normal' | 'selected' | 'revealed' | 'agent' | 'problem' | 'ghost' | 'faded';

type Faces = Record<MaterialKind, THREE.Material>;

/** How a part is drawn in a display style (brief 135). */
export interface Drawn {
  /** Its faces, by the kind of material they are of. */
  faces: Faces;
  /** Its edge lines; null draws none. */
  edges: THREE.LineBasicMaterial | null;
  /** A wire's tube. */
  tube: THREE.Material;
  /** It throws and takes shadows. */
  shadows: boolean;
}

const SHADED: Record<PartLook, Faces> = { normal: MATERIALS, selected: MATERIALS_SELECTED, revealed: MATERIALS_REVEALED, agent: MATERIALS_AGENT, problem: MATERIALS_PROBLEM, ghost: MATERIALS_GHOST, faded: MATERIALS_FADED };
const STUDIO: Record<PartLook, Faces> = { ...MATERIALS_STUDIO, revealed: MATERIALS_REVEALED, ghost: MATERIALS_GHOST, faded: MATERIALS_FADED };
const revealedEdges = new THREE.LineBasicMaterial({ color: HIGHLIGHT.revealed, depthTest: false, depthWrite: false, transparent: true, opacity: 0.86 });

// Wireframe: the faces are not drawn, but still there to be clicked — a part is picked by its body, as in the other styles.
const unseen = new THREE.MeshBasicMaterial({ visible: false });
const UNSEEN: Faces = { metal: unseen, plastic: unseen, rubber: unseen, pcb: unseen, emissive: unseen };

/** The lines of a wireframe: in a colour that stands out from the theme's background, and in the colour of what a part's look says. */
function wireframe(look: PartLook, theme: Theme): Pick<Drawn, 'edges' | 'tube'> {
  const color = look in HIGHLIGHT ? HIGHLIGHT[look as keyof typeof HIGHLIGHT] : SCENE[theme].wire;
  // Lines that lie over each other add up: where the robot is dense it is brighter, and still a drawing.
  const opacity = look === 'ghost' ? 0.08 : look === 'faded' ? 0.18 : look === 'normal' ? 0.5 : 1;
  const material = { color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 };
  // A wire is as thick as it is, where an edge is a hairline: fainter, so that it does not outweigh the parts.
  return { edges: new THREE.LineBasicMaterial(material), tube: new THREE.MeshBasicMaterial({ ...material, transparent: true, opacity: opacity * 0.55, depthWrite: false }) };
}

const cache = new Map<string, Drawn>();

/** The materials of a part with this look, in this display style. The same object every time: nothing is drawn again for asking. */
export function drawn(display: ViewDisplay, look: PartLook, theme: Theme): Drawn {
  const context = look === 'ghost' || look === 'faded';
  // Only a wireframe's lines depend on the theme.
  const key = `${display}|${look}|${display === 'wireframe' ? theme : ''}`;
  let made = cache.get(key);
  if (!made) {
    const faces = display === 'wireframe' ? UNSEEN : display === 'realistic' ? STUDIO[look] : SHADED[look];
    made =
      display === 'wireframe'
        ? { faces, ...wireframe(look, theme), ...(look === 'revealed' ? { edges: revealedEdges } : {}), shadows: false }
        : { faces, edges: look === 'revealed' ? revealedEdges : display === 'edges' && !context ? EDGE_MATERIAL : null, tube: faces.rubber, shadows: display === 'realistic' && !context };
    cache.set(key, made);
  }
  return made;
}
