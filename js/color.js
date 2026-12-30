// Pigment mixing (Kubelka–Munk, per linear-RGB channel), CIE Lab, CIEDE2000 and colour names.

export const PAINTS = [
  { key: 'red', hex: '#d0271f', strength: 0.8, fa: 'قرمز کادمیوم', en: 'Cadmium red', short: { fa: 'قرمز', en: 'Red' }, k: 'R' },
  { key: 'yellow', hex: '#ffd20a', strength: 0.5, fa: 'زرد هانزا', en: 'Hansa yellow', short: { fa: 'زرد', en: 'Yellow' }, k: 'Y' },
  { key: 'blue', hex: '#0072b5', strength: 1.2, fa: 'آبی فتالو', en: 'Phthalo blue', short: { fa: 'آبی', en: 'Blue' }, k: 'B' },
  { key: 'white', hex: '#f6f5f0', strength: 1.0, fa: 'سفید تیتانیوم', en: 'Titanium white', short: { fa: 'سفید', en: 'White' }, k: 'W' },
  { key: 'black', hex: '#1c1a1a', strength: 2.5, fa: 'سیاه مارس', en: 'Mars black', short: { fa: 'سیاه', en: 'Black' }, k: 'K' },
];

const s2l = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const l2s = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
export function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export function rgbToHex([r, g, b]) { return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }

// K/S per channel for each paint
const LIN = PAINTS.map(p => hexToRgb(p.hex).map(v => s2l(v / 255)));
const ADD = 0.3; // share of plain (additive) blending mixed into Kubelka–Munk, for nicer oranges and pinks
const KS = PAINTS.map(p => hexToRgb(p.hex).map(v => { const R = Math.max(0.015, Math.min(0.997, s2l(v / 255))); return ((1 - R) ** 2) / (2 * R); }));
const STR = PAINTS.map(p => p.strength);

// amounts: array of 5 numbers (ml). Returns sRGB 0..255 array, or null if empty.
export function mix(amounts, out = [0, 0, 0]) {
  let tot = 0;
  for (let i = 0; i < 5; i++) tot += amounts[i] * STR[i];
  if (tot <= 1e-9) return null;
  for (let c = 0; c < 3; c++) {
    let ks = 0, lin = 0;
    for (let i = 0; i < 5; i++) if (amounts[i] > 0) { const w = amounts[i] * STR[i] / tot; ks += w * KS[i][c]; lin += w * LIN[i][c]; }
    const R = 1 + ks - Math.sqrt(ks * ks + 2 * ks);
    out[c] = l2s(R * (1 - ADD) + lin * ADD) * 255;
  }
  return out;
}

