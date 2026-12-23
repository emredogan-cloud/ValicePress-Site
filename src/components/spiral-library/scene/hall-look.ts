/**
 * The stone, the glass and the light of the hall round the tower.
 *
 * NO LIGHT IS WORKED OUT HERE. How much light reaches each part of the building, and in
 * which colour, was worked out once, in Blender, and lies in three pictures (`light-right`,
 * `light-left`, `light-hall`): the sun falls from the right through the coloured glass, a
 * candle burns on every pier. These shaders only put the stone's own face under it, so the
 * whole nave is a handful of cheap draws even on a phone.
 *
 * Everything is worked out in linear light and leaves through three's own
 * `colorspace_fragment`, so the same materials draw the picture on screen and the one
 * mirrored in the floor.
 */
import { Color, CustomBlending, DoubleSide, FrontSide, Matrix4, OneFactor, OneMinusSrcColorFactor, type Side, ShaderMaterial, type Texture, Vector4 } from "three";

/** The height of the pavement the reader walks on. */
export const HALL_FLOOR = -2.35;

const COMMON = /* glsl */ `
  precision highp float;
  varying vec3 vAt;
  varying vec3 vTile;
  varying vec2 vLight;
  varying float vKind;
  uniform sampler2D uLight;
  uniform vec3 uHaze;

  /* The pictures hold the cube root of the light, so the dark parts keep their steps. */
  vec3 lightHere() {
    vec3 c = texture2D(uLight, vLight).rgb;
    vec3 l = c * c * c * 6.0;
    /* What the sun and the candles do not reach is lit by the glass: blue-green. */
    float y = dot(l, vec3(0.30, 0.59, 0.11));
    /* Beside a window in the sun the stone still shows its joints. */
    l /= 1.0 + 0.45 * max(0.0, y - 0.55);
    return l * mix(vec3(0.36, 0.84, 1.10), vec3(1.16, 0.97, 0.78), smoothstep(0.12, 0.80, y));
  }

  /* The eye's own curve: bright glass keeps its colour, the shade keeps its depth. */
  vec3 seen(vec3 c) {
    c = 1.0 - exp(-c * 2.15);
    return mix(c, c * c * (3.0 - 2.0 * c), 0.45);
  }

  vec3 hazed(vec3 c) {
    float far = distance(cameraPosition, vAt);
    return mix(c, uHaze, (1.0 - exp(-far * 0.011)) * 0.62);
  }
`;

const VERTEX = /* glsl */ `
  attribute vec2 light;
  attribute float kind;
  uniform float uLocal;
  varying vec3 vAt;
  varying vec3 vTile;
  varying vec2 vLight;
  varying float vKind;
  void main() {
    vec4 at = instanceMatrix * vec4(position, 1.0);
    vAt = at.xyz;
    /* In the round hall the courses run along each side, not along the room. */
    vTile = mix(at.xyz, position + vec3(float(gl_InstanceID) * 2.3, 0.0, 0.0), uLocal);
    vLight = light;
    vKind = kind;
    gl_Position = projectionMatrix * viewMatrix * at;
  }
`;

const WALL = /* glsl */ `
  ${COMMON}
  uniform sampler2D uStone;

  void main() {
    vec3 dx = dFdx(vTile);
    vec3 dy = dFdy(vTile);
    vec3 way = abs(normalize(cross(dx, dy)));
    /* Level courses on the walls and piers; on the vault they run across the nave. */
    bool flat_ = way.y > 0.70;
    bool side = way.x > way.z;
    vec2 size = vec2(5.4, 2.48);
    vec2 at = (flat_ ? vTile.xz : side ? vTile.zy : vTile.xy) / size;
    vec2 gx = (flat_ ? dx.xz : side ? dx.zy : dx.xy) / size;
    vec2 gy = (flat_ ? dy.xz : side ? dy.zy : dy.xy) / size;
    float stone = textureGrad(uStone, vec2(at.x, -at.y), vec2(gx.x, -gx.y), vec2(gy.x, -gy.y)).r;
    stone = mix(0.78, stone, flat_ ? 0.55 : 0.92);

    vec3 light = lightHere();
    vec3 body = vec3(0.60, 0.605, 0.595) * stone * 1.22;
    if (vKind > 3.5) {
      vec3 facing = normalize(cross(dFdx(vAt), dFdy(vAt)));
      vec3 from = normalize(cameraPosition - vAt);
      float edge = pow(1.0 - abs(dot(facing, from)), 2.0);
      if (vKind < 4.5) {
        /* Gilt: it answers the light more than stone does, most of all where it turns away. */
        body = vec3(0.84, 0.47, 0.13) * (0.62 + 1.5 * edge);
        light = light * 0.95 + vec3(0.055, 0.046, 0.034);
      } else if (vKind < 5.5) {
        body = vec3(0.120, 0.060, 0.030) * (1.0 + 1.4 * edge);
      } else {
        body = vec3(0.96, 0.86, 0.66);
        light = light + vec3(0.42, 0.24, 0.09);
      }
    }
    gl_FragColor = vec4(hazed(seen(light * body)), 1.0);
    #include <colorspace_fragment>
  }
`;

