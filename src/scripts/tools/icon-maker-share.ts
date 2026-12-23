// Shareable design links: the whole design (minus uploaded SVG artwork,
// which cannot travel in a URL) encoded as base64url JSON in the hash.

export interface ShareDesign {
  v: 1;
  source: string;
  name: string;
  iconColor: string;
  bgColor: string;
  bgColor2: string;
  bgType: string;
  bgAngle: number;
  bgShape: string;
  scale: number;
  offsetY: number;
  offsetX?: number;
  rotation?: number;
  flipX?: boolean;
  flipY?: boolean;
  fontFamily?: string;
  fontWeight?: number;
  fontItalic?: boolean;
  fontUnderline?: boolean;
  textSpacing?: number;
  overlay?: {
    source: string;
    name: string;
    color: string;
    scale: number;
    offsetX: number;
    offsetY: number;
  };
}

const SOURCES = ['fa', 'bi', 'text', 'noto', 'twemoji'];
const SHAPES = ['circle', 'rounded', 'square', 'none'];
const HEX = /^#[0-9a-f]{6}$/i;

function num(v: unknown, min: number, max: number): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
}

export function encodeDesign(design: ShareDesign): string {
  const bytes = new TextEncoder().encode(JSON.stringify(design));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function decodeDesign(hash: string): ShareDesign | null {
  const match = /(?:^#|&)d=([A-Za-z0-9_-]+)/.exec(hash);
  if (!match) return null;
  try {
    const b64 = match[1].replaceAll('-', '+').replaceAll('_', '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const raw: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!raw || typeof raw !== 'object') return null;
    const d = raw as Record<string, unknown>;
    if (d.v !== 1 || !SOURCES.includes(d.source as string)) return null;
    if (typeof d.name !== 'string' || d.name.length > 64) return null;
    for (const k of ['iconColor', 'bgColor', 'bgColor2']) {
      if (typeof d[k] !== 'string' || !HEX.test(d[k] as string)) return null;
    }
    if (d.bgType !== 'solid' && d.bgType !== 'gradient') return null;
    if (!SHAPES.includes(d.bgShape as string)) return null;
    const bgAngle = num(d.bgAngle, 0, 359);
    const scale = num(d.scale, 20, 120);
    const offsetY = num(d.offsetY, -50, 50);
    if (bgAngle === null || scale === null || offsetY === null) return null;
    const out: ShareDesign = {
      v: 1,
      source: d.source as string,
      name: d.name,
      iconColor: (d.iconColor as string).toLowerCase(),
      bgColor: (d.bgColor as string).toLowerCase(),
      bgColor2: (d.bgColor2 as string).toLowerCase(),
      bgType: d.bgType,
      bgAngle,
      bgShape: d.bgShape as string,
      scale,
      offsetY,
    };
    const ox2 = num(d.offsetX, -50, 50);
    if (ox2 !== null) out.offsetX = ox2;
    const rot = num(d.rotation, -180, 180);
    if (rot !== null) out.rotation = rot;
    if (typeof d.flipX === 'boolean') out.flipX = d.flipX;
    if (typeof d.flipY === 'boolean') out.flipY = d.flipY;
    if (typeof d.fontFamily === 'string' && d.fontFamily.length <= 64) out.fontFamily = d.fontFamily;
    const fw = num(d.fontWeight, 100, 900);
    if (fw !== null) out.fontWeight = fw;
    if (typeof d.fontItalic === 'boolean') out.fontItalic = d.fontItalic;
    if (typeof d.fontUnderline === 'boolean') out.fontUnderline = d.fontUnderline;
    const ts = num(d.textSpacing, -20, 20);
    if (ts !== null) out.textSpacing = ts;
    if (d.overlay && typeof d.overlay === 'object') {
      const o = d.overlay as Record<string, unknown>;
      const os = num(o.scale, 10, 120);
      const ox = num(o.offsetX, -50, 50);
      const oy = num(o.offsetY, -50, 50);
      if (
        ['fa', 'bi', 'text'].includes(o.source as string) &&
        typeof o.name === 'string' && o.name.length <= 64 &&
        typeof o.color === 'string' && HEX.test(o.color) &&
        os !== null && ox !== null && oy !== null
      ) {
        out.overlay = {
          source: o.source as string,
          name: o.name,
          color: (o.color as string).toLowerCase(),
          scale: os,
          offsetX: ox,
          offsetY: oy,
        };
      }
    }
    return out;
  } catch {
    return null;
  }
}
