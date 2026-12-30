// A small 2D "paint surface" simulation: five pigment layers on a disc, advected by
// drop impulses, gravity spreading and the stirring paddle. Rendered via Kubelka–Munk.
import { mix, PAINTS } from './color.js';

export class PaintField {
  constructor(N = 128) {
    this.N = N;
    this.a = new Float32Array(N * N * 5);
    this.b = new Float32Array(N * N * 5);
    this.vx = new Float32Array(N * N);
    this.vy = new Float32Array(N * N);
    this.mask = new Uint8Array(N * N);
    this.rgba = new Uint8Array(N * N * 4);
    this.bump = new Uint8Array(N * N * 4);
    this.totals = [0, 0, 0, 0, 0];
    this.impulses = [];
    this.dirty = true;
    this.stir = 0; // 0..1 progress while stirring
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N * 2 - 1, v = (y + 0.5) / N * 2 - 1;
      this.mask[y * N + x] = u * u + v * v <= 1.0 ? 1 : 0;
    }
  }
  reset() { this.a.fill(0); this.totals = [0, 0, 0, 0, 0]; this.impulses = []; this.stir = 0; this.dirty = true; }
  total() { return this.totals.reduce((s, v) => s + v, 0); }

  // x, y in [-1, 1] disc coordinates; ml of paint i
  drop(i, ml, x, y) {
    const N = this.N;
    this.totals[i] += ml;
    const rad = Math.min(0.5, 0.11 + 0.1 * Math.sqrt(ml));
    const cx = (x + 1) / 2 * N, cy = (y + 1) / 2 * N, r = rad * N / 2;
    // push existing paint outward from where the drop lands (bull's-eye rings)
    this.impulses.push({ cx, cy, r: r * 1.6, s: 0.9 + ml * 0.6, life: 1 });
    // deposit: thickness units so that the area integral equals ml
    let wsum = 0; const cells = [];
    const r2 = r * r;
    for (let yy = Math.max(0, Math.floor(cy - r * 1.5)); yy < Math.min(N, cy + r * 1.5); yy++) {
      for (let xx = Math.max(0, Math.floor(cx - r * 1.5)); xx < Math.min(N, cx + r * 1.5); xx++) {
        const k = yy * N + xx; if (!this.mask[k]) continue;
        const d2 = (xx + 0.5 - cx) ** 2 + (yy + 0.5 - cy) ** 2;
        const w = Math.exp(-d2 / r2 * 1.4); if (w < 0.02) continue;
        cells.push(k, w); wsum += w;
      }
    }
    if (!wsum) return;
    const scale = ml * 400 / wsum;
    for (let j = 0; j < cells.length; j += 2) this.a[cells[j] * 5 + i] += cells[j + 1] * scale;
    this.dirty = true;
  }

  // one simulation step
  step(dt) {
    const N = this.N, vx = this.vx, vy = this.vy, a = this.a, m = this.mask;
    vx.fill(0); vy.fill(0);
    let active = false;
    // thickness (for spreading)
    const h = this._h || (this._h = new Float32Array(N * N));
    let maxH = 0;
    for (let k = 0; k < N * N; k++) { const o = k * 5; const t = a[o] + a[o + 1] + a[o + 2] + a[o + 3] + a[o + 4]; h[k] = t; if (t > maxH) maxH = t; }
    if (maxH <= 0) return false;
    // gravity spreading: flow from thick to thin
    const spread = 0.9;
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const k = y * N + x; if (!m[k]) continue;
      const gx = (h[k + 1] - h[k - 1]) * 0.5, gy = (h[k + N] - h[k - N]) * 0.5;
      const sc = spread / (maxH + 40);
      vx[k] -= gx * sc * 14; vy[k] -= gy * sc * 14;
      if (Math.abs(gx) + Math.abs(gy) > 0.4) active = true;
    }
    // drop impulses
    for (const im of this.impulses) {
      const R = im.r * (1 + (1 - im.life) * 1.5);
      for (let y = Math.max(0, Math.floor(im.cy - R * 2)); y < Math.min(N, im.cy + R * 2); y++) for (let x = Math.max(0, Math.floor(im.cx - R * 2)); x < Math.min(N, im.cx + R * 2); x++) {
        const k = y * N + x; if (!m[k]) continue;
        const dx = x + 0.5 - im.cx, dy = y + 0.5 - im.cy, d = Math.hypot(dx, dy) + 1e-3;
        const f = im.s * im.life * Math.exp(-((d - R * 0.6) ** 2) / (R * R * 0.5));
        vx[k] += dx / d * f; vy[k] += dy / d * f;
      }
      im.life -= dt * 2.2;
      active = true;
    }
    this.impulses = this.impulses.filter(i => i.life > 0);
    // stirring paddle
    if (this.stir > 0 && this.stir < 1) {
      active = true;
      const s = this.stir, w = 5 + 9 * Math.sin(Math.PI * Math.min(1, s * 1.3));
      const ang = this.paddleAngle || 0;
      const px = N / 2 + Math.cos(ang) * N * 0.22, py = N / 2 + Math.sin(ang) * N * 0.22;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const k = y * N + x; if (!m[k]) continue;
        const dx = x + 0.5 - N / 2, dy = y + 0.5 - N / 2; const r = Math.hypot(dx, dy) / (N / 2);
        const prof = Math.sin(Math.PI * Math.min(1, r)) * (1 - 0.35 * r);
        vx[k] += -dy * w * 0.012 * prof; vy[k] += dx * w * 0.012 * prof;
        const ex = x + 0.5 - px, ey = y + 0.5 - py; const de = ex * ex + ey * ey;
        const vv = 2.6 * w * Math.exp(-de / (N * N * 0.004));
        vx[k] += -ey * vv * 0.02; vy[k] += ex * vv * 0.02;
      }
    }
    if (!active) return false;
    // semi-Lagrangian advection of all five layers
    const b = this.b;
    const steps = dt * 60;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = y * N + x, o = k * 5;
      if (!m[k]) { b[o] = b[o + 1] = b[o + 2] = b[o + 3] = b[o + 4] = 0; continue; }
      let sx = x - vx[k] * steps, sy = y - vy[k] * steps;
      // keep sample inside the disc
      const ux = sx + 0.5 - N / 2, uy = sy + 0.5 - N / 2, rr = Math.hypot(ux, uy), lim = N / 2 - 1.2;
      if (rr > lim) { sx = N / 2 - 0.5 + ux / rr * lim; sy = N / 2 - 0.5 + uy / rr * lim; }
      sx = Math.max(0, Math.min(N - 1.001, sx)); sy = Math.max(0, Math.min(N - 1.001, sy));
      const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0;
      const k00 = (y0 * N + x0) * 5, k10 = k00 + 5, k01 = k00 + N * 5, k11 = k01 + 5;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      for (let c = 0; c < 5; c++) b[o + c] = a[k00 + c] * w00 + a[k10 + c] * w10 + a[k01 + c] * w01 + a[k11 + c] * w11;
    }
    this.a = b; this.b = a;
    // gentle diffusion while stirring (homogenises at the end)
    if (this.stir > 0.35) this.blur(Math.min(1, (this.stir - 0.35) * 1.6));
    this.conserve();
    this.dirty = true;
    return true;
  }

  blur(amount) {
    const N = this.N, a = this.a, b = this.b, m = this.mask;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = y * N + x, o = k * 5; if (!m[k]) continue;
      for (let c = 0; c < 5; c++) {
        let s = a[o + c] * 4, w = 4;
        if (x > 0 && m[k - 1]) { s += a[o - 5 + c]; w++; }
        if (x < N - 1 && m[k + 1]) { s += a[o + 5 + c]; w++; }
        if (y > 0 && m[k - N]) { s += a[o - N * 5 + c]; w++; }
        if (y < N - 1 && m[k + N]) { s += a[o + N * 5 + c]; w++; }
        b[o + c] = a[o + c] + (s / w - a[o + c]) * amount;
      }
    }
    this.a = b; this.b = a;
  }

  // advection is not exactly mass-preserving; rescale each layer to the poured amount
  conserve() {
    const a = this.a, n = this.N * this.N;
    const sums = [0, 0, 0, 0, 0];
    for (let k = 0; k < n; k++) for (let c = 0; c < 5; c++) sums[c] += a[k * 5 + c];
    for (let c = 0; c < 5; c++) {
      const want = this.totals[c] * 400; if (sums[c] <= 0 || want <= 0) continue;
      const f = want / sums[c]; if (Math.abs(f - 1) < 1e-4) continue;
      for (let k = 0; k < n; k++) a[k * 5 + c] *= f;
    }
  }

  // set the surface to the final, fully mixed colour
  homogenise() {
    const n = this.N * this.N; let cnt = 0;
    for (let k = 0; k < n; k++) if (this.mask[k]) cnt++;
    for (let k = 0; k < n; k++) for (let c = 0; c < 5; c++) this.a[k * 5 + c] = this.mask[k] ? this.totals[c] * 400 / cnt : 0;
    this.dirty = true;
  }

  render() {
    if (!this.dirty) return false;
    this.dirty = false;
    const N = this.N, a = this.a, out = this.rgba, bump = this.bump, m = this.mask;
    const tot = this.total();
    const full = Math.min(1, tot / 1.2); // first ml covers the bottom
    const avg = tot * 400 / (N * N * 0.785);
    const tmp = [0, 0, 0], amt = [0, 0, 0, 0, 0];
    for (let k = 0; k < N * N; k++) {
      const o = k * 5, p = k * 4;
      if (!m[k]) { out[p + 3] = 0; continue; }
      let t = 0; for (let c = 0; c < 5; c++) { amt[c] = a[o + c]; t += amt[c]; }
      const col = t > 1e-4 ? mix(amt, tmp) : null;
      if (!col) { out[p] = out[p + 1] = out[p + 2] = 0; out[p + 3] = 0; bump[p] = 0; continue; }
      out[p] = col[0]; out[p + 1] = col[1]; out[p + 2] = col[2];
      const cover = Math.min(1, t / (avg * 0.12 + 1e-3)) * (0.6 + 0.4 * full);
      out[p + 3] = Math.min(255, 255 * Math.min(1, cover * 1.6));
      const hv = Math.min(255, (t / (avg + 1e-3)) * 90);
      bump[p] = bump[p + 1] = bump[p + 2] = hv; bump[p + 3] = 255;
    }
    return true;
  }
}

export const PAINT_COUNT = PAINTS.length;
