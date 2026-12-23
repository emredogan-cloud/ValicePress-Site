/**
 * A shirt on its hanger, with a drawing on each side: it can be turned, and the cloth
 * comes after the hanger, as cloth does.
 *
 * The same code draws the still pictures of /shirts (`scripts/studio/build-studio-shirts.mjs`),
 * so the drawing takes a picture's place without anything on the page moving. What the
 * picture shows is `WINDOW`; the rail itself belongs to the page.
 *
 * Nothing is drawn while nothing moves, or while the canvas is off the screen.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshDepthMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  NoColorSpace,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Scene,
  ShadowMaterial,
  TextureLoader,
  TubeGeometry,
  Vector3,
  Vector4,
  WebGLRenderer,
  type Texture,
} from "three";

import { SHADE, daylight } from "@/components/studio/layers/layer-light";

import { readShirt, sided } from "./shirt-mesh";
import { SEAMS, drawSeams } from "./shirt-seams";

export type Side = "front" | "back";

/** What a picture or the canvas shows, in units of 100 mm: the hook's axis is x = 0, the shoulder y = 0. */
export const WINDOW = { left: -3.9, top: 2.1, width: 9.3, height: 11.8 } as const;
/** The middle of the rail the ring lies over. */
export const RAIL = 1.77;
/** The turn a side is shown with: a little to the left, into the light. */
const LOOK: Record<Side, number> = { front: -0.24, back: Math.PI - 0.24 };

const FAR = 30;
const EYE = -3.3;
/** So many drawings stay in the graphics memory: three shirts, both sides. */
const MOST = 6;
/** From the shoulder to the hem. */
const TALL = 7.5;
/** Half the length of the hanger, as `tisort.py` dropped the cloth on it. */
const HALF_HANGER = 1.86;
/** How far the wall is behind the hook. */
const WALL = 1;

export interface ShirtScene {
  /** Puts a drawing on: the addresses of its two sides, null for a bare side. False when another was asked for meanwhile. */
  wear(front: string | null, back: string | null, cloth: string, side: Side): Promise<boolean>;
  cloth(colour: string): void;
  /** Leaves only one colour of the drawing; null brings the others back. */
  only(ink: string | null): void;
  /** Turns it until this side looks at us. */
  face(side: Side, now?: boolean): void;
  /** A hand on it: so many radians further. `letGo` hands it back, with the speed it has. */
  drag(by: number): void;
  letGo(speed: number): void;
  resize(width: number, height: number): void;
  rest(resting: boolean): void;
  destroy(): void;
}

export interface ShirtOptions {
  canvas: HTMLCanvasElement;
  mesh: string;
  still?: boolean;
  pixelRatio?: number;
  keep?: boolean;
  onLost?: () => void;
  /** Another side looks at us now. */
  onSide?: (side: Side) => void;
}

/** The cloth turns after the hanger: more, the lower it hangs. */
const HANGS = /* glsl */ `
attribute vec3 pattern;
attribute float sky;
uniform float uTwist;
varying vec3 vPattern;
varying float vOpen;
mat2 late() {
  float down = clamp(-position.y / ${TALL.toFixed(1)}, 0., 1.);
  float a = uTwist * down * sqrt(down);
  return mat2(cos(a), -sin(a), sin(a), cos(a));
}
`;