const FLOOR = /* glsl */ `
  ${COMMON}
  uniform sampler2D uFloor;
  uniform sampler2D uMirror;
  uniform mat4 uMirrorAt;
  uniform float uPolish;

  void main() {
    /* Lozenges: the tiles lie at half a right angle to the nave. */
    vec2 at = vec2(vAt.x + vAt.z, vAt.z - vAt.x) * 0.70710678 / 2.1213;
    float stone = texture2D(uFloor, at).r;
    vec3 light = lightHere();
    vec3 c = seen(light * mix(vec3(0.20, 0.30, 0.31), vec3(0.62, 0.61, 0.55), stone) * (0.35 + stone * 0.85));

    vec3 from = cameraPosition - vAt;
    float far = length(from);
    float graze = 1.0 - clamp(from.y / far, 0.0, 1.0);
    float polish = mix(0.05, 0.62, pow(graze, 5.0)) * uPolish;
    if (polish > 0.004) {
      vec4 p = uMirrorAt * vec4(vAt, 1.0);
      vec2 uv = p.xy / p.w;
      /* Worn stone: what stands far from the floor blurs, mostly up and down. */
      vec3 m = texture2D(uMirror, uv, 1.6).rgb * 0.34;
      m += texture2D(uMirror, uv + vec2(0.0012, 0.006), 2.0).rgb * 0.22;
      m += texture2D(uMirror, uv - vec2(0.0012, 0.006), 2.0).rgb * 0.22;
      m += texture2D(uMirror, uv + vec2(-0.002, 0.015), 2.6).rgb * 0.11;
      m += texture2D(uMirror, uv - vec2(-0.002, 0.015), 2.6).rgb * 0.11;
      c = mix(c, m, polish * (0.72 + 0.40 * (1.0 - stone)));
    }
    gl_FragColor = vec4(hazed(c), 1.0);
    #include <colorspace_fragment>
  }
`;

const GLASS_VERTEX = /* glsl */ `
  attribute vec2 glass;
  attribute float kind;
  varying vec3 vAt;
  varying vec2 vPane;
  uniform vec4 uPane;
  uniform float uSun;
  varying float vSun;
  void main() {
    vec4 at = instanceMatrix * vec4(position, 1.0);
    vAt = at.xyz;
    vPane = (glass + (kind < 2.5 ? uPane.xy : uPane.zw)) * 0.5;
    /* The sun stands on the right: those windows blaze, the others only glow. */
    vSun = uSun;
    gl_Position = projectionMatrix * viewMatrix * at;
  }
`;

const GLASS = /* glsl */ `
  precision highp float;
  varying vec3 vAt;
  varying vec2 vPane;
  varying float vSun;
  uniform sampler2D uGlass;
  uniform vec3 uHaze;
  void main() {
    vec3 c = texture2D(uGlass, vPane).rgb;
    /* The picture's black is the lead and the stone between the lights. */
    c = pow(c, vec3(1.55)) * vSun + vec3(0.010, 0.016, 0.018);
    c = 1.0 - exp(-c * 1.55);
    float far = distance(cameraPosition, vAt);
    gl_FragColor = vec4(mix(c, uHaze, (1.0 - exp(-far * 0.011)) * 0.30), 1.0);
    #include <colorspace_fragment>
  }
`;

