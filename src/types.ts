/** An RGB colour with each channel in the 0–1 range. */
export type RGB = readonly [number, number, number];

/**
 * Options for a {@link Fluidscape} instance. Every field is optional; sensible
 * defaults produce a vivid full-screen dye simulation.
 */
export interface FluidscapeOptions {
  /**
   * Canvas to render into. When omitted, a canvas is created and appended to
   * `container` (or `document.body`), styled to fill its parent.
   */
  canvas?: HTMLCanvasElement;
  /** Parent element for an automatically created canvas. Defaults to `document.body`. */
  container?: HTMLElement;

  /** Resolution of the velocity/pressure grid. Lower is cheaper. Default `128`. */
  simResolution?: number;
  /** Resolution of the visible dye grid. Default `1024`. */
  dyeResolution?: number;

  /** How quickly colour fades, per second. Default `1`. */
  densityDissipation?: number;
  /** How quickly motion settles, per second. Default `0.2`. */
  velocityDissipation?: number;
  /** Pressure retained between frames, 0–1. Default `0.8`. */
  pressure?: number;
  /** Jacobi iterations for the pressure solve. Default `20`. */
  pressureIterations?: number;
  /** Vorticity confinement strength — adds swirling detail. Default `30`. */
  curl?: number;

  /** Radius of each injected blob, relative to the canvas. Default `0.25`. */
  splatRadius?: number;
  /** Velocity imparted by pointer movement. Default `6000`. */
  splatForce?: number;

  /** Hex colours cycled through on each new pointer/ambient splat. */
  palette?: readonly string[];
  /** Multiplier applied to palette colours. Default `1`. */
  colorIntensity?: number;

  /** Render with a transparent background instead of black. Default `false`. */
  transparent?: boolean;
  /** Inject occasional random splats so the fluid stays alive when idle. Default `true`. */
  ambient?: boolean;
  /** React to pointer movement even when no button is held. Default `true`. */
  followMouse?: boolean;
  /** Start the animation loop immediately. Default `true`. */
  autoStart?: boolean;
  /** Upper bound on device pixel ratio, to protect performance on retina screens. Default `2`. */
  maxPixelRatio?: number;
}

/** Resolved options — every field is present. */
export type ResolvedOptions = Required<FluidscapeOptions> & {
  palette: readonly string[];
};
