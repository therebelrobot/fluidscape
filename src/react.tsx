import { useEffect, useRef } from 'react';
import type { CSSProperties, JSX } from 'react';
import { Fluidscape } from './Fluidscape';
import type { FluidscapeOptions } from './types';

export interface FluidscapeCanvasProps extends FluidscapeOptions {
  className?: string;
  style?: CSSProperties;
  /** Called once the WebGL context and solver are ready. */
  onReady?: (instance: Fluidscape) => void;
}

/**
 * React wrapper around {@link Fluidscape}. The canvas fills its parent, so give
 * the parent a size. React is an optional peer dependency — importing
 * `fluidscape` directly never pulls it in.
 */
export function FluidscapeCanvas({
  className,
  style,
  onReady,
  ...options
}: FluidscapeCanvasProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const instanceRef = useRef<Fluidscape | null>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let instance: Fluidscape | null = null;
    try {
      instance = new Fluidscape({ ...optionsRef.current, canvas });
      instanceRef.current = instance;
      onReadyRef.current?.(instance);
    } catch (error) {
      // Throwing from an effect would tear down the whole tree; report instead.
      console.error('[fluidscape] failed to initialise', error);
    }

    return () => {
      instance?.destroy();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    instanceRef.current?.setOptions(options);
  }, [
    options.ambient,
    options.colorIntensity,
    options.curl,
    options.densityDissipation,
    options.dyeResolution,
    options.followMouse,
    options.maxPixelRatio,
    options.palette,
    options.pressure,
    options.pressureIterations,
    options.simResolution,
    options.splatForce,
    options.splatRadius,
    options.velocityDissipation,
  ]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ display: 'block', width: '100%', height: '100%', touchAction: 'none', ...style }}
    />
  );
}
