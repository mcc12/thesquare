import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { Document, NodeIO } from '@gltf-transform/core';
import type { Buffer, Material, Node, TypedArray } from '@gltf-transform/core';

/**
 * Generates the grey-box figure: a low-poly person about 1.75 m tall, standing on y = 0 and facing
 * +Z as glTF expects. Every part is skinned to one skeleton, so parts can be swapped and share
 * clips. Each vertex follows a single joint, which keeps the low-poly pieces rigid.
 *
 * Run `npm run models` to write `public/models/figure.glb`.
 */

type Vec3 = readonly [number, number, number];

interface JointSpec {
  readonly name: string;
  readonly parent: string | null;
  /** Position relative to the parent joint. */
  readonly at: Vec3;
}

const joints: readonly JointSpec[] = [
  { name: 'hips', parent: null, at: [0, 0.95, 0] },
  { name: 'spine', parent: 'hips', at: [0, 0.2, 0] },
  { name: 'chest', parent: 'spine', at: [0, 0.2, 0] },
  { name: 'head', parent: 'chest', at: [0, 0.17, 0] },
  { name: 'upperArmL', parent: 'chest', at: [0.26, 0.08, 0] },
  { name: 'lowerArmL', parent: 'upperArmL', at: [0, -0.3, 0] },
  { name: 'upperArmR', parent: 'chest', at: [-0.26, 0.08, 0] },
  { name: 'lowerArmR', parent: 'upperArmR', at: [0, -0.3, 0] },
  { name: 'upperLegL', parent: 'hips', at: [0.1, -0.05, 0] },
  { name: 'lowerLegL', parent: 'upperLegL', at: [0, -0.45, 0] },
  { name: 'upperLegR', parent: 'hips', at: [-0.1, -0.05, 0] },
  { name: 'lowerLegR', parent: 'upperLegR', at: [0, -0.45, 0] },
];

/** Linear base colors: noir greys, with skin kept distinct. */
const materials = {
  skin: [0.42, 0.29, 0.22],
  coat: [0.07, 0.07, 0.075],
  trousers: [0.045, 0.045, 0.05],
  shoes: [0.02, 0.02, 0.02],
  hat: [0.03, 0.03, 0.032],
  hair: [0.025, 0.016, 0.01],
  accent: [0.22, 0.02, 0.02],
  glass: [0.005, 0.005, 0.007],
} as const;

type MaterialName = keyof typeof materials;

/** A flat-shaded solid in the figure's bind pose, following one joint. */
interface Part {
  readonly joint: string;
  readonly material: MaterialName;
  readonly shape: Shape;
}

type Shape =
  | { readonly kind: 'box'; readonly center: Vec3; readonly size: Vec3 }
  | { readonly kind: 'prism'; readonly center: Vec3; readonly radius: number; readonly height: number; readonly sides: number };

const box = (joint: string, material: MaterialName, center: Vec3, size: Vec3): Part => ({
  joint,
  material,
  shape: { kind: 'box', center, size },
});

const prism = (joint: string, material: MaterialName, center: Vec3, radius: number, height: number): Part => ({
  joint,
  material,
  shape: { kind: 'prism', center, radius, height, sides: 8 },
});

/** `reach` is how far out from the middle the arm hangs, and `girth` how thick it is. */
const limbs = (side: 'L' | 'R', reach = 0.26, girth = 1): Part[] => {
  const x = side === 'L' ? 1 : -1;
  return [
    box(`upperArm${side}`, 'coat', [reach * x, 1.28, 0], [0.11 * girth, 0.32, 0.12 * girth]),
    box(`lowerArm${side}`, 'coat', [reach * x, 1.0, 0], [0.1 * girth, 0.28, 0.1 * girth]),
    box(`lowerArm${side}`, 'skin', [reach * x, 0.82, 0], [0.08 * girth, 0.1, 0.06]),
    box(`upperLeg${side}`, 'trousers', [0.1 * x, 0.68, 0], [0.14, 0.44, 0.15]),
    box(`lowerLeg${side}`, 'trousers', [0.1 * x, 0.26, 0], [0.12, 0.39, 0.13]),
    box(`lowerLeg${side}`, 'shoes', [0.1 * x, 0.04, 0.04], [0.12, 0.08, 0.24]),
  ];
};

