import * as THREE from 'three';
import type { MaterialKind } from '@core/types';
import type { BuiltMesh } from '@/three/build';
import type { Drawn } from '@/three/display';

/** What a copy is made of until it is dressed: nothing that is drawn. */
const UNDRESSED = new THREE.MeshBasicMaterial({ visible: false });

const forCopies = new WeakMap<THREE.LineBasicMaterial, THREE.LineBasicMaterial>();

/**
 * The same lines, for many copies drawn in one go: each copy stands where its own matrix says. three does this by
 * itself for instanced meshes only; for lines the shader is told to with its own switch.
 * shortcut: relies on three's `USE_INSTANCING` shader define (r187); if a new three renames it, the edge lines of all copies lie on one — look at "Shaded with edges" after upgrading three.
 */
function instanced(lines: THREE.LineBasicMaterial): THREE.LineBasicMaterial {
  let made = forCopies.get(lines);
  if (!made) {
    made = lines.clone();
    made.defines = { ...made.defines, USE_INSTANCING: '' };
    forCopies.set(lines, made);
  }
  return made;
}

/**
 * One shape drawn many times: the copies of a part in a robot. A robot of thousands of
 * parts is a few dozen shapes; drawn one by one, every copy costs a draw for each kind of
 * material it is of and one more for its edges. Here all copies of a shape are one
 * instanced draw per kind of material and one for the edges, whatever their number — and
 * where a copy stands is one matrix in a buffer that all of those draws share, written in
 * place when it moves.
 *
 * A copy is told by its number: a hit on the set carries it as `instanceId`.
 */
export class InstanceSet {
  /** Everything the set draws, to put in the scene. */
  readonly object = new THREE.Group();
  /** Where each copy stands: sixteen numbers a copy. */
  private readonly matrices: THREE.InstancedBufferAttribute;
  private readonly meshes: { kind: MaterialKind; mesh: THREE.InstancedMesh }[];
  private readonly lines: THREE.LineSegments<THREE.InstancedBufferGeometry, THREE.LineBasicMaterial> | null = null;
  private readonly slots: ((matrix: THREE.Matrix4) => void)[] = [];

  /** `faces`: the shape, a mesh for each kind of material; `edges`: its edge lines, if it has any; `room`: the most copies it can hold. */
  constructor(faces: readonly BuiltMesh[], edges: THREE.BufferGeometry | null, readonly room: number) {
    this.matrices = new THREE.InstancedBufferAttribute(new Float32Array(room * 16), 16);
    this.matrices.setUsage(THREE.DynamicDrawUsage);
    this.meshes = faces.map(({ material: kind, geometry }) => {
      const mesh = new THREE.InstancedMesh(geometry, UNDRESSED, 0);
      mesh.instanceMatrix = this.matrices;
      this.object.add(mesh);
      return { kind, mesh };
    });
    const position = edges?.getAttribute('position');
    if (this.meshes.length && position?.count) {
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.setAttribute('position', position);
      geometry.setAttribute('instanceMatrix', this.matrices);
      geometry.instanceCount = 0;
      // The copies are found by their faces: the lines take no part in culling, in picking or in measuring the robot.
      geometry.boundingBox = new THREE.Box3();
      geometry.boundingSphere = new THREE.Sphere();
      this.lines = new THREE.LineSegments(geometry);
      // Not drawn until dressed: the lines' own material does not know of the copies.
      this.lines.visible = false;
      this.lines.frustumCulled = false;
      this.lines.raycast = () => {};
      this.object.add(this.lines);
    }
  }

  /** How many copies are drawn: the first so many of the numbers. */
  get count(): number {
    return this.meshes[0]?.mesh.count ?? 0;
  }

  set count(count: number) {
    if (count > this.room) throw new Error(`A set with room for ${this.room} copies cannot draw ${count}.`);
    for (const { mesh } of this.meshes) mesh.count = count;
    if (this.lines) this.lines.geometry.instanceCount = count;
    this.moved();
  }

  /** The copy of this number stands here (in the frame of `object`). The same function every time it is asked for. */
  slot(number: number): (matrix: THREE.Matrix4) => void {
    return (this.slots[number] ??= (matrix) => {
      matrix.toArray(this.matrices.array, number * 16);
      this.moved();
    });
  }

  /** The materials of a display style — and whether the edges are drawn, and shadows thrown and taken. Nothing is built again for it. */
  dress(style: Drawn): void {
    for (const { kind, mesh } of this.meshes) {
      mesh.material = style.faces[kind];
      mesh.castShadow = mesh.receiveShadow = style.shadows;
    }
    if (!this.lines) return;
    this.lines.visible = style.edges !== null;
    if (style.edges) this.lines.material = instanced(style.edges);
  }

  /** Frees what the graphics card holds for the set. The shape itself is not the set's: other sets draw it too. */
  dispose(): void {
    for (const { mesh } of this.meshes) mesh.dispose();
    if (!this.lines) return;
    // Disposing a geometry frees the buffers of all its attributes — and the edge positions are the shape's own, shared.
    const { geometry } = this.lines;
    const position = geometry.getAttribute('position');
    geometry.deleteAttribute('position');
    geometry.dispose();
    geometry.setAttribute('position', position);
  }

  /** A copy moved, came or went: the matrices are sent to the graphics card again, and where the set as a whole lies is measured again when next asked. */
  private moved(): void {
    this.matrices.needsUpdate = true;
    for (const { mesh } of this.meshes) {
      mesh.boundingSphere = null;
      mesh.boundingBox = null;
    }
  }
}