export function rgbToLab([r, g, b]) {
  const R = s2l(r / 255), G = s2l(g / 255), B = s2l(b / 255);
  let x = (R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / 0.95047;
  let y = (R * 0.2126729 + G * 0.7151522 + B * 0.072175) / 1.0;
  let z = (R * 0.0193339 + G * 0.119192 + B * 0.9503041) / 1.08883;
  const f = t => (t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29);
  x = f(x); y = f(y); z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

export function deltaE00(l1, l2) {
  const [L1, a1, b1] = l1, [L2, a2, b2] = l2;
  const rad = Math.PI / 180, deg = 180 / Math.PI;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = a1 * (1 + G), a2p = a2 * (1 + G);
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const h = (a, b) => { if (a === 0 && b === 0) return 0; const v = Math.atan2(b, a) * deg; return v < 0 ? v + 360 : v; };
  const h1p = h(a1p, b1), h2p = h(a2p, b2);
  const dLp = L2 - L1, dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) { dhp = h2p - h1p; if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad);
  const Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  let hbp = h1p + h2p;
  if (C1p * C2p !== 0) { if (Math.abs(h1p - h2p) > 180) hbp = h1p + h2p < 360 ? (hbp + 360) / 2 : (hbp - 360) / 2; else hbp /= 2; }
  const T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad) + 0.32 * Math.cos((3 * hbp + 6) * rad) - 0.2 * Math.cos((4 * hbp - 63) * rad);
  const dTheta = 30 * Math.exp(-(((hbp - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lbp - 50) ** 2) / Math.sqrt(20 + (Lbp - 50) ** 2);
  const Sc = 1 + 0.045 * Cbp, Sh = 1 + 0.015 * Cbp * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt((dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * (dCp / Sc) * (dHp / Sh));
}

export function scoreFromDE(de) {
  if (de <= 1) return 100;
  return Math.max(1, Math.min(99, Math.round(100 * Math.exp(-Math.pow((de - 1) / 26, 1.4)))));
}

// Which single paint (one more drop, or one less) would have helped most
export function bestHint(amounts, targetLab, drop = 0.5) {
  const base = mix(amounts); if (!base) return null;
  const d0 = deltaE00(rgbToLab(base), targetLab);
  let best = null;
  for (let i = 0; i < 5; i++) {
    for (const s of [1, -1]) {
      const a = amounts.slice(); a[i] = Math.max(0, a[i] + s * Math.max(drop, a[i] * 0.2));
      const c = mix(a); if (!c) continue;
      const d = deltaE00(rgbToLab(c), targetLab);
      if (d < d0 - 0.3 && (!best || d < best.d)) best = { i, more: s > 0, d };
    }
  }
  return best;
}

// --- colour names, paint-chip style ---
const HUES = [
  [0, 'قرمز', 'Red', ['آلبالویی', 'اناری', 'یاقوتی', 'شرابی'], ['Cherry', 'Pomegranate', 'Ruby', 'Wine']],
  [14, 'قرمز', 'Vermilion', ['شنگرفی', 'آجری', 'سفالی'], ['Vermilion', 'Brick', 'Terracotta']],
  [26, 'نارنجی', 'Orange', ['نارنگی', 'هویجی', 'مسی'], ['Tangerine', 'Carrot', 'Copper']],
  [40, 'نارنجی', 'Amber', ['کهربایی', 'زعفرانی', 'عسلی'], ['Amber', 'Saffron', 'Honey']],
  [50, 'زرد', 'Yellow', ['لیمویی', 'آفتابی', 'کاهی'], ['Lemon', 'Sunbeam', 'Straw']],
  [68, 'سبز', 'Chartreuse', ['زیتونی', 'پسته‌ای', 'خزه‌ای'], ['Olive', 'Pistachio', 'Moss']],
  [100, 'سبز', 'Green', ['جنگلی', 'زمردی', 'نعنایی', 'سروی'], ['Forest', 'Emerald', 'Mint', 'Cypress']],
  [165, 'فیروزه‌ای', 'Teal', ['فیروزه‌ای', 'دریایی', 'یشمی'], ['Turquoise', 'Lagoon', 'Jade']],
  [195, 'آبی', 'Blue', ['آسمانی', 'یخچالی', 'لاجوردی', 'نیلی'], ['Sky', 'Glacier', 'Lapis', 'Indigo']],
  [250, 'بنفش', 'Violet', ['بنفشه‌ای', 'یاسی', 'انگوری'], ['Violet', 'Lilac', 'Grape']],
  [290, 'ارغوانی', 'Magenta', ['ارکیده‌ای', 'گلبهی', 'تمشکی'], ['Orchid', 'Rose', 'Raspberry']],
  [340, 'قرمز', 'Red', ['آلبالویی', 'اناری', 'یاقوتی'], ['Cherry', 'Pomegranate', 'Ruby']],
];
const LIGHT = { fa: [['شب', 'تیره'], ['عمیق', 'سوخته'], [''], ['ملایم', 'روشن'], ['مه‌آلود', 'پودری']], en: [['Midnight', 'Deep'], ['Dusky', 'Burnt'], [''], ['Soft', 'Light'], ['Misty', 'Powder']] };
export function colorName(rgb, seed = 0) {
  const [L, a, b] = rgbToLab(rgb);
  const C = Math.hypot(a, b);
  const [r, g, bl] = rgb.map(v => v / 255);
  const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), d = mx - mn;
  let hue = 0;
  if (d > 0) hue = mx === r ? 60 * (((g - bl) / d) % 6) : mx === g ? 60 * ((bl - r) / d + 2) : 60 * ((r - g) / d + 4);
  if (hue < 0) hue += 360;
  if (C < 7) {
    const gname = L > 88 ? ['سفید صدفی', 'Pearl white'] : L > 68 ? ['خاکستری مه', 'Fog grey'] : L > 45 ? ['خاکستری سنگی', 'Stone grey'] : L > 22 ? ['دودی', 'Smoke'] : ['زغالی', 'Charcoal'];
    return { fa: gname[0], en: gname[1] };
  }
  let bucket = HUES[0];
  for (const hb of HUES) if (hue >= hb[0]) bucket = hb;
  const li = L > 84 ? 4 : L > 68 ? 3 : L > 45 ? 2 : L > 27 ? 1 : 0;
  const sd = Math.abs(seed | 0);
  let nounFa = bucket[3][sd % bucket[3].length], nounEn = bucket[4][sd % bucket[4].length], baseFa = bucket[1];
  if ((bucket[2] === 'Red' || bucket[2] === 'Magenta') && L > 62) { baseFa = 'صورتی'; nounFa = ['گلبهی', 'هلویی', 'پشمکی'][sd % 3]; nounEn = ['Blush', 'Peach', 'Candy'][sd % 3]; }
  if ((bucket[2] === 'Orange' || bucket[2] === 'Amber') && li <= 1) { baseFa = 'قهوه‌ای'; nounFa = ['دارچینی', 'شکلاتی', 'گردویی'][sd % 3]; nounEn = ['Cinnamon', 'Cocoa', 'Walnut'][sd % 3]; }
  const muted = C < 20;
  const lfa = LIGHT.fa[li][sd % LIGHT.fa[li].length];
  const len = LIGHT.en[li][sd % LIGHT.en[li].length];
  const fa = baseFa + ' ' + nounFa + (muted ? ' کدر' : '') + (lfa ? ' ' + lfa : '');
  const en = (len ? len + ' ' : '') + (muted ? 'Dusty ' : '') + nounEn;
  return { fa: fa.replace(/\s+/g, ' ').trim(), en: en.trim() };
}
