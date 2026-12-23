/**
 * The nave and the round hall, put together from the five pieces of `hall.bin`.
 *
 * Four bays of nave lead to the arch; behind it sixteen sides stand round the tower, three
 * of them open to the nave; below the hall's floor the same sixteen go down with the
 * shelves; and a gilded spire stands on the tower. Every piece is one instanced draw for
 * each half, so all of it is some thirty draws.
 *
 * Kept as a class outside React: it is built once when its files are in, and each frame
 * tells it where the reader is.
 */
import {
  BufferAttribute,
  BufferGeometry,
  type Camera,
  DoubleSide,
  Group,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  type Material,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Plane,
  type Scene,
  type ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";

import type { HallFiles } from "./hall-files";
import { HALL_FLOOR, beamMaterial, floorMaterial, glassMaterial, haloMaterial, wallMaterial } from "./hall-look";
import { type Piece, type Run, mirrored } from "./hall-mesh";

/** One bay to the next, and where the first pier stands, from the tower's axis. */
const BAY = 7.5;
const FIRST_PIER = 15.2;
const BAYS = 4;
const SIDES = 16;
/** The sides of the round hall that open into the nave. */
const OPEN = [7, 8, 9];
/** Where the shaft begins, and where it ends as it was drawn: twelve shelves down. */
const SHAFT_TOP = -3.3;
const SHAFT_BOTTOM = -15.7;

const UP = new Vector3(0, 1, 0);
const turn = (k: number, of: number) => new Matrix4().makeRotationAxis(UP, (k * 2 * Math.PI) / of);

/** Attributes shared by every run of a piece. */
function attributes(piece: Piece) {
  return {
    position: new BufferAttribute(piece.points, 3),
    light: new BufferAttribute(piece.light, 2),
    kind: new BufferAttribute(piece.kind, 1),
    glass: new BufferAttribute(piece.glass, 2),
    index: new BufferAttribute(piece.corners, 1),
  };
}

function halos(lights: readonly { at: readonly [number, number, number]; size: number; tint: readonly [number, number, number]; flame?: boolean }[]) {
  const g = new InstancedBufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute("place", new InstancedBufferAttribute(new Float32Array(lights.flatMap((l) => [...l.at, l.size])), 4));
  g.setAttribute("tint", new InstancedBufferAttribute(new Float32Array(lights.flatMap((l) => [...l.tint, l.flame ? 1 : 0])), 4));
  g.instanceCount = lights.length;
  return g;
}

/** The way the sun falls: low from the right, and a little towards the door. */
const SUN = new Vector3(-0.7662, -0.5446, 0.3411);

/** Sunlight in the air: three sheets behind each other from every window on the right, down to the floor or the far wall. */
function beams() {
  const points: number[] = [];
  const along: number[] = [];
  const corners: number[] = [];
  const sheet = (x: number, y: number, z: number, height: number, end: (from: Vector3) => number) => {
    const first = points.length / 3;
    for (const across of [0, 1]) {
      const from = new Vector3(x, y + (across - 0.5) * height, z);
      const to = from.clone().addScaledVector(SUN, end(from));
      points.push(...from.toArray(), ...to.toArray());
      along.push(0, across, 1, across);
    }
    corners.push(first, first + 1, first + 3, first, first + 3, first + 2);
  };
  const toFloor = (from: Vector3) => (HALL_FLOOR - from.y) / SUN.y;
  const toWall = (from: Vector3) => Math.min(toFloor(from), (-5.2 - from.x) / SUN.x);
  for (let i = 0; i < BAYS; i++) {
    const z = FIRST_PIER + (i + 0.5) * BAY;
    for (const dz of [-1.7, 0, 1.7]) sheet(10.4, 3.04, z + dz, dz === 0 ? 5.6 : 4.2, toFloor);
    for (const dz of [-0.8, 0.8]) sheet(5.7, 12.1, z + dz, 3.2, toWall);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  g.setAttribute("along", new BufferAttribute(new Float32Array(along), 2));
  g.setIndex(corners);
  return g;
}

export class HallModel {
  readonly group = new Group();
  private readonly nave = new Group();
  private readonly shaft = new Group();
  /** What the floor does not mirror: itself, and what is under it. */
  private readonly unmirrored: { visible: boolean }[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: Material[] = [];
  private readonly mirror: { target: WebGLRenderTarget; camera: PerspectiveCamera; at: Matrix4 } | null;
  private readonly floors: ShaderMaterial[] = [];

  constructor(
    private readonly files: HallFiles,
    { mirrors, bottom }: { mirrors: boolean; bottom: number },
  ) {
    this.mirror = mirrors
      ? {
          target: new WebGLRenderTarget(16, 16, {
            type: HalfFloatType,
            generateMipmaps: true,
            minFilter: LinearMipmapLinearFilter,
            magFilter: LinearFilter,
          }),
          camera: new PerspectiveCamera(),
          at: new Matrix4(),
        }
      : null;
    const { pieces } = files;
    this.group.add(this.nave, this.shaft);

    // The nave: each side has its own light, so left and right are two sets of draws.
    const bays = Array.from({ length: BAYS }, (_, i) => new Matrix4().makeTranslation(0, 0, FIRST_PIER + i * BAY));
    const arch = [new Matrix4().makeTranslation(0, 0, FIRST_PIER)];
    for (const right of [true, false]) {
      const light = right ? files.right : files.left;
      const bay = right ? pieces.bay : mirrored(pieces.bay);
      const at = attributes(bay);
      this.draw(this.nave, at, bay.rest, wallMaterial(light, files.stone), bays);
      this.draw(this.nave, at, bay.panes, glassMaterial(files.glass, [0, 0, 0, 0], right ? 1.5 : 0.62), bays);
      this.floor(this.nave, at, bay.floor, light, bays);
      const crossing = right ? pieces.arch : mirrored(pieces.arch);
      const there = attributes(crossing);
      this.draw(this.nave, there, crossing.rest, wallMaterial(files.hall, files.stone), arch);
      this.floor(this.nave, there, crossing.floor, files.hall, arch);
    }

    // The round hall, the shaft under it and the spire: halves, turned round the axis.
    const sides = Array.from({ length: SIDES }, (_, k) => turn(k, SIDES));
    const closed = sides.filter((_, k) => !OPEN.includes(k));
    const stretch = new Matrix4()
      .makeTranslation(0, SHAFT_TOP, 0)
      .multiply(new Matrix4().makeScale(1, (bottom - SHAFT_TOP) / (SHAFT_BOTTOM - SHAFT_TOP), 1))
      .multiply(new Matrix4().makeTranslation(0, -SHAFT_TOP, 0));
    const hall = wallMaterial(files.hall, files.stone, { local: true });
    const gilt = wallMaterial(files.hall, files.stone, { local: true, side: DoubleSide });
    const windows = glassMaterial(files.glass, [0, 1, 1, 0], 0.95);
    for (const half of [false, true]) {
      const side = half ? mirrored(pieces.side) : pieces.side;
      const at = attributes(side);
      this.draw(this.group, at, side.low, hall, sides);
      this.draw(this.group, at, side.rest, hall, closed);
      this.draw(this.group, at, side.panes, windows, closed);
      // Under the nave's own pavement where the two meet.
      const ring = this.floor(this.group, at, side.floor, files.hall, sides);
      ring.polygonOffset = true;
      ring.polygonOffsetFactor = ring.polygonOffsetUnits = 2;
      const well = half ? mirrored(pieces.shaft) : pieces.shaft;
      this.draw(this.shaft, attributes(well), well.rest, hall, sides.map((m) => m.clone().multiply(stretch)));
      const spire = half ? mirrored(pieces.spire) : pieces.spire;
      this.draw(this.group, attributes(spire), spire.rest, gilt, Array.from({ length: 8 }, (_, k) => turn(k, 8)));
    }

    this.lights(bottom);
  }

  private draw(into: Group, at: ReturnType<typeof attributes>, run: Run, material: Material, places: readonly Matrix4[]) {
    if (run.count === 0) return null;
    const g = new BufferGeometry();
    g.setAttribute("position", at.position);
    g.setAttribute("light", at.light);
    g.setAttribute("kind", at.kind);
    g.setAttribute("glass", at.glass);
    g.setIndex(at.index);
    g.setDrawRange(run.start, run.count);
    const mesh = new InstancedMesh(g, material, places.length);
    places.forEach((m, i) => mesh.setMatrixAt(i, m));
    // The pieces surround the reader: none is ever wholly out of view.
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    // The books are what a pointer finds.
    mesh.raycast = () => undefined;
    into.add(mesh);
    this.geometries.push(g);
    if (!this.materials.includes(material)) this.materials.push(material);
    return mesh;
  }

  private floor(into: Group, at: ReturnType<typeof attributes>, run: Run, light: Texture, places: readonly Matrix4[]) {
    const material = floorMaterial(light, this.files.floor, this.mirror?.target.texture ?? null, this.mirror?.at ?? new Matrix4());
    this.floors.push(material);
    const mesh = this.draw(into, at, run, material, places);
    if (mesh) this.unmirrored.push(mesh);
    return material;
  }

  private lights(bottom: number) {
    const candle = [0.66, 0.32, 0.1] as const;
    const nave: Parameters<typeof halos>[0][number][] = [];
    for (const e of [1, -1]) {
      for (let i = 0; i <= BAYS; i++) nave.push({ at: [e * 4.72, HALL_FLOOR + 3.99, FIRST_PIER + i * BAY], size: 2.9, tint: candle, flame: true });
      for (let i = 0; i < BAYS; i++) {
        const z = FIRST_PIER + (i + 0.5) * BAY;
        const s = e > 0 ? 1 : 0.34;
        nave.push({ at: [e * 10.5, 3.2, z], size: 10, tint: [0.12 * s, 0.05 * s, 0.017 * s] });
        nave.push({ at: [e * 5.8, 12.2, z], size: 7, tint: [0.2 * s, 0.085 * s, 0.03 * s] });
      }
    }
    const hall: typeof nave = [
      { at: [0, 2.1, 0], size: 4.2, tint: [0.42, 0.21, 0.07] },
      { at: [0, 4.9, 0], size: 3.0, tint: [0.5, 0.26, 0.09] },
    ];
    const well: typeof nave = [];
    for (let k = 0; k < SIDES; k++) {
      const at = (radius: number, y: number): [number, number, number] => {
        const v = new Vector3(0, y, radius).applyMatrix4(turn(k, SIDES));
        return [v.x, v.y, v.z];
      };
      if (!OPEN.includes((k + 8) % SIDES)) {
        hall.push({ at: at(15.9, 3.0), size: 5.6, tint: [0.035, 0.15, 0.16] });
        hall.push({ at: at(15.9, 11.7), size: 6.4, tint: [0.16, 0.08, 0.13] });
      }
      const depth = (y: number) => SHAFT_TOP + ((y - SHAFT_TOP) * (bottom - SHAFT_TOP)) / (SHAFT_BOTTOM - SHAFT_TOP);
      for (const h of [-6.0, -12.35]) well.push({ at: at(12.9, depth(HALL_FLOOR + h) + 0.42), size: 2.4, tint: candle, flame: true });
    }
    const soft = haloMaterial();
    this.materials.push(soft);
    for (const [into, list] of [[this.nave, nave], [this.group, hall], [this.shaft, well]] as const) {
      const mesh = new Mesh(halos(list), soft);
      mesh.frustumCulled = false;
      mesh.raycast = () => undefined;
      mesh.renderOrder = 2;
      into.add(mesh);
      this.geometries.push(mesh.geometry);
    }
    const sun = new Mesh(beams(), beamMaterial());
    sun.frustumCulled = false;
    sun.raycast = () => undefined;
    sun.renderOrder = 1;
    this.nave.add(sun);
    this.unmirrored.push(sun);
    this.geometries.push(sun.geometry);
    this.materials.push(sun.material);
  }

  /** Before a frame is drawn. `p`: the reader's progress, −1 at the door. */
  prepare(p: number, gl: WebGLRenderer, scene: Scene, camera: Camera) {
    // Behind the reader once the shelves are reached.
    this.nave.visible = p < 0.6;
    const mirror = this.mirror;
    if (!mirror) return;
    const polish = 1 - Math.min(1, Math.max(0, (p - 0.1) / 0.4));
    for (const m of this.floors) m.uniforms.uPolish.value = polish;
    if (polish > 0) this.reflect(mirror, gl, scene, camera as PerspectiveCamera);
  }

  private reflect({ target, camera, at }: NonNullable<HallModel["mirror"]>, gl: WebGLRenderer, scene: Scene, eye: PerspectiveCamera) {
    const size = gl.getDrawingBufferSize(new Vector2());
    const width = Math.min(1024, Math.round(size.x / 2));
    const height = Math.max(1, Math.round((width * size.y) / size.x));
    if (target.width !== width || target.height !== height) target.setSize(width, height);

    // The reader's eye under the floor, looking up as far as it looked down.
    eye.updateMatrixWorld();
    const place = new Vector3().setFromMatrixPosition(eye.matrixWorld);
    const ahead = new Vector3(0, 0, -1).transformDirection(eye.matrixWorld);
    camera.position.set(place.x, 2 * HALL_FLOOR - place.y, place.z);
    camera.up.set(0, 1, 0).transformDirection(eye.matrixWorld);
    camera.up.y *= -1;
    camera.lookAt(camera.position.x + ahead.x, camera.position.y - ahead.y, camera.position.z + ahead.z);
    camera.near = eye.near;
    camera.far = eye.far;
    camera.updateMatrixWorld();
    camera.projectionMatrix.copy(eye.projectionMatrix);
    at.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);

    // Nothing under the floor belongs in the picture: the near plane is laid along the floor (Lengyel).
    const floor = new Plane(new Vector3(0, 1, 0), -HALL_FLOOR).applyMatrix4(camera.matrixWorldInverse);
    const clip = new Vector4(floor.normal.x, floor.normal.y, floor.normal.z, floor.constant);
    const e = camera.projectionMatrix.elements;
    const q = new Vector4((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x;
    e[6] = clip.y;
    e[10] = clip.z + 1 - 0.003;
    e[14] = clip.w;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    this.shaft.visible = false;
    for (const o of this.unmirrored) o.visible = false;
    const before = gl.getRenderTarget();
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, camera);
    gl.setRenderTarget(before);
    for (const o of this.unmirrored) o.visible = true;
    this.shaft.visible = true;
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const m of this.floors) m.dispose();
    this.mirror?.target.dispose();
  }
}
