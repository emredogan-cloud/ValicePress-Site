/**
 * The object on a product page: one printed part that can be turned, painted in
 * the colours its files come in, and pulled apart into the slabs a printer lays.
 *
 * The same code draws the still picture a page shows before this arrives
 * (`scripts/studio/build-studio-stills.mjs`), so the drawing takes the picture's
 * place without anything on the page moving: `frame` puts the part where the
 * picture has it.
 *
 * Nothing is drawn while nothing changes, or while the canvas is off the screen.
 */
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  Scene,
  Vector3,
  Vector4,
  WebGLRenderer,
  type WebGLProgramParametersWithUniforms,
} from "three";

import { DOWN, GOLD, ROOM, SHADE, SILK, daylight, eye, ground } from "./layer-light";
import { readMesh, slabbed, type LayerMesh } from "./layer-mesh";

/** A filament from a height upwards, in millimetres. The first starts at 0. */
export type Band = readonly [from: number, colour: string];

export interface LayerPart {
  mesh: string;
  /** Printed standing up, or lying down with its face to the ceiling and hung up afterwards. */
  lies: "upright" | "flat";
  /** The turn it is shown with, in radians. */
  turn: number;
}

/** Where the part stands in the canvas: the middle and the side of the picture's square, in CSS pixels. */
export interface Frame {
  x: number;
  y: number;
  side: number;
}

/** A height in the print and where its slab ends on the canvas, in CSS pixels. */
export interface Mark {
  mm: number;
  x: number;
  y: number;
}

export interface LayerScene {
  /** False if another part was asked for before this one arrived, or the scene is gone. */
  show(part: LayerPart, bands: readonly Band[]): Promise<boolean>;
  paint(bands: readonly Band[]): void;
  /** 0 together, 1 apart. The scene follows with a little weight; `now` skips that. */
  apart(to: number, now?: boolean): void;
  /** Turns it by so many radians; `push` lets it run on after the hand has left. */
  turn(by: number, push?: boolean): void;
  resize(width: number, height: number, frame: Frame): void;
  /** Off the screen: no work. */
  rest(resting: boolean): void;
  /** The corners of the part in the picture's square, 0 to 1, and how many millimetres the square's side is where it stands. */
  measure(): { left: number; top: number; right: number; bottom: number; foot: number; mm: number };
  destroy(): void;
}

const INSIDE = "#eab04a";

const ease = (t: number) => t * t * (3 - 2 * t);

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  still?: boolean;
  pixelRatio?: number;
  /** For the picture maker: keep the drawing readable. */
  keep?: boolean;
  onLost?: () => void;
  /** After every drawing: how far it is open, and three heights to write beside it. */
  onDrawn?: (open: number, marks: readonly Mark[]) => void;
}

/** In every shader: a point goes with its slab, and what lies outside the slab is left away. */
const SLAB_POINT = /* glsl */ `
attribute vec2 held;
uniform vec3 uSlab;
varying float vHigh;
varying vec2 vEnds;
`;
const SLAB_MOVE = /* glsl */ `
#include <begin_vertex>
vHigh = position.y;
vEnds = vec2(held.y < .5 ? -9. : held.y * uSlab.y, held.y > uSlab.x - 1.5 ? 99. : (held.y + 1.) * uSlab.y);
transformed.y += (held.y - (uSlab.x - 1.) * .5) * uSlab.z;
`;
const SLAB_CUT = /* glsl */ `
uniform vec3 uSlab;
varying float vHigh;
varying vec2 vEnds;
float inSlab() {
  if (uSlab.z <= 0.) return 1.;
  float edge = max(fwidth(vHigh) * .5, 1e-5);
  return smoothstep(-edge, edge, vHigh - vEnds.x) * smoothstep(-edge, edge, vEnds.y - vHigh);
}
`;

