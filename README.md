# fluidscape

A full-screen, mouse-reactive fluid simulation for the browser. It runs a real
Navier–Stokes stable-fluids solver on the GPU with WebGL2: drag the pointer and
the liquid parts, swirls and slowly settles. Ships with a framework-agnostic
core and an optional React wrapper.

**[Documentation and live demo](https://therebelrobot.github.io/fluidscape/)**

- **No runtime dependencies.** Just WebGL2 and a handful of shaders.
- **Actually fluid** — advection, pressure projection and vorticity confinement, not a particle trick.
- **Mouse and touch** — velocity follows pointer direction and speed; multi-touch works.
- **Tunable** — palettes, dissipation, resolution, splat force, ambient motion.

## Install

```sh
npm install fluidscape
```

## Quick start

```ts
import { Fluidscape } from 'fluidscape';

const fluid = new Fluidscape({
  container: document.body,
  palette: ['#ff4d6d', '#ffb703', '#06d6a0', '#4cc9f0', '#7b2cbf'],
});

// When you are done:
// fluid.destroy();
```

With no `canvas` option, a canvas is created, appended to `container` (or
`document.body`) and styled to fill it. For a true full-screen background, make
sure `html, body { height: 100%; margin: 0 }` or pass a canvas of your own.

### React

```tsx
import { FluidscapeCanvas } from 'fluidscape/react';

export function Background() {
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: -1 }}>
      <FluidscapeCanvas palette={['#ff4d6d', '#06d6a0', '#4cc9f0']} />
    </div>
  );
}
```

React is an optional peer dependency. Importing `fluidscape` (without `/react`)
never loads React.

### Behind existing content

```html
<div id="fluid" aria-hidden="true"></div>
<main>Your page content</main>
```

```css
#fluid {
  position: fixed;
  inset: 0;
  z-index: -1;
}
```

Pass `container: document.getElementById('fluid')!`. The canvas inherits the
container's size, so the simulation follows responsive layouts.

## API

### `new Fluidscape(options?)`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `canvas` | `HTMLCanvasElement` | created | Render into an existing canvas. |
| `container` | `HTMLElement` | `document.body` | Parent for an auto-created canvas. |
| `simResolution` | `number` | `128` | Velocity/pressure grid short edge. Lower is cheaper. |
| `dyeResolution` | `number` | `1024` | Visible dye grid short edge. |
| `densityDissipation` | `number` | `1` | How fast colour fades, per second. |
| `velocityDissipation` | `number` | `0.2` | How fast motion settles, per second. |
| `pressure` | `number` | `0.8` | Pressure retained between frames (0–1). |
| `pressureIterations` | `number` | `20` | Jacobi iterations. Fewer = faster, less incompressible. |
| `curl` | `number` | `30` | Vorticity confinement — the amount of swirl. |
| `splatRadius` | `number` | `0.25` | Blob radius relative to the canvas. |
| `splatForce` | `number` | `6000` | Velocity imparted by pointer movement. |
| `palette` | `string[]` | vivid mix | Hex colours cycled on each splat. |
| `colorIntensity` | `number` | `1` | Multiplier for palette colours. |
| `transparent` | `boolean` | `false` | Transparent instead of black background. |
| `ambient` | `boolean` | `true` | Occasional random splats while idle. |
| `followMouse` | `boolean` | `true` | React to movement with no button held. Set `false` for drag-only. |
| `autoStart` | `boolean` | `true` | Start the loop immediately. |
| `maxPixelRatio` | `number` | `2` | Cap device pixel ratio for performance. |

### Methods

| Method | Description |
| --- | --- |
| `start()` / `resume()` | Start or resume the animation loop. |
| `stop()` / `pause()` | Pause it; the dye field is preserved. |
| `isRunning` | Whether the loop is currently running. |
| `splat(x, y, dx, dy, color?)` | Inject a splat programmatically. `x`/`y` are 0–1 from the top-left; `dx`/`dy` are velocity components. `color` is a hex string or RGB tuple. |
| `setPalette(colors)` | Replace the palette used for new splats. |
| `setAmbient(enabled)` | Toggle idle splats. |
| `setFollowMouse(enabled)` | Toggle hover interaction. |
| `setOptions(patch)` | Update options at runtime; resolution changes reallocate the grids. |
| `clear()` / `reset()` | Erase all dye and motion. |
| `resize(width?, height?)` | Recompute the drawing buffer from the canvas size. |
| `destroy()` / `dispose()` | Remove listeners, free GPU resources and (if owned) the canvas. |

### `Fluidscape.isSupported()`

Returns `true` when WebGL2 and floating-point render targets are available.
Useful for showing a static fallback.

```ts
if (Fluidscape.isSupported()) {
  new Fluidscape({ container });
} else {
  container.classList.add('static-fallback');
}
```

## How it works

Each frame the solver:

1. Adds the pointer's movement as a soft splat of velocity and dye.
2. Computes curl and applies vorticity confinement for small-scale swirl.
3. Computes divergence, then solves for pressure with ~20 Jacobi iterations.
4. Subtracts the pressure gradient so velocity is (approximately) incompressible.
5. Advects velocity through itself, then advects the dye field through velocity.
6. Draws the dye with a little normal-based shading for depth.

The velocity grid is deliberately lower resolution than the dye grid; that is
what keeps it running at 60fps full-screen while the colours still look sharp.

## Browser support

Requires **WebGL2** plus `EXT_color_buffer_float` (or
`EXT_color_buffer_half_float`) — available in current Chrome, Edge, Firefox and
Safari. The constructor throws a descriptive error when support is missing;
check with `Fluidscape.isSupported()` first if you need a fallback.

If the user prefers reduced motion, consider constructing with
`autoStart: false` and starting only after an explicit interaction.

## Development

```sh
npm install
npm run dev          # Vite demo at http://127.0.0.1:5173
npm run check        # typecheck, unit tests, library build
npm run build        # ESM + CJS + declarations in dist/
npm run build:demo   # static demo in demo-dist/
npm run dev:docs     # docs site at http://127.0.0.1:5174
npm run build:docs   # static docs in docs-dist/
```

## License

MIT
