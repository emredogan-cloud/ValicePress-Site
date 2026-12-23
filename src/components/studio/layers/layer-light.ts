/**
 * What every drawing of the studio shares: the eye, the daylight, the shadow on the
 * ground, and how a filament answers the light. The part on a product page
 * (`layer-scene.ts`) and the sets on the shelves of /studio
 * (`scripts/studio/models/set-scene.ts`) look like one room because of this.
 */
import { DirectionalLight, HemisphereLight, Mesh, PerspectiveCamera, PlaneGeometry, ShadowMaterial } from "three";

export const FOV = 24;
/** The camera looks down by this much, so that a rim shows its opening. */
export const DOWN = 0.19;
export const FAR = 10;
/** The side of the square the camera sees where the thing stands, in units. */
export const ROOM = 2 * FAR * Math.tan((FOV * Math.PI) / 360);
export const GOLD = "#c8973b";

export function eye(): PerspectiveCamera {
  const camera = new PerspectiveCamera(FOV, 1, 1, 40);
  camera.position.set(0, Math.sin(DOWN) * FAR, Math.cos(DOWN) * FAR);
  camera.lookAt(0, 0, 0);
  return camera;
}

/** Daylight from the upper left, as on the ledge; the sky fills the shade. */
export function daylight(): [DirectionalLight, HemisphereLight] {
  const sun = new DirectionalLight("#fff1d9", 3.1);
  sun.position.set(-4.6, 6.2, 5.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 2, far: 18 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.014;
  sun.shadow.radius = 4;
  return [sun, new HemisphereLight("#eef5ff", "#b39d7c", 1.8)];
}

/** The ground: nothing but the shadow, which thins out `reach` units away from the foot, so it never ends at an edge. */
export function ground(reach: number): { floor: Mesh; paint: ShadowMaterial } {
  const paint = new ShadowMaterial({ color: "#041c20", opacity: 0.34, transparent: true });
  paint.onBeforeCompile = (shader) => {
    shader.vertexShader = `varying vec2 vFloor;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvFloor = position.xy;")}`;
    shader.fragmentShader = `varying vec2 vFloor;\n${shader.fragmentShader.replace("#include <tonemapping_fragment>", `gl_FragColor.a *= 1. - smoothstep(.7, ${reach.toFixed(2)}, length(vFloor));\n#include <tonemapping_fragment>`)}`;
  };
  const floor = new Mesh(new PlaneGeometry(30, 30), paint);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  return { floor, paint };
}

/**
 * Silk filament: a broad soft window in it, and a second, low one from the floor. Wants
 * `tint` (red, green, blue, how silky) and `vOpen` (the share of the sky a point sees).
 */
export const SILK = /* glsl */ `#include <lights_fragment_end>
        vec3 mirror=reflect(-normalize(vViewPosition),normal);
        float silk=smoothstep(.2,.97,dot(mirror,vec3(-.5,.66,.56)))*.95+smoothstep(.35,1.,dot(mirror,vec3(.72,-.1,.68)))*.2+.09*mirror.y+.1;
        reflectedLight.indirectSpecular+=tint.a*silk*mix(tint.rgb,vec3(1.,.86,.6),.22)*1.5*vOpen;`;
/** A groove sees little sky and is dark. */
export const SHADE = /* glsl */ `float shade=mix(.22,1.,pow(vOpen,1.35));reflectedLight.indirectDiffuse*=shade;reflectedLight.directDiffuse*=mix(.72,1.,vOpen);`;