const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export async function createShirtScene({ canvas, mesh, still = false, pixelRatio, keep = false, onLost, onSide }: ShirtOptions): Promise<ShirtScene | null> {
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
  const camera = new PerspectiveCamera(20, 1, 10, 60);
  camera.position.set(0, EYE, FAR);
  camera.matrixAutoUpdate = true;
  const near = 10 / FAR;
  camera.projectionMatrix.makePerspective(WINDOW.left * near, (WINDOW.left + WINDOW.width) * near, (WINDOW.top - EYE) * near, (WINDOW.top - WINDOW.height - EYE) * near, 10, 60);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

  const [sun, sky] = daylight();
  Object.assign(sun.shadow.camera, { left: -6.4, right: 6.4, top: 6.4, bottom: -6.4, near: 1, far: 30 });
  sun.position.multiplyScalar(1.4);
  sun.position.y += EYE;
  sun.target.position.set(0, EYE, 0);
  sun.shadow.radius = 5;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target, sky);

  // ---- the shirt ----
  const shape = sided(await readShirt(mesh));
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(shape.position, 3));
  geometry.setAttribute("normal", new BufferAttribute(shape.normal, 3));
  geometry.setAttribute("pattern", new BufferAttribute(shape.pattern, 3));
  geometry.setAttribute("sky", new BufferAttribute(shape.sky, 1));
  const uv = new Float32Array(shape.sky.length * 2);
  for (let k = 0; k < shape.sky.length; k++) {
    uv[k * 2] = ((shape.pattern[k * 3] - SEAMS.left) / SEAMS.side) * 0.5 + shape.pattern[k * 3 + 2] * 0.5;
    uv[k * 2 + 1] = 1 - shape.pattern[k * 3 + 1] / SEAMS.side;
  }
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
  geometry.setIndex(new BufferAttribute(shape.corners, 1));

  const nothing = new DataTexture(new Uint8Array(4), 1, 1);
  nothing.needsUpdate = true;
  const seams = new CanvasTexture(drawSeams());
  seams.colorSpace = NoColorSpace;
  seams.anisotropy = 8;
  const uniforms = {
    uTwist: { value: 0 },
    uCloth: { value: new Color("#2a2b2f") },
    uFront: { value: nothing as Texture },
    uBack: { value: nothing as Texture },
    /** The one ink that stays, and how much the others have gone. */
    uOnly: { value: new Vector4(0, 0, 0, 0) },
  };
  const cloth = new MeshStandardMaterial({ roughness: 0.94, metalness: 0, side: DoubleSide, bumpMap: seams, bumpScale: 3.2 });
  cloth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      HANGS +
      shader.vertexShader
        .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal.xz=late()*objectNormal.xz;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.xz=late()*transformed.xz;vPattern=pattern;vOpen=sky;");
    shader.fragmentShader = `uniform vec3 uCloth;uniform vec4 uOnly;uniform sampler2D uFront;uniform sampler2D uBack;varying vec3 vPattern;varying float vOpen;\n${shader.fragmentShader
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        // The print area is 15 by 18 inches, 1.5 below the seam of the collar in front, 3 below it at the back.
        vec4 before=texture2D(uFront,vec2(vPattern.x/15.+.5,1.-(vPattern.y-4.8)/18.));
        vec4 behind=texture2D(uBack,vec2(.5-vPattern.x/15.,1.-(vPattern.y-3.95)/18.));
        vec4 art=vPattern.z>.5?behind:before;
        art.a*=1.-uOnly.a*.94*smoothstep(.03,.09,distance(sqrt(art.rgb),sqrt(uOnly.rgb)));
        diffuseColor.rgb=gl_FrontFacing?mix(uCloth,art.rgb,art.a):uCloth*.55;`,
      )
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        // The nap of the cotton: it catches light along every fold, also on black.
        float edge=1.-saturate(dot(normalize(vViewPosition),normal));
        reflectedLight.indirectDiffuse+=(.012+.075*edge*edge)*mix(vec3(1.),uCloth*9.,.35)*vOpen*(gl_FrontFacing?1.:.2);`,
      )
      .replace("#include <aomap_fragment>", SHADE)}`;
  };
  const shade = new MeshDepthMaterial({ side: DoubleSide });
  shade.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = HANGS + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.xz=late()*transformed.xz;");
  };
  const shirt = new Mesh(geometry, cloth);
  shirt.customDepthMaterial = shade;

  // ---- hanger, hook, and the ring on the rail ----
  const wood = new MeshStandardMaterial({ color: "#6a4327", roughness: 0.5 });
  const brass = new MeshStandardMaterial({ color: "#c8973b", roughness: 0.34, metalness: 0.35 });
  const hanger = new Mesh(hangerShape(), wood);
  const wire = (points: readonly (readonly [number, number, number])[], closed = false) =>
    new Mesh(new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed), 56, 0.024, 10, closed), brass);
  const hook = wire([[0, 0.1, 0], [0, 0.48, 0], [-0.03, 0.66, 0], [-0.14, 0.8, 0], [-0.2, 0.97, 0], [-0.14, 1.12, 0], [0, 1.18, 0], [0.14, 1.12, 0], [0.2, 0.98, 0], [0.17, 0.86, 0]]);
  const ring = wire(Array.from({ length: 16 }, (_, k) => [0, 1.52 + Math.sin((k / 8) * Math.PI) * 0.38, Math.cos((k / 8) * Math.PI) * 0.15] as const), true);

  const body = new Group().add(shirt, hanger, hook);
  for (const mesh of [shirt, hanger, hook, ring]) mesh.castShadow = true;
  shirt.receiveShadow = hanger.receiveShadow = true;
  scene.add(body, ring);

  const paint = new ShadowMaterial({ color: "#041c20", opacity: 0.3, transparent: true });
  paint.onBeforeCompile = (shader) => {
    shader.vertexShader = `varying vec2 vWall;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvWall=(modelMatrix*vec4(position,1.)).xy;")}`;
    // It thins out before the picture ends.
    const [right, foot] = [WINDOW.left + WINDOW.width, WINDOW.top - WINDOW.height];
    shader.fragmentShader = `varying vec2 vWall;\n${shader.fragmentShader.replace(
      "#include <tonemapping_fragment>",
      `gl_FragColor.a*=smoothstep(${right.toFixed(2)},${(right - 1).toFixed(2)},vWall.x)*smoothstep(${foot.toFixed(2)},${(foot + 0.8).toFixed(2)},vWall.y);\n#include <tonemapping_fragment>`,
    )}`;
  };
  const wall = new Mesh(new PlaneGeometry(40, 40), paint);
  wall.position.z = -WALL;
  wall.receiveShadow = true;
  wall.renderOrder = -1;
  paint.depthWrite = false;
  scene.add(wall);

  // ---- movement ----
  let angle = LOOK.back;
  let speed = 0;
  let twist = 0;
  let twisting = 0;
  /** Where it wants to come to rest; null while a hand has it. */
  let goal: number | null = angle;
  let gone = 0;
  let ink: string | null = null;
  let side: Side = "back";
  let [running, resting, dead] = [false, false, false];
  let [request, last, turn] = [0, 0, 0];

  function draw() {
    if (dead) return;
    body.rotation.y = angle;
    uniforms.uTwist.value = twist;
    renderer.render(scene, camera);
    const now: Side = Math.cos(angle) >= 0 ? "front" : "back";
    if (now !== side) onSide?.((side = now));
  }

  function step(now: number) {
    request = 0;
    if (dead || resting) {
      running = false;
      return;
    }
    const dt = Math.min(0.034, (now - last) / 1000);
    last = now;
    const before = speed;
    if (goal !== null) {
      speed += ((goal - angle) * 26 - speed * 6.4) * dt;
      angle += speed * dt;
    } else {
      // A hand turns it: the speed is what the hand did since the last picture.
      speed = dt > 0 ? turn / dt : 0;
      angle += turn;
      turn = 0;
    }
    twisting += (-twist * 62 - twisting * 4.6) * dt - Math.max(-9, Math.min(9, speed - before)) * 0.62;
    twist = Math.max(-1.1, Math.min(1.1, twist + twisting * dt));
    gone += ((ink ? 1 : 0) - gone) * (1 - Math.exp(-dt * 9));
    uniforms.uOnly.value.w = gone;
    const calm = goal !== null && Math.abs(goal - angle) < 0.0008 && Math.abs(speed) < 0.004 && Math.abs(twist) < 0.0015 && Math.abs(twisting) < 0.02 && Math.abs((ink ? 1 : 0) - gone) < 0.004;
    if (calm) {
      angle = goal!;
      speed = twist = twisting = 0;
      uniforms.uOnly.value.w = gone = ink ? 1 : 0;
    }
    draw();
    if (calm) running = false;
    else request = requestAnimationFrame(step);
  }
  function wake() {
    if (dead) return;
    if (still) {
      if (goal !== null) angle = goal;
      else angle += turn;
      turn = speed = twist = twisting = 0;
      uniforms.uOnly.value.w = gone = ink ? 1 : 0;
      return draw();
    }
    if (running || resting) return;
    running = true;
    last = performance.now();
    request = requestAnimationFrame(step);
  }

  // The drawings of the last shirts stay at hand: going back to one is instant.
  const loader = new TextureLoader();
  const drawings = new Map<string, Promise<Texture>>();
  const art = (url: string | null): Promise<Texture> => {
    if (!url) return Promise.resolve(nothing);
    const map =
      drawings.get(url) ??
      loader.loadAsync(url).then((map: Texture) => {
        map.colorSpace = SRGBColorSpace;
        map.minFilter = LinearMipmapLinearFilter;
        map.magFilter = LinearFilter;
        map.anisotropy = 8;
        return map;
      });
    drawings.delete(url);
    drawings.set(url, map);
    map.catch(() => drawings.delete(url));
    return map;
  };
  const tidy = () => {
    for (const [url, map] of drawings) {
      if (drawings.size <= MOST) return;
      drawings.delete(url);
      void map.then((m) => m.dispose());
    }
  };
  let asked = 0;

  const lost = (event: Event) => {
    event.preventDefault();
    onLost?.();
  };
  canvas.addEventListener("webglcontextlost", lost);

  return {
    async wear(front, back, colour, first) {
      const mine = ++asked;
      const maps = await Promise.all([art(front), art(back)]);
      if (dead || mine !== asked) return false;
      [uniforms.uFront.value, uniforms.uBack.value] = maps;
      tidy();
      uniforms.uCloth.value.set(colour);
      ink = null;
      gone = uniforms.uOnly.value.w = 0;
      side = first;
      angle = goal = LOOK[first];
      speed = twist = twisting = 0;
      draw();
      return true;
    },
    cloth(colour) {
      uniforms.uCloth.value.set(colour);
      wake();
      if (!running) draw();
    },
    only(next) {
      ink = next;
      if (next) {
        const c = new Color(next);
        uniforms.uOnly.value.set(c.r, c.g, c.b, uniforms.uOnly.value.w);
      }
      wake();
    },
    face(next, now = false) {
      // The shorter way round.
      goal = angle + wrap(LOOK[next] - angle);
      if (now) angle = goal;
      wake();
    },
    drag(by) {
      goal = null;
      turn += by;
      wake();
    },
    letGo(push) {
      // It runs on a little, then comes to rest with a side to us.
      speed = Math.max(-14, Math.min(14, push));
      const ahead = angle + speed * 0.32;
      const near = (["front", "back"] as const).map((s) => ahead + wrap(LOOK[s] - ahead)).sort((a, b) => Math.abs(a - ahead) - Math.abs(b - ahead))[0];
      goal = near;
      wake();
    },
    resize(width, height) {
      renderer.setPixelRatio(pixelRatio ?? Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height, false);
      if (!running) draw();
    },
    rest(value) {
      resting = value;
      if (!resting) wake();
    },
    destroy() {
      dead = true;
      if (request) cancelAnimationFrame(request);
      canvas.removeEventListener("webglcontextlost", lost);
      for (const map of drawings.values()) void map.then((m) => m.dispose());
      [geometry, hanger.geometry, hook.geometry, ring.geometry, wall.geometry, cloth, shade, wood, brass, paint, seams, nothing].forEach((thing) => thing.dispose());
      renderer.dispose();
    },
  };
}

/** The wooden hanger the cloth was dropped on: the shape `tisort.py` used, so the shoulders lie on it. */
function hangerShape(): BufferGeometry {
  const [n, m] = [48, 14];
  const position = new Float32Array((n + 1) * m * 3);
  const index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = -1 + (2 * i) / n;
    const x = HALF_HANGER * u;
    const out = Math.abs(u);
    const top = 0.19 - 0.236 * Math.abs(Math.sqrt(x * x + 0.03) - 0.17) ** 1.2;
    const end = out > 0.93 ? Math.max(0.12, Math.sqrt(Math.max(0, 1 - ((out - 0.93) / 0.07) ** 2))) : 1;
    for (let j = 0; j < m; j++) {
      const a = (2 * Math.PI * j) / m;
      position.set([x, top - 0.125 + Math.sin(a) * 0.125 * (1 - 0.28 * out ** 3) * end, -Math.cos(a) * (0.075 + 0.13 * out ** 1.6) * end], (i * m + j) * 3);
      if (i < n) {
        const [p, q] = [i * m + j, i * m + ((j + 1) % m)];
        index.push(p, q, q + m, p, q + m, p + m);
      }
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute("position", new BufferAttribute(position, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}
