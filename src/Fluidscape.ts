import {
  advectionShader,
  clearShader,
  curlShader,
  displayShader,
  divergenceShader,
  gradientSubtractShader,
  pressureShader,
  splatShader,
  vertexShader,
  vorticityShader,
} from './shaders';
import type { FluidscapeOptions, ResolvedOptions, RGB } from './types';
import { DEFAULT_PALETTE, clamp, computeResolution, frameDelta, hexToRgb, parsePalette } from './utils';

type GL = WebGL2RenderingContext;

interface FBO {
  texture: WebGLTexture;
  fbo: WebGLFramebuffer;
  width: number;
  height: number;
  texelSizeX: number;
  texelSizeY: number;
}

interface DoubleFBO {
  read: FBO;
  write: FBO;
  swap(): void;
}

interface Program {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation>;
}

interface Pointer {
  id: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  color: RGB;
  down: boolean;
}

interface PendingSplat {
  x: number;
  y: number;
  dx: number;
  dy: number;
  color: RGB;
}

const DEFAULTS: FluidscapeOptions = {
  simResolution: 128,
  dyeResolution: 1024,
  densityDissipation: 1,
  velocityDissipation: 0.2,
  pressure: 0.8,
  pressureIterations: 20,
  curl: 30,
  splatRadius: 0.25,
  splatForce: 6000,
  palette: DEFAULT_PALETTE,
  colorIntensity: 1,
  transparent: false,
  ambient: true,
  followMouse: true,
  autoStart: true,
  maxPixelRatio: 2,
};

