/**
 * Draws the ledge. Loaded after the page has opened (see `ledge.tsx`), with no
 * dependency: one full-screen triangle, one shader, ten pictures.
 *
 * It draws only when something changes. While the light moves, one pass per frame;
 * when it comes to rest, a few more passes are laid over each other, each looking
 * at a slightly different part of the sun, which smooths the edges of the shadows
 * and the grain of the haze. Then it stops, and costs nothing.
 *
 * On a slow graphics chip the moving picture is drawn smaller; the resting one is
 * drawn at full size again.
 */
import { groundFor, skyAt, windowPath, type Rgb } from "./ledge-light";
import { FRAGMENT, VERTEX } from "./ledge-shader";

export type Room = "books" | "objects" | "shirts";

export interface RoomPictures {
  colour: string;
  normal: string;
  height: string;
  /** The candle's baked light; the shirts have no candle. */
  candle: string | null;
  window: string;
}

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  pictures: Record<Room, RoomPictures>;
  room: Room;
  hour: number;
  /** No movement: every change is drawn at once (reduced motion). */
  still: boolean;
  /** Keep the window dark: the wall as it is before the light arrives. For the posters. */
  shaded?: boolean;
  /** Is it day or night at this hour? The page decides, the ground follows. */
  isNight: (hour: number) => boolean;
  /** The colour the page should stand on, whenever the light has come to rest. */
  onGround: (ground: Rgb) => void;
  /** The graphics context went away; show the still picture instead. */
  onLost: () => void;
}

export interface Scene {
  setHour: (hour: number) => void;
  setRoom: (room: Room) => Promise<void>;
  /** The pointer, from -1 to 1 across and up: the light leans towards it. */
  lean: (x: number, y: number) => void;
  /** Hold the light on a point of the wall (scene units), or let it go. */
  hold: (at: readonly [number, number] | null) => void;
  /** Resolves when nothing moves any more. For the poster builder and the tests. */
  rest: () => Promise<void>;
  destroy: () => void;
}

/** The picture's proportions, and how a narrower or wider canvas crops it. Mirrored in ledge.module.css. */
const PICTURE_ASPECT = 1.6;
const NARROW = 1.15;
const SETTLING_PASSES = 14;

type Glass = Record<"colour" | "normal" | "height" | "candle" | "window", WebGLTexture>;

const UNIFORMS = [
  "oneRoom", "mixAB", "candle", "haze", "leftSun", "pass", "crop", "toSun", "sun", "sky", "shift", "steps", "beams",
] as const;
const SAMPLERS = [
  "colourA", "normalA", "candleA", "colourB", "normalB", "candleB", "windowA", "windowB", "heightA", "heightB",
] as const;

function program(gl: WebGL2RenderingContext): WebGLProgram {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
    return shader;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "program");
  return p;
}

/** The file's own numbers: no colour management, no premultiplied alpha. A normal is not a colour. */
async function picture(url: string): Promise<TexImageSource> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const blob = await response.blob();
  try {
    return await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  } catch {
    const image = new Image();
    image.src = URL.createObjectURL(blob);
    await image.decode();
    URL.revokeObjectURL(image.src);
    return image;
  }
}

