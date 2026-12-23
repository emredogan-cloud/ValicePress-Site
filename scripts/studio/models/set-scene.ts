/**
 * Draws a whole set standing on the ledge of /studio, in the light of the product pages
 * (`src/components/studio/layers/layer-light.ts`). Runs only in the headless browser of
 * `build-studio-sets.mjs`; no page loads it.
 *
 * Every set is seen by the same eye from the same place, so a millimetre is as long in
 * one picture as in the next, and the ledge and the wall behind it lie at the same
 * height in all of them. The picture holds the set and its shadows, nothing else.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Scene,
  ShadowMaterial,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from "three";

import { SHADE, SILK, daylight } from "../../../src/components/studio/layers/layer-light";
import { slabbed } from "../../../src/components/studio/layers/layer-mesh";

export interface SetPiece {
  /** Corners of the triangles, and per point x, y, z in millimetres (Y up) and the sky it sees. */
  corners: Uint32Array;
  points: Float32Array;
  sky: Float32Array;
  colour: string;
  /** How silky or metallic, 0 to 1. */
  silk: number;
  /** A flame: gives light of its own. */
  glows?: boolean;
  /** A picture on it, as a data address, and where on the picture each point lies. */
  picture?: string;
  on?: Float32Array;
}

/** The eye: 2.6 m away, looking down a little at a point 100 mm above the ledge. Units of 100 mm. */
const AWAY = 26;
const DOWN = 0.21;
const LOOK = 1;
/** Half the side of the window it looks through, where the things stand. */
const HALF = 7;
/** The ledge is 260 mm deep; the things stand in its middle. */
const DEEP = 1.3;

export interface SetPicture {
  png: string;
  /** Millimetres in the picture's own plane, X to the right from the set's middle, Y up: the picture, the set in it. */
  picture: [left: number, bottom: number, right: number, top: number];
  set: [left: number, bottom: number, right: number, top: number];
  /** The front edge of the ledge and the foot of the wall. */
  front: number;
  wall: number;
}

/** `px` is the number of pixels to a millimetre. */
export async function drawSet(pieces: SetPiece[], px: number): Promise<SetPicture> {
  const canvas = document.createElement("canvas");
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new Scene();
  const camera = new PerspectiveCamera((2 * Math.atan(HALF / AWAY) * 180) / Math.PI, 1, 5, 60);
  camera.position.set(0, LOOK + Math.sin(DOWN) * AWAY, Math.cos(DOWN) * AWAY);
  camera.lookAt(0, LOOK, 0);
  camera.updateMatrixWorld();

  const [sun, sky] = daylight();
  sun.position.multiplyScalar(1.7);
  sun.position.y += LOOK;
  sun.target.position.set(0, LOOK, 0);
  sun.shadow.mapSize.set(8192, 8192);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 6, far: 26 });
  scene.add(sun, sun.target, sky);

  const dark = new ShadowMaterial({ color: "#041c20", opacity: 0.32, transparent: true });
  const floor = new Mesh(new PlaneGeometry(20, DEEP * 2), dark);
  floor.rotation.x = -Math.PI / 2;
  const wall = new Mesh(new PlaneGeometry(20, 10), dark);
  wall.position.set(0, 5, -DEEP);
  floor.receiveShadow = wall.receiveShadow = true;
  scene.add(floor, wall);

  const paint = (map: MeshStandardMaterial["map"]) => {
    const skin = new MeshStandardMaterial({ roughness: 0.6, metalness: 0, map });
    skin.onBeforeCompile = (shader) => {
      shader.vertexShader = `attribute vec4 tone;attribute vec2 held;varying vec4 tint;varying float vOpen;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntint = tone;vOpen = held.x;")}`;
      shader.fragmentShader = `varying vec4 tint;varying float vOpen;\n${shader.fragmentShader
        .replace("#include <color_fragment>", `#include <color_fragment>\n${map ? "" : "diffuseColor.rgb=tint.rgb*(1.-.34*clamp(tint.a,0.,1.));"}`)
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nif(tint.a<-.5)totalEmissiveRadiance+=tint.rgb*.9;")
        .replace("#include <lights_fragment_end>", SILK.replaceAll("tint.a", "max(tint.a,0.)"))
        .replace("#include <aomap_fragment>", SHADE)}`;
    };
    skin.customProgramCacheKey = () => (map ? "picture" : "plain");
    return skin;
  };
  const plain = paint(null);

  const set = new Group();
  const ink = new Color();
  const all: Float32Array[] = [];
  for (const piece of pieces) {
    const points = piece.points.map((v) => v * 0.01);
    const { position, normal, held } = slabbed({ points, sky: piece.sky, corners: piece.corners, tall: 1e3 }, 0.5, 1);
    const tone = new Float32Array((position.length / 3) * 4);
    ink.set(piece.colour);
    for (let k = 0; k < tone.length; k += 4) tone.set([ink.r, ink.g, ink.b, piece.glows ? -1 : piece.silk], k);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(position, 3));
    geometry.setAttribute("normal", new BufferAttribute(normal, 3));
    geometry.setAttribute("held", new BufferAttribute(held, 2));
    geometry.setAttribute("tone", new BufferAttribute(tone, 4));
    let skin = plain;
    if (piece.picture && piece.on) {
      const uv = new Float32Array(piece.corners.length * 2);
      piece.corners.forEach((at, k) => uv.set([piece.on![at * 2], piece.on![at * 2 + 1]], k * 2));
      geometry.setAttribute("uv", new BufferAttribute(uv, 2));
      const map = await new TextureLoader().loadAsync(piece.picture);
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 16;
      skin = paint(map);
    }
    const mesh = new Mesh(geometry, skin);
    mesh.castShadow = mesh.receiveShadow = !piece.glows;
    mesh.frustumCulled = false;
    set.add(mesh);
    all.push(points);
  }
  scene.add(set);

  const v = new Vector3();
  const seen = (x: number, y: number, z: number) => {
    v.set(x, y, z).project(camera);
    return [v.x * HALF * 100, v.y * HALF * 100];
  };
  let [l, b, r, t] = [1e9, 1e9, -1e9, -1e9];
  for (const p of all)
    for (let k = 0; k < p.length; k += 3) {
      const [x, y] = seen(p[k], p[k + 1], p[k + 2]);
      [l, b, r, t] = [Math.min(l, x), Math.min(b, y), Math.max(r, x), Math.max(t, y)];
    }
  // Room for the shadows, which fall to the right and back.
  const frame: SetPicture["picture"] = [l - 12, b - 12, r + 230, t + 12];
  const [wide, high] = [Math.round((frame[2] - frame[0]) * px), Math.round((frame[3] - frame[1]) * px)];
  const more = Math.min(2, 6000 / wide);
  renderer.setPixelRatio(more);
  renderer.setSize(wide, high, false);
  const side = HALF * 200 * px;
  camera.setViewOffset(side, side, (frame[0] + HALF * 100) * px, (HALF * 100 - frame[3]) * px, wide, high);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);

  const flat = document.createElement("canvas");
  [flat.width, flat.height] = [wide, high];
  const g = flat.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(canvas, 0, 0, wide, high);
  camera.clearViewOffset();
  camera.updateProjectionMatrix();
  const result: SetPicture = { png: flat.toDataURL("image/png").split(",")[1], picture: frame, set: [l, b, r, t], front: seen(0, 0, DEEP)[1], wall: seen(0, 0, -DEEP)[1] };
  set.children.forEach((m) => (m as Mesh).geometry.dispose());
  renderer.dispose();
  renderer.forceContextLoss();
  return result;
}
