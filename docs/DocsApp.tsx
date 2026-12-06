import { useCallback, useEffect, useRef, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import type { Fluidscape } from '../src/index';
import { FluidscapeCanvas } from '../src/react';

const NAV = [
  { id: 'overview', label: 'Overview' },
  { id: 'install', label: 'Installation' },
  { id: 'quick-start', label: 'Quick start' },
  { id: 'react', label: 'React' },
  { id: 'options', label: 'Options' },
  { id: 'methods', label: 'Methods' },
  { id: 'how-it-works', label: 'How it works' },
  { id: 'support', label: 'Browser support' },
  { id: 'development', label: 'Development' },
] as const;

const FLUID_PALETTE = ['#1d4ed8', '#0891b2', '#7c3aed', '#be123c', '#047857'];

interface SectionProps {
  id: string;
  eyebrow: string;
  title: string;
  children: ReactNode;
}

function Section({ id, eyebrow, title, children }: SectionProps): JSX.Element {
  return (
    <section id={id} className="doc-section">
      <div className="section-heading">
        <span className="section-eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
      </div>
      <div className="section-body">{children}</div>
    </section>
  );
}

interface CodeProps {
  label: string;
  children: string;
}

function Code({ label, children }: CodeProps): JSX.Element {
  return (
    <div className="code-block">
      <div className="code-label">{label}</div>
      <pre>
        <code>{children}</code>
      </pre>
    </div>
  );
}

export function DocsApp(): JSX.Element {
  const fluidRef = useRef<Fluidscape | null>(null);
  const [reducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [paused, setPaused] = useState(reducedMotion);
  const [active, setActive] = useState<string>('overview');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: '-20% 0px -70% 0px' },
    );
    for (const item of NAV) {
      const element = document.getElementById(item.id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, []);

  const handleReady = useCallback(
    (instance: Fluidscape) => {
      fluidRef.current = instance;
      if (reducedMotion) instance.stop();
    },
    [reducedMotion],
  );

  const toggleFluid = useCallback(() => {
    const instance = fluidRef.current;
    if (!instance) return;
    if (instance.isRunning) {
      instance.stop();
      setPaused(true);
    } else {
      instance.start();
      setPaused(false);
    }
  }, []);

  const copyInstall = useCallback(async () => {
    try {
      await navigator.clipboard.writeText('npm install fluidscape');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }, []);

  return (
    <>
      <div className="fluid-layer" aria-hidden="true">
        <FluidscapeCanvas
          palette={FLUID_PALETTE}
          autoStart={!reducedMotion}
          ambient
          colorIntensity={0.72}
          splatForce={3200}
          splatRadius={0.3}
          curl={22}
          densityDissipation={1.3}
          velocityDissipation={0.35}
          simResolution={128}
          dyeResolution={768}
          maxPixelRatio={1.5}
          onReady={handleReady}
        />
      </div>
      <div className="scrim" aria-hidden="true" />

      <header className="topbar">
        <a className="brand" href="#overview">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <path d="M3 19c4-7 8-7 12 0s8 7 14 0" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M3 25c4-7 8-7 12 0s8 7 14 0" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" opacity=".55" />
            </svg>
          </span>
          fluidscape
        </a>
        <span className="version">v0.1.0</span>
        <nav className="top-links" aria-label="External links">
          <a href="https://www.npmjs.com/package/fluidscape">npm</a>
          <a href="https://github.com/therebelrobot/fluidscape">GitHub</a>
        </nav>
      </header>

      <div className="layout">
        <aside className="sidebar" aria-label="Documentation sections">
          <div className="sidebar-title">Documentation</div>
          <nav>
            {NAV.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className={active === item.id ? 'active' : undefined}
                aria-current={active === item.id ? 'location' : undefined}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </aside>

        <main className="content">
          <section id="overview" className="doc-section hero">
            <span className="section-eyebrow">DOCUMENTATION · v0.1.0</span>
            <h1>Liquid motion for the web.</h1>
            <p className="lead">
              fluidscape is a tiny browser module that runs a real Navier&ndash;Stokes fluid
              simulation on the GPU. Drop a living, mouse-reactive background behind your
              content with a single line of code.
            </p>
            <div className="install-row">
              <code>npm install fluidscape</code>
              <button type="button" onClick={copyInstall} aria-label="Copy install command">
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="hero-actions">
              <a className="button primary" href="#quick-start">
                Quick start
              </a>
              <a
                className="button secondary"
                href="https://github.com/therebelrobot/fluidscape"
              >
                View on GitHub
              </a>
            </div>
            <div className="facts">
              <span>0 runtime dependencies</span>
              <span>WebGL2</span>
              <span>ESM + CJS</span>
              <span>MIT</span>
            </div>
          </section>

          <Section id="install" eyebrow="GET STARTED" title="Installation">
            <p>
              Install from npm. There is no build step or stylesheet to import — fluidscape
              draws into a canvas and handles the rest.
            </p>
            <Code label="terminal">{`npm install fluidscape`}</Code>
            <p>
              Need to check support first? Use <code>Fluidscape.isSupported()</code> and show a
              static fallback for browsers without WebGL2 float render targets.
            </p>
          </Section>

          <Section id="quick-start" eyebrow="VANILLA" title="Quick start">
            <p>
              With no <code>canvas</code> option, a canvas is created and appended to
              <code>container</code> (or <code>document.body</code>), styled to fill it.
            </p>
            <Code label="main.ts">{`import { Fluidscape } from 'fluidscape';

const fluid = new Fluidscape({
  container: document.body,
  palette: ['#ff4d6d', '#ffb703', '#06d6a0', '#4cc9f0'],
});

// When you are done with it:
// fluid.destroy();`}</Code>
            <p>For a full-screen background, give the canvas a sized parent:</p>
            <Code label="style.css">{`html, body { height: 100%; margin: 0; }
#fluid { position: fixed; inset: 0; z-index: -1; }`}</Code>
          </Section>

          <Section id="react" eyebrow="REACT" title="React wrapper">
            <p>
              The optional <code>fluidscape/react</code> entry point exports a component that
              owns its canvas and cleans up on unmount. React is a peer dependency — importing
              the core package never loads it.
            </p>
            <Code label="Background.tsx">{`import { FluidscapeCanvas } from 'fluidscape/react';

export function Background() {
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: -1 }}>
      <FluidscapeCanvas palette={['#ff4d6d', '#06d6a0', '#4cc9f0']} />
    </div>
  );
}`}</Code>
            <p>
              The component fills its parent, so make sure the parent has a size. Use the
              <code>onReady</code> callback if you need the underlying instance.
            </p>
          </Section>

          <Section id="options" eyebrow="REFERENCE" title="Options">
            <p>Every option is optional. These defaults produce a vivid full-screen dye simulation.</p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr><th>Option</th><th>Type</th><th>Default</th><th>Description</th></tr>
                </thead>
                <tbody>
                  <tr><td>canvas</td><td>HTMLCanvasElement</td><td>created</td><td>Render into an existing canvas.</td></tr>
                  <tr><td>container</td><td>HTMLElement</td><td>document.body</td><td>Parent for an auto-created canvas.</td></tr>
                  <tr><td>simResolution</td><td>number</td><td>128</td><td>Velocity/pressure grid short edge.</td></tr>
                  <tr><td>dyeResolution</td><td>number</td><td>1024</td><td>Visible dye grid short edge.</td></tr>
                  <tr><td>densityDissipation</td><td>number</td><td>1</td><td>How fast colour fades, per second.</td></tr>
                  <tr><td>velocityDissipation</td><td>number</td><td>0.2</td><td>How fast motion settles, per second.</td></tr>
                  <tr><td>pressure</td><td>number</td><td>0.8</td><td>Pressure retained between frames.</td></tr>
                  <tr><td>pressureIterations</td><td>number</td><td>20</td><td>Jacobi iterations per frame.</td></tr>
                  <tr><td>curl</td><td>number</td><td>30</td><td>Vorticity confinement — amount of swirl.</td></tr>
                  <tr><td>splatRadius</td><td>number</td><td>0.25</td><td>Blob radius relative to the canvas.</td></tr>
                  <tr><td>splatForce</td><td>number</td><td>6000</td><td>Velocity from pointer movement.</td></tr>
                  <tr><td>palette</td><td>string[]</td><td>vivid mix</td><td>Hex colours cycled on each splat.</td></tr>
                  <tr><td>colorIntensity</td><td>number</td><td>1</td><td>Multiplier for palette colours.</td></tr>
                  <tr><td>transparent</td><td>boolean</td><td>false</td><td>Transparent instead of black background.</td></tr>
                  <tr><td>ambient</td><td>boolean</td><td>true</td><td>Occasional random splats while idle.</td></tr>
                  <tr><td>followMouse</td><td>boolean</td><td>true</td><td>React to hover, not just drag.</td></tr>
                  <tr><td>autoStart</td><td>boolean</td><td>true</td><td>Start the loop immediately.</td></tr>
                  <tr><td>maxPixelRatio</td><td>number</td><td>2</td><td>Cap device pixel ratio for performance.</td></tr>
                </tbody>
              </table>
            </div>
          </Section>

          <Section id="methods" eyebrow="REFERENCE" title="Methods">
            <div className="table-scroll">
              <table>
                <thead>
                  <tr><th>Method</th><th>Description</th></tr>
                </thead>
                <tbody>
                  <tr><td>start() / resume()</td><td>Start or resume the animation loop.</td></tr>
                  <tr><td>stop() / pause()</td><td>Pause it; the dye field is preserved.</td></tr>
                  <tr><td>isRunning</td><td>Whether the loop is currently running.</td></tr>
                  <tr><td>splat(x, y, dx, dy, color?)</td><td>Inject a splat. x/y are 0–1 from the top-left; dx/dy are velocity components.</td></tr>
                  <tr><td>setPalette(colors)</td><td>Replace the palette used for new splats.</td></tr>
                  <tr><td>setAmbient(enabled)</td><td>Toggle idle splats.</td></tr>
                  <tr><td>setFollowMouse(enabled)</td><td>Toggle hover interaction.</td></tr>
                  <tr><td>setOptions(patch)</td><td>Update options; resolution changes reallocate the grids.</td></tr>
                  <tr><td>clear() / reset()</td><td>Erase all dye and motion.</td></tr>
                  <tr><td>resize(width?, height?)</td><td>Recompute the drawing buffer from the canvas size.</td></tr>
                  <tr><td>destroy() / dispose()</td><td>Remove listeners, free GPU resources and the owned canvas.</td></tr>
                </tbody>
              </table>
            </div>
          </Section>

          <Section id="how-it-works" eyebrow="UNDER THE HOOD" title="How it works">
            <p>
              Each frame runs a stable-fluids step on the GPU. The velocity grid is deliberately
              lower resolution than the dye grid — that is what keeps it smooth full-screen while
              colours stay sharp.
            </p>
            <ol className="steps">
              <li><span>1</span><div><strong>Inject</strong><p>Pointer movement adds a soft splat of velocity and dye. Dragging pushes harder than hovering.</p></div></li>
              <li><span>2</span><div><strong>Swirl</strong><p>Curl and vorticity confinement restore the small-scale detail that reads as liquid.</p></div></li>
              <li><span>3</span><div><strong>Project</strong><p>Divergence is computed and a Jacobi pressure solve makes the velocity field approximately incompressible.</p></div></li>
              <li><span>4</span><div><strong>Advect</strong><p>Velocity moves itself, then the dye field is carried through the updated velocity.</p></div></li>
              <li><span>5</span><div><strong>Display</strong><p>The dye is drawn with a little normal-based shading for depth.</p></div></li>
            </ol>
          </Section>

          <Section id="support" eyebrow="COMPATIBILITY" title="Browser support">
            <p>
              Requires WebGL2 plus <code>EXT_color_buffer_float</code> (or
              <code>EXT_color_buffer_half_float</code>) — available in current Chrome, Edge,
              Firefox and Safari. The constructor throws a descriptive error when support is
              missing, so feature-detect if you need a fallback.
            </p>
            <Code label="fallback.ts">{`if (Fluidscape.isSupported()) {
  new Fluidscape({ container: document.body });
} else {
  container.classList.add('static-fallback');
}`}</Code>
            <p>
              For users who prefer reduced motion, construct with <code>autoStart: false</code>{' '}
              and start only after an explicit interaction. This docs page does exactly that —
              use the control in the corner to toggle the background.
            </p>
          </Section>

          <Section id="development" eyebrow="CONTRIBUTING" title="Development">
            <p>The repository is at github.com/therebelrobot/fluidscape.</p>
            <Code label="terminal">{`npm install
npm run dev          # local demo
npm run dev:docs     # this docs site
npm run check        # typecheck, tests, library build
npm run build:docs   # static docs in docs-dist/`}</Code>
            <p>Released under the MIT licence.</p>
          </Section>
        </main>
      </div>

      <button
        type="button"
        className={`fluid-toggle ${paused ? 'is-paused' : ''}`}
        onClick={toggleFluid}
        aria-pressed={paused}
      >
        <span className="toggle-dot" aria-hidden="true" />
        {paused ? 'Resume fluid' : 'Pause fluid'}
      </button>

      <footer className="footer">
        <span>fluidscape · MIT · 2026</span>
        <a href="https://github.com/therebelrobot/fluidscape">Source</a>
      </footer>
    </>
  );
}
