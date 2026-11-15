import type { Body } from './electrical';

/**
 * A picture of a standard component, drawn from the dimensions of its package: what tells a
 * tantalum capacitor from an electrolytic one at a glance (brief 134). An SVG of 120 × 90 as
 * text, so it is an image anywhere — a list, a card, a file. It shows a physical thing, so its
 * colours are the thing's own in both themes.
 */

export interface PictureLook {
  body: Body;
  color: string;
  polarized: boolean;
  /** Printed on the body where the real part carries a marking. */
  marking?: string;
  /** Colour bands of an axial part, from pad 1 on. */
  bands?: string[];
}

const METAL = '#cfd4da';
const LEAD = '#9aa1ab';
const INK = '#20242b';

/** A colour made lighter (amount > 0) or darker (amount < 0). */
export function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0, k = Math.abs(amount);
  const part = (i: number) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + target * k).toString(16).padStart(2, '0');
  return `#${part(1)}${part(3)}${part(5)}`;
}

const n = (value: number) => Math.round(value * 10) / 10;
const poly = (points: [number, number][], fill: string) => `<polygon points="${points.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}" fill="${fill}" stroke="${INK}" stroke-width="0.8" stroke-linejoin="round"/>`;

/** A box seen from the front, a little from above and from the right: w wide, h high, d deep, its front-bottom-left corner at (x, y). */
function slab(x: number, y: number, w: number, h: number, d: number, fill: string): string {
  const s = d * 0.5;
  return poly([[x, y - h], [x + s, y - h - s], [x + w + s, y - h - s], [x + w, y - h]], shade(fill, 0.22))
    + poly([[x + w, y - h], [x + w + s, y - h - s], [x + w + s, y - s], [x + w, y]], shade(fill, -0.28))
    + poly([[x, y], [x, y - h], [x + w, y - h], [x + w, y]], fill);
}

/** An upright cylinder: its base ellipse centred on (cx, y). */
function can(cx: number, y: number, r: number, h: number, fill: string, top: string): string {
  const ry = r * 0.34;
  return `<path d="M${n(cx - r)},${n(y - h)}V${n(y)}A${n(r)},${n(ry)} 0 0 0 ${n(cx + r)},${n(y)}V${n(y - h)}Z" fill="${fill}" stroke="${INK}" stroke-width="0.8"/>`
    + `<path d="M${n(cx + r * 0.45)},${n(y - h + ry * 0.9)}V${n(y + ry * 0.9)}A${n(r)},${n(ry)} 0 0 0 ${n(cx + r)},${n(y)}V${n(y - h)}Z" fill="${shade(fill, -0.3)}" opacity="0.55"/>`
    + `<ellipse cx="${n(cx)}" cy="${n(y - h)}" rx="${n(r)}" ry="${n(ry)}" fill="${top}" stroke="${INK}" stroke-width="0.8"/>`;
}