export function createLayerScene({ canvas, still = false, pixelRatio, keep = false, onLost, onDrawn }: SceneOptions): LayerScene | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: keep, powerPreference: "low-power" });
  } catch {
    return null;
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new Scene();
  const camera = eye();
  scene.add(...daylight());
  const { floor, paint: floorPaint } = ground(3.1);
  scene.add(floor);

  // The colour depends only on the height in the print, so one paint does for every slab.
  const slab = { uSlab: { value: new Vector3(9, 1, 0) } };
  const paintbox = {
    uFrom: { value: new Vector4(0, 1e3, 1e3, 1e3) },
    /** Red, green, blue, and how silky. */
    uPaint: { value: Array.from({ length: 4 }, () => new Vector4(1, 1, 1, 0)) },
    uGrain: { value: 0 },
  };
  const cutUp = (shader: WebGLProgramParametersWithUniforms, before: string, after: string) => {
    Object.assign(shader.uniforms, slab);
    shader.vertexShader = SLAB_POINT + shader.vertexShader.replace("#include <begin_vertex>", SLAB_MOVE);
    shader.fragmentShader = SLAB_CUT + shader.fragmentShader.replace(before, `${before}\n${after}`);
  };
  const LEAVE = "float inside=inSlab();if(inside<.004)discard;diffuseColor.a*=inside;";

  const skin = new MeshStandardMaterial({ roughness: 0.6, metalness: 0, alphaToCoverage: true });
  skin.onBeforeCompile = (shader) => {
    cutUp(shader, "#include <clipping_planes_fragment>", LEAVE);
    Object.assign(shader.uniforms, paintbox);
    shader.vertexShader = `varying float vOpen;\n${shader.vertexShader.replace("vHigh = position.y;", "vHigh = position.y;vOpen = held.x;")}`;
    shader.fragmentShader = `varying float vOpen;uniform vec4 uFrom;uniform vec4 uPaint[4];uniform float uGrain;\n${shader.fragmentShader
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec4 tint=uPaint[0];
        if(vHigh>=uFrom.y)tint=uPaint[1];
        if(vHigh>=uFrom.z)tint=uPaint[2];
        if(vHigh>=uFrom.w)tint=uPaint[3];
        // The passes of the nozzle, eight to a line: finer than that, a screen cannot show them.
        float at=vHigh/.016,wide=fwidth(at);
        float line=smoothstep(.34,.5,abs(fract(at)-.5))*(1.-smoothstep(.3,.75,wide))*uGrain;
        diffuseColor.rgb=tint.rgb*(1.-.15*line)*(1.-.34*tint.a);`,
      )
      .replace("#include <lights_fragment_end>", SILK)
      .replace("#include <aomap_fragment>", SHADE)}`;
  };
  // What a cut opens: seen from behind, the far wall of the slab, in one flat amber.
  const cut = new MeshBasicMaterial({ color: INSIDE, side: BackSide, toneMapped: false, alphaToCoverage: true });
  cut.onBeforeCompile = (shader) => cutUp(shader, "#include <clipping_planes_fragment>", LEAVE);
  const shade = new MeshDepthMaterial();
  shade.onBeforeCompile = (shader) => cutUp(shader, "#include <clipping_planes_fragment>", "if(inSlab()<.5)discard;");

  const outer = new Mesh(new BufferGeometry(), skin);
  const inner = new Mesh(outer.geometry, cut);
  outer.castShadow = outer.receiveShadow = true;
  outer.customDepthMaterial = shade;
  // The slabs leave the part's own box when they come apart.
  outer.frustumCulled = inner.frustumCulled = false;
  const body = new Group().add(outer, inner);
  const whole = new Group().add(body);
  whole.rotation.order = "YXZ";
  scene.add(whole);

  let part: LayerPart | null = null;
  /** How far each slab reaches from the axis, in the part's own units: where its height is written. */
  let ends: number[] = [];
  let size = { width: 1, height: 1 };
  let count = 9;
  let tall = 1;
  let scale = 1;
  let reach = 1;

  let t = 0;
  let to = 0;
  let angle = 0;
  let speed = 0;
  let running = false;
  let resting = false;
  let last = 0;
  let gone = false;
  let request = 0;
  let asked: AbortController | null = null;

  const v = new Vector3();
  const ink = new Color();

  async function show(next: LayerPart, bands: readonly Band[]) {
    asked?.abort();
    const mine = (asked = new AbortController());
    let mesh: LayerMesh;
    try {
      mesh = await readMesh(next.mesh, mine.signal);
    } catch (error) {
      if (gone || mine.signal.aborted) return false;
      throw error;
    }
    if (gone || mine.signal.aborted) return false;
    part = next;
    tall = mesh.tall;
    count = next.lies === "upright" ? 9 : Math.max(4, Math.min(6, Math.round(mesh.tall / 0.02)));

    const { position, normal, held } = slabbed(mesh, 0.5, count);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(position, 3));
    geometry.setAttribute("normal", new BufferAttribute(normal, 3));
    geometry.setAttribute("held", new BufferAttribute(held, 2));
    outer.geometry.dispose();
    outer.geometry = inner.geometry = geometry;

    // The part's size decides how large it is drawn: everything it can turn into has to fit the square.
    const p = mesh.points;
    let round = 0;
    let wide = 0;
    for (let k = 0; k < p.length; k += 3) {
      round = Math.max(round, p[k] * p[k] + p[k + 2] * p[k + 2]);
      wide = Math.max(wide, Math.abs(p[k]), Math.abs(p[k + 2]));
    }
    round = Math.sqrt(round);
    ends = Array.from({ length: count }, () => 0);
    for (let k = 0; k < held.length; k += 2) {
      const o = (k / 2) * 3;
      const far = next.lies === "upright" ? Math.hypot(position[o], position[o + 2]) : position[o + 2];
      ends[held[k + 1]] = Math.max(ends[held[k + 1]], far);
    }
    reach = next.lies === "upright" ? Math.max(tall * 0.5 + round * Math.sin(DOWN), round * 0.98) : wide * 1.02;
    scale = (ROOM * 0.455) / reach;
    angle = next.turn;
    speed = 0;
    setBands(bands);
    draw();
    return true;
  }

  function setBands(bands: readonly Band[]) {
    const from = [1e3, 1e3, 1e3, 1e3];
    bands.slice(0, 4).forEach(([mm, colour], k) => {
      // A face that lies exactly at a change is the top of the layer below it, and keeps that layer's color.
      from[k] = mm / 100 + (k ? 2e-4 : 0);
      ink.set(colour);
      paintbox.uPaint.value[k].set(ink.r, ink.g, ink.b, colour === GOLD ? 1 : 0);
    });
    paintbox.uFrom.value.set(from[0], from[1], from[2], from[3]);
  }

  function pose() {
    if (!part) return;
    const e = ease(t);
    paintbox.uGrain.value = 0.35 + 0.65 * e;
    body.position.y = -tall / 2;
    if (part.lies === "upright") {
      slab.uSlab.value.set(count, tall / count, tall * 0.112 * e);
      body.rotation.y = angle;
      whole.rotation.set(0.42 * e, 0, -0.62 * e);
      whole.scale.setScalar(scale * (1 - 0.31 * e));
      whole.position.y = -0.02 * e;
      floor.position.y = -(tall / 2) * scale;
    } else {
      // Its face to us; the slabs come forward one after the other.
      slab.uSlab.value.set(count, tall / count, reach * 0.42 * e);
      body.rotation.y = 0;
      whole.rotation.set(Math.PI / 2, angle - 0.62 * e, 0);
      whole.scale.setScalar(scale * (1 - 0.3 * e));
      whole.position.y = 0;
      floor.position.y = -reach * scale * 0.98;
    }
    floorPaint.opacity = 0.34 * Math.max(0, 1 - e * 4);
    floor.visible = floorPaint.opacity > 0.01;
  }

  function draw() {
    if (!part || gone) return;
    pose();
    renderer.render(scene, camera);
    if (onDrawn) onDrawn(ease(t), marks());
  }

  /** Low, middle and high: the slabs whose heights are written beside them. */
  function marks(): Mark[] {
    const { x: n, y: thick, z: gap } = slab.uSlab.value;
    const list = count > 6 ? [1, 4, 7] : [0, Math.floor(count / 2), count - 1];
    return list.map((k) => {
      const along = (k + 0.5) * thick - tall / 2 + (k - (n - 1) / 2) * gap;
      if (part!.lies === "upright") v.set(ends[k] * 1.03, along, 0);
      else v.set(0, along, ends[k] * 1.03);
      v.applyMatrix4(whole.matrixWorld).project(camera);
      return { mm: (k + 0.5) * thick * 100, x: (v.x / 2 + 0.5) * size.width, y: (0.5 - v.y / 2) * size.height };
    });
  }

  function step(now: number) {
    request = 0;
    if (gone || resting) {
      running = false;
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += (to - t) * (still ? 1 : 1 - Math.exp(-dt * 8));
    if (Math.abs(to - t) < 0.0006) t = to;
    angle += speed * dt;
    speed *= Math.exp(-dt * 2.8);
    draw();
    if (t !== to || Math.abs(speed) > 0.02) request = requestAnimationFrame(step);
    else running = false;
  }
  function wake() {
    if (running || resting || gone) return;
    running = true;
    last = performance.now();
    request = requestAnimationFrame(step);
  }

  const lost = (event: Event) => {
    event.preventDefault();
    gone = true;
    onLost?.();
  };
  canvas.addEventListener("webglcontextlost", lost);

  return {
    show,
    paint(bands) {
      setBands(bands);
      wake();
    },
    apart(value, now = false) {
      to = Math.min(1, Math.max(0, value));
      if (now) t = to;
      wake();
    },
    turn(by, push = false) {
      if (push && !still) speed = by;
      else angle += by;
      wake();
    },
    resize(width, height, frame) {
      renderer.setPixelRatio(pixelRatio ?? Math.min(window.devicePixelRatio, width < 700 ? 1.75 : 1.6));
      renderer.setSize(width, height, false);
      size = { width, height };
      camera.aspect = width / height;
      // The square of the picture, magnified and moved to its place: a flat enlargement, so the drawing keeps its shape.
      camera.zoom = frame.side / height;
      camera.setViewOffset(width, height, width / 2 - frame.x, height / 2 - frame.y, width, height);
      camera.updateProjectionMatrix();
      if (still || !running) draw();
    },
    rest(value) {
      resting = value;
      if (!resting) wake();
    },
    measure() {
      pose();
      whole.updateMatrixWorld(true);
      camera.updateMatrixWorld();
      const at = outer.geometry.getAttribute("position");
      let [left, top, right, bottom] = [1, 1, 0, 0];
      const matrix = body.matrixWorld;
      for (let k = 0; k < at.count; k++) {
        v.fromBufferAttribute(at, k).applyMatrix4(matrix).project(camera);
        const x = v.x / 2 + 0.5;
        const y = 0.5 - v.y / 2;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      // Where the axis meets the ground: the line a shelf's edge should keep in front of.
      v.set(0, floor.position.y, 0).project(camera);
      const foot = 0.5 - v.y / 2;
      return { left, top, right, bottom, foot, mm: (ROOM / scale) * 100 };
    },
    destroy() {
      gone = true;
      asked?.abort();
      if (request) cancelAnimationFrame(request);
      canvas.removeEventListener("webglcontextlost", lost);
      outer.geometry.dispose();
      floor.geometry.dispose();
      [skin, cut, shade, floorPaint].forEach((paint) => paint.dispose());
      renderer.dispose();
    },
  };
}