function compileShader(gl: GL, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Fluidscape: could not create shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Fluidscape: shader compilation failed: ${log ?? 'unknown error'}`);
  }
  return shader;
}

function createProgram(gl: GL, vertexSource: string, fragmentSource: string): Program {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!program) throw new Error('Fluidscape: could not create program.');
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`Fluidscape: program link failed: ${log ?? 'unknown error'}`);
  }

  const uniforms: Record<string, WebGLUniformLocation> = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i += 1) {
    const info = gl.getActiveUniform(program, i);
    if (!info) continue;
    const location = gl.getUniformLocation(program, info.name);
    if (location) uniforms[info.name] = location;
  }
  return { program, uniforms };
}

function createFBO(
  gl: GL,
  width: number,
  height: number,
  internalFormat: number,
  format: number,
  type: number,
  filter: number,
): FBO {
  const texture = gl.createTexture();
  const fbo = gl.createFramebuffer();
  if (!texture || !fbo) throw new Error('Fluidscape: could not allocate framebuffer.');

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, format, type, null);

  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);

  return {
    texture,
    fbo,
    width,
    height,
    texelSizeX: 1 / width,
    texelSizeY: 1 / height,
  };
}

function createDoubleFBO(
  gl: GL,
  width: number,
  height: number,
  internalFormat: number,
  format: number,
  type: number,
  filter: number,
): DoubleFBO {
  let read = createFBO(gl, width, height, internalFormat, format, type, filter);
  let write = createFBO(gl, width, height, internalFormat, format, type, filter);
  return {
    get read() {
      return read;
    },
    get write() {
      return write;
    },
    swap() {
      const temp = read;
      read = write;
      write = temp;
    },
  };
}

function disposeFBO(gl: GL, fbo?: FBO): void {
  if (!fbo) return;
  gl.deleteFramebuffer(fbo.fbo);
  gl.deleteTexture(fbo.texture);
}

function disposeDoubleFBO(gl: GL, buffer?: DoubleFBO): void {
  if (!buffer) return;
  disposeFBO(gl, buffer.read);
  disposeFBO(gl, buffer.write);
}

/**
 * A full-screen, mouse-reactive fluid simulation backed by WebGL2.
 *
 * The solver is an unstable-free (semi-Lagrangian) Navier–Stokes implementation:
 * velocity is advected and projected onto a divergence-free field with a Jacobi
 * pressure solve, vorticity confinement restores swirl, and a dye field is
 * carried through the result. Pointer movement injects velocity and colour.
 *
 * @example
 * ```ts
 * const fluid = new Fluidscape({ container: document.body });
 * // later
 * fluid.destroy();
 * ```
 */
export class Fluidscape {
  /** Check whether the current browser can run Fluidscape without constructing it. */
  static isSupported(): boolean {
    if (typeof document === 'undefined') return false;
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return false;
    const supported = Boolean(
      gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'),
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return supported;
  }

  readonly canvas: HTMLCanvasElement;

  private readonly gl: GL;
  private readonly ownsCanvas: boolean;
  private readonly vao: WebGLVertexArrayObject;
  private quadBuffer!: WebGLBuffer;
  private readonly programs: {
    clear: Program;
    splat: Program;
    advection: Program;
    curl: Program;
    vorticity: Program;
    divergence: Program;
    pressure: Program;
    gradientSubtract: Program;
    display: Program;
  };

  private options: ResolvedOptions;
  private palette: RGB[];
  private paletteIndex = 0;

  private velocity!: DoubleFBO;
  private dye!: DoubleFBO;
  private pressure!: DoubleFBO;
  private divergence!: FBO;
  private curl!: FBO;

  private readonly pointers = new Map<number, Pointer>();
  private pending: PendingSplat[] = [];
  private running = false;
  private destroyed = false;
  private rafId = 0;
  private lastTime = 0;
  private ambientTimer = 0;

  constructor(options: FluidscapeOptions = {}) {
    if (typeof document === 'undefined') {
      throw new Error('Fluidscape is a browser-only library and requires a DOM.');
    }

    this.options = {
      ...DEFAULTS,
      ...options,
      palette: options.palette ?? DEFAULT_PALETTE,
    } as ResolvedOptions;
    this.palette = parsePalette(this.options.palette);

    this.ownsCanvas = !options.canvas;
    this.canvas = options.canvas ?? document.createElement('canvas');
    if (this.ownsCanvas) {
      const container = options.container ?? document.body;
      this.canvas.style.display = 'block';
      this.canvas.style.width = '100%';
      this.canvas.style.height = '100%';
      this.canvas.style.touchAction = 'none';
      container.appendChild(this.canvas);
    }

    const gl = this.canvas.getContext('webgl2', {
      alpha: this.options.transparent,
      depth: false,
      stencil: false,
      antialias: false,
      preserveDrawingBuffer: false,
      premultipliedAlpha: false,
    });
    if (!gl) {
      throw new Error(
        'Fluidscape requires WebGL2, which is not available in this browser or has been disabled.',
      );
    }
    if (
      !gl.getExtension('EXT_color_buffer_float') &&
      !gl.getExtension('EXT_color_buffer_half_float')
    ) {
      throw new Error(
        'Fluidscape requires floating-point render targets (EXT_color_buffer_float).',
      );
    }
    this.gl = gl;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);

    this.vao = this.createQuad();
    this.programs = {
      clear: createProgram(gl, vertexShader, clearShader),
      splat: createProgram(gl, vertexShader, splatShader),
      advection: createProgram(gl, vertexShader, advectionShader),
      curl: createProgram(gl, vertexShader, curlShader),
      vorticity: createProgram(gl, vertexShader, vorticityShader),
      divergence: createProgram(gl, vertexShader, divergenceShader),
      pressure: createProgram(gl, vertexShader, pressureShader),
      gradientSubtract: createProgram(gl, vertexShader, gradientSubtractShader),
      display: createProgram(gl, vertexShader, displayShader),
    };

    this.sizeCanvas();
    this.allocateFramebuffers();

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('resize', this.handleResize);

    if (this.options.autoStart) this.start();
  }

  /** True while the animation loop is running. */
  get isRunning(): boolean {
    return this.running;
  }

  private createQuad(): WebGLVertexArrayObject {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    if (!vao || !buffer) throw new Error('Fluidscape: could not create the fullscreen quad.');
    this.quadBuffer = buffer;

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return vao;
  }

  private allocateFramebuffers(): void {
    const gl = this.gl;
    const sim = computeResolution(this.canvas.width, this.canvas.height, this.options.simResolution);
    const dye = computeResolution(this.canvas.width, this.canvas.height, this.options.dyeResolution);

    this.velocity = createDoubleFBO(gl, sim.width, sim.height, gl.RG16F, gl.RG, gl.HALF_FLOAT, gl.LINEAR);
    this.dye = createDoubleFBO(gl, dye.width, dye.height, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR);
    this.divergence = createFBO(gl, sim.width, sim.height, gl.R16F, gl.RED, gl.HALF_FLOAT, gl.NEAREST);
    this.curl = createFBO(gl, sim.width, sim.height, gl.R16F, gl.RED, gl.HALF_FLOAT, gl.NEAREST);
    this.pressure = createDoubleFBO(gl, sim.width, sim.height, gl.R16F, gl.RED, gl.HALF_FLOAT, gl.NEAREST);
  }

  private rebuildFramebuffers(): void {
    const gl = this.gl;
    const oldVelocity = this.velocity;
    const oldDye = this.dye;
    const oldPressure = this.pressure;
    const oldDivergence = this.divergence;
    const oldCurl = this.curl;

    this.allocateFramebuffers();

    if (oldDye) {
      this.copyTexture(oldDye.read.texture, this.dye.read);
      disposeDoubleFBO(gl, oldDye);
    }
    disposeDoubleFBO(gl, oldVelocity);
    disposeDoubleFBO(gl, oldPressure);
    disposeFBO(gl, oldDivergence);
    disposeFBO(gl, oldCurl);
  }

  private copyTexture(source: WebGLTexture, target: FBO): void {
    const gl = this.gl;
    const p = this.programs.clear;
    gl.useProgram(p.program);
    gl.uniform1f(p.uniforms.value!, 1);
    this.bindTexture(source, 0, 'uTexture', p);
    this.blit(target);
  }

  private sizeCanvas(): boolean {
    const ratio = Math.min(window.devicePixelRatio || 1, Math.max(1, this.options.maxPixelRatio));
    const cssWidth = this.canvas.clientWidth || window.innerWidth;
    const cssHeight = this.canvas.clientHeight || window.innerHeight;
    const width = Math.max(2, Math.round(cssWidth * ratio));
    const height = Math.max(2, Math.round(cssHeight * ratio));
    if (this.canvas.width === width && this.canvas.height === height) return false;
    this.canvas.width = width;
    this.canvas.height = height;
    return true;
  }

  private bindTexture(texture: WebGLTexture, unit: number, name: string, p: Program): void {
    const location = p.uniforms[name];
    if (!location) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(location, unit);
  }

  private setTexel(p: Program, fbo: FBO): void {
    const location = p.uniforms.texelSize;
    if (location) this.gl.uniform2f(location, fbo.texelSizeX, fbo.texelSizeY);
  }

  private blit(target: FBO | null): void {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    gl.viewport(
      0,
      0,
      target ? target.width : this.canvas.width,
      target ? target.height : this.canvas.height,
    );
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private nextColor(): RGB {
    const base = this.palette[this.paletteIndex % this.palette.length] ?? [1, 1, 1];
    this.paletteIndex += 1;
    const scale = this.options.colorIntensity * (0.7 + Math.random() * 0.6);
    return [base[0] * scale, base[1] * scale, base[2] * scale];
  }

  private splatToFBO(target: DoubleFBO, x: number, y: number, color: RGB): void {
    const gl = this.gl;
    const p = this.programs.splat;
    const aspect = this.canvas.width / this.canvas.height;
    let radius = this.options.splatRadius / 100;
    if (aspect < 1) radius *= aspect;

    gl.useProgram(p.program);
    gl.uniform1f(p.uniforms.aspectRatio!, aspect);
    gl.uniform2f(p.uniforms.point!, x, y);
    gl.uniform3f(p.uniforms.color!, color[0], color[1], color[2]);
    gl.uniform1f(p.uniforms.radius!, radius);
    this.bindTexture(target.read.texture, 0, 'uTarget', p);
    this.blit(target.write);
    target.swap();
  }

  private applyInputs(): void {
    const pending = this.pending;
    this.pending = [];
    for (const splat of pending) {
      this.splatToFBO(this.velocity, splat.x, splat.y, [splat.dx, splat.dy, 0]);
      this.splatToFBO(this.dye, splat.x, splat.y, splat.color);
    }
  }

  private emitAmbient(dt: number): void {
    if (!this.options.ambient) return;
    this.ambientTimer -= dt;
    if (this.ambientTimer > 0) return;
    this.ambientTimer = 0.06 + Math.random() * 0.16;
    const angle = Math.random() * Math.PI * 2;
    const speed = this.options.splatForce * (0.003 + Math.random() * 0.006);
    this.pending.push({
      x: 0.08 + Math.random() * 0.84,
      y: 0.08 + Math.random() * 0.84,
      dx: Math.cos(angle) * speed,
      dy: Math.sin(angle) * speed,
      color: this.nextColor(),
    });
  }

  private step(dt: number): void {
    const gl = this.gl;
    let p: Program;

    // Curl of velocity.
    p = this.programs.curl;
    gl.useProgram(p.program);
    this.setTexel(p, this.velocity.read);
    this.bindTexture(this.velocity.read.texture, 0, 'uVelocity', p);
    this.blit(this.curl);

    // Vorticity confinement.
    p = this.programs.vorticity;
    gl.useProgram(p.program);
    this.setTexel(p, this.velocity.read);
    gl.uniform1f(p.uniforms.curl!, this.options.curl);
    gl.uniform1f(p.uniforms.dt!, dt);
    this.bindTexture(this.velocity.read.texture, 0, 'uVelocity', p);
    this.bindTexture(this.curl.texture, 1, 'uCurl', p);
    this.blit(this.velocity.write);
    this.velocity.swap();

    // Divergence.
    p = this.programs.divergence;
    gl.useProgram(p.program);
    this.setTexel(p, this.velocity.read);
    this.bindTexture(this.velocity.read.texture, 0, 'uVelocity', p);
    this.blit(this.divergence);

    // Decay the previous pressure field instead of clearing it to zero.
    p = this.programs.clear;
    gl.useProgram(p.program);
    gl.uniform1f(p.uniforms.value!, this.options.pressure);
    this.bindTexture(this.pressure.read.texture, 0, 'uTexture', p);
    this.blit(this.pressure.write);
    this.pressure.swap();

    // Jacobi pressure solve.
    p = this.programs.pressure;
    gl.useProgram(p.program);
    this.setTexel(p, this.velocity.read);
    this.bindTexture(this.divergence.texture, 1, 'uDivergence', p);
    for (let i = 0; i < this.options.pressureIterations; i += 1) {
      this.bindTexture(this.pressure.read.texture, 0, 'uPressure', p);
      this.blit(this.pressure.write);
      this.pressure.swap();
    }

    // Project velocity onto a divergence-free field.
    p = this.programs.gradientSubtract;
    gl.useProgram(p.program);
    this.setTexel(p, this.velocity.read);
    this.bindTexture(this.pressure.read.texture, 0, 'uPressure', p);
    this.bindTexture(this.velocity.read.texture, 1, 'uVelocity', p);
    this.blit(this.velocity.write);
    this.velocity.swap();

    // Advect velocity, then dye through the updated velocity field.
    p = this.programs.advection;
    gl.useProgram(p.program);
    this.setTexel(p, this.velocity.read);
    gl.uniform1f(p.uniforms.dt!, dt);
    gl.uniform1f(p.uniforms.dissipation!, 1 / (1 + this.options.velocityDissipation * dt));
    this.bindTexture(this.velocity.read.texture, 0, 'uVelocity', p);
    this.bindTexture(this.velocity.read.texture, 1, 'uSource', p);
    this.blit(this.velocity.write);
    this.velocity.swap();

    gl.uniform1f(p.uniforms.dissipation!, 1 / (1 + this.options.densityDissipation * dt));
    this.bindTexture(this.velocity.read.texture, 0, 'uVelocity', p);
    this.bindTexture(this.dye.read.texture, 1, 'uSource', p);
    this.blit(this.dye.write);
    this.dye.swap();
  }

  private render(): void {
    const gl = this.gl;
    const p = this.programs.display;
    gl.useProgram(p.program);
    this.setTexel(p, this.dye.read);
    gl.uniform1f(p.uniforms.uTransparent!, this.options.transparent ? 1 : 0);
    this.bindTexture(this.dye.read.texture, 0, 'uTexture', p);
    this.blit(null);
  }

  private update = (now: number): void => {
    if (!this.running || this.destroyed) return;
    this.rafId = requestAnimationFrame(this.update);

    if (this.sizeCanvas()) this.rebuildFramebuffers();

    const dt = frameDelta(now, this.lastTime);
    this.lastTime = now;
    this.emitAmbient(dt);
    this.applyInputs();
    this.step(dt);
    this.render();
  };

  /** Start (or resume) the simulation loop. */
  start(): void {
    if (this.running || this.destroyed) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.update);
  }

  /** Pause the simulation loop. The current dye field is preserved. */
  stop(): void {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  /** Alias for {@link stop}. */
  pause(): void {
    this.stop();
  }

  /** Alias for {@link start}. */
  resume(): void {
    this.start();
  }

  /**
   * Inject a splat programmatically.
   * @param x Horizontal position, 0 (left) to 1 (right).
   * @param y Vertical position, 0 (top) to 1 (bottom) — DOM convention.
   * @param dx Horizontal velocity added to the field (typically -300..300).
   * @param dy Vertical velocity added to the field (typically -300..300).
   * @param color Optional hex colour or RGB tuple; a palette colour is used when omitted.
   */
  splat(x: number, y: number, dx: number, dy: number, color?: string | RGB): void {
    if (this.destroyed) return;
    let rgb: RGB;
    if (color === undefined) {
      rgb = this.nextColor();
    } else if (typeof color === 'string') {
      rgb = hexToRgb(color) ?? this.nextColor();
    } else {
      rgb = color;
    }
    this.pending.push({
      x: clamp(x, 0, 1),
      y: 1 - clamp(y, 0, 1),
      dx,
      dy,
      color: rgb,
    });
  }

  /** Replace the colour palette used for new splats. */
  setPalette(colors: readonly string[]): void {
    this.options.palette = colors;
    this.palette = parsePalette(colors);
    this.paletteIndex = 0;
  }

  /** Enable or disable idle ambient splats. */
  setAmbient(enabled: boolean): void {
    this.options.ambient = enabled;
  }

  /** Enable or disable reacting to pointer movement without a button held. */
  setFollowMouse(enabled: boolean): void {
    this.options.followMouse = enabled;
  }

  /**
   * Update options at runtime. Resolution changes reallocate the simulation
   * grids (the existing dye field is copied across).
   */
  setOptions(patch: Partial<FluidscapeOptions>): void {
    if (this.destroyed) return;
    const reallocate =
      (patch.simResolution !== undefined && patch.simResolution !== this.options.simResolution) ||
      (patch.dyeResolution !== undefined && patch.dyeResolution !== this.options.dyeResolution) ||
      (patch.maxPixelRatio !== undefined && patch.maxPixelRatio !== this.options.maxPixelRatio);

    // Ignore undefined fields so callers can pass a partially filled options object.
    const defined = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
    Object.assign(this.options, defined);
    if (patch.palette) this.setPalette(patch.palette);
    if (reallocate) {
      this.sizeCanvas();
      this.rebuildFramebuffers();
    }
  }

  /** Clear all dye and motion. */
  clear(): void {
    if (this.destroyed) return;
    const gl = this.gl;
    const buffers: FBO[] = [
      this.dye.read,
      this.dye.write,
      this.velocity.read,
      this.velocity.write,
      this.pressure.read,
      this.pressure.write,
      this.divergence,
      this.curl,
    ];
    for (const buffer of buffers) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer.fbo);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.pending = [];
  }

  /** Alias for {@link clear}. */
  reset(): void {
    this.clear();
  }

  /** Recompute the drawing buffer and simulation grids from the canvas size. */
  resize(width?: number, height?: number): void {
    if (this.destroyed) return;
    if (width !== undefined) this.canvas.style.width = `${width}px`;
    if (height !== undefined) this.canvas.style.height = `${height}px`;
    if (this.sizeCanvas()) this.rebuildFramebuffers();
  }

  private pointerPosition(event: PointerEvent): { x: number; y: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = (event.clientX - rect.left) / rect.width;
    const y = 1 - (event.clientY - rect.top) / rect.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    return { x, y };
  }

  private handlePointerDown = (event: PointerEvent): void => {
    const position = this.pointerPosition(event);
    if (!position) return;
    const color = this.nextColor();
    this.pointers.set(event.pointerId, {
      id: event.pointerId,
      x: position.x,
      y: position.y,
      prevX: position.x,
      prevY: position.y,
      color,
      down: true,
    });
    const angle = Math.random() * Math.PI * 2;
    const speed = this.options.splatForce * 0.004;
    this.pending.push({
      x: position.x,
      y: position.y,
      dx: Math.cos(angle) * speed,
      dy: Math.sin(angle) * speed,
      color,
    });
  };

  private handlePointerMove = (event: PointerEvent): void => {
    const position = this.pointerPosition(event);
    if (!position) return;

    let pointer = this.pointers.get(event.pointerId);
    if (!pointer) {
      if (!this.options.followMouse) return;
      pointer = {
        id: event.pointerId,
        x: position.x,
        y: position.y,
        prevX: position.x,
        prevY: position.y,
        color: this.nextColor(),
        down: false,
      };
      this.pointers.set(event.pointerId, pointer);
      return;
    }

    pointer.prevX = pointer.x;
    pointer.prevY = pointer.y;
    pointer.x = position.x;
    pointer.y = position.y;

    if (!this.options.followMouse && !pointer.down) return;
    const dx = pointer.x - pointer.prevX;
    const dy = pointer.y - pointer.prevY;
    if (Math.abs(dx) + Math.abs(dy) < 1e-6) return;

    const force = this.options.splatForce * (pointer.down ? 1.4 : 1);
    this.pending.push({
      x: position.x,
      y: position.y,
      dx: dx * force,
      dy: dy * force,
      color: pointer.color,
    });
  };

  private handlePointerUp = (event: PointerEvent): void => {
    this.pointers.delete(event.pointerId);
  };

  private handleBlur = (): void => {
    this.pointers.clear();
  };

  private handleResize = (): void => {
    if (this.sizeCanvas()) this.rebuildFramebuffers();
  };

  /** Release the animation loop, event listeners and all GPU resources. */
  destroy(): void {
    if (this.destroyed) return;
    this.stop();
    this.destroyed = true;

    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('resize', this.handleResize);

    const gl = this.gl;
    disposeDoubleFBO(gl, this.velocity);
    disposeDoubleFBO(gl, this.dye);
    disposeDoubleFBO(gl, this.pressure);
    disposeFBO(gl, this.divergence);
    disposeFBO(gl, this.curl);
    for (const p of Object.values(this.programs)) gl.deleteProgram(p.program);
    gl.deleteBuffer(this.quadBuffer);
    gl.deleteVertexArray(this.vao);

    if (this.ownsCanvas) this.canvas.remove();
  }

  /** Alias for {@link destroy}. */
  dispose(): void {
    this.destroy();
  }
}
