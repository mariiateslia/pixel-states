// Pixel Thinking States — tiny dependency-free AI status indicators.
// Each state is a continuous field f(u, v, t) -> 0..1, quantized with an 8x8 Bayer dither.
// Resolution-independent: the same states render at 12x12 (inline chip) or 64x64 (hero).

const TAU = Math.PI * 2;
const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26,
  12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25,
  15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
].map((v) => (v + 0.5) / 64);
const fract = (x) => x - Math.floor(x);
const hash = (x, y, s = 0) => fract(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const wrap = (a) => ((a % TAU) + TAU) % TAU;

function seg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const h = clamp01(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy));
  return { d: Math.hypot(px - ax - dx * h, py - ay - dy * h), h };
}

export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

const CHECK = [[-0.5, 0.0], [-0.15, 0.34], [0.52, -0.38]];
const CHECK_L1 = Math.hypot(CHECK[1][0] - CHECK[0][0], CHECK[1][1] - CHECK[0][1]);
const CHECK_L2 = Math.hypot(CHECK[2][0] - CHECK[1][0], CHECK[2][1] - CHECK[1][1]);
const BLIPS = [[0.44, -0.34], [-0.5, 0.3], [0.1, 0.62], [-0.2, -0.55]];

// One accent for every "working" state keeps it calm; only outcomes change colour.
const ACCENT = '#C9B8FF';

export const STATES = {
  thinking: {
    label: 'Thinking',
    color: ACCENT,
    fn({ r, a, t }) {
      const warp = 0.07 * Math.sin(a * 4 + t * 1.6) + 0.05 * Math.sin(a * 7 - t * 2.3);
      const rr = r + warp;
      const body = 1 - smooth(0.25, 0.88, rr);
      const ripple = 0.5 + 0.5 * Math.sin(rr * 18 - t * 3);
      return body * (0.3 + 0.7 * ripple) + (1 - smooth(0, 0.28, rr)) * 0.6;
    },
  },
  searching: {
    label: 'Searching',
    color: ACCENT,
    fn({ u, v, r, a, t }) {
      if (r > 1) return 0;
      const W = 2.2;
      let out = Math.exp(-wrap(t * W - a) * 1.4) * smooth(0.96, 0.8, r) * 0.95;
      if (Math.abs(r - 0.93) < 0.025) out = Math.max(out, 0.45);
      if (Math.abs(r - 0.62) < 0.015 || Math.abs(r - 0.31) < 0.015) out = Math.max(out, 0.14);
      out = Math.max(out, 1 - smooth(0.03, 0.09, r));
      for (const [bx, by] of BLIPS) {
        const d = Math.hypot(u - bx, v - by);
        const ping = Math.exp(-wrap(t * W - Math.atan2(by, bx)) * 0.5);
        out = Math.max(out, (1 - smooth(0.02, 0.09, d)) * (0.2 + 0.8 * ping));
      }
      return out;
    },
  },
  generating: {
    label: 'Generating',
    color: ACCENT,
    fn({ u, v, t }) {
      // blocks = "tokens", filled in reading order
      const n = 10;
      const bx = Math.min(n - 1, Math.floor(((u + 1) / 2) * n));
      const by = Math.min(n - 1, Math.floor(((v + 1) / 2) * n));
      const inside = fract(((u + 1) / 2) * n) < 0.82 && fract(((v + 1) / 2) * n) < 0.82;
      if (!inside) return 0;
      const cycle = 3.4;
      const fill = ((t % cycle) / cycle) * 1.3;
      const order = (by * n + bx) / (n * n) + (hash(bx, by) - 0.5) * 0.06;
      const fade = 1 - smooth(1.1, 1.3, fill);
      if (order < fill - 0.04) return (0.35 + 0.25 * hash(bx, by, 2)) * fade;
      if (order < fill) return (hash(bx, by, Math.floor(t * 16)) > 0.3 ? 1 : 0.4) * fade;
      return 0.04;
    },
  },
  listening: {
    label: 'Listening',
    color: ACCENT,
    fn({ u, v, t }) {
      const n = 9;
      const x = ((u + 1) / 2) * n;
      const b = Math.floor(x);
      if (fract(x) > 0.55) return 0;
      const h = 0.1 + 0.72 * Math.abs(Math.sin(b * 0.9 + t * 4.2) * Math.cos(b * 0.37 - t * 2.3));
      const av = Math.abs(v);
      return av < h ? 1 - 0.6 * (av / h) : 0;
    },
  },
  done: {
    label: 'Done',
    color: '#B4F5C9',
    oneShot: true,
    fn({ u, v, r, st }) {
      const [p0, p1, p2] = CHECK;
      const total = CHECK_L1 + CHECK_L2;
      const drawn = clamp01(st * 1.8);
      const s1 = seg(u, v, p0[0], p0[1], p1[0], p1[1]);
      const s2 = seg(u, v, p1[0], p1[1], p2[0], p2[1]);
      const ok1 = (s1.h * CHECK_L1) / total <= drawn;
      const ok2 = (CHECK_L1 + s2.h * CHECK_L2) / total <= drawn;
      const d = Math.min(ok1 ? s1.d : 9, ok2 ? s2.d : 9);
      let out = d < 0.085 ? 1 : (1 - smooth(0.085, 0.3, d)) * 0.35 * drawn;
      if (st < 1.2) {
        const R = 0.2 + st * 0.9;
        out = Math.max(out, (1 - smooth(0, 0.04, Math.abs(r - R))) * (1 - st / 1.2) * 0.9);
      }
      return out;
    },
  },
  error: {
    label: 'Error',
    color: '#FF9A9A',
    oneShot: true,
    fn({ u, v, rows, t, st }) {
      const seed = Math.floor(t * 12);
      const band = Math.floor(((v + 1) / 2) * 14);
      const glitchP = st < 0.7 ? 0.45 : 0.04;
      const shift = hash(band, seed, 3) < glitchP ? (hash(band, seed, 4) - 0.5) * 0.5 : 0;
      const x = u - shift;
      const d = Math.min(Math.abs(x - v), Math.abs(x + v)) / Math.SQRT2;
      const box = Math.max(Math.abs(x), Math.abs(v)) < 0.5;
      let out = 0;
      if (box) out = d < 0.075 ? 1 : (1 - smooth(0.075, 0.28, d)) * 0.35;
      if (shift && Math.abs(v) < 0.9 && hash(band, seed, 7) > 0.5) out = Math.max(out, 0.12);
      return out;
    },
  },
};