const hairTop = box('head', 'hair', [0, 1.765, 0], [0.214, 0.035, 0.228]);
const hairBack = box('head', 'hair', [0, 1.69, -0.105], [0.212, 0.14, 0.02]);

/** Separate meshes, so a character shows only the parts it wears. */
const meshes: Record<string, readonly Part[]> = {
  body: [
    box('hips', 'trousers', [0, 0.95, 0], [0.32, 0.18, 0.2]),
    box('spine', 'coat', [0, 1.13, 0], [0.34, 0.22, 0.21]),
    box('chest', 'coat', [0, 1.37, 0], [0.42, 0.28, 0.24]),
    box('head', 'skin', [0, 1.64, 0.01], [0.2, 0.24, 0.22]),
    ...limbs('L'),
    ...limbs('R'),
  ],
  // Worn instead of `body`: narrower shoulders, a bust, a waist and wider hips.
  bodyCurved: [
    box('hips', 'trousers', [0, 0.95, 0], [0.37, 0.18, 0.22]),
    box('spine', 'coat', [0, 1.13, 0], [0.25, 0.22, 0.17]),
    box('chest', 'coat', [0, 1.37, 0], [0.34, 0.28, 0.2]),
    // Stays behind the tie.
    box('chest', 'coat', [0, 1.34, 0.095], [0.3, 0.11, 0.04]),
    box('head', 'skin', [0, 1.64, 0.01], [0.19, 0.24, 0.21]),
    ...limbs('L', 0.215, 0.85),
    ...limbs('R', 0.215, 0.85),
  ],
  hatFedora: [prism('head', 'hat', [0, 1.75, 0.01], 0.18, 0.02), prism('head', 'hat', [0, 1.81, 0.01], 0.11, 0.11)],
  hatCap: [prism('head', 'hat', [0, 1.78, 0], 0.125, 0.06), box('head', 'hat', [0, 1.76, 0.13], [0.18, 0.02, 0.09])],
  hatBowler: [
    prism('head', 'hat', [0, 1.755, 0.01], 0.145, 0.018),
    prism('head', 'hat', [0, 1.795, 0.005], 0.115, 0.065),
    prism('head', 'hat', [0, 1.84, 0.005], 0.08, 0.026),
  ],
  hatCloche: [
    prism('head', 'hat', [0, 1.73, -0.015], 0.15, 0.03),
    prism('head', 'hat', [0, 1.775, 0], 0.135, 0.065),
    prism('head', 'hat', [0, 1.822, 0], 0.095, 0.03),
  ],
  hairShort: [hairTop, hairBack],
  hairBob: [
    hairTop,
    box('head', 'hair', [0, 1.65, -0.11], [0.234, 0.24, 0.03]),
    box('head', 'hair', [0.112, 1.65, -0.015], [0.026, 0.22, 0.18]),
    box('head', 'hair', [-0.112, 1.65, -0.015], [0.026, 0.22, 0.18]),
  ],
  hairBun: [hairTop, hairBack, prism('head', 'hair', [0, 1.69, -0.14], 0.065, 0.09)],
  hairLong: [
    hairTop,
    // Stands clear of the back of the chest.
    box('head', 'hair', [0, 1.6, -0.133], [0.24, 0.34, 0.03]),
    box('head', 'hair', [0, 1.69, -0.11], [0.224, 0.15, 0.025]),
    box('head', 'hair', [0.114, 1.62, -0.035], [0.03, 0.28, 0.15]),
    box('head', 'hair', [-0.114, 1.62, -0.035], [0.03, 0.28, 0.15]),
  ],
  hairCurls: [
    hairTop,
    hairBack,
    prism('head', 'hair', [0, 1.775, 0.055], 0.055, 0.05),
    prism('head', 'hair', [0.06, 1.77, -0.035], 0.055, 0.05),
    prism('head', 'hair', [-0.06, 1.77, -0.035], 0.055, 0.05),
    ...[-1, 1].flatMap((x) => [
      prism('head', 'hair', [0.11 * x, 1.71, -0.01], 0.045, 0.075),
      prism('head', 'hair', [0.11 * x, 1.63, -0.045], 0.045, 0.08),
      prism('head', 'hair', [0.055 * x, 1.63, -0.11], 0.055, 0.09),
    ]),
  ],
  hairQuiff: [
    hairTop,
    hairBack,
    box('head', 'hair', [0, 1.8, 0.075], [0.18, 0.05, 0.09]),
    box('head', 'hair', [0, 1.79, 0.005], [0.19, 0.025, 0.09]),
  ],
  hairPonytail: [
    hairTop,
    hairBack,
    prism('head', 'hair', [0, 1.71, -0.135], 0.035, 0.05),
    box('head', 'hair', [0, 1.57, -0.15], [0.075, 0.26, 0.05]),
  ],
  belly: [prism('spine', 'coat', [0, 1.12, 0.03], 0.17, 0.25)],
  glasses: [
    box('head', 'glass', [0.048, 1.665, 0.126], [0.062, 0.042, 0.008]),
    box('head', 'glass', [-0.048, 1.665, 0.126], [0.062, 0.042, 0.008]),
    box('head', 'glass', [0, 1.678, 0.126], [0.036, 0.008, 0.006]),
  ],
  moustache: [box('head', 'hair', [0, 1.595, 0.127], [0.09, 0.024, 0.016])],
  // Skirts hang from the hips; the coat colour covers them.
  overcoat: [box('hips', 'coat', [0, 0.87, 0], [0.38, 0.2, 0.25]), box('hips', 'coat', [0, 0.66, 0], [0.41, 0.23, 0.27])],
  dress: [
    box('hips', 'coat', [0, 0.9, 0], [0.36, 0.14, 0.24]),
    box('hips', 'coat', [0, 0.74, 0], [0.41, 0.2, 0.27]),
    box('hips', 'coat', [0, 0.57, 0], [0.47, 0.16, 0.31]),
  ],
  tie: [
    box('chest', 'accent', [0, 1.49, 0.123], [0.075, 0.035, 0.012]),
    box('chest', 'accent', [0, 1.38, 0.122], [0.048, 0.2, 0.008]),
  ],
};

