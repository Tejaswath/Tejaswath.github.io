import { lens, lookAt, type Mat4, multiply, onGlobe, project, type Rect, upAt, type Vec3 } from './math';
import { mixViews, type View } from './path';

const WIDE: View = { eye: [-60, -1290, 640], at: [-100, -196], fov: 40 };
const TALL: View = { eye: [-600, -1400, 850], at: [-30, -310], fov: 47 };

const between = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));

/** All of southern Sweden with the mountains behind it, whatever the shape of the screen. */
export const heroView = (aspect: number): View => mixViews(TALL, WIDE, between(aspect, 0.5, 1.45));

/** Lower and closer, for the stretch behind SweJobs. */
export const jobsView: View = { eye: [40, -900, 330], at: [-20, -330], fov: 42 };

/** Straight down on the six grid regions. */
export const gridView: View = { eye: [75, -90, 2380], at: [75, -50], fov: 40 };

/** From the west coast towards the sunrise. */
export const dawnView = (aspect: number): View => mixViews({ eye: [-900, -760, 520], at: [40, -430], fov: 54 }, { eye: [-1010, -640, 430], at: [60, -400], fov: 40 }, between(aspect, 0.5, 1.45));

/** The camera for a view. `lean` moves it sideways and up, in kilometres. */
export function cameraFor({ eye: [x, y, height], at, fov }: View, frame: Rect, screen: { width: number; height: number }, lean: [number, number] = [0, 0]): { camera: Mat4; eye: Vec3 } {
  const eye = onGlobe(x + lean[0], y + lean[1], height);
  const away = Math.hypot(at[0] - x, at[1] - y) || 1;
  // Up and ahead together, so the picture keeps its bearings even when it looks straight down.
  const up = upAt(eye);
  const ahead: Vec3 = [up[0] + (at[0] - x) / away, up[1], up[2] - (at[1] - y) / away];
  return { camera: multiply(lens(fov, frame, screen), lookAt(eye, onGlobe(...at), ahead)), eye };
}

/** How far down the screen the horizon sits, in the direction the camera looks. */
export function horizon(view: View, frame: Rect, screen: { width: number; height: number }): number {
  const { camera, eye } = cameraFor(view, frame, screen);
  const [x, y] = view.eye;
  const away = Math.hypot(view.at[0] - x, view.at[1] - y) || 1;
  let top = Infinity;
  for (let d = 200; d < 4000; d += 20) {
    const spot = project(camera, eye, onGlobe(x + ((view.at[0] - x) / away) * d, y + ((view.at[1] - y) / away) * d), screen);
    if (spot.front) top = Math.min(top, spot.y);
  }
  return top;
}
