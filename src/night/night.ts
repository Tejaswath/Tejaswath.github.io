import { Globe, type Glow, type Light } from './globe';
import { type Mat4, onGlobe, project, type Vec3 } from './math';
import { poseAt, type Stop } from './path';
import { cameraFor } from './views';

export interface Spot {
  x: number;
  y: number;
  front: boolean;
}

/** Due east and a little below level, so it is about to rise at the end of the page. */
const SUN: Vec3 = [0.984, -0.17, 0.06];

const still = matchMedia('(prefers-reduced-motion: reduce)');
const image = async (file: string) => {
  const r = await fetch(`${import.meta.env.BASE_URL}night/${file}.webp`);
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' });
};

/** Runs the picture behind the page: where the camera is, when to draw, and where things land on screen. */
export class Night {
  /** How brightly each grid region should be lit. The picture eases towards it. */
  levels = [0, 0, 0, 0, 0, 0];
  private shown = [0, 0, 0, 0, 0, 0];
  /** How far the grid regions are drawn in right now, 0 to 1. */
  zones = 0;
  private stops: Stop[] = [];
  private after: ((night: Night) => void)[] = [];
  private camera: Mat4 = new Float32Array(16);
  private eye: Vec3 = [0, 0, 0];
  private size = { width: 1, height: 1, density: 1 };
  private scroll = scrollY;
  private lean = { x: 0, y: 0, toX: 0, toY: 0 };
  private started = 0;
  private clock = 0;
  private last = 0;
  private drawn = 0;
  private due = true;
  private paused = false;
  private frame = 0;

  private constructor(
    private globe: Globe,
    private findStops: () => Stop[],
    private hidden: () => boolean,
  ) {
    addEventListener('resize', () => this.measure());
    addEventListener('scroll', () => this.wake(), { passive: true });
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || still.matches) return;
      this.lean.toX = e.clientX / innerWidth - 0.5;
      this.lean.toY = e.clientY / innerHeight - 0.5;
      this.wake();
    });
    document.addEventListener('visibilitychange', () => this.wake());
    still.addEventListener('change', () => this.wake());
    new ResizeObserver(() => this.measure()).observe(document.body);
    this.measure();
  }

  static async start(canvas: HTMLCanvasElement, lights: Light[], glows: Glow[], findStops: () => Stop[], hidden: () => boolean): Promise<Night> {
    const small = Math.max(innerWidth, innerHeight) * Math.min(devicePixelRatio, 2) < 1900;
    const [ground, heights, zonesA, zonesB] = await Promise.all([image(small ? 'ground-small' : 'ground'), image('heights'), image('zones-1'), image('zones-2')]);
    const night = new Night(new Globe(canvas, { ground, heights, zonesA, zonesB }, lights, glows), findStops, hidden);
    for (const picture of [ground, heights, zonesA, zonesB]) picture.close();
    return night;
  }

  /** Called after every new picture, so labels can follow it. */
  follow(run: (night: Night) => void) {
    this.after.push(run);
    this.wake();
  }

  /** Where a place on the map is on the screen right now. */
  find(x: number, y: number, height = 1): Spot {
    return project(this.camera, this.eye, onGlobe(x, y, height), this.size);
  }

  pause(on: boolean) {
    this.paused = on;
    this.wake();
  }

  /** Draw again, because something changed. */
  wake() {
    this.due = true;
    if (!this.frame) this.frame = requestAnimationFrame((now) => this.tick(now));
  }

  private measure() {
    const { canvas } = this.globe;
    const [width, height] = [canvas.clientWidth, canvas.clientHeight];
    const density = Math.min(devicePixelRatio, 2, Math.sqrt(4.6e6 / (width * height)));
    if (width !== this.size.width || height !== this.size.height || density !== this.size.density) {
      this.size = { width, height, density };
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
    }
    this.stops = this.findStops();
    this.wake();
  }

  private tick(now: number) {
    this.frame = 0;
    if (document.hidden || this.hidden()) {
      this.last = 0;
      return;
    }
    const calm = still.matches || this.paused;
    const step = this.last ? Math.min(0.1, Math.max(0, now - this.last) / 1000) : 0;
    this.last = now;
    if (!calm) this.clock += step;
    this.started ||= now;

    // Follow the page and the pointer closely, but not stiffly.
    const chase = (from: number, to: number, speed: number) => (calm ? to : to + (from - to) * Math.exp(-step * speed));
    const before = [this.scroll, this.lean.x, this.lean.y, ...this.shown];
    this.scroll = chase(this.scroll, scrollY, 11);
    this.lean.x = chase(this.lean.x, calm ? 0 : this.lean.toX, 3);
    this.lean.y = chase(this.lean.y, calm ? 0 : this.lean.toY, 3);
    this.shown = this.shown.map((v, i) => chase(v, this.levels[i]!, 5));
    const moving = [this.scroll, this.lean.x, this.lean.y, ...this.shown].some((v, i) => Math.abs(v - before[i]!) > 0.0004);
    const lit = calm ? 1 : Math.min(1, (now - this.started - 250) / 2600);

    // At rest, thirty pictures a second are plenty for flicker and northern lights.
    if (this.due || moving || lit < 1 || now - this.drawn > 30) {
      this.due = false;
      this.drawn = now;
      this.draw(Math.max(0, lit));
      for (const run of this.after) run(this);
    }
    if (!calm || moving) this.frame ||= requestAnimationFrame((t) => this.tick(t));
  }

  private draw(lit: number) {
    const { view, frame, light, zones, dawn } = poseAt(this.scroll, this.stops);
    const reach = view.eye[2] * 0.07;
    const { camera, eye } = cameraFor(view, frame, this.size, [this.lean.x * reach, -this.lean.y * reach * 0.6]);
    this.zones = zones;
    this.camera = camera;
    this.eye = eye;
    const focal = frame.height / 2 / Math.tan((view.fov * Math.PI) / 360);
    this.globe.draw({ camera, eye, sun: SUN, focal, time: this.clock, lit, light, zones, dawn, levels: this.shown }, this.size.density);
  }
}