// ---------- component ----------

const registry = new Set();
let started = false;
const startTime = performance.now();

function loop(now) {
  for (const s of registry) if (s.visible) s.draw(now);
  requestAnimationFrame(loop);
}

const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    for (const s of registry) if (s.canvas === e.target) s.visible = e.isIntersecting;
  }
});

export class PixelState {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.o = { cols: 48, rows: 48, cell: 3, gap: 1, loop: false, glow: false, transition: 520,
      color: null, spark: '#ffffff', mode: 'pixel', font: 11, ramp: ' .:-=+*#%@', ...opts };
    this.o.cellH = this.o.cellH ?? this.o.cell;
    this.state = opts.state || 'thinking';
    this.prev = null;
    this.prevStart = 0;
    this.stateStart = performance.now();
    this.transStart = -1e9;
    this.visible = true;
    const n = this.o.cols * this.o.rows;
    this.rnd = Float32Array.from({ length: n }, () => Math.random());
    this.cell = { u: 0, v: 0, r: 0, a: 0, x: 0, y: 0, t: 0, st: 0, cols: this.o.cols, rows: this.o.rows };
    this._setup();
    registry.add(this);
    io.observe(canvas);
    if (!started) {
      started = true;
      requestAnimationFrame(loop);
    }
  }

  _setup() {
    const { cols, rows, cell, cellH, gap } = this.o;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.w = cols * cell + (cols - 1) * gap;
    this.h = rows * cellH + (rows - 1) * gap;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';
    this.ctx = this.canvas.getContext('2d');
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.canvas.setAttribute('role', 'img');
    this._apply();
  }

  _apply() {
    const S = STATES[this.state];
    this.canvas.setAttribute('aria-label', `${S.label} indicator`);
    if (this.o.glow) {
      const blur = Math.max(4, this.w / 22);
      this.canvas.style.filter = `drop-shadow(0 0 ${blur}px ${S.color}88)`;
      this.canvas.style.transition = 'filter 500ms ease';
    }
  }

  setState(name) {
    if (!STATES[name] || name === this.state) return;
    const now = performance.now();
    this.prev = this.state;
    this.prevStart = this.stateStart;
    this.state = name;
    this.stateStart = now;
    this.transStart = now;
    this._apply();
  }

  destroy() {
    registry.delete(this);
    io.unobserve(this.canvas);
  }

  draw(now) {
    const { cols, rows, cell, cellH, gap, loop, transition, mode, ramp } = this.o;
    const speed = reduceMotion.matches ? 0.25 : 1;
    const t = ((now - startTime) / 1000) * speed;
    const dur = reduceMotion.matches ? 1 : transition;
    const p = clamp01((now - this.transStart) / dur);
    const ctx = this.ctx;
    const c = this.cell;
    c.t = t;
    ctx.clearRect(0, 0, this.w, this.h);
    const step = cell + gap;
    const stepY = cellH + gap;
    if (mode === 'ascii') {
      ctx.font = `${this.o.font}px ${this.o.fontFamily || 'ui-monospace, Menlo, monospace'}`;
      ctx.textBaseline = 'top';
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const useNew = !this.prev || p >= 1 || this.rnd[i] < p;
        const S = STATES[useNew ? this.state : this.prev];
        let st = ((now - (useNew ? this.stateStart : this.prevStart)) / 1000) * speed;
        if (loop && S.oneShot) st %= 3.4;

        c.x = x;
        c.y = y;
        c.u = ((x + 0.5) / cols) * 2 - 1;
        c.v = ((y + 0.5) / rows) * 2 - 1;
        c.r = Math.hypot(c.u, c.v);
        c.a = Math.atan2(c.v, c.u);
        c.st = st;

        const val = S.fn(c);
        const frontier = this.prev && p < 1 && Math.abs(this.rnd[i] - p) < 0.05;
        const color = this.o.color || S.color;
        if (mode === 'ascii') {
          const k = frontier && val > 0.02 ? ramp.length - 1 : Math.floor(clamp01(val) * (ramp.length - 0.01));
          const ch = ramp[k];
          if (ch === ' ') continue;
          ctx.globalAlpha = 1;
          ctx.fillStyle = color;
          ctx.fillText(ch, x * step, y * stepY);
          continue;
        }
        if (frontier && val > 0.02) {
          ctx.globalAlpha = 1;
          ctx.fillStyle = this.o.spark;
        } else if (val > BAYER[(y & 7) * 8 + (x & 7)]) {
          ctx.globalAlpha = this.o.color ? 1 : 0.4 + 0.6 * clamp01(val);
          ctx.fillStyle = color;
        } else continue;
        ctx.fillRect(x * step, y * stepY, cell, cellH);
      }
    }
    ctx.globalAlpha = 1;
    if (p >= 1) this.prev = null;
  }
}

// ---------- text scramble for labels ----------

const GLYPHS = '▖▗▘▝▚▞▙▟█▓▒░';

export class TextScramble {
  constructor(el) {
    this.el = el;
    this.raf = 0;
  }

  set(text) {
    cancelAnimationFrame(this.raf);
    const from = this.el.textContent;
    const len = Math.max(from.length, text.length);
    const start = performance.now();
    const dur = reduceMotion.matches ? 0 : 420;
    const step = (now) => {
      const p = dur ? clamp01((now - start) / dur) : 1;
      let out = '';
      for (let i = 0; i < len; i++) {
        const k = i / len;
        if (k < p) out += text[i] ?? '';
        else if (k < p + 0.35) out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        else out += from[i] ?? '';
      }
      this.el.textContent = p < 1 ? out : text;
      if (p < 1) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
}