/** One rotation about X per key, in degrees. Positive swings a limb backwards. */
interface Track {
  readonly joint: string;
  readonly degrees: readonly number[];
}

interface Clip {
  readonly name: string;
  readonly times: readonly number[];
  readonly rotations: readonly Track[];
  readonly hipsHeight?: readonly number[];
}

const clips: readonly Clip[] = [
  {
    name: 'idle',
    times: [0, 1, 2],
    rotations: [
      { joint: 'chest', degrees: [0, -2, 0] },
      { joint: 'upperArmL', degrees: [2, 4, 2] },
      { joint: 'upperArmR', degrees: [2, 4, 2] },
    ],
  },
  {
    name: 'walk',
    times: [0, 0.25, 0.5, 0.75, 1],
    rotations: [
      { joint: 'upperLegL', degrees: [-25, 0, 25, 0, -25] },
      { joint: 'lowerLegL', degrees: [5, 10, 5, 40, 5] },
      { joint: 'upperLegR', degrees: [25, 0, -25, 0, 25] },
      { joint: 'lowerLegR', degrees: [5, 40, 5, 10, 5] },
      { joint: 'upperArmL', degrees: [20, 0, -20, 0, 20] },
      { joint: 'lowerArmL', degrees: [-15, -15, -25, -15, -15] },
      { joint: 'upperArmR', degrees: [-20, 0, 20, 0, -20] },
      { joint: 'lowerArmR', degrees: [-25, -15, -15, -15, -25] },
    ],
    hipsHeight: [0.95, 0.97, 0.95, 0.97, 0.95],
  },
  {
    name: 'talk',
    times: [0, 0.4, 0.8, 1.2, 1.6],
    rotations: [
      { joint: 'chest', degrees: [0, 2, 0, -2, 0] },
      { joint: 'head', degrees: [0, 9, -3, 6, 0] },
      { joint: 'upperArmL', degrees: [2, 4, 2, 4, 2] },
      { joint: 'upperArmR', degrees: [-18, -34, -20, -38, -18] },
      { joint: 'lowerArmR', degrees: [-50, -78, -52, -72, -50] },
    ],
  },
];

