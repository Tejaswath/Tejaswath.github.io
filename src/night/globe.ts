import { BOX, GLOBE, invert, type Mat4, type Vec3 } from './math';
import * as shaders from './shaders';

export interface Light {
  x: number;
  y: number;
  /** Width in kilometres, before it is kept to a sensible size on screen. */
  size: number;
  /** 0 to 1. Decides its colour, its flicker and when it comes on. */
  seed: number;
}

export interface Glow {
  x: number;
  y: number;
  lights: number;
}

export interface Picture {
  camera: Mat4;
  eye: Vec3;
  sun: Vec3;
  /** Pixels per unit of size at a distance of one. */
  focal: number;
  time: number;
  /** 0 to 1, how many of the lights have come on. */
  lit: number;
  light: number;
  zones: number;
  dawn: number;
  /** How brightly each grid region is lit, 0 to 1. */
  levels: number[];
}

type Program = { use: () => void; at: (name: string) => WebGLUniformLocation | null };

const COLS = 330;
const ROWS = 366;

/** Draws the ground, the sky and the lights. Knows nothing about the page. */
export class Globe {
  private gl: WebGL2RenderingContext;
  private ground: Program;
  private sky: Program;
  private lamps: Program;
  private groundShape: WebGLVertexArrayObject;
  private skyShape: WebGLVertexArrayObject;
  private lampShape: WebGLVertexArrayObject;

  constructor(
    readonly canvas: HTMLCanvasElement,
    pictures: { ground: ImageBitmap; heights: ImageBitmap; zonesA: ImageBitmap; zonesB: ImageBitmap },
    private lights: Light[],
    glows: Glow[],
  ) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.gl = gl;
    this.ground = this.program(shaders.groundVertex, shaders.groundFragment);
    this.sky = this.program(shaders.skyVertex, shaders.skyFragment);
    this.lamps = this.program(shaders.lightVertex, shaders.lightFragment);

    this.texture(0, pictures.ground, gl.R8, gl.RED, true);
    this.texture(1, pictures.heights, gl.R8, gl.RED);
    this.texture(2, paintGlow(glows), gl.R8, gl.RED);
    this.texture(3, pictures.zonesA, gl.RGB8, gl.RGB);
    this.texture(4, pictures.zonesB, gl.RGB8, gl.RGB);

