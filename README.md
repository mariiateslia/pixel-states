# pixel states

AI status indicators that show what the model is actually doing.
thinking / searching / generating / listening / done / error

1-bit, 8×8 Bayer dither, canvas. ~4 kb gzipped, no dependencies.

**Live demo:** https://mariiateslia.github.io/pixel-states/

## Use

Copy `pixel-states.js` into your project.

```html
<canvas id="status"></canvas>

<script type="module">
  import { PixelState } from './pixel-states.js'

  const status = new PixelState(document.getElementById('status'), {
    color: '#E6E3DC',
  })

  status.setState('searching')   // agent calls a tool
  status.setState('generating')  // first token arrives
  status.setState('done')
</script>
```

## Options

| option       | default   | what it does                                   |
|--------------|-----------|------------------------------------------------|
| `state`      | `thinking`| initial state                                  |
| `cols`/`rows`| `48`      | grid resolution                                |
| `cell`       | `3`       | pixel size in px                               |
| `gap`        | `1`       | gap between pixels in px                       |
| `color`      | per state | one colour for every state                     |
| `transition` | `520`     | dissolve duration between states, ms           |
| `loop`       | `false`   | replay one-shot states (done, error)           |
| `mode`       | `pixel`   | `pixel` or `ascii`                             |

Inline size that sits next to text: `{ cols: 12, rows: 6, cell: 2, gap: 0 }`.

## Accessibility

- The canvas gets `role="img"` and an `aria-label` with the current state.
- Pair it with a text label in an `aria-live="polite"` region (see `index.html`).
- With `prefers-reduced-motion: reduce`, animation runs at quarter speed and state changes are instant.

## How it works

Each state is a continuous field `f(u, v, t) → 0..1`. An 8×8 Bayer matrix decides which pixels turn on. When the state changes, every pixel flips at its own random moment, so one shape dissolves into the next.

## License

MIT
