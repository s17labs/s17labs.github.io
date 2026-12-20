/* Pure overlay-layer helpers for Icon Maker: the settings shape stored in
   editable SVG exports, plus the box geometry shared by the preview, the
   SVG/PNG exports, and the Android VectorDrawable. No DOM access here so
   the unit tests can import this module directly. */

export type OverlaySource = 'none' | 'fa' | 'bi' | 'text';

/** The overlay settings that travel in an exported SVG. */
export interface OverlaySettings {
  source: Exclude<OverlaySource, 'none'>;
  name: string; // FA/BI icon name, or the overlay text itself
  color: string; // #rrggbb
  scale: number; // percent of the 100-unit canvas, 10–120
  offsetX: number; // canvas units from center, −50–50 (− left · + right)
  offsetY: number; // canvas units from center, −50–50 (− up · + down)
}

export const OVERLAY_DEFAULTS = {
  color: '#0f766e',
  scale: 35,
  offsetX: 22,
  offsetY: 22,
} as const;

/** Top-left corner and size of a layer box on the 100-unit canvas. */
export function layerBox(
  scale: number,
  offsetX: number,
  offsetY: number,
): { x: number; y: number; size: number } {
  const pad = (100 - scale) / 2;
  return { x: pad + offsetX, y: pad + offsetY, size: scale };
}

function isIntIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** Validate overlay settings read back from an exported SVG. Returns the
    normalized settings, or null when anything is off — callers treat null
    as "not an Icon Maker export" rather than guessing. */
export function parseOverlaySettings(value: unknown): OverlaySettings | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const { source, name, color, scale, offsetX, offsetY } = raw;
  if (source !== 'fa' && source !== 'bi' && source !== 'text') return null;
  if (typeof name !== 'string' || !name || name.length > 128) return null;
  if (source === 'text' && [...name].length > 8) return null;
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return null;
  if (!isIntIn(scale, 10, 120)) return null;
  if (!isIntIn(offsetX, -50, 50) || !isIntIn(offsetY, -50, 50)) return null;
  return { source, name, color: color.toLowerCase(), scale, offsetX, offsetY };
}