/** Soft lights that always face the reader: the halo round a window, a candle's flame. */
const HALO_VERTEX = /* glsl */ `
  attribute vec4 place;
  attribute vec4 tint;
  varying vec2 vUv;
  varying vec4 vTint;
  void main() {
    vUv = position.xy * 2.0;
    vTint = tint;
    vec4 at = viewMatrix * vec4(place.xyz, 1.0);
    /* A little towards the reader, so the wall behind does not cut it. */
    at.xyz *= 1.0 - min(0.05, 0.5 * place.w / -at.z);
    at.xy += position.xy * place.w;
    gl_Position = projectionMatrix * at;
  }
`;
const HALO = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  varying vec4 vTint;
  void main() {
    float d = length(vUv);
    float soft = pow(max(0.0, 1.0 - d), 2.2);
    vec3 c = vTint.rgb * soft * 0.55;
    if (vTint.a > 0.5) {
      /* A flame: a small drop of light, wider below. */
      vec2 q = vUv * vec2(15.0, 8.0) + vec2(0.0, 0.35);
      q.x *= 1.0 + 0.55 * q.y;
      c += vec3(1.0, 0.80, 0.42) * smoothstep(1.0, 0.25, length(q)) * 1.3;
    }
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }
`;

/** Sunlight standing in the air between a window and the floor. */
const BEAM_VERTEX = /* glsl */ `
  attribute vec2 along;
  varying vec2 vAlong;
  varying vec3 vAt;
  void main() {
    vAlong = along;
    vAt = position;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`;
const BEAM = /* glsl */ `
  precision highp float;
  varying vec2 vAlong;
  varying vec3 vAt;
  uniform float uStrength;
  void main() {
    float across = vAlong.y;
    float edge = smoothstep(0.0, 0.16, across) * smoothstep(1.0, 0.80, across);
    float bars = 0.72 + 0.28 * sin(across * 17.0 + 0.6) * sin(across * 7.3 + 2.0);
    float fade = smoothstep(0.0, 0.10, vAlong.x) * pow(1.0 - vAlong.x, 1.15);
    float near = smoothstep(2.0, 9.0, distance(cameraPosition, vAt));
    gl_FragColor = vec4(mix(vec3(1.0, 0.52, 0.20), vec3(1.0, 0.74, 0.44), across) * edge * bars * fade * near * uStrength, 1.0);
    #include <colorspace_fragment>
  }
`;

/** The colour the far end of the nave fades into. */
export const HAZE = new Color("#123c42");

const shader = (vertexShader: string, fragmentShader: string, uniforms: Record<string, unknown>, side: Side = FrontSide) =>
  new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([name, value]) => [name, { value }])),
    side,
    toneMapped: false,
  });

/** Light in the air is laid over what is behind it like a second slide on a screen: it brightens, and never burns out. */
const glow = (vertexShader: string, fragmentShader: string, uniforms: Record<string, unknown>) => {
  const m = shader(vertexShader, fragmentShader, uniforms, DoubleSide);
  m.blending = CustomBlending;
  m.blendSrc = OneFactor;
  m.blendDst = OneMinusSrcColorFactor;
  m.transparent = true;
  m.depthWrite = false;
  return m;
};

export const wallMaterial = (light: Texture, stone: Texture, { local = false, side = FrontSide as Side } = {}) =>
  shader(VERTEX, WALL, { uLight: light, uStone: stone, uHaze: HAZE, uLocal: local ? 1 : 0 }, side);

export const floorMaterial = (light: Texture, floor: Texture, mirror: Texture | null, mirrorAt: Matrix4) =>
  shader(VERTEX, FLOOR, { uLight: light, uFloor: floor, uMirror: mirror, uMirrorAt: mirrorAt, uPolish: mirror ? 1 : 0, uHaze: HAZE, uLocal: 0 });

/** `panes`: which of the sheet's four pictures the piece's two kinds of window show, as column and row. */
export const glassMaterial = (glass: Texture, panes: readonly [number, number, number, number], sun: number) =>
  shader(GLASS_VERTEX, GLASS, { uGlass: glass, uPane: new Vector4(...panes), uSun: sun, uHaze: HAZE }, DoubleSide);

export const haloMaterial = () => glow(HALO_VERTEX, HALO, {});
export const beamMaterial = () => glow(BEAM_VERTEX, BEAM, { uStrength: 0.085 });
