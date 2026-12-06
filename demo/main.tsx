import { StrictMode, useCallback, useRef, useState } from 'react';
import type { JSX } from 'react';
import { createRoot } from 'react-dom/client';
import type { Fluidscape } from '../src/index';
import { FluidscapeCanvas } from '../src/react';
import './demo.css';

const PALETTES = [
  { name: 'Aurora', colors: ['#ff4d6d', '#ffb703', '#06d6a0', '#4cc9f0', '#7b2cbf'] },
  { name: 'Ember', colors: ['#ff3d00', '#ff9100', '#ffd600', '#ff5252'] },
  { name: 'Lagoon', colors: ['#0066ff', '#00e5ff', '#00bfa5', '#7c4dff'] },
  { name: 'Moonlight', colors: ['#ffffff', '#c7d2fe', '#818cf8', '#475569'] },
] as const;

function Demo(): JSX.Element {
  const instanceRef = useRef<Fluidscape | null>(null);
  const [paletteIndex, setPaletteIndex] = useState(0);
  const [running, setRunning] = useState(true);
  const [ambient, setAmbient] = useState(true);

  const handleReady = useCallback((instance: Fluidscape) => {
    instanceRef.current = instance;
  }, []);

  const toggleRunning = useCallback(() => {
    const instance = instanceRef.current;
    if (!instance) return;
    if (instance.isRunning) {
      instance.stop();
      setRunning(false);
    } else {
      instance.start();
      setRunning(true);
    }
  }, []);

  const toggleAmbient = useCallback(() => {
    setAmbient((current) => !current);
  }, []);

  const palette = PALETTES[paletteIndex]!;

  return (
    <main className="stage">
      <FluidscapeCanvas
        palette={palette.colors}
        ambient={ambient}
        onReady={handleReady}
        simResolution={128}
        dyeResolution={1024}
      />

      <div className="overlay">
        <header className="masthead">
          <span className="eyebrow">WebGL · stable fluids</span>
          <h1>fluidscape</h1>
          <p>Move your mouse to stir the liquid. Hold and drag to push harder.</p>
        </header>

        <div className="controls" aria-label="Simulation controls">
          <button type="button" onClick={toggleRunning}>
            {running ? 'Pause' : 'Resume'}
          </button>
          <button type="button" onClick={toggleAmbient}>
            Ambient {ambient ? 'on' : 'off'}
          </button>
          <button type="button" onClick={() => setPaletteIndex((i) => (i + 1) % PALETTES.length)}>
            Palette · {palette.name}
          </button>
          <button type="button" onClick={() => instanceRef.current?.clear()}>
            Clear
          </button>
        </div>
      </div>
    </main>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Demo />
    </StrictMode>,
  );
}
