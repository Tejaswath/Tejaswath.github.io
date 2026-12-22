import { roleColor, ROLES } from '../nights';
import { lchToRgb } from '../lib/color';
import { type Atlas, CHARS } from './atlas';

export const MAX_QUIET = 8;
/** x, y as floats, then glyph, weight, tone, role, heat, alpha as bytes, padded to 16 bytes. */
export const STRIDE = 16;

const VERT = `#version 300 es
layout(location=0) in vec2 aCorner;
layout(location=1) in vec2 aPos;
layout(location=2) in vec4 aLook;
layout(location=3) in vec4 aGlow;
uniform vec2 uView, uTile, uAtlas;
uniform float uDpr, uPerWeight;
uniform vec4 uQuiet[${MAX_QUIET}];
uniform sampler2D uRamp;
out vec2 vUv;
out vec4 vColor;

vec3 ramp(float role, float tone) {
  return texelFetch(uRamp, ivec2(int(clamp(tone, 0., 1.) * 63.), int(role)), 0).rgb;
}

void main() {
  vec2 p = floor(aPos * uDpr + .5) / uDpr;
  float quiet = 1.;
  for (int i = 0; i < ${MAX_QUIET}; i++) {
    vec4 q = uQuiet[i];
    if (q.z <= q.x) continue;
    vec2 d = max(max(q.xy - p, p - q.zw), 0.);
    quiet = min(quiet, smoothstep(0., 46., length(d)));
  }
  float tone = aLook.z / 255., heat = aGlow.x / 255.;
  vec3 color = mix(ramp(aLook.w, tone), ramp(1., min(1., tone * .55 + .5)), heat);
  vColor = vec4(color, aGlow.y / 255. * quiet);
  float n = aLook.y * uPerWeight + aLook.x;
  vUv = (vec2(mod(n, uAtlas.x), floor(n / uAtlas.x)) + aCorner) / uAtlas;
  vec2 at = (p + (aCorner - .5) * uTile) / uView * 2. - 1.;
  gl_Position = vec4(at.x, -at.y, 0., vColor.a < .004 ? -2. : 1.);
}`;

const FRAG = `#version 300 es
precision mediump float;
in vec2 vUv;
in vec4 vColor;
uniform sampler2D uGlyphs;
out vec4 color;
void main() {
  float a = texture(uGlyphs, vUv).a * vColor.a;
  color = vec4(vColor.rgb * a, a);
}`;

export interface QuietRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export class Renderer {
  private gl: WebGL2RenderingContext;
  private program!: WebGLProgram;
  private buffer!: WebGLBuffer;
  private vao!: WebGLVertexArrayObject;
  private glyphs!: WebGLTexture;
  private rampTexture!: WebGLTexture;
  private at: Record<string, WebGLUniformLocation | null> = {};
  private capacity = 0;
  private atlas: Atlas | null = null;
  private ramp = new Float32Array(64 * ROLES * 4);
  private rampBytes = new Uint8Array(64 * ROLES * 4);
  private quiet = new Float32Array(MAX_QUIET * 4);
  private w = 0;
  private h = 0;
  private dpr = 1;
  lost = false;

  /** Throws if the browser can't do WebGL2. The caller then leaves the plain page as it is. */
  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.setup();
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.setup();
      this.capacity = 0;
      if (this.atlas) this.setAtlas(this.atlas);
      this.lost = false;
    });
  }

  private setup() {
    const { gl } = this;
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader failed');
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) ?? 'Link failed');
    this.program = program;
    for (const name of ['uView', 'uTile', 'uAtlas', 'uDpr', 'uPerWeight', 'uQuiet', 'uRamp', 'uGlyphs']) this.at[name] = gl.getUniformLocation(program, name);

    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    const corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, STRIDE, 0);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, false, STRIDE, 8);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, false, STRIDE, 12);
    for (const i of [1, 2, 3]) gl.vertexAttribDivisor(i, 1);

    this.glyphs = gl.createTexture()!;
    this.rampTexture = gl.createTexture()!;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  setAtlas(atlas: Atlas) {
    const { gl } = this;
    this.atlas = atlas;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.glyphs);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }

  /** Ease the character colours toward a scene's hue. `amount` 1 sets them at once. */
  tint(hue: number, amount: number) {
    for (let role = 0; role < ROLES; role++) {
      for (let i = 0; i < 64; i++) {
        const rgb = lchToRgb(roleColor(role, i / 63, hue));
        const at = (role * 64 + i) * 4;
        for (let k = 0; k < 3; k++) {
          this.ramp[at + k]! += (rgb[k]! - this.ramp[at + k]!) * amount;
          this.rampBytes[at + k] = this.ramp[at + k]!;
        }
        this.rampBytes[at + 3] = 255;
      }
    }
  }

  draw(bytes: Uint8Array, count: number, quiet: QuietRect[]) {
    const { gl, atlas } = this;
    if (this.lost || !atlas) return;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!count) return;
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.rampTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 64, ROLES, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.rampBytes);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.glyphs);

    this.quiet.fill(0);
    quiet.slice(0, MAX_QUIET).forEach((q, i) => this.quiet.set([q.left, q.top, q.right, q.bottom], i * 4));
    gl.uniform2f(this.at.uView!, this.w, this.h);
    gl.uniform2f(this.at.uTile!, atlas.tileW, atlas.tileH);
    gl.uniform2f(this.at.uAtlas!, atlas.cols, atlas.rows);
    gl.uniform1f(this.at.uDpr!, this.dpr);
    gl.uniform1f(this.at.uPerWeight!, CHARS.length);
    gl.uniform4fv(this.at.uQuiet!, this.quiet);
    gl.uniform1i(this.at.uGlyphs!, 0);
    gl.uniform1i(this.at.uRamp!, 1);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    if (bytes.byteLength > this.capacity) {
      gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW);
      this.capacity = bytes.byteLength;
    } else {
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, bytes, 0, count * STRIDE);
    }
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }
}