interface Geometry {
  positions: number[];
  normals: number[];
  joints: number[];
  indices: number[];
}

function addFace(geometry: Geometry, corners: readonly Vec3[], normal: Vec3, joint: number): void {
  const first = geometry.positions.length / 3;
  for (const corner of corners) {
    geometry.positions.push(...corner);
    geometry.normals.push(...normal);
    geometry.joints.push(joint, 0, 0, 0);
  }
  for (let i = 1; i < corners.length - 1; i++) {
    geometry.indices.push(first, first + i, first + i + 1);
  }
}

function addBox(geometry: Geometry, center: Vec3, size: Vec3, joint: number): void {
  const [cx, cy, cz] = center;
  const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2];
  const p = (x: number, y: number, z: number): Vec3 => [cx + x * hx, cy + y * hy, cz + z * hz];
  // Each face is wound counter-clockwise seen from outside.
  addFace(geometry, [p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1)], [1, 0, 0], joint);
  addFace(geometry, [p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1)], [-1, 0, 0], joint);
  addFace(geometry, [p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)], [0, 1, 0], joint);
  addFace(geometry, [p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)], [0, -1, 0], joint);
  addFace(geometry, [p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)], [0, 0, 1], joint);
  addFace(geometry, [p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1)], [0, 0, -1], joint);
}

function addPrism(geometry: Geometry, center: Vec3, radius: number, height: number, sides: number, joint: number): void {
  const [cx, cy, cz] = center;
  const top = cy + height / 2;
  const bottom = cy - height / 2;
  const ring = Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * Math.PI * 2;
    return [Math.sin(angle), Math.cos(angle)] as const;
  });
  const at = ([s, c]: readonly [number, number], y: number): Vec3 => [cx + s * radius, y, cz + c * radius];
  for (let i = 0; i < sides; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % sides];
    const mid = (i + 0.5) / sides * Math.PI * 2;
    addFace(geometry, [at(a, bottom), at(b, bottom), at(b, top), at(a, top)], [Math.sin(mid), 0, Math.cos(mid)], joint);
  }
  addFace(geometry, ring.map((corner) => at(corner, top)), [0, 1, 0], joint);
  addFace(geometry, ring.map((corner) => at(corner, bottom)).reverse(), [0, -1, 0], joint);
}

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** A rotation about X as a glTF quaternion (x, y, z, w). */
const aboutX = (degrees: number): number[] => [Math.sin(radians(degrees) / 2), 0, 0, Math.cos(radians(degrees) / 2)];

function bindPositions(): Map<string, Vec3> {
  const global = new Map<string, Vec3>();
  for (const joint of joints) {
    const base = joint.parent ? (global.get(joint.parent) as Vec3) : ([0, 0, 0] as const);
    global.set(joint.name, [base[0] + joint.at[0], base[1] + joint.at[1], base[2] + joint.at[2]]);
  }
  return global;
}

