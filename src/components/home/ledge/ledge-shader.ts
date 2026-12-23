/**
 * The scene's one shader: a stone wall and the things on its ledge, relit for any
 * hour. The pictures come from Blender (colour under an even sky, surface normals,
 * height out of the wall); the light is worked out here, per pixel:
 *
 *   - the window's light is a picture of the window itself, thrown along the sun's
 *     direction onto whatever stands in the way;
 *   - its shadows are traced through the height picture;
 *   - the haze is the same window, sampled along the line of sight;
 *   - the candle's light was baked in Blender and is only turned up or down.
 *
 * Two rooms (A and B) can be mixed while the visitor changes from one to another.
 * Scene units are 100 mm. The camera looks 8 degrees down (ST and CT).
 */
export const VERTEX = `#version 300 es
in vec2 corner; out vec2 q; void main(){ q = corner * .5 + .5; gl_Position = vec4(corner, 0., 1.); }`;

export const FRAGMENT = `#version 300 es
precision highp float; precision highp int;
in vec2 q; out vec4 painted;
uniform sampler2D colourA, normalA, candleA, colourB, normalB, candleB, windowA, windowB, heightA, heightB;
uniform bool oneRoom;            // B only: nothing to mix
uniform float mixAB, candle, haze, leftSun, pass;
uniform vec4 crop;               // the part of the picture the canvas shows: size, offset
uniform vec3 toSun, sun, sky;
uniform vec2 shift;              // within one pixel, for the passes that settle the picture
uniform int steps, beams;

const float WIDE = 9.2, TALL = 5.75, ST = .1391731, CT = .9902681, DEEPEST = 2.2, WINDOW = 5.5;
const vec3 W0 = vec3(-5., 4., 6.), WN = vec3(-.64, 0., .768), WR = vec3(.768, 0., .64);

vec2 onPicture(vec3 P) { return vec2(P.x / WIDE + .5, .5 - (P.y * CT - P.z * ST) / TALL); }

float heightAt(vec2 u) {
  float h = textureLod(heightB, u, 0.).r;
  if (!oneRoom) h = mix(textureLod(heightA, u, 0.).r, h, mixAB);
  return h * h * DEEPEST;
}

// The normal's x and y lie side by side in one grey picture.
vec2 normalAt(sampler2D t, vec2 u) {
  float x = clamp(u.x * .5, .0004, .4996);
  return vec2(texture(t, vec2(x, u.y)).r, texture(t, vec2(x + .5, u.y)).r) * 2. - 1.;
}

vec3 glass(vec2 g, float lod) {
  vec2 e = smoothstep(vec2(0.), vec2(.01), g) * smoothstep(vec2(0.), vec2(.01), 1. - g);
  if (e.x * e.y <= 0.) return vec3(0.);
  vec2 t = vec2(g.x, 1. - g.y);
  vec3 c = textureLod(windowB, t, lod).rgb;
  if (!oneRoom) c = mix(textureLod(windowA, t, lod).rgb, c, mixAB);
  return c * e.x * e.y;
}

// Where on the window the line from P to the sun passes.
vec2 throughWindow(vec3 P) {
  float t = dot(W0 - P, WN) / dot(toSun, WN);
  vec3 H = P + toSun * t - W0;
  return vec2(dot(H, WR), H.y) / WINDOW + .5;
}

float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }

float shadow(vec3 P, vec3 way, float j) {
  float reach = min(max(1.72 - P.z, .05) / way.z, 3.6), lit = 1.;
  for (int i = 0; i < steps; i++) {
    float f = (float(i) + .3 + j * .6) / float(steps);
    float s = .012 + reach * f * (.35 + .65 * f);
    vec3 Q = P + way * s;
    vec2 u = onPicture(Q);
    if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) break;
    float d = heightAt(u) - Q.z - .010;
    if (d > 0. && d < 1.15) lit = min(lit, 1. - smoothstep(0., .016 + s * .065, d));
    if (lit < .02) break;
  }
  return lit;
}

void main() {
  vec2 uv = (vec2(q.x, 1. - q.y) + shift) * crop.xy + crop.zw;
  vec3 stone = texture(colourB, uv).rgb;
  vec3 flame = texture(candleB, uv).rgb;
  vec2 xy = normalAt(normalB, uv);
  if (!oneRoom) {
    stone = mix(texture(colourA, uv).rgb, stone, mixAB);
    flame = mix(texture(candleA, uv).rgb, flame, mixAB);
    xy = mix(normalAt(normalA, uv), xy, mixAB);
  }
  vec3 n = vec3(xy, sqrt(max(0., 1. - dot(xy, xy))));
  float U = (uv.x - .5) * WIDE, V = (.5 - uv.y) * TALL, z = heightAt(uv);
  vec3 P = vec3(U, (V + z * ST) / CT, z);
  float j = noise(gl_FragCoord.xy + 5.588238 * pass);

  // The sun is quieter behind the words on the left, and under the top course of
  // the wall, where the menu is.
  float quiet = mix(leftSun, 1., smoothstep(-3.4, -.9, U)) * mix(1., .34, smoothstep(2.02, 2.62, V));

  float facing = max(dot(n, toSun), 0.);
  vec3 beam = vec3(0.);
  if (facing > 0.) {
    vec2 g = throughWindow(P);
    for (int k = 0; k < 6; k++) {
      float t = float(k) * 2.39996 + pass, r = sqrt((float(k) + .5) / 6.) * .0056;
      beam += glass(g + r * vec2(cos(t), sin(t)), 1.9);
    }
    beam /= 6.;
    if (dot(beam, vec3(1.)) > .004) {
      // A window is wide, so its shadows have a soft edge: each settling pass
      // looks at the sun from a slightly different part of it.
      float a = pass * 2.39996, w = pass > 0. ? .016 * sqrt(fract(pass * .618034)) : 0.;
      vec3 way = normalize(toSun + w * (cos(a) * WR + sin(a) * vec3(0., 1., 0.)));
      beam *= shadow(P + n * .030, way, j);
    }
  }

  vec3 c = stone * sky * (.90 - .20 * n.x + .10 * n.y) + stone * beam * sun * facing * quiet + flame * candle;

  if (haze > 0.) {
    vec3 air = vec3(0.);
    for (int i = 0; i < beams; i++) {
      float f = (float(i) + j) / float(beams), zz = mix(z, 5.2, f);
      air += glass(throughWindow(vec3(U, (V + zz * ST) / CT, zz)), 3.4);
    }
    c += air / float(beams) * sun * haze * mix(leftSun, 1., smoothstep(-4.2, -1.2, U));
  }

  c = 1. - exp(-c * 1.55);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(.0031308)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  painted = vec4(c + (j - .5) / 255., 1.);
}`;
