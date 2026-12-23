/**
 * The one shirt that is in hand. All shirts on the rail are stills; the one a visitor
 * reaches for is replaced by the 3D shirt, which wears that drawing and looks the same
 * until it is turned. There is one canvas for the whole rail: it moves from place to
 * place, so the page never holds more than one 3D scene.
 *
 * The code, the shirt and the drawings are fetched after the page has settled, or, for
 * a visitor who saves data, when they first take a shirt.
 */
import type { ShirtScene, Side } from "./shirt-scene";

/** A shirt's place on the rail. */
export interface Place {
  /** Where the canvas goes: the box of the still. */
  frame: HTMLElement;
  front: string;
  back: string;
  /** What the visitor has chosen for it. */
  cloth: string;
  side: Side;
  ink: string | null;
  /** It was turned by hand, and shows this side now. */
  turned(side: Side): void;
  /** The 3D shirt has taken the still's place (true), or left it. */
  live(is: boolean): void;
}

export class ShirtHand {
  private scene: Promise<ShirtScene | null> | null = null;
  private ready: ShirtScene | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private place: Place | null = null;
  private wanted: Place | null = null;
  private seen: IntersectionObserver | null = null;
  private sized: ResizeObserver | null = null;
  private dead = false;

  constructor(
    private readonly mesh: string,
    private readonly onFail: () => void,
  ) {}

  /** Is the canvas in this place? */
  holds(place: Place): boolean {
    return this.place === place && this.ready !== null;
  }

  load(): Promise<ShirtScene | null> {
    this.scene ??= this.make().catch(() => null);
    void this.scene.then((scene) => {
      if (!scene && !this.dead) this.onFail();
    });
    return this.scene;
  }

  private async make(): Promise<ShirtScene | null> {
    const { createShirtScene } = await import("./shirt-scene");
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    const scene = await createShirtScene({
      canvas,
      mesh: this.mesh,
      onSide: (side) => {
        if (!this.place) return;
        this.place.side = side;
        this.place.turned(side);
      },
      onLost: () => this.fail(),
    });
    if (!scene) return null;
    if (this.dead) {
      scene.destroy();
      return null;
    }
    this.canvas = canvas;
    this.ready = scene;
    this.seen = new IntersectionObserver(([entry]) => scene.rest(!entry.isIntersecting));
    this.seen.observe(canvas);
    this.sized = new ResizeObserver(() => this.fit());
    return scene;
  }

  private fit() {
    const frame = this.place?.frame;
    if (frame?.clientWidth) this.ready?.resize(frame.clientWidth, frame.clientHeight);
  }

  /** Brings the 3D shirt to this place. False if it cannot come, or another was asked for meanwhile. */
  async take(place: Place): Promise<ShirtScene | null> {
    if (this.holds(place)) return this.ready;
    this.wanted = place;
    const scene = await this.load();
    if (!scene || !this.canvas || this.wanted !== place) return null;
    // Until the drawings are here the canvas stays where it was, and both places show a shirt.
    const [cloth, side] = [place.cloth, place.side];
    let worn = false;
    try {
      this.place?.live(false);
      this.place = null;
      worn = await scene.wear(place.front, place.back, cloth, side);
    } catch {
      return null; // A drawing did not load: the still stays, the next touch asks again.
    }
    if (!worn || this.dead || this.wanted !== place) return null;
    this.place = place;
    place.frame.append(this.canvas);
    this.sized?.disconnect();
    this.sized?.observe(place.frame);
    this.fit();
    if (place.ink) scene.only(place.ink);
    if (place.side !== side) scene.face(place.side);
    place.live(true);
    return scene;
  }

  private fail() {
    this.place?.live(false);
    this.canvas?.remove();
    this.onFail();
    this.destroy();
  }

  destroy() {
    this.dead = true;
    this.seen?.disconnect();
    this.sized?.disconnect();
    this.canvas?.remove();
    this.ready?.destroy();
    this.ready = null;
  }
}