const leadsDown = (cx: number, y: number, pitch: number, length: number) => [-1, 1].map((side) => `<line x1="${n(cx + side * pitch / 2)}" y1="${n(y)}" x2="${n(cx + side * pitch / 2)}" y2="${n(y + length)}" stroke="${LEAD}" stroke-width="2" stroke-linecap="round"/>`).join('');
const text = (x: number, y: number, size: number, fill: string, value: string, extra = '') => `<text x="${n(x)}" y="${n(y)}" font-family="Arial, Helvetica, sans-serif" font-size="${n(size)}" font-weight="700" text-anchor="middle" fill="${fill}"${extra}>${value.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;

function draw(look: PictureLook): string {
  const { body, color } = look;
  switch (body.shape) {
    case 'chip':
    case 'molded':
    case 'block': {
      const [l, w, h] = body.size, k = Math.min(78 / (l + w * 0.5), 46 / (h + w * 0.5));
      const W = l * k, D = w * k, H = Math.max(h * k, 5), x = (120 - W - D * 0.5) / 2, y = 45 + (H + D * 0.5) / 2;
      // Marking and marks lie on the top face: sheared like it.
      const onTop = (inner: string) => `<g transform="matrix(1 0 -0.5 0.5 ${n(x + D * 0.5)} ${n(y - H - D * 0.5)})">${inner}</g>`;
      if (body.shape === 'block') return slab(x, y, W, H, D, color) + onTop(`<ellipse cx="${n(W / 2)}" cy="${n(D / 2)}" rx="${n(W * 0.34)}" ry="${n(D * 0.34)}" fill="${shade(color, 0.16)}" stroke="${INK}" stroke-width="0.6"/>${look.marking ? text(W / 2, D / 2 + D * 0.1, Math.min(D * 0.3, W * 0.2), '#e9ecef', look.marking) : ''}`);
      const t = body.terminal * k;
      if (body.shape === 'molded') {
        return slab(x - 2, y, 2, H * 0.6, D * 0.7, METAL) + slab(x, y, W, H, D, color) + slab(x + W, y, 2, H * 0.6, D * 0.7, METAL)
          + onTop(`${look.polarized ? `<rect x="${n(W * 0.08)}" y="0" width="${n(W * 0.13)}" height="${n(D)}" fill="#6b3d12"/>` : ''}${look.marking ? text(W * 0.6, D * 0.68, Math.min(D * 0.42, W * 0.17), '#3a2a0c', look.marking) : ''}`)
          + (look.polarized ? text(x - 9, y - H / 2 + 4, 12, INK, '+') : '');
      }
      return slab(x, y, t, H, D, METAL) + slab(x + t, y, W - 2 * t, H, D, color) + slab(x + W - t, y, t, H, D, METAL)
        + (look.marking ? onTop(text(W / 2, D * 0.72, Math.min(D * 0.62, (W - 2 * t) * 0.3), '#f1f3f5', look.marking)) : '');
    }
    case 'can': {
      const k = Math.min(60 / body.base, 50 / (body.height + body.base * 0.3)), r = body.diameter * k / 2, base = body.base * k, plate = Math.max(4, body.height * k * 0.16), h = body.height * k - plate;
      const y = 45 + (h + plate) / 2 + base * 0.12, x = 60 - base / 2 - base * 0.15;
      const ry = r * 0.34, cy = y - plate - h - base * 0.15, cx = 60;
      return slab(x, y, base, plate, base * 0.6, '#1b1c20')
        + slab(x - 5, y, 5, 2, base * 0.2, METAL) + slab(x + base, y, 5, 2, base * 0.2, METAL)
        + can(cx, y - plate - base * 0.15, r, h, color, shade(color, 0.3))
        // The black mark is over the negative terminal: on the right, where pad 2 is.
        + (look.polarized ? `<path d="M${n(cx + r * 0.25)},${n(cy - ry * 0.97)}A${n(r)},${n(ry)} 0 0 1 ${n(cx + r * 0.25)},${n(cy + ry * 0.97)}Z" fill="#17181b"/>${text(x - 8, y - plate - 2, 12, INK, '+')}` : '')
        + (look.marking ? text(cx - r * 0.32, cy + ry * 0.3, Math.min(ry * 0.9, r * 0.42), INK, look.marking) : '');
    }
    case 'radial':
    case 'drum': {
      const k = Math.min(44 / body.diameter, 52 / body.height, 9), r = body.diameter * k / 2, h = body.height * k, y = 22 + h, cx = 60;
      const stripe = body.shape === 'radial' && look.polarized
        ? `<path d="M${n(cx + r * 0.55)},${n(y - h + r * 0.3)}V${n(y + r * 0.28)}A${n(r)},${n(r * 0.34)} 0 0 0 ${n(cx + r * 0.93)},${n(y + r * 0.12)}V${n(y - h + r * 0.12)}Z" fill="#e9eaec"/>${text(cx + r * 0.75, y - h / 2 + 3, Math.min(9, r * 0.5), INK, '−')}` : '';
      const pitch = Math.min(body.pitch * k, r * 1.5);
      // The longer lead of a polarised can is its positive one.
      return leadsDown(cx, y, pitch, 16) + (stripe ? `<line x1="${n(cx - pitch / 2)}" y1="${n(y + 16)}" x2="${n(cx - pitch / 2)}" y2="${n(y + 21)}" stroke="${LEAD}" stroke-width="2" stroke-linecap="round"/>` : '')
        + can(cx, y, r, h, color, body.shape === 'drum' ? '#b87333' : METAL) + stripe
        + (look.marking ? text(cx - r * 0.18, y - h / 2 + 3, Math.min(8, r * 0.42), '#e9ecef', look.marking) : '');
    }
    case 'bead': {
      const k = Math.min(40 / body.diameter, 46 / body.height), r = body.diameter * k / 2, h = body.height * k, cx = 60, y = 16 + h;
      return leadsDown(cx, y - 4, Math.min(body.pitch * k, r * 1.3), 22)
        + `<path d="M${n(cx - r * 0.5)},${n(y)}C${n(cx - r * 1.25)},${n(y - h * 0.35)} ${n(cx - r * 1.1)},${n(y - h)} ${n(cx)},${n(y - h)}C${n(cx + r * 1.1)},${n(y - h)} ${n(cx + r * 1.25)},${n(y - h * 0.35)} ${n(cx + r * 0.5)},${n(y)}Z" fill="${color}" stroke="${INK}" stroke-width="0.8"/>`
        + `<ellipse cx="${n(cx - r * 0.3)}" cy="${n(y - h * 0.7)}" rx="${n(r * 0.22)}" ry="${n(h * 0.12)}" fill="#ffffff" opacity="0.35"/>`
        + (look.polarized ? `<rect x="${n(cx - r * 0.85)}" y="${n(y - h * 0.62)}" width="${n(r * 0.16)}" height="${n(h * 0.4)}" fill="${INK}"/>${text(cx - r * 0.5, y - h * 0.72, Math.min(10, r * 0.5), INK, '+')}` : '')
        + (look.marking ? text(cx + r * 0.2, y - h * 0.4, Math.min(8, r * 0.36), INK, look.marking) : '');
    }
    case 'axial': {
      const k = Math.min(64 / body.length, 30 / body.diameter), l = body.length * k, d = body.diameter * k, x = 60 - l / 2, y = 45 - d / 2, bands = look.bands ?? [];
      return `<line x1="6" y1="45" x2="114" y2="45" stroke="${LEAD}" stroke-width="2.4" stroke-linecap="round"/>`
        + `<rect x="${n(x)}" y="${n(y)}" width="${n(l)}" height="${n(d)}" rx="${n(d * 0.42)}" fill="${color}" stroke="${INK}" stroke-width="0.8"/>`
        + bands.map((band, i) => `<rect x="${n(x + l * (0.15 + i * (0.66 / Math.max(1, bands.length - 1))) - l * 0.035)}" y="${n(y + 0.5)}" width="${n(l * 0.07)}" height="${n(d - 1)}" fill="${band}"/>`).join('')
        + `<rect x="${n(x + d * 0.3)}" y="${n(y + d * 0.12)}" width="${n(l - d * 0.6)}" height="${n(d * 0.16)}" rx="${n(d * 0.08)}" fill="#ffffff" opacity="0.3"/>`
        + (look.marking && !bands.length ? text(60, 45 + d * 0.14, Math.min(9, d * 0.4), '#f1f3f5', look.marking) : '');
    }
    case 'disc': {
      const r = Math.min(26, body.diameter * 5), cx = 60, cy = 12 + r;
      return leadsDown(cx, cy + r * 0.7, Math.min(body.pitch * 5, r * 1.3), 24)
        + `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(r)}" ry="${n(r * 0.92)}" fill="${color}" stroke="${INK}" stroke-width="0.8"/>`
        + `<ellipse cx="${n(cx - r * 0.3)}" cy="${n(cy - r * 0.35)}" rx="${n(r * 0.3)}" ry="${n(r * 0.18)}" fill="#ffffff" opacity="0.3"/>`
        + (look.marking ? text(cx, cy + r * 0.28, Math.min(11, r * 0.5), INK, look.marking) : '');
    }
  }
}

export function componentPicture(look: PictureLook): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90" width="120" height="90">${draw(look)}</svg>`;
}

/** The picture as an address an image can show. */
export const pictureUrl = (svg: string): string => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