/** Returns null where WebGL 2 is missing; throws if a picture or the shader fails. */
export async function createScene(options: SceneOptions): Promise<Scene | null> {
  const { canvas, still } = options;
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
    preserveDrawingBuffer: true,
  });
  if (!gl) return null;

  const p = program(gl);
  gl.useProgram(p);
  const at = {} as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  for (const name of UNIFORMS) at[name] = gl.getUniformLocation(p, name);
  SAMPLERS.forEach((name, i) => gl.uniform1i(gl.getUniformLocation(p, name), i));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(p, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);

  // ---- pictures ----------------------------------------------------------
  let gone = false;
  const rooms: Partial<Record<Room, Promise<Glass>>> = {};
  const ready: Partial<Record<Room, Glass>> = {};

  const texture = async (url: string | null, colour: boolean, small: boolean): Promise<WebGLTexture> => {
    const source = url ? await picture(url) : null;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (source) gl.texImage2D(gl.TEXTURE_2D, 0, colour ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    if (small) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (source && "close" in source) (source as ImageBitmap).close();
    return t;
  };

  const load = (room: Room): Promise<Glass> =>
    (rooms[room] ??= (async () => {
      const files = options.pictures[room];
      const [colour, normal, height, candle, windowGlass] = await Promise.all([
        texture(files.colour, true, true),
        texture(files.normal, false, false),
        texture(files.height, false, false),
        texture(files.candle, true, false),
        texture(files.window, true, true),
      ]);
      return (ready[room] = { colour, normal, height, candle, window: windowGlass });
    })().catch((error) => {
      delete rooms[room]; // a failed download may be tried again
      throw error;
    }));

  // ---- state -------------------------------------------------------------
  let room = options.room;
  let from = options.room;
  let wanted = options.room;
  let mix = 1;
  let hour = options.hour;
  let spot = windowPath(hour);
  let held: readonly [number, number] | null = null;
  const pointer = [0, 0];
  let crop = [1, 1, 0, 0];
  let narrow = false;
  let sharpness = 1; // the moving picture's scale, lowered on slow chips
  let drawnAt = 0;
  let [width, height] = [0, 0];

  let frame = 0;
  let before = 0;
  let pass = 0;
  let slow = 0;
  let resting: Array<() => void> = [];

  const target = (): [number, number] => {
    if (held) return [held[0], held[1]];
    const [x, y] = windowPath(hour);
    return [x + pointer[0] * 1.1, y + pointer[1] * 0.75];
  };

  const size = (scale: number) => {
    const dpr = Math.min(window.devicePixelRatio || 1, narrow ? 2 : 1.5);
    const cap = Math.min(1, 1800 / (width * dpr));
    const [w, h] = [width, height].map((v) => Math.max(1, Math.round(v * dpr * cap * scale)));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    drawnAt = scale;
  };

  const measure = () => {
    width = canvas.clientWidth || 1;
    height = canvas.clientHeight || 1;
    const aspect = width / height;
    narrow = aspect < NARROW;
    const [kx, ky] = aspect > PICTURE_ASPECT ? [1, PICTURE_ASPECT / aspect] : [aspect / PICTURE_ASPECT, 1];
    crop = [kx, ky, (1 - kx) * (narrow ? 0.92 : 1), (1 - ky) * 0.72];
  };

  const draw = (settling: number) => {
    const a = ready[from];
    const b = ready[room];
    if (!a || !b) return;
    const sky = skyAt(hour);
    // The light dims while one room gives way to the other.
    const dip = mix < 1 ? Math.abs(mix * 2 - 1) : 1;
    const gain = options.shaded ? 0 : still ? 1 : 0.12 + 0.88 * dip * dip;
    const way = [-5 - spot[0], 4 - spot[1], 5.8];
    const length = Math.hypot(way[0], way[1], way[2]);

    gl.viewport(0, 0, canvas.width, canvas.height);
    [a.colour, a.normal, a.candle, b.colour, b.normal, b.candle, a.window, b.window, a.height, b.height].forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
    gl.uniform1i(at.oneRoom, mix >= 1 ? 1 : 0);
    gl.uniform1f(at.mixAB, mix * mix * (3 - 2 * mix));
    gl.uniform4f(at.crop, crop[0], crop[1], crop[2], crop[3]);
    gl.uniform3f(at.toSun, way[0] / length, way[1] / length, way[2] / length);
    gl.uniform3f(at.sun, sky.sun[0] * gain, sky.sun[1] * gain, sky.sun[2] * gain);
    gl.uniform3f(at.sky, sky.sky[0], sky.sky[1], sky.sky[2]);
    gl.uniform1f(at.candle, sky.candle * 2.2);
    gl.uniform1f(at.haze, sky.haze * (room === "shirts" ? 0.42 : 1));
    gl.uniform1f(at.leftSun, narrow ? 1 : 0.3);
    gl.uniform1f(at.pass, settling);
    // A different point of each pixel per settling pass (the R2 sequence).
    const [sx, sy] = settling ? [(settling * 0.7548777) % 1, (settling * 0.5698403) % 1] : [0.5, 0.5];
    gl.uniform2f(at.shift, (sx - 0.5) / canvas.width, (sy - 0.5) / canvas.height);
    gl.uniform1i(at.steps, width < 700 ? 34 : 54);
    gl.uniform1i(at.beams, width < 700 ? 8 : 15);
    if (settling) {
      gl.enable(gl.BLEND);
      gl.blendColor(0, 0, 0, 1 / (settling + 1));
      gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    } else gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  /** The stone's colour where the picture ends, bottom left. */
  const readGround = () => {
    const pixels = new Uint8Array(4 * 12);
    gl.readPixels(4, 2, 12, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const stone: Rgb = [0, 0, 0];
    for (let i = 0; i < 12; i++) for (let k = 0; k < 3; k++) stone[k] += pixels[i * 4 + k] / 12;
    options.onGround(groundFor(stone, options.isNight(hour) ? "night" : "day"));
  };

  const step = (now: number) => {
    frame = 0;
    if (gone) return;
    const elapsed = now - before;
    before = now;
    const dt = Math.min(0.05, elapsed / 1000 || 0.016);

    const goal = target();
    const ease = still ? 1 : 1 - Math.exp(-dt * (held ? 3.4 : 4.6));
    let left = 0;
    for (let i = 0; i < 2; i++) {
      spot[i] += (goal[i] - spot[i]) * ease;
      left += Math.abs(goal[i] - spot[i]);
    }
    if (mix < 1) mix = still ? 1 : Math.min(1, mix + dt / 1.15);

    if (left > 0.004 || mix < 1) {
      // Moving. Three slow frames in a row: draw the next ones smaller.
      if (pass === 0 && elapsed > 26 && elapsed < 400) slow++;
      else slow = 0;
      if (slow >= 3 && sharpness > 0.5) {
        sharpness = Math.max(0.5, sharpness * 0.8);
        slow = 0;
      }
      pass = 0;
      if (drawnAt !== sharpness) size(sharpness);
      draw(0);
      frame = requestAnimationFrame(step);
      return;
    }
    // At rest: settle.
    if (pass === 0) {
      spot = goal;
      if (drawnAt !== 1) size(1);
      draw(0);
      readGround();
    } else draw(pass);
    pass++;
    if (pass <= SETTLING_PASSES) frame = requestAnimationFrame(step);
    else {
      const done = resting;
      resting = [];
      for (const resolve of done) resolve();
    }
  };

  const wake = () => {
    pass = 0;
    if (frame || gone) return;
    before = performance.now();
    frame = requestAnimationFrame(step);
  };

  const lost = (event: Event) => {
    event.preventDefault();
    if (gone) return;
    gone = true;
    options.onLost();
  };
  canvas.addEventListener("webglcontextlost", lost);

  await load(room);
  measure();
  size(1);
  // The opening moment: the light walks in from the left and settles on the ledge.
  if (!still) spot = [-3.8, 2];
  draw(0);
  readGround();
  wake();

  const observer = new ResizeObserver(() => {
    if (gone) return;
    const [w, h] = [width, height];
    measure();
    if (w === width && h === height) return;
    size(drawnAt || 1);
    draw(0); // at once: a resized canvas is blank
    wake();
  });
  observer.observe(canvas);

  return {
    setHour(next) {
      hour = next;
      wake();
    },
    async setRoom(next) {
      wanted = next;
      if (next === room && mix >= 1) return;
      await load(next);
      if (gone || wanted !== next || next === room) return;
      from = room;
      room = next;
      mix = 0;
      held = null;
      wake();
    },
    lean(x, y) {
      pointer[0] = x;
      pointer[1] = y;
      wake();
    },
    hold(point) {
      held = point;
      wake();
    },
    rest: () =>
      new Promise((resolve) => {
        resting.push(resolve);
        wake();
      }),
    destroy() {
      if (!gone) {
        gone = true;
        cancelAnimationFrame(frame);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
    },
  };
}