    const points = new Float32Array((COLS + 1) * (ROWS + 1) * 2);
    const corners = new Uint32Array(COLS * ROWS * 6);
    for (let r = 0, i = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++, i += 2) points.set([c / COLS, r / ROWS], i);
    for (let r = 0, i = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++, i += 6) {
        const a = r * (COLS + 1) + c;
        corners.set([a, a + COLS + 1, a + 1, a + 1, a + COLS + 1, a + COLS + 2], i);
      }
    }
    this.groundShape = this.shape([[points, 2]], corners);
    this.skyShape = this.shape([[new Float32Array([0, 0, 2, 0, 0, 2]), 2]]);
    this.lampShape = this.shape([
      [new Float32Array(lights.flatMap((l) => [l.x, l.y])), 2],
      [new Float32Array(lights.flatMap((l) => [l.size, l.seed])), 2],
    ]);
    gl.blendFunc(gl.ONE, gl.ONE);
  }

  draw(p: Picture, density: number) {
    const { gl, canvas } = this;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);

    gl.disable(gl.DEPTH_TEST);
    this.sky.use();
    gl.uniformMatrix4fv(this.sky.at('back'), false, invert(p.camera));
    gl.uniform3fv(this.sky.at('eye'), p.eye);
    gl.uniform3fv(this.sky.at('sun'), p.sun);
    gl.uniform1f(this.sky.at('globe'), GLOBE);
    gl.uniform1f(this.sky.at('time'), p.time);
    gl.uniform1f(this.sky.at('light'), p.light);
    gl.uniform1f(this.sky.at('dawn'), p.dawn);
    gl.uniform1f(this.sky.at('zones'), p.zones);
    gl.uniform1f(this.sky.at('grain'), Math.max(1, Math.round(density * 1.4)));
    gl.bindVertexArray(this.skyShape);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    this.scene(this.ground, p);
    gl.uniform1i(this.ground.at('ground'), 0);
    gl.uniform1i(this.ground.at('glow'), 2);
    gl.uniform1i(this.ground.at('zonesA'), 3);
    gl.uniform1i(this.ground.at('zonesB'), 4);
    gl.uniform1f(this.ground.at('zones'), p.zones);
    gl.uniform1f(this.ground.at('dawn'), p.dawn);
    gl.uniform1fv(this.ground.at('level[0]'), p.levels);
    gl.bindVertexArray(this.groundShape);
    gl.drawElements(gl.TRIANGLES, COLS * ROWS * 6, gl.UNSIGNED_INT, 0);

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    this.scene(this.lamps, p);
    gl.uniform1f(this.lamps.at('density'), density);
    gl.uniform1f(this.lamps.at('focal'), p.focal * density);
    gl.uniform1f(this.lamps.at('time'), p.time);
    gl.uniform1f(this.lamps.at('light'), p.light * (1 - p.zones * 0.72));
    gl.bindVertexArray(this.lampShape);
    gl.drawArrays(gl.POINTS, 0, this.lights.length);
  }

  private scene(program: Program, p: Picture) {
    const { gl } = this;
    program.use();
    gl.uniformMatrix4fv(program.at('camera'), false, p.camera);
    gl.uniform3fv(program.at('eye'), p.eye);
    gl.uniform1i(program.at('heights'), 1);
    gl.uniform4f(program.at('box'), BOX.left, BOX.right, BOX.bottom, BOX.top);
    gl.uniform1f(program.at('globe'), GLOBE);
    gl.uniform1f(program.at('light'), p.light);
    gl.uniform1f(program.at('lit'), p.lit);
  }

  private program(vertex: string, fragment: string): Program {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? 'A shader did not compile');
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, 'at');
    gl.bindAttribLocation(program, 1, 'kind');
    gl.linkProgram(program);
    const places = new Map<string, WebGLUniformLocation | null>();
    return {
      use: () => gl.useProgram(program),
      at: (name) => {
        if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
        return places.get(name)!;
      },
    };
  }

  private texture(unit: number, image: TexImageSource, inside: number, format: number, small = false) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, inside, format, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (!small) return;
    gl.generateMipmap(gl.TEXTURE_2D);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }

  private shape(buffers: [data: Float32Array, size: number][], corners?: Uint32Array): WebGLVertexArrayObject {
    const { gl } = this;
    const shape = gl.createVertexArray();
    gl.bindVertexArray(shape);
    buffers.forEach(([data, size], i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0);
    });
    if (corners) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
    return shape;
  }
}

/** The light each city throws on the ground around it. */
function paintGlow(glows: Glow[]): HTMLCanvasElement {
  const width = 412;
  const scale = width / (BOX.right - BOX.left);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((BOX.top - BOX.bottom) * scale);
  const c = canvas.getContext('2d')!;
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.globalCompositeOperation = 'lighter';
  for (const { x, y, lights } of glows) {
    const [px, py, r] = [(x - BOX.left) * scale, (BOX.top - y) * scale, (16 + 9 * Math.sqrt(lights)) * scale];
    const strength = Math.min(1, 0.1 + 0.075 * Math.sqrt(lights));
    const fade = c.createRadialGradient(px, py, 0, px, py, r);
    for (let i = 0; i <= 8; i++) fade.addColorStop(i / 8, `rgba(255,255,255,${strength * (1 - i / 8) ** 2.4})`);
    c.fillStyle = fade;
    c.fillRect(px - r, py - r, r * 2, r * 2);
  }
  return canvas;
}