export function buildFigure(): Document {
  const document = new Document();
  document.getRoot().getAsset().generator = 'The Square figure script';
  const buffer = document.createBuffer();
  const scene = document.createScene('figure');

  const nodes = new Map<string, Node>();
  for (const joint of joints) {
    const node = document.createNode(joint.name).setTranslation([...joint.at]);
    nodes.set(joint.name, node);
    if (joint.parent) {
      (nodes.get(joint.parent) as Node).addChild(node);
    } else {
      scene.addChild(node);
    }
  }

  const bind = bindPositions();
  const inverseBind = joints.flatMap((joint) => {
    const [x, y, z] = bind.get(joint.name) as Vec3;
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1];
  });
  const skin = document
    .createSkin('figure')
    .setSkeleton(nodes.get('hips') as Node)
    .setInverseBindMatrices(accessor(document, buffer, 'MAT4', new Float32Array(inverseBind)));
  for (const joint of joints) {
    skin.addJoint(nodes.get(joint.name) as Node);
  }

  const materialNodes = new Map<MaterialName, Material>();
  for (const [name, [r, g, b]] of Object.entries(materials) as [MaterialName, Vec3][]) {
    materialNodes.set(name, document.createMaterial(name).setBaseColorFactor([r, g, b, 1]).setMetallicFactor(0).setRoughnessFactor(0.9));
  }

  const jointIndex = new Map(joints.map((joint, index) => [joint.name, index]));
  for (const [name, parts] of Object.entries(meshes)) {
    const mesh = document.createMesh(name);
    for (const material of Object.keys(materials) as MaterialName[]) {
      const geometry: Geometry = { positions: [], normals: [], joints: [], indices: [] };
      for (const part of parts.filter((candidate) => candidate.material === material)) {
        const joint = jointIndex.get(part.joint) as number;
        if (part.shape.kind === 'box') {
          addBox(geometry, part.shape.center, part.shape.size, joint);
        } else {
          addPrism(geometry, part.shape.center, part.shape.radius, part.shape.height, part.shape.sides, joint);
        }
      }
      if (geometry.indices.length === 0) continue;
      const vertices = geometry.positions.length / 3;
      const weights = new Float32Array(vertices * 4);
      for (let i = 0; i < vertices; i++) weights[i * 4] = 1;
      mesh.addPrimitive(
        document
          .createPrimitive()
          .setMaterial(materialNodes.get(material) as Material)
          .setAttribute('POSITION', accessor(document, buffer, 'VEC3', new Float32Array(geometry.positions)))
          .setAttribute('NORMAL', accessor(document, buffer, 'VEC3', new Float32Array(geometry.normals)))
          .setAttribute('JOINTS_0', accessor(document, buffer, 'VEC4', new Uint8Array(geometry.joints)))
          .setAttribute('WEIGHTS_0', accessor(document, buffer, 'VEC4', weights))
          .setIndices(accessor(document, buffer, 'SCALAR', new Uint16Array(geometry.indices))),
      );
    }
    scene.addChild(document.createNode(name).setMesh(mesh).setSkin(skin));
  }

  for (const clip of clips) {
    const animation = document.createAnimation(clip.name);
    const times = accessor(document, buffer, 'SCALAR', new Float32Array(clip.times));
    const channel = (joint: string, path: 'rotation' | 'translation', values: number[], type: 'VEC3' | 'VEC4'): void => {
      const sampler = document
        .createAnimationSampler()
        .setInput(times)
        .setOutput(accessor(document, buffer, type, new Float32Array(values)))
        .setInterpolation('LINEAR');
      animation.addSampler(sampler);
      animation.addChannel(
        document.createAnimationChannel().setTargetNode(nodes.get(joint) as Node).setTargetPath(path).setSampler(sampler),
      );
    };
    for (const track of clip.rotations) {
      channel(track.joint, 'rotation', track.degrees.flatMap(aboutX), 'VEC4');
    }
    if (clip.hipsHeight) {
      channel('hips', 'translation', clip.hipsHeight.flatMap((y) => [0, y, 0]), 'VEC3');
    }
  }

  return document;
}

function accessor(
  document: Document,
  buffer: Buffer,
  type: 'SCALAR' | 'VEC3' | 'VEC4' | 'MAT4',
  array: TypedArray,
) {
  return document.createAccessor().setType(type).setArray(array).setBuffer(buffer);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = fileURLToPath(new URL('../../public/models/figure.glb', import.meta.url));
  const bytes = await new NodeIO().writeBinary(buildFigure());
  writeFileSync(out, bytes);
  console.log(`Wrote ${out} (${bytes.byteLength} bytes)`);
}
