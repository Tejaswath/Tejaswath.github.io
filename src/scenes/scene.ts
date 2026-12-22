import type { Night } from '../nights';
import type { Atlas } from '../field/atlas';
import type { Matcher } from '../field/shapes';

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The space a scene can draw in, cut into character cells. On wide screens that is one window, pinned
 * while the text scrolls past. On small screens it is the whole section.
 */
export interface Frame {
  w: number;
  h: number;
  cols: number;
  rows: number;
  cw: number;
  ch: number;
  /** Where the main picture belongs, in section coordinates. */
  stage: Box;
  /** The section's own text, which labels should stay clear of. */
  text: Box;
  small: boolean;
  atlas: Atlas;
  matcher: Matcher;
}

/** One entry per character the scene wants on screen. Glyph 0 means nothing is drawn. */
export class Slots {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly glyph: Uint8Array;
  readonly tone: Float32Array;
  readonly role: Uint8Array;
  /** 1 = drops under its own weight until it reaches y. */
  readonly fall: Uint8Array;

  constructor(readonly count: number) {
    this.x = new Float32Array(count);
    this.y = new Float32Array(count);
    this.glyph = new Uint8Array(count);
    this.tone = new Float32Array(count);
    this.role = new Uint8Array(count);
    this.fall = new Uint8Array(count);
  }

  /** Lay the first cols x rows slots out as a page of text cells. */
  grid(f: Pick<Frame, 'cols' | 'rows' | 'cw' | 'ch'>): this {
    for (let r = 0, i = 0; r < f.rows; r++) {
      for (let c = 0; c < f.cols; c++, i++) {
        this.x[i] = (c + 0.5) * f.cw;
        this.y[i] = (r + 0.5) * f.ch;
      }
    }
    return this;
  }
}

export interface Pointer {
  /** In section coordinates. */
  x: number;
  y: number;
  inside: boolean;
  down: boolean;
  /** 0 when resting, 1 when moving fast. Moving stirs the characters, resting lets them settle. */
  stir: number;
}

/** A time step long enough for every movement to finish. */
export const AT_ONCE = 1000;

export interface Scene {
  readonly night: Night;
  slots: Slots;
  /** Radius of light around the pointer, and how hard it pushes characters away (0 = not at all). */
  light: number;
  push: number;
  /** Slots at least this bright are the picture. They get the brightest characters from the last scene. */
  lit: number;
  layout(frame: Frame): void;
  /**
   * `t` drives what moves on its own, like waves, and stands still while motion is paused.
   * `dt` drives what answers the reader. While motion is paused it is `AT_ONCE`, so those things jump to their end.
   */
  update(t: number, dt: number, pointer: Pointer): void;
}
