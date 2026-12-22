import type { Rect } from './math';

/** A camera position on the map: kilometres east, kilometres north and height, looking at a point on the ground. */
export interface View {
  eye: [x: number, y: number, height: number];
  at: [x: number, y: number];
  fov: number;
}

/** Everything about the picture that changes as the page scrolls. */
export interface Pose {
  view: View;
  /** The part of the screen the view is framed for. */
  frame: Rect;
  /** 1 is a clear night, lower steps back behind text. */
  light: number;
  /** How far the grid regions are drawn in, 0 to 1. */
  zones: number;
  /** 0 is night, 1 is just before sunrise. */
  dawn: number;
}

/** A pose, held still while the page scrolls from `from` to `to`. */
export interface Stop extends Pose {
  from: number;
  to: number;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Height changes by ratio, so a long drop feels even all the way down. */
export function mixViews(a: View, b: View, t: number): View {
  return {
    eye: [mix(a.eye[0], b.eye[0], t), mix(a.eye[1], b.eye[1], t), a.eye[2] * (b.eye[2] / a.eye[2]) ** t],
    at: [mix(a.at[0], b.at[0], t), mix(a.at[1], b.at[1], t)],
    fov: mix(a.fov, b.fov, t),
  };
}

function mixPoses(a: Pose, b: Pose, t: number): Pose {
  return {
    view: mixViews(a.view, b.view, t),
    frame: {
      left: mix(a.frame.left, b.frame.left, t),
      top: mix(a.frame.top, b.frame.top, t),
      width: mix(a.frame.width, b.frame.width, t),
      height: mix(a.frame.height, b.frame.height, t),
    },
    light: mix(a.light, b.light, t),
    zones: mix(a.zones, b.zones, t),
    dawn: mix(a.dawn, b.dawn, t),
  };
}

/** The pose for a scroll position. Stops must be in order. */
export function poseAt(scroll: number, stops: Stop[]): Pose {
  const next = stops.findIndex((s) => scroll < s.from);
  if (next === 0) return stops[0]!;
  const last = stops[next < 0 ? stops.length - 1 : next - 1]!;
  if (next < 0 || scroll <= last.to) return last;
  const to = stops[next]!;
  return mixPoses(last, to, ease((scroll - last.to) / (to.from - last.to)));
}
